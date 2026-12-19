const {test}=require("node:test");
const assert=require("node:assert/strict");
const R=require("../web/roadguard-core.js");
const person=(bbox=[0,0,20,30])=>({class:"person",score:.9,bbox});
const car=(bbox=[10,10,30,30])=>({class:"car",score:.8,bbox});
test("intersection is positive only for overlapping rectangles",()=>{
  assert.equal(R.overlap([0,0,10,10],[5,5,10,10]),25);
  assert.equal(R.overlap([0,0,10,10],[10,0,10,10]),0);
});
test("same class overlap is not a warning",()=>assert.equal(R.analyze([person(),person()]).risk,false));
test("person/vehicle overlap is detected",()=>{
  const result=R.analyze([person(),car()]);
  assert.deepEqual([result.pedestrians,result.vehicles,result.pairs.length,result.risk],[1,1,1,true]);
});
test("separated boxes produce no warning",()=>assert.equal(R.analyze([person(),car([50,50,20,20])]).risk,false));
test("all four original vehicle classes accepted",()=>assert.equal(R.normalize(["car","motorcycle","bus","truck"].map(c=>({...car(),class:c}))).length,4));
test("invalid, irrelevant and weak detections rejected",()=>{
  assert.deepEqual(R.normalize([null,{...car(),class:"cat"},{...car(),score:.1},{...car(),bbox:[1,2,-3,4]},person()]),[person()]);
});
test("tracking IDs persist when boxes move slightly",()=>{
  const t=R.createTracker(),a=t.update([person()])[0];
  assert.equal(t.update([person([1,1,20,30])])[0].id,a.id);
});
test("tracking does not reuse one ID for two objects",()=>{
  const t=R.createTracker();t.update([person()]);
  const result=t.update([person(),person([1,1,20,30])]);
  assert.notEqual(result[0].id,result[1].id);
});
test("episode triggers once, rearms after a clear frame",()=>{
  const e=R.createEpisode();
  assert.deepEqual([false,true,true,false,true].map(x=>e.check(x)),[false,true,false,false,true]);
  e.reset();assert.equal(e.check(true),true);
});
test("demo naturally moves into and out of overlap",()=>{
  assert.equal(R.analyze(R.simulation(0)).risk,false);
  assert.equal(R.analyze(R.simulation(6500)).risk,true);
  assert.equal(R.analyze(R.simulation(8999)).risk,false);
});
test("NMS suppresses overlap in same class but preserves another class",()=>{
  assert.equal(R.nms([person(),person([1,1,20,30]),car()]).length,2);
});
test("YOLO channels-first output unletterboxes and classifies",()=>{
  const data=new Float32Array(84*2);data[0]=100;data[2]=100;data[4]=40;data[6]=60;data[8]=.9;
  data[1]=200;data[3]=200;data[5]=50;data[7]=40;data[13]=.8;
  const boxes=R.decodeYolo(data,[1,84,2],{scale:1,padX:0,padY:0,width:320,height:320});
  assert.equal(boxes.length,2);assert.equal(boxes[0].class,"person");assert.equal(boxes[1].class,"car");
  assert.deepEqual(boxes[0].bbox,[80,70,40,60]);
});
test("YOLO channels-last output handles letterboxing",()=>{
  const data=new Float32Array(84);data.set([100,100,40,60,.95]);
  const boxes=R.decodeYolo(data,[1,1,84],{scale:.5,padX:0,padY:20,width:640,height:560});
  assert.deepEqual(boxes[0].bbox,[160,100,80,120]);
});
test("YOLO wrong output shape is rejected",()=>assert.throws(()=>R.decodeYolo([], [1,6,100],{scale:1}),/standard raw/));
test("history validation, bounded count, CSV labels source",()=>{
  const e={time:"2026-12-19T08:45:00.000Z",source:"Simulation",pairs:1,pedestrians:1,vehicles:2};
  assert.equal(R.validHistory(Array(220).fill(e)).length,200);
  assert.equal(R.validHistory([e,{...e,source:"<script>"}]).length,1);
  assert.match(R.csv([e]),/"2026-12-19","08:45:00","Simulation","Potential bounding-box overlap","1","2","1"/);
});
