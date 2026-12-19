(function(){
  "use strict";
  const CDN="https://cdn.jsdelivr.net/npm/";
  const MODEL="https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json";
  const ORT=CDN+"onnxruntime-web@1.20.1/dist/";
  const scripts=new Map(),models=new Map();
  let manifestPromise;
  function loadScript(url){
    if(scripts.has(url))return scripts.get(url);
    const promise=new Promise((resolve,reject)=>{
      const s=document.createElement("script");let timer;
      const fail=()=>{clearTimeout(timer);s.remove();reject(Error("Could not load the AI runtime. Check your connection or prepare local assets."));};
      s.src=url;s.async=true;s.onload=()=>{clearTimeout(timer);resolve();};s.onerror=fail;
      timer=setTimeout(fail,25000);document.head.append(s);
    });
    scripts.set(url,promise);promise.catch(()=>scripts.delete(url));return promise;
  }
  function assets(){
    if(!manifestPromise)manifestPromise=fetch("./vendor/asset-manifest.json",{signal:AbortSignal.timeout(5000)})
      .then(r=>r.ok?r.json():{}).catch(()=>({}));
    return manifestPromise;
  }
  function timeout(promise,message,ms=90000){
    let timer;
    return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(message)),ms);})])
      .finally(()=>clearTimeout(timer));
  }
  async function coco(){
    const local=(await assets()).coco===true;
    await loadScript(local?"./vendor/tf.min.js":CDN+"@tensorflow/tfjs@4.22.0/dist/tf.min.js");
    await loadScript(local?"./vendor/coco-ssd.min.js":CDN+"@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js");
    if(!window.tf||!window.cocoSsd)throw Error("COCO-SSD runtime is unavailable.");
    await window.tf.ready();
    const model=await timeout(window.cocoSsd.load({base:"lite_mobilenet_v2",modelUrl:local?"./vendor/coco/model.json":MODEL}),"AI model loading timed out.");
    return {name:"COCO-SSD",detect:(input,confidence)=>model.detect(input,35,confidence)};
  }
  async function yolo(){
    const modelURL="./model/yolo11n.onnx";
    const probe=await fetch(modelURL,{method:"HEAD",signal:AbortSignal.timeout(8000)});
    if(!probe.ok||probe.headers.get("content-type")?.includes("text/html"))throw Error("YOLO ONNX model missing. Run the README export command or choose COCO-SSD.");
    const local=(await assets()).ort===true;
    const base=local?"./vendor/ort/":ORT;
    await loadScript(base+"ort.min.js");
    if(!window.ort)throw Error("ONNX Runtime Web failed to load.");
    window.ort.env.wasm.numThreads=1;
    window.ort.env.wasm.wasmPaths=new URL(base,location.href).href;
    const session=await timeout(window.ort.InferenceSession.create(modelURL,{executionProviders:["wasm"]}),"YOLO initialization timed out.");
    const input=document.createElement("canvas"),ctx=input.getContext("2d",{willReadFrequently:true});
    input.width=input.height=320;
    return {name:"YOLO11n / ONNX",async detect(source,confidence){
      const w=source.width,h=source.height,size=320;
      const scale=Math.min(size/w,size/h),sw=Math.round(w*scale),sh=Math.round(h*scale);
      const padX=Math.floor((size-sw)/2),padY=Math.floor((size-sh)/2);
      ctx.fillStyle="#727272";ctx.fillRect(0,0,size,size);
      ctx.drawImage(source,padX,padY,sw,sh);
      const rgba=ctx.getImageData(0,0,size,size).data;
      const n=size*size,chw=new Float32Array(n*3);
      for(let i=0;i<n;i++){chw[i]=rgba[i*4]/255;chw[n+i]=rgba[i*4+1]/255;chw[2*n+i]=rgba[i*4+2]/255;}
      const tensor=new window.ort.Tensor("float32",chw,[1,3,size,size]);
      let outputs;
      try{
        outputs=await session.run({[session.inputNames[0]]:tensor});
        const output=outputs[session.outputNames[0]];
        return window.RoadGuard.decodeYolo(output.data,output.dims,{scale,padX,padY,width:w,height:h},confidence);
      }finally{
        tensor.dispose?.();if(outputs)Object.values(outputs).forEach(x=>x.dispose?.());
      }
    }};
  }
  window.RoadGuardDetector={
    load(engine){
      if(!models.has(engine)){
        const promise=(engine==="yolo"?yolo():coco());
        models.set(engine,promise);promise.catch(()=>models.delete(engine));
      }
      return models.get(engine);
    }
  };
})();
