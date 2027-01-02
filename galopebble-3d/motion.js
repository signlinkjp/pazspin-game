// Stride periods use distance travelled, so slowing down also slows footfall.
function gait(id, speed) {
  const hop=id===16 || id===17;
  const heavy=[11,12,13,14,15,18,19].includes(id);
  const run=Math.min(1,Math.max(0,(speed-.42)/.37));
  const gallop=heavy?0:run;
  const walk=[39,35,36,34,34,29,31,45,43,39,48,36,32,26,32,28,39,23,26,16][id];
  const stride=walk*(1+run*(hop?.94:heavy?.42:id===0?1.38:1.03));
  const stance=hop?.34:heavy?.68-.14*run:.62-.32*run;
  return {stride,stance,gallop,hop,heavy};
}
function footCycle(id,phase,pace,front,far){
  const {stance,gallop,hop}=gait(id,pace);
  const lateral=id===10||id===11;
  let delay=front?(lateral?.18:.48):0;
  if(far)delay+=.5;
  if(gallop>0){
    const landing=(front?.45:0)+(far?.12:0);
    delay+=(landing-delay)*gallop;
  }
  if(hop)delay=front&&id===17?.85:0;
  const cycle=(phase/(2*Math.PI)+2-delay)%1;
  const planted=cycle<stance;
  const t=planted?cycle/stance:(cycle-stance)/(1-stance);
  return {planted,reach:planted?.5-t:-.5*Math.cos(Math.PI*t),lift:planted?0:Math.sin(Math.PI*t)};
}
