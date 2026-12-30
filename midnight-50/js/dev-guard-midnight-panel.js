export function createMidnightPanel({getState,getInputState,isControlActive}) {
  if (new URLSearchParams(location.search).get('devguard') !== '1') return null;
  const sdk=globalThis.DevGuardSDK.create({getState,getInputState,isControlActive});
  const box=document.createElement('details');
  box.style.cssText='position:fixed;top:max(8px,env(safe-area-inset-top));right:8px;z-index:2147483000;background:#10223c;color:white;border:1px solid #6aa1db;border-radius:10px;padding:8px;font:14px system-ui;max-width:220px';
  const title=document.createElement('summary');title.textContent='DEV GUARD 計測';box.append(title);
  const status=document.createElement('p');status.textContent='未記録';box.append(status);
  function button(label,fn){const b=document.createElement('button');b.type='button';b.textContent=label;b.style.cssText='display:block;width:100%;margin:5px 0;padding:8px;background:#e0ecff;color:#12243c;border:0;border-radius:8px;font:inherit';b.onclick=fn;box.append(b);}
  button('記録開始',()=>{sdk.start();status.textContent='記録中';});
  button('記録停止',()=>{sdk.stop();const r=sdk.report();status.textContent='停止　不一致 '+r.inputChecks.filter(c=>!c.match).length+' 件';});
  button('JSON 保存',async()=>{
    sdk.stop();const r=sdk.report(),file=new File([JSON.stringify(r,null,2)],'midnight-50-devguard.json',{type:'application/json'});
    try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e.name==='AbortError')return;}
    const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  });
  document.body.append(box);
  return {sample(x,y){sdk.sample(x,y);},dispose(){sdk.dispose();box.remove();}};
}
