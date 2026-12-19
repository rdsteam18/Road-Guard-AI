(function(){
  "use strict";
  const core=window.RoadGuard,$=id=>document.getElementById(id);
  const feed=$("feed"),ctx=feed.getContext("2d"),media=$("media");
  const frame=document.createElement("canvas"),frameCtx=frame.getContext("2d");
  const tracker=core.createTracker(),episode=core.createEpisode();
  const STORAGE="roadguard-alerts-v1";
  let history=[],mode="Standby",sessionAlerts=0,runId=0,raf=0,stream=null,fileURL=null,audio=null,lastFrame=0;
  try{history=core.validHistory(JSON.parse(localStorage.getItem(STORAGE)||"[]"));}catch{}
  function message(text,error=false){$("message").textContent=text;$("message").classList.toggle("error",error);}
  function status(text){$("system-status").textContent=text;}
  function persist(){try{localStorage.setItem(STORAGE,JSON.stringify(history));return true;}catch{return false;}}
  function historyUI(){
    const rows=$("history-rows");rows.replaceChildren();
    $("history-count").textContent=history.length;$("export").disabled=$("clear").disabled=!history.length;
    if(!history.length){
      const tr=document.createElement("tr"),td=document.createElement("td");td.colSpan=4;td.className="empty";td.textContent="No events recorded. Try the demo to inspect an alert.";tr.append(td);rows.append(tr);return;
    }
    for(const e of history){
      const tr=document.createElement("tr");
      [new Date(e.time).toLocaleString(),e.source,"Potential bounding-box overlap",e.pairs].forEach(value=>{
        const td=document.createElement("td");td.textContent=String(value);tr.append(td);
      });rows.append(tr);
    }
  }
  function metrics(p=0,v=0,pairs=0,fps=null){
    $("ped-count").textContent=p;$("veh-count").textContent=v;$("pair-count").textContent=pairs;$("alert-count").textContent=sessionAlerts;
    $("fps").textContent=fps===null?"—":fps.toFixed(1);
    const max=Math.max(p,v,pairs,1);
    for(const [key,value] of [["person",p],["vehicle",v],["pair",pairs]]){
      $("bar-"+key).style.width=(value/max*100)+"%";$("bar-"+key+"-value").textContent=value;
    }
  }
  function riskUI(risk=null){
    $("risk-panel").className="panel risk-panel "+(risk===null?"neutral":risk?"alert":"safe");
    $("risk-icon").textContent=risk===null?"—":risk?"!":"✓";
    $("risk-title").textContent=risk===null?"Waiting for input":risk?"Potential overlap warning":"No overlap detected";
    $("risk-text").textContent=risk===null?"Start a source to evaluate the bounding boxes.":risk?
      "A pedestrian and vehicle bounding box intersect. Review the scene.":
      "No pedestrian / vehicle box intersection in this analyzed frame. This does not establish road safety.";
  }
  function setMode(next){
    mode=next;const badge=$("mode-badge");badge.textContent=next;
    badge.className="pill"+(next==="Simulation"?" demo":next==="Standby"?"":" live");
    $("source-label").textContent=next==="Standby"?"No input selected":next==="Simulation"?"Synthetic road scene · not AI inference":next+" · on-device inference";
  }
  async function enableSound(){
    if(!$("sound").checked)return;
    try{audio=audio||new (window.AudioContext||window.webkitAudioContext)();await audio.resume();}
    catch{message("Audio is unavailable in this browser.",true);}
  }
  function beep(){
    if(!$("sound").checked||!audio||audio.state!=="running")return;
    const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime;
    tone.type="sine";tone.frequency.value=880;gain.gain.setValueAtTime(.11,t);
    gain.gain.exponentialRampToValueAtTime(.001,t+.25);tone.connect(gain).connect(audio.destination);
    tone.start(t);tone.stop(t+.27);
  }
  function analyze(detections,fps){
    const boxes=tracker.update(core.normalize(detections,Number($("confidence").value)/100));
    const result=core.analyze(boxes);
    if(episode.check(result.risk)){
      sessionAlerts++;
      history.unshift({time:new Date().toISOString(),source:mode,pairs:result.pairs.length,pedestrians:result.pedestrians,vehicles:result.vehicles});
      history=history.slice(0,core.HISTORY_LIMIT);
      if(!persist())message("History is stored for this page session only; browser storage is unavailable.",true);
      historyUI();beep();
    }
    metrics(result.pedestrians,result.vehicles,result.pairs.length,fps);riskUI(result.risk);
    return {boxes,result};
  }
  function showFeed(show){$("viewport").classList.toggle("has-feed",show);$("placeholder").hidden=show;}
  function drawBoxes(boxes,result){
    const involved=new Set(result.pairs.flat().map(d=>d.id));
    ctx.font="bold 15px system-ui";ctx.lineWidth=3;
    for(const d of boxes){
      const [x,y,w,h]=d.bbox,color=involved.has(d.id)?"#ff727f":d.class==="person"?"#5eead4":"#70afff";
      ctx.strokeStyle=color;ctx.strokeRect(x,y,w,h);
      const label=d.class.toUpperCase()+" #"+d.id+" · "+Math.round(d.score*100)+"%";
      const labelWidth=Math.min(feed.width,ctx.measureText(label).width+12);
      const lx=Math.max(0,Math.min(x,feed.width-labelWidth)),ly=Math.max(0,y-22);
      ctx.fillStyle=color;ctx.fillRect(lx,ly,labelWidth,22);ctx.fillStyle="#081620";ctx.fillText(label,lx+6,ly+16,labelWidth-12);
    }
  }
  function reset(){
    runId++;cancelAnimationFrame(raf);raf=0;
    if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
    media.pause();media.srcObject=null;media.removeAttribute("src");media.load();
    if(fileURL){URL.revokeObjectURL(fileURL);fileURL=null;}
    tracker.reset();episode.reset();sessionAlerts=0;lastFrame=0;
    metrics();riskUI();showFeed(false);setMode("Standby");status("Ready to start");
    $("stop").disabled=true;$("engine").disabled=false;
    return runId;
  }
  function begin(source){
    const id=reset();setMode(source);$("stop").disabled=false;$("engine").disabled=source!=="Simulation";
    showFeed(false);status(source==="Simulation"?"Demo running":"Preparing input");
    return id;
  }
  function fail(id,error){
    if(id!==runId)return;reset();status("Input unavailable");
    const text=error?.name==="NotAllowedError"?"Camera permission was denied. Allow camera access or use upload/demo.":
      error?.name==="NotFoundError"?"No camera found. Use image/video upload or demo.":String(error?.message||error);
    message(text,true);
  }
  function stop(){reset();message("Stopped. Camera tracks have been released; recorded alerts remain available.");}
  function onFrame(source){
    const sourceWidth=source.videoWidth||source.naturalWidth||source.width;
    const sourceHeight=source.videoHeight||source.naturalHeight||source.height;
    if(!sourceWidth||!sourceHeight)return false;
    const scale=Math.min(1,640/Math.max(sourceWidth,sourceHeight));
    const w=Math.max(1,Math.round(sourceWidth*scale)),h=Math.max(1,Math.round(sourceHeight*scale));
    if(frame.width!==w||frame.height!==h){frame.width=w;frame.height=h;}
    frameCtx.drawImage(source,0,0,w,h);return true;
  }
  function renderFrame(state){
    if(feed.width!==frame.width||feed.height!==frame.height){feed.width=frame.width;feed.height=frame.height;}
    ctx.drawImage(frame,0,0);drawBoxes(state.boxes,state.result);showFeed(true);
  }
  async function loadDetector(id){
    const engine=$("engine").value;$("model-status").textContent="Loading "+(engine==="yolo"?"YOLO11n":"COCO-SSD")+" model…";
    message("Loading the AI model. First-time downloads can take a moment.");status("Loading AI model");
    try{
      const detector=await window.RoadGuardDetector.load(engine);
      if(id!==runId)return null;
      $("model-status").textContent=detector.name+" ready · processing locally";
      return detector;
    }catch(e){if(id===runId){$("model-status").textContent="Model not loaded. Retry or try simulation.";fail(id,e);}return null;}
  }
  function mediaReady(video){
    if(video.readyState>=2)return Promise.resolve();
    return new Promise((resolve,reject)=>{
      const finish=(error)=>{clearTimeout(timer);video.removeEventListener("loadeddata",success);video.removeEventListener("error",failure);error?reject(error):resolve();};
      const success=()=>finish(),failure=()=>finish(Error("Media could not be decoded."));
      const timer=setTimeout(()=>finish(Error("Timed out waiting for video data.")),12000);
      video.addEventListener("loadeddata",success,{once:true});video.addEventListener("error",failure,{once:true});
    });
  }
  async function processStill(source,detector,id){
    if(id!==runId)return;
    if(!onFrame(source))throw Error("Media is not ready.");
    const detections=await detector.detect(frame,Number($("confidence").value)/100);
    if(id!==runId)return;
    renderFrame(analyze(detections,null));status("Image analyzed");
    message("Image analyzed on your device. Select another source to continue.");
  }
  function processLoop(detector,id){
    async function tick(time){
      if(id!==runId)return;
      if(media.ended){status("Video complete");message("Video finished. Your alert history is available.");$("stop").disabled=false;return;}
      if(media.readyState<2 || time-lastFrame<170){raf=requestAnimationFrame(tick);return;}
      const start=performance.now(),interval=lastFrame?start-lastFrame:0;lastFrame=start;
      try{
        if(onFrame(media)){
          const detections=await detector.detect(frame,Number($("confidence").value)/100);
          if(id!==runId)return;
          renderFrame(analyze(detections,interval?1000/interval:null));
        }
      }catch(error){fail(id,error);return;}
      if(id===runId)raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }
  async function camera(){
    const id=begin("Camera");void enableSound();
    try{
      if(!navigator.mediaDevices?.getUserMedia)throw Error("Camera requires HTTPS or localhost in a supported browser.");
      const acquired=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:{ideal:"environment"}},audio:false});
      if(id!==runId){acquired.getTracks().forEach(t=>t.stop());return;}
      stream=acquired;media.srcObject=stream;await media.play();await mediaReady(media);
      const detector=await loadDetector(id);if(!detector||id!==runId)return;
      status("Camera active");message("Live detection is running. No frames are sent to a server.");
      processLoop(detector,id);
    }catch(error){fail(id,error);}
  }
  async function upload(file){
    if(!file)return;const isImage=file.type.startsWith("image/"),isVideo=file.type.startsWith("video/");
    if(!isImage&&!isVideo){message("Select a supported image or video file.",true);return;}
    if(file.size>120*1024*1024){message("Choose a file of 120 MB or smaller.",true);return;}
    const id=begin(isImage?"Image":"Video");void enableSound();
    try{
      fileURL=URL.createObjectURL(file);const url=fileURL;
      let image;
      if(isImage){image=new Image();image.src=url;await image.decode();}
      else{media.src=url;await mediaReady(media);}
      if(id!==runId)return;
      const detector=await loadDetector(id);if(!detector||id!==runId)return;
      if(isImage){await processStill(image,detector,id);}
      else{await media.play();if(id!==runId)return;status("Video active");message("Processing the uploaded video locally.");processLoop(detector,id);}
    }catch(error){fail(id,error);}
  }
  function drawRoad(boxes){
    feed.width=960;feed.height=540;
    ctx.fillStyle="#172b32";ctx.fillRect(0,0,960,540);
    ctx.fillStyle="#222f40";ctx.fillRect(0,180,960,310);
    ctx.fillStyle="#72838b";ctx.fillRect(0,181,960,5);ctx.fillRect(0,485,960,5);
    ctx.strokeStyle="#e5c56c";ctx.lineWidth=3;ctx.setLineDash([24,18]);ctx.beginPath();ctx.moveTo(0,395);ctx.lineTo(960,395);ctx.stroke();ctx.setLineDash([]);
    ctx.fillStyle="#355361";for(let x=0;x<960;x+=77)ctx.fillRect(x,145,45,28);
    ctx.fillStyle="#cde9ed";ctx.font="bold 16px system-ui";ctx.fillText("SIMULATED ROAD SCENE",20,30);
    ctx.font="13px system-ui";ctx.fillStyle="#b6c6d4";ctx.fillText("Synthetic moving objects · demonstration only",20,52);
    for(const d of boxes){
      const [x,y,w,h]=d.bbox;
      if(d.class==="person"){
        ctx.fillStyle="#f1bd92";ctx.beginPath();ctx.arc(x+w/2,y+19,14,0,Math.PI*2);ctx.fill();
        ctx.fillStyle="#369f8d";ctx.fillRect(x+15,y+35,w-30,55);
        ctx.strokeStyle="#b9c5ce";ctx.lineWidth=10;ctx.beginPath();ctx.moveTo(x+w/2,y+85);ctx.lineTo(x+18,y+h-4);ctx.moveTo(x+w/2,y+85);ctx.lineTo(x+w-18,y+h-4);ctx.stroke();
      }else if(d.class==="car"){
        ctx.fillStyle="#4881c2";ctx.beginPath();ctx.roundRect(x+5,y+28,w-10,h-44,12);ctx.fill();
        ctx.fillStyle="#86b8df";ctx.fillRect(x+45,y+6,w-90,30);
        ctx.fillStyle="#111d2c";for(const wx of [x+35,x+w-35]){ctx.beginPath();ctx.arc(wx,y+h-15,14,0,Math.PI*2);ctx.fill();}
      }else{
        ctx.strokeStyle="#9eb4c4";ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(x+22,y+h-14);ctx.lineTo(x+64,y+20);ctx.lineTo(x+w-22,y+h-14);ctx.stroke();
        ctx.fillStyle="#17212a";for(const wx of [x+22,x+w-22]){ctx.beginPath();ctx.arc(wx,y+h-15,15,0,Math.PI*2);ctx.fill();}
      }
    }
  }
  function demo(){
    const id=begin("Simulation");void enableSound();const start=performance.now();
    message("Synthetic simulation only. Use camera or upload to run real AI detection.");
    function tick(t){
      if(id!==runId)return;
      if(!lastFrame||t-lastFrame>=90){
        const fps=lastFrame?1000/(t-lastFrame):null;lastFrame=t;
        const synthetic=core.simulation(t-start),state=analyze(synthetic,fps);
        drawRoad(synthetic);drawBoxes(state.boxes,state.result);showFeed(true);
      }
      raf=requestAnimationFrame(tick);
    }
    raf=requestAnimationFrame(tick);
  }
  $("camera").addEventListener("click",camera);$("demo").addEventListener("click",demo);$("stop").addEventListener("click",stop);
  $("upload").addEventListener("change",e=>{const file=e.currentTarget.files[0];e.currentTarget.value="";void upload(file);});
  document.querySelector('label[for="upload"]').addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$("upload").click();}});
  $("confidence").addEventListener("input",()=>{$("conf-output").value=$("confidence").value+"%";});
  $("sound").addEventListener("change",enableSound);
  $("engine").addEventListener("change",()=>{$("model-status").textContent=$("engine").value==="yolo"?"Requires an exported 320×320 YOLO ONNX model.":"Model loads when you start real media.";});
  $("export").addEventListener("click",()=>{
    const url=URL.createObjectURL(new Blob([core.csv(history)],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download="RoadGuard_Safety_Report.csv";link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  $("clear").addEventListener("click",()=>{if(confirm("Clear the locally stored RoadGuard alert history?")){history=[];persist();historyUI();}});
  window.addEventListener("pagehide",()=>{if(stream)stream.getTracks().forEach(t=>t.stop());});
  historyUI();metrics();
})();
