const stadium=(()=>{
  const track=new Audio('match.mp3');
  track.loop=true;track.preload='auto';
  let context,master,playing=false,enabled=true;
  const gain=()=>enabled&&playing;
  function ensure(){
    if(!context){
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)return null;
      context=new AC();
      master=context.createGain();
      master.connect(context.destination);
    }
    // iOS Safari suspends the context until a real user gesture resumes it.
    if(context.state!=='running')context.resume().catch(()=>{});
    return context;
  }
  // Prime Web Audio + the music element on the first tap/key so Safari lets sound start later (e.g. after a modal closes).
  function unlock(){
    const ac=ensure();
    if(ac){
      try{
        const silent=ac.createBuffer(1,1,ac.sampleRate),src=ac.createBufferSource();
        src.buffer=silent;src.connect(ac.destination);src.start(0);
      }catch(e){}
    }
    update();
  }
  function update(){
    if(gain()){
      ensure();
      if(master)master.gain.value=.55;
      try{const p=track.play();if(p&&p.catch)p.catch(()=>{});}catch(e){}
    }else{
      try{track.pause();}catch(e){}
      if(master)master.gain.value=0;
    }
  }
  function effect(type){
    if(!gain()||!context)return;
    const now=context.currentTime;
    const whistle=type==='whistle'||type==='goal';
    const strength=type==='touch'?.09:type==='shot'?.63:.36;
    const duration=whistle?.29:type==='touch'?.065:.14;
    const oscillator=context.createOscillator(),env=context.createGain();
    oscillator.frequency.setValueAtTime(whistle?2110:165,now);
    oscillator.frequency.exponentialRampToValueAtTime(whistle?1820:44,now+duration);
    env.gain.setValueAtTime(whistle?.105:strength,now);
    env.gain.exponentialRampToValueAtTime(.0001,now+duration);
    oscillator.connect(env).connect(master);
    oscillator.start(now);oscillator.stop(now+duration);
    const length=type==='goal'?2.2:duration;
    const noise=context.createBuffer(1,Math.ceil(context.sampleRate*length),context.sampleRate);
    const samples=noise.getChannelData(0);
    for(let i=0;i<samples.length;i++){
      const t=i/samples.length;
      samples[i]=(Math.random()*2-1)*(type==='goal'?.44*Math.sin(Math.PI*t)**.6:strength*Math.exp(-6*t));
    }
    const crowd=context.createBufferSource(),filter=context.createBiquadFilter();
    filter.type='bandpass';filter.frequency.value=type==='goal'?870:whistle?3200:1300;
    crowd.buffer=noise;crowd.connect(filter).connect(master);crowd.start();
  }
  return {play(value){playing=value;update()},toggle(){enabled=!enabled;update();return enabled},effect,unlock,
    get state(){return {context:context?context.state:'none',playing,enabled}}};
})();
