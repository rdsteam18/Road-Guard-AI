// Download official, versioned browser runtimes and the COCO model for a self-contained static deploy.
import {mkdir,writeFile,readFile,rename,rm} from "node:fs/promises";
import path from "node:path";
import {fileURLToPath} from "node:url";
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"../web/vendor");
const tmp=root+"-preparing";
const jsdelivr="https://cdn.jsdelivr.net/npm/";
const modelURL="https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json";
const includeYolo=process.argv.includes("--yolo");
async function bytes(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw Error(`Asset request failed (${response.status}): ${url}`);
  const body=Buffer.from(await response.arrayBuffer());
  if(!body.length)throw Error("Empty asset: "+url);
  return body;
}
async function save(url,name){
  const dest=path.resolve(tmp,name);
  if(!dest.startsWith(tmp+path.sep))throw Error("Unexpected asset path.");
  await mkdir(path.dirname(dest),{recursive:true});
  const body=await bytes(url);await writeFile(dest,body);
  console.log("Downloaded",name,body.length,"bytes");
}
try{
  await rm(tmp,{recursive:true,force:true});await mkdir(tmp,{recursive:true});
  await Promise.all([
    save(jsdelivr+"@tensorflow/tfjs@4.22.0/dist/tf.min.js","tf.min.js"),
    save(jsdelivr+"@tensorflow-models/coco-ssd@2.2.3/dist/coco-ssd.min.js","coco-ssd.min.js"),
    save(modelURL,"coco/model.json")
  ]);
  const model=JSON.parse(await readFile(path.join(tmp,"coco/model.json"),"utf8"));
  if(!Array.isArray(model.weightsManifest))throw Error("Invalid model manifest.");
  const shards=[...new Set(model.weightsManifest.flatMap(group=>group.paths))];
  if(!shards.length)throw Error("Model has no weight shards.");
  for(const shard of shards){
    if(typeof shard!=="string"||!/^[-\w./]+$/.test(shard)||shard.split("/").includes("..")||shard.startsWith("/"))throw Error("Unexpected shard path.");
    await save(new URL(shard,modelURL).href,"coco/"+shard);
  }
  // Optional: self-host the ONNX runtime, only necessary for an offline custom YOLO model.
  if(includeYolo){
    const base=jsdelivr+"onnxruntime-web@1.20.1/dist/";
    for(const name of ["ort.min.js","ort-wasm-simd-threaded.mjs","ort-wasm-simd-threaded.wasm"])await save(base+name,"ort/"+name);
  }
  await writeFile(path.join(tmp,"asset-manifest.json"),JSON.stringify({coco:true,ort:includeYolo})+"\n");
  await rm(root,{recursive:true,force:true});await rename(tmp,root);
  console.log("Browser model and runtime prepared in web/vendor.");
}catch(error){
  await rm(tmp,{recursive:true,force:true});console.error("Asset preparation failed:",error.message);
  process.exitCode=1;
}
