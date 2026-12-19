/* Pure detection logic shared by the browser and Node tests. */
(function(root,factory){
  const api=factory();
  if(typeof module==="object" && module.exports) module.exports=api;
  else root.RoadGuard=api;
})(typeof globalThis!=="undefined"?globalThis:this,function(){
  "use strict";
  const vehicles=new Set(["car","motorcycle","bus","truck"]);
  const HISTORY_LIMIT=200;
  const classes={0:"person",2:"car",3:"motorcycle",5:"bus",7:"truck"};
  function overlap(a,b){
    return Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*
      Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));
  }
  function iou(a,b){
    const intersection=overlap(a,b);
    return intersection/(a[2]*a[3]+b[2]*b[3]-intersection||1);
  }
  function normalize(detections,minimum=.35){
    if(!Array.isArray(detections))return [];
    return detections.filter(d=>d && (d.class==="person"||vehicles.has(d.class)) &&
      Number.isFinite(d.score)&&d.score>=minimum && Array.isArray(d.bbox)&&
      d.bbox.length===4&&d.bbox.every(Number.isFinite)&&d.bbox[2]>0&&d.bbox[3]>0)
      .map(d=>({class:d.class,score:d.score,bbox:[...d.bbox]}));
  }
  function analyze(boxes){
    const people=boxes.filter(d=>d.class==="person");
    const transport=boxes.filter(d=>vehicles.has(d.class));
    const pairs=[];
    for(const p of people)for(const v of transport)if(overlap(p.bbox,v.bbox)>0)pairs.push([p,v]);
    return {pedestrians:people.length,vehicles:transport.length,pairs,risk:pairs.length>0};
  }
  function createTracker(){
    let previous=[],next=1;
    return {reset(){previous=[];next=1;},update(boxes){
      const available=new Set(previous.map(x=>x.id));
      const tracked=boxes.map(box=>{
        let best=null,bestScore=.25;
        for(const old of previous){
          if(old.class!==box.class||!available.has(old.id))continue;
          const score=iou(old.bbox,box.bbox);
          if(score>bestScore){best=old;bestScore=score;}
        }
        if(best)available.delete(best.id);
        return {...box,id:best?best.id:next++};
      });
      previous=tracked;
      return tracked;
    }};
  }
  function createEpisode(){
    let active=false;
    return {reset(){active=false;},check(risk){const started=Boolean(risk)&&!active;active=Boolean(risk);return started;}};
  }
  // Greedy per-class NMS for an exported YOLO model.
  function nms(detections,threshold=.45,max=30){
    const sorted=[...detections].sort((a,b)=>b.score-a.score),kept=[];
    for(const d of sorted){
      if(kept.some(x=>x.class===d.class&&iou(x.bbox,d.bbox)>threshold))continue;
      kept.push(d);if(kept.length===max)break;
    }
    return kept;
  }
  function decodeYolo(data,dims,{scale,padX,padY,width,height},minimum=.35){
    if(dims.length!==3||dims[0]!==1||(dims[1]!==84&&dims[2]!==84))throw Error("Expected standard raw COCO YOLO export: [1,84,N] or [1,N,84].");
    const channelsFirst=dims[1]===84,N=channelsFirst?dims[2]:dims[1];
    const at=(c,i)=>data[channelsFirst?c*N+i:i*84+c];
    if(data.length!==84*N||!Number.isFinite(scale)||scale<=0)throw Error("Invalid YOLO output");
    const out=[];
    for(let i=0;i<N;i++){
      let best=-1,score=-Infinity;
      for(let c=0;c<80;c++){const s=at(c+4,i);if(s>score){score=s;best=c;}}
      if(score<minimum||!classes[best])continue;
      const [cx,cy,w,h]=[at(0,i),at(1,i),at(2,i),at(3,i)];
      const clamp=(x,max)=>Math.min(max,Math.max(0,x));
      const x1=clamp((cx-w/2-padX)/scale,width),y1=clamp((cy-h/2-padY)/scale,height);
      const x2=clamp((cx+w/2-padX)/scale,width),y2=clamp((cy+h/2-padY)/scale,height);
      if(x2>x1&&y2>y1)out.push({class:classes[best],score,bbox:[x1,y1,x2-x1,y2-y1]});
    }
    return nms(normalize(out,minimum));
  }
  function validHistory(list){
    if(!Array.isArray(list))return [];
    return list.filter(e=>e && typeof e.time==="string" && Number.isFinite(Date.parse(e.time)) &&
      ["Simulation","Camera","Image","Video"].includes(e.source) &&
      Number.isInteger(e.pairs)&&e.pairs>0 && Number.isInteger(e.pedestrians)&&e.pedestrians>=0 &&
      Number.isInteger(e.vehicles)&&e.vehicles>=0).slice(0,HISTORY_LIMIT);
  }
  function csv(events){
    const q=x=>'"'+String(x).replaceAll('"','""')+'"';
    return ["Date (UTC),Time (UTC),Source,Event,Pedestrians,Vehicles,Overlap pairs",
      ...validHistory(events).map(e=>[e.time.slice(0,10),e.time.slice(11,19),e.source,
        "Potential bounding-box overlap",e.pedestrians,e.vehicles,e.pairs].map(q).join(","))].join("\r\n")+"\r\n";
  }
  function simulation(time){
    // Synthetic bounding boxes used only in the explicitly labeled demo.
    const phase=(time%9000)/9000;
    const personX=55+phase*540,vehicleX=660-phase*360;
    return [{class:"person",score:.96,bbox:[personX,230,65,142]},
      {class:"car",score:.92,bbox:[vehicleX,290,210,106]},
      {class:"motorcycle",score:.83,bbox:[130,405,120,70]}];
  }
  return {vehicles,overlap,iou,normalize,analyze,createTracker,createEpisode,nms,decodeYolo,csv,validHistory,simulation,HISTORY_LIMIT};
});
