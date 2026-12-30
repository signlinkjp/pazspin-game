/* DEV GUARD SDK 0.3 — local, opt-in game instrumentation. */
(function(root){
'use strict';
function create(options={}){
 const target=options.target||root.document, win=options.window||root, doc=options.document||win.document;
 const now=options.now||(()=>win.performance.now());
 const maxEvents=Math.max(10,Math.min(10000,options.maxEvents||1500));
 const maxSamples=Math.max(10,Math.min(10000,options.maxSamples||3000));
 const selector=options.controlSelector||'[data-dg-control]';
 let running=false,disposed=false,startTime=0,stopTime=0,events=[],samples=[],checks=[],droppedEvents=0,droppedSamples=0,droppedChecks=0,lastSample=-Infinity,sampleInterval=16,resizeTimer=null;
 const active=new Set(),timers=new Set(),listeners=[];
 const elapsed=()=>Math.max(0,now()-startTime);
 function listen(obj,type,fn,opts){if(!obj?.addEventListener)return;obj.addEventListener(type,fn,opts);listeners.push(()=>obj.removeEventListener(type,fn,opts));}
 function append(list,value,kind){
  const limit=kind==='sample'?maxSamples:maxEvents;
  if(list.length>=limit){if(kind==='sample')droppedSamples++;else if(kind==='check')droppedChecks++;else droppedEvents++;return;}
  list.push(value);
 }
 function event(type,data={}){if(!running)return;append(events,{t:+elapsed().toFixed(2),type,...data},'event');}
 function verify(reason){
  if(!running||typeof options.getInputState!=='function')return;
  try{
   const supplied=options.getInputState();
   const raw=Array.isArray(supplied)?supplied:supplied?.activePointerIds;
   if(!Array.isArray(raw)){event('input-state-unavailable');return;}
   const expected=[...active].sort((a,b)=>a-b),actual=[...raw].sort((a,b)=>a-b);
   append(checks,{t:+elapsed().toFixed(2),reason,expected,actual,match:JSON.stringify(expected)===JSON.stringify(actual)},'check');
  }catch{event('input-state-error');}
 }
 function defer(reason){const id=setTimeout(()=>{timers.delete(id);verify(reason);},0);timers.add(id);}
 function pointer(e){
  if(e.type==='pointerdown'){
   const hit=e.target?.closest?.(selector);if(!hit)return;
   if(options.isControlActive&&!options.isControlActive(e,hit))return;
   if(target!==doc&&target.contains&&!target.contains(hit))return;
   active.add(e.pointerId);
  }else{if(!active.has(e.pointerId))return;active.delete(e.pointerId);}
  event(e.type,{pointerId:e.pointerId,pointerType:e.pointerType||'unknown',active:active.size});
  defer(e.type);
 }
 for(const t of ['pointerdown','pointerup','pointercancel','lostpointercapture'])listen(win,t,pointer,true);
 listen(win,'blur',()=>{if(active.size){active.clear();event('window-blur');defer('window-blur');}},true);
 listen(doc,'visibilitychange',()=>{if(doc.hidden){active.clear();event('page-hidden');defer('page-hidden');}else event('page-visible');});
 function dimensions(){return {width:win.innerWidth||0,height:win.innerHeight||0,orientation:win.screen?.orientation?.type||null};}
 function flushResize(){if(resizeTimer!==null){clearTimeout(resizeTimer);resizeTimer=null;event('resize',dimensions());}}
 listen(win,'orientationchange',()=>event('orientationchange',dimensions()));
 listen(win,'resize',()=>{
  if(!running)return;
  if(resizeTimer!==null)clearTimeout(resizeTimer);
  resizeTimer=setTimeout(flushResize,150);
 });
 function start(){
  if(disposed)throw Error('SDK disposed');if(running)return;
  events=[];samples=[];checks=[];active.clear();droppedEvents=0;droppedSamples=0;droppedChecks=0;lastSample=-Infinity;sampleInterval=16;
  startTime=now();stopTime=startTime;running=true;event('start');
 }
 function stop(){if(!running)return;flushResize();verify('stop');event('stop');stopTime=now();running=false;}
 function sample(x,y){
  if(!running||!Number.isFinite(x)||!Number.isFinite(y))return;
  const t=elapsed();if(t-lastSample<sampleInterval)return;lastSample=t;
  // Thin older samples when full, retaining the start and recent history.
  if(samples.length>=maxSamples){
   const kept=samples.filter((_,i)=>i%2===0);
   if((samples.length-1)%2!==0)kept.push(samples[samples.length-1]);
   droppedSamples+=samples.length-kept.length;samples=kept;sampleInterval*=2;
  }
  samples.push({t:+t.toFixed(2),x:+x.toFixed(3),y:+y.toFixed(3)});
 }
 function mark(label){event('mark',{label:String(label).slice(0,80)});}
 function report(){
  let state=null;try{if(options.getState)state=JSON.parse(JSON.stringify(options.getState()));}catch{}
  return {format:'dev-guard-sdk-v1',sdkVersion:'0.3.0',running,durationMs:+(running?elapsed():Math.max(0,stopTime-startTime)).toFixed(2),
   sampling:{intervalMs:sampleInterval},events:events.map(e=>({...e})),samples:samples.map(s=>({...s})),inputChecks:checks.map(c=>({...c,expected:[...c.expected],actual:[...c.actual]})),
   dropped:{events:droppedEvents,samples:droppedSamples,checks:droppedChecks},state};
 }
 function dispose(){if(disposed)return;stop();disposed=true;if(resizeTimer!==null)clearTimeout(resizeTimer);for(const fn of listeners)fn();for(const t of timers)clearTimeout(t);timers.clear();active.clear();}
 return {start,stop,sample,mark,report,dispose,get running(){return running;}};
}
function capabilities(win=root){
 let storage=false;try{const k='__dg_probe_'+Math.random();win.localStorage.setItem(k,'1');storage=win.localStorage.getItem(k)==='1';win.localStorage.removeItem(k);}catch{}
 return {secureContext:!!win.isSecureContext,pointerEvents:'PointerEvent' in win,maxTouchPoints:win.navigator?.maxTouchPoints??null,
  deviceMotion:'DeviceMotionEvent' in win,deviceMotionPermission:typeof win.DeviceMotionEvent?.requestPermission==='function',
  orientation:'DeviceOrientationEvent' in win,localStorage:storage,shareFiles:typeof win.navigator?.canShare==='function'&&typeof win.navigator?.share==='function'};
}
root.DevGuardSDK={version:'0.3.0',create,capabilities};
if(typeof module!=='undefined')module.exports=root.DevGuardSDK;
})(globalThis);
