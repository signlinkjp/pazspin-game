/* Field simulation. Coordinates are in pitch pixels, times in seconds. */
function startGame(canvas, roster, venue, onHud, onEnd) {
  const layer=document.getElementById("overlay");
  const ctx=layer.getContext("2d");
  const backdrop = document.createElement("canvas");
  backdrop.width = 1200; backdrop.height = 780;
  drawArena(backdrop.getContext("2d"), venue);
  // v4 hardening: if WebGL2 is unavailable or the GPU context is lost (memory pressure, background tab), the match keeps
  // playing on the 2D fallback renderer instead of throwing or leaving a blank pitch.
  let scene=null;
  try{scene=createPitch3D(canvas,backdrop);}catch(e){scene=null;}
  const onContextLost=e=>{e.preventDefault();scene=null;};
  canvas.addEventListener("webglcontextlost",onContextLost);
  const center = 382.5, left = 100, right = 1100, top = 100, bottom = 665;
  const colors = ["#ffb12b", "#19e0d2"];
  const CONFETTI = ["#ffb12b", "#19e0d2", "#fff27a", "#ff4fa3", "#ffffff", "#7c5cff", "#ff7a3d"];
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const dist = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
  const direction = t => t === 0 ? 1 : -1;
  const teams = roster.map(row => row.slice());
  // speed, acceleration, turn rate, reach, striking power, silhouette length
  const traits = [
    [216,245,2.7,19,1.00,43],[163,210,4.1,27,1.15,47],
    [171,265,4.2,30,1.11,46],[182,330,6.7,21,.98,41],
    [173,285,5.2,22,1.01,40],[163,370,8.2,19,.84,34],
    [165,330,6.9,22,.94,36],[198,215,2.9,25,1.09,48],
    [186,240,3.8,24,1.06,47],[186,295,4.3,24,.96,43],
    [151,175,3.1,31,1.08,51],[118,152,2.6,37,1.24,53],
    [162,202,2.4,28,1.30,49],[118,150,2.9,33,1.18,48],
    [145,190,4.1,34,1.12,46],[148,220,4.5,34,1.08,42],
    [173,290,4.1,27,1.10,43],[156,370,7.3,15,.78,31],
    [168,265,3.2,26,1.14,39],[86,120,5.2,22,.84,33]
  ];
  // v5: measured silhouette top (world px) of every species at the current display scale. The giraffe's 112px neck is the league's best aerial reach.
  const HEIGHTS = traits.map((t,id)=>animalInfo(id,t[5]*GALOPEBBLE_ANIMAL_SCALE).top);
  const homes = [[.036,.5],[.24,.29],[.23,.71],[.43,.5],[.57,.24],[.56,.76]];
  const players = [], scores = [0,0], trail = [], sparks = [];
  const ball = {x:600,y:center,z:0,vx:0,vy:0,vz:0,spin:0,spinV:0,px:600,py:center,pz:0,pspin:0};
  let active=3, remaining=180, elapsed=0, paused=false, finished=false, disposed=false;
  // v6: manual kickoff — the match starts / restarts ONLY when the user taps the キックオフ button (or Enter/Space).
  let waiting=true;
  let possession=null, lastTouch=0, exclusive=0, claimTeam=-1, passTarget=null;
  let stick={x:0,y:0}, charge=-1, notice="", noticeUntil=0, stoppage=0, pending=null, cpuSubAt=58;
  let autoSwitches=0, manualSwitches=0, switchCooldown=0, manualHold=0, passLock=0, switchLog=[];
  // v5: goal celebration sequence (余韻), buffered header press, header HUD flag, last header kick, last kicker (scorer credit)
  let goalShow=null, headBuf=0, headHint=false, lastHeader=null, lastKicker=null, lastLabel=null;
  let frame=0, prev=0, debt=0, hudTime=-1, nextTrail=0, renderCount=0;
  const STEP=1/60, candBuf=[];
  let lastAlpha=1;
  for(let team=0;team<2;team++) for(let slot=0;slot<6;slot++){
    players.push({team,slot,id:teams[team][slot],x:0,y:0,vx:0,vy:0,
      angle:team*Math.PI,phase:slot*.9,cool:0,hold:0,decision:0,fatigue:0,
      // v6 smoothing fields: angular velocity, smoothed input strength, smoothed gait pace, idle-breath clock, previous-step pose (for render interpolation)
      angVel:0,intS:0,paceS:0,breath:slot*.7+team*1.3,contact:0,headAnim:0,px:0,py:0,pa:team*Math.PI,pph:slot*.9});
  }
  // v6: reused render-side copies (interpolated between the last two fixed simulation steps) — no per-frame allocation.
  const viewP=players.map(()=>({team:0,slot:0,id:0,x:0,y:0,vx:0,vy:0,angle:0,phase:0,pace:0,paceS:0,contact:0,breath:0,jumpZ:0,cheer:0,cheerPace:0,headAnim:0}));
  const viewBall={x:0,y:0,z:0,vx:0,vy:0,vz:0,spin:0};
  let aim=null,keeperChoice=1,keeperHigh=false,keeperDir={x:1,y:0};
  let viewNow={cx:600,cy:center,scale:1,distance:1550,width:1200,height:780,ratio:1};
  const keeperHasRock=()=>possession===players[0];
  function burst(x,y,z,color,count,power,life=.5,size=2.6){
    for(let i=0;i<count;i++){
      const a=Math.random()*Math.PI*2,s=power*(.35+Math.random()*.65);
      const lf=life*(.6+Math.random()*.6);
      sparks.push({x,y,z:z+2,vx:Math.cos(a)*s,vy:Math.sin(a)*s*.8,vz:60+Math.random()*power*.9,
        life:lf,max:lf,color,size:size*(.6+Math.random()*.8),spin:Math.random()*6});
    }
  }
  function stepSparks(dt){
    for(let i=sparks.length-1;i>=0;i--){
      const s=sparks[i];s.life-=dt;
      if(s.life<=0){sparks.splice(i,1);continue;}
      s.x+=s.vx*dt;s.y+=s.vy*dt;s.z+=s.vz*dt;s.vz-=420*dt;
      if(s.z<0){s.z=0;s.vz=Math.abs(s.vz)>40?-s.vz*.35:0;s.vx*=.6;s.vy*=.6;}
      s.vx*=Math.max(0,1-1.6*dt);s.vy*=Math.max(0,1-1.6*dt);s.spin+=dt*9;
    }
  }
  function keeperTarget(){
    return aimedTeammate(players[0],keeperDir,keeperHigh)||teammate(players[0],keeperDir)||players[1];
  }
  // v5 — angle-first aim assistant: the teammate standing where you point is the one who gets the pass.
  // (v4's teammate() blended distance so a midfielder closer to the passer could steal a pass aimed at the far giraffe.)
  function aimedTeammate(p,dir,high,hint){
    const len=Math.hypot(dir.x,dir.y); if(len<0.001) return null;
    const ax=dir.x/len, ay=dir.y/len;
    let best=null, bestScore=-Infinity;
    for(const q of players){
      if(q.team!==p.team || q===p || q.slot===0) continue;
      const dx=q.x-p.x, dy=q.y-p.y, d=Math.hypot(dx,dy)||1;
      const cos=(dx*ax+dy*ay)/d;
      if(cos<0.35) continue;
      let score=cos - 0.05*Math.abs(d-(hint||200))/300;
      if(high) score+=0.02*(HEIGHTS[q.id]/112);
      if(score>bestScore){bestScore=score;best=q;}
    }
    return best && bestScore>=0.30 ? best : null;
  }
  // v5 — a dragged lob locks onto the teammate in the drag direction unless the drag clearly aims past them into space.
  function lobMate(p,ax,ay,radius){
    let best=null, bestScore=-Infinity;
    for(const q of players){
      if(q.team!==p.team || q===p || q.slot===0) continue;
      const dx=q.x-p.x, dy=q.y-p.y, d=Math.hypot(dx,dy)||1;
      const cos=(dx*ax+dy*ay)/d;
      if(cos<0.35) continue;
      const over=Math.max(0,radius-d)/Math.max(120,d);
      let score=cos - 0.32*Math.max(0,over-0.5) + 0.03*(HEIGHTS[q.id]/112);
      if(score>bestScore){bestScore=score;best=q;}
    }
    return best && bestScore>=0.60 ? best : null;
  }
  function direct(kind,x,y){
    if(paused||disposed||finished||waiting||stoppage>0||goalShow||!possession)return false;
    const high=kind==='cross',length=Math.hypot(x,y);
    if(keeperHasRock()){
      // Keeper keeps play live: the stick (or a drag on the pass button) only chooses the direction.
      if(length>=9){keeperDir={x:x/length,y:y/length};}
      else{const m=Math.hypot(stick.x,stick.y);if(m>.25)keeperDir={x:stick.x/m,y:stick.y/m};}
      keeperHigh=high;keeperChoice=keeperTarget().slot;hud(true);
      return true;
    }
    if(possession.team)return false;
    const p=possession;
    // Direction of the aim: drag vector, else the left stick, else forward.
    let dir;
    if(length>=9) dir={x:x/length,y:y/length};
    else if(Math.hypot(stick.x,stick.y)>.2){const m=Math.hypot(stick.x,stick.y);dir={x:stick.x/m,y:stick.y/m};}
    else if(high){const tx=Math.max(40,985-p.x),ty=center-p.y,tl=Math.hypot(tx,ty)||1;dir={x:tx/tl,y:ty/tl};}
    else dir={x:1,y:0};
    if(!high){
      const q=aimedTeammate(p,dir,false);
      if(q) aim=targeted(p,q,false);
      else{
        // nobody in the aim cone: a crisp ground pass into that space (labelled "スペースへ").
        const step=length>=9?clamp(length,90,330):Math.max(150,traits[p.id][3]*6);
        aim=plan(p,clamp(p.x+dir.x*step,118,1082),clamp(p.y+dir.y*step,115,650),false,null);
      }
    }else{
      const radius=clamp(length*3.6,67,430);
      const q=length>=9?lobMate(p,dir.x,dir.y,radius):aimedTeammate(p,dir,true);
      if(q) aim=targeted(p,q,true);
      else{
        const step=length>=9?radius:Math.max(150,traits[p.id][3]*5);
        const point={x:clamp(p.x+dir.x*step,118,1082),y:clamp(p.y+dir.y*step,115,650)};
        // A teammate standing right on that spot still gets the lob.
        let near=null,nd=1e9;
        for(const t of players){ if(t.team!==p.team||t===p||t.slot===0) continue; const dd=dist(t,point); if(dd<nd){nd=dd;near=t;} }
        aim=(near&&nd<58)?targeted(p,near,true):plan(p,point.x,point.y,true,null);
      }
    }
    return true;
  }
  function plan(p,x,y,high,receiver){
    const length=Math.hypot(x-p.x,y-p.y)||1;
    const dx=(x-p.x)/length,dy=(y-p.y)/length;
    const distance=Math.max(5,length-21);
    const duration=high?clamp(.75+distance/670,.82,1.85):clamp(distance/490,.18,1.8);
    const lift=high?155*(duration-1/60)-3/duration:0;
    // Integrate the same horizontal damping and altitude as freeRock.
    let speed=1,z=3,vz=lift,travel=0;
    for(let i=0;i<Math.round(duration*60);i++){
      travel+=speed/60;z+=vz/60;vz-=310/60;
      if(z<0){z=0;vz=Math.abs(vz)>42?-vz*.28:0}
      speed*=1-(z>.5?.14:1.04)/60;
    }
    return {p,x,y,dx,dy,high,lift,power:distance/travel,duration,receiver};
  }
  function targeted(p,q,high){
    // v5: a lob leads the receiver by a slice of its flight time so a running teammate doesn't run away from its own cross.
    let lead=.13;
    if(high){const d=dist(p,q)||1; lead=Math.min(.5,clamp(.75+d/670,.82,1.85)*.38);}
    return plan(p,clamp(q.x+q.vx*lead,115,1085),clamp(q.y+q.vy*lead,118,647),high,q);
  }
  // v5: where the free rock will first touch the ground again (same damping/gravity as freeRock).
  function landingSpot(){
    let x=ball.x,y=ball.y,z=ball.z,vx=ball.vx,vy=ball.vy,vz=ball.vz,t=0;
    for(let i=0;i<160;i++){
      const dt=1/60; x+=vx*dt;y+=vy*dt;z+=vz*dt;vz-=310*dt;t+=dt;
      if(z<=0) return {x,y,t};
      if(x<left-10||x>right+10||y<top-10||y>bottom+10) return {x,y,t};
      const drag=Math.max(0,1-(z>.5?.14:1.04)*dt);vx*=drag;vy*=drag;
    }
    return {x,y,t};
  }
  function launch(a){
    if(!a||a.p!==possession)return;
    aim=null;
    kick(a.p,a.dx,a.dy,a.power,a.lift,a.receiver);
    // v5: a lob stays locked on its receiver for the whole flight so control (and the header) stays with the intended target.
    if(a.receiver&&!a.receiver.team&&a.receiver.slot!==0) passLock=Math.max(passLock,a.duration+.65);
    message((a.high?'浮き球　':'パス　')+(a.receiver?names[a.receiver.id]+' へ':'スペースへ'),1);
    hud(true);
  }
  function launchKeeper(){
    if(!keeperHasRock())return;
    const p=players[0],q=players[keeperChoice]||keeperTarget();
    const a=targeted(p,q,keeperHigh);
    aim=null;
    kick(p,a.dx,a.dy,a.power,a.lift,q);
    message((keeperHigh?'浮き球　':'パス　')+names[q.id]+' へ',1);
    keeperHigh=false;
    hud(true);
  }
  function direct(kind,x,y){
    if(paused||disposed||finished||waiting||stoppage>0||goalShow||!possession)return false;
    const high=kind==='cross',length=Math.hypot(x,y);
    if(keeperHasRock()){
      // Keeper keeps play live: the stick (or a drag on the pass button) only chooses the direction.
      if(length>=9){keeperDir={x:x/length,y:y/length};}
      else{const m=Math.hypot(stick.x,stick.y);if(m>.25)keeperDir={x:stick.x/m,y:stick.y/m};}
      keeperHigh=high;keeperChoice=keeperTarget().slot;hud(true);
      return true;
    }
    if(possession.team)return false;
    const p=possession;
    // Direction of the aim: drag vector, else the left stick, else forward.
    let dir;
    if(length>=9) dir={x:x/length,y:y/length};
    else if(Math.hypot(stick.x,stick.y)>.2){const m=Math.hypot(stick.x,stick.y);dir={x:stick.x/m,y:stick.y/m};}
    else if(high){const tx=Math.max(40,985-p.x),ty=center-p.y,tl=Math.hypot(tx,ty)||1;dir={x:tx/tl,y:ty/tl};}
    else dir={x:1,y:0};
    if(!high){
      const q=aimedTeammate(p,dir,false);
      if(q) aim=targeted(p,q,false);
      else{
        // nobody in the aim cone: a crisp ground pass into that space (labelled "スペースへ").
        const step=length>=9?clamp(length,90,330):Math.max(150,traits[p.id][3]*6);
        aim=plan(p,clamp(p.x+dir.x*step,118,1082),clamp(p.y+dir.y*step,115,650),false,null);
      }
    }else{
      const radius=clamp(length*3.6,67,430);
      const q=length>=9?lobMate(p,dir.x,dir.y,radius):aimedTeammate(p,dir,true);
      if(q) aim=targeted(p,q,true);
      else{
        const step=length>=9?radius:Math.max(150,traits[p.id][3]*5);
        const point={x:clamp(p.x+dir.x*step,118,1082),y:clamp(p.y+dir.y*step,115,650)};
        // A teammate standing right on that spot still gets the lob.
        let near=null,nd=1e9;
        for(const t of players){ if(t.team!==p.team||t===p||t.slot===0) continue; const dd=dist(t,point); if(dd<nd){nd=dd;near=t;} }
        aim=(near&&nd<58)?targeted(p,near,true):plan(p,point.x,point.y,true,null);
      }
    }
    return true;
  }
  function hud(force=false){
    if(!force && hudTime===Math.ceil(remaining)) return;
    hudTime=Math.ceil(remaining);
    onHud?.({time:hudTime,score:scores.slice(),active,notice,keeper:keeperHasRock(),keeperChoice,keeperHigh,attack:possession?.team===0,possTeam:possession?possession.team:-1, heading:headHint||headBuf>0, goal:goalShow?goalShow.phase:null, waiting, roster:teams.map(t=>t.slice()),pendingSub:pending?.slice()||null});
  }
  function message(value, seconds=1.6){
    notice=value; noticeUntil=elapsed+seconds; hud(true);
  }
  function swap(team,slot,bench){
    [teams[team][slot],teams[team][bench]]=[teams[team][bench],teams[team][slot]];
    const p=players[team*6+slot]; p.id=teams[team][slot]; p.fatigue=0;
  }
  function changes(){
    let changed=false;
    if(pending){swap(0,...pending); pending=null;changed=true;}
    if(elapsed>=cpuSubAt){
      const field=players.slice(7);
      field.sort((a,b)=>b.fatigue-a.fatigue);
      swap(1,field[0].slot,6+Math.min(2,Math.floor(elapsed/60)));
      cpuSubAt=elapsed+49;
    }
    return changed;
  }
  function give(p){
    aim=null; possession=p; p.hold=0; p.nextTouch=p.phase; p.decision=.33; lastTouch=p.team; passTarget=null; passLock=0;
    ball.vx=ball.vy=ball.vz=ball.z=0;
    if(!p.team){active=p.slot;charge=-1;}
    if(keeperHasRock()){
      keeperDir={x:direction(p.team),y:0};
      keeperChoice=keeperTarget().slot;
      keeperHigh=false;p.vx=p.vy=0;notice="";
    }
    hud(true);
  }
  // v6: remember the pose at the start of each fixed step so the renderer can interpolate between steps.
  function snapPrev(){
    for(const p of players){p.px=p.x;p.py=p.y;p.pa=p.angle;p.pph=p.phase;}
    ball.px=ball.x;ball.py=ball.y;ball.pz=ball.z;ball.pspin=ball.spin;
  }
  function reset(team, label){
    const changed=changes();
    players.forEach(p=>{
      const [hx,hy]=homes[p.slot];
      p.x=p.team===0?left+1000*hx:right-1000*hx; p.y=top+565*hy;
      p.vx=p.vy=p.cool=0; p.angle=p.team*Math.PI;
      p.angVel=0; p.intS=0; p.paceS=0; p.contact=0; p.headAnim=0; p.jumpZ=0; p.cheer=0; p.cheerPace=0;
    });
    const starter=players[team*6+3];
    starter.x=600-direction(team)*15; starter.y=center;
    players[(1-team)*6+3].x=600+direction(team)*92;
    ball.x=600;ball.y=center;ball.z=0;ball.spin=0;ball.spinV=0;trail.length=0;give(starter);
    exclusive=.75;claimTeam=team;stoppage=.86; charge=-1;
    message(label+(changed?" ・ 選手交代":""),1.7);
    snapPrev();
  }
  function kick(p,dx,dy,power,lift,target=null){
    const length=Math.hypot(dx,dy)||1;dx/=length;dy/=length;
    lastKicker=p;
    p.contact=.17;
    stadium.effect(target?'pass':'shot');
    burst(p.x+dx*22,p.y+dy*22,3,'#ffffff',target?5:9,target?70:130,target?.4:.55,target?2.2:3);
    if(!target)burst(p.x+dx*22,p.y+dy*22,3,'#ffe066',6,90,.6,2.6);
    possession=null; passTarget=target;passLock=target&&!target.team?(lift>100?1.35:.75):0;aim=null;charge=-1;
    ball.x=p.x+dx*21;ball.y=p.y+dy*21; ball.z=3;
    ball.vx=dx*power;ball.vy=dy*power;ball.vz=lift;
    p.cool=.40;lastTouch=p.team;exclusive=.10;claimTeam=p.team;
    if(target && !target.team && target.slot!==0)active=target.slot;
    hud(true);
  }
  function teammate(p,aim){
    let best=null,high=-Infinity;
    for(const q of players){
      if(q.team!==p.team || q===p) continue;
      const length=Math.max(1,dist(p,q)),dx=(q.x-p.x)/length,dy=(q.y-p.y)/length;
      let space=150;
      for(const o of players) if(o.team!==q.team) space=Math.min(space,dist(o,q));
      const value=dx*aim.x+dy*aim.y+space/420-Math.abs(length-175)/650-(q.slot===0?.48:0);
      if(value>high){high=value;best=q;}
    }
    return best;
  }
  function pass(p,aim){
    const l=Math.hypot(aim.x,aim.y)||1;
    const q=aimedTeammate(p,{x:aim.x/l,y:aim.y/l},false)||teammate(p,aim); if(!q)return;
    const dx=q.x+q.vx*.24-p.x,dy=q.y+q.vy*.24-p.y;
    kick(p,dx,dy,clamp(Math.hypot(dx,dy)*1.6+100,245,535)*traits[p.id][4],35,q);
  }
  function shoot(p,force,vertical){
    const goal=p.team===0?right:left;
    const offset=clamp(vertical,-1,1)*49;
    kick(p,goal-p.x,center+offset-p.y,(380+force*320)*traits[p.id][4],45+force*80);
  }
  // ===== v5: ヘディングシュート (aerial header) =====
  // The aerial window is the animal's real measured head height: キリン 112px > シカ 79 > サイ 70 > カンガルー/ゾウ 66 > ... > カメ 19.
  function headReach(p){ return traits[p.id][3]+6+HEIGHTS[p.id]*0.10; }
  function inHeadZone(p){
    if(possession||goalShow) return false;
    return ball.z>5 && ball.z<=HEIGHTS[p.id]*1.02 && dist(p,ball)<=headReach(p);
  }
  function aerialIncoming(p,horizon){
    if(possession) return false;
    let x=ball.x,y=ball.y,z=ball.z,vx=ball.vx,vy=ball.vy,vz=ball.vz;
    const lim=HEIGHTS[p.id]*1.02, reach=headReach(p), steps=Math.round(horizon*60);
    for(let i=0;i<steps;i++){
      const dt=1/60;
      x+=vx*dt;y+=vy*dt;z+=vz*dt;vz-=310*dt;
      if(z<=0){z=0;vz=Math.abs(vz)>42?-vz*.28:0;}
      const drag=Math.max(0,1-(z>.5?.14:1.04)*dt);vx*=drag;vy*=drag;
      if(z>5 && z<=lim && Math.hypot(x-p.x,y-p.y)<=reach) return true;
      if(x<left-15||x>right+15||y<top-15||y>bottom+15) return false;
    }
    return false;
  }
  function doHeader(p){
    const goal=p.team===0?right:left, gd=Math.abs(goal-p.x);
    let dirx=goal-p.x, diry=(center-p.y)*0.35;
    if(p.team===0 && Math.abs(stick.y)>.15) diry=stick.y*Math.max(60,gd*0.5);
    else if(p.team===1){const gk=players[0];diry=(gk.y>=center?-1:1)*Math.max(30,gd*0.22);}
    const len=Math.hypot(dirx,diry)||1, dx=dirx/len, dy=diry/len;
    const power=(520+clamp((ball.z)/ (HEIGHTS[p.id]||60),0,1)*90)*traits[p.id][4];
    const vz=clamp((gd-300)*0.22,-130,40);
    const hz=clamp(ball.z,10,HEIGHTS[p.id]*0.72);
    headBuf=0; aim=null; charge=-1; passTarget=null; possession=null;
    p.headAnim=.5; p.contact=.24; p.cool=.55;
    lastHeader={t:+elapsed.toFixed(2),slot:p.slot,id:p.id,team:p.team,v:Math.round(power),vz:Math.round(vz),z:+hz.toFixed(1)};
    stadium.effect('shot');
    burst(p.x+dx*20,p.y+dy*20,hz+4,'#ffe066',16,190,.55,3.4);
    burst(p.x+dx*20,p.y+dy*20,hz+4,'#ffffff',10,150,.45,2.6);
    burst(p.x+dx*20,p.y+dy*20,hz+2,'#ffb12b',8,160,.6,3.0);
    ball.x=p.x+dx*20; ball.y=p.y+dy*20; ball.z=hz;
    ball.vx=dx*power; ball.vy=dy*power; ball.vz=vz;
    lastTouch=p.team; lastKicker=p; exclusive=.22; claimTeam=p.team; trail.length=0;
    message('ヘディング！ '+names[p.id],1.4);
    hud(true);
  }
  function shoot(p,force,vertical){
    const goal=p.team===0?right:left;
    const offset=clamp(vertical,-1,1)*49;
    kick(p,goal-p.x,center+offset-p.y,(380+force*320)*traits[p.id][4],45+force*80);
  }
  function restartOut(side,endLine){
    const team=endLine?(side===0?0:1):1-lastTouch;
    const corner=endLine && team===lastTouch;
    const taking=corner?1-team:team;
    const changed=changes();
    ball.x=endLine?(side===0?left+14:right-14):clamp(ball.x,left+35,right-35);
    ball.y=endLine?(corner?(ball.y<center?top+8:bottom-8):center):(ball.y<top?top+8:bottom-8);
    const eligible=players.filter(p=>p.team===taking && (endLine&&!corner?p.slot===0:p.slot!==0));
    eligible.sort((a,b)=>dist(a,ball)-dist(b,ball));
    const taker=eligible[0];taker.x=ball.x;taker.y=ball.y;taker.vx=taker.vy=0;
    taker.angle=Math.atan2(center-ball.y,600-ball.x);give(taker);charge=-1;
    exclusive=.85;claimTeam=taking;stoppage=.48;trail.length=0;
    message((endLine?(corner?"コーナー":"ゴールクリアランス"):"キックイン")+(changed?" ・ 選手交代":""),1.2);
  }
  // v6: shortest-angle turn with rate + acceleration limits and smoothed angular velocity — replaces the v5 bang-bang angle snap.
  function turnToward(p,want,maxRate,accel,dt){
    const delta=Math.atan2(Math.sin(want-p.angle),Math.cos(want-p.angle));
    const targetRate=clamp(delta*9,-maxRate,maxRate);
    p.angVel=clamp((p.angVel||0)+clamp(targetRate-(p.angVel||0),-accel*dt,accel*dt),-maxRate,maxRate);
    let step=p.angVel*dt;
    if(Math.abs(step)>Math.abs(delta)&&step*delta>0){step=delta*.88;p.angVel*=.35;}
    p.angle+=step;
    return delta;
  }
  function moveToward(p,dx,dy,strength,dt){
    const [speed,accel,turn]=traits[p.id];
    const intensity=clamp(strength,0,1);
    // v6: ease the requested strength (digital stick flicks, AI target changes) so speed ramps in and out instead of snapping.
    p.intS=clamp((p.intS||0)+(intensity-(p.intS||0))*(1-Math.exp(-dt*16)),0,1);
    const want=p.intS;
    let speedGoal=speed*want*(1-p.fatigue*.22);
    const hop=p.id===16 || p.id===17;
    const airborne=hop && !footCycle(p.id,p.phase,want,false,false).planted;
    if(want>.03 && (Math.abs(dx)+Math.abs(dy))>1e-4){
      const delta=turnToward(p,Math.atan2(dy,dx),turn*(airborne?.18:1),turn*11*(airborne?.18:1),dt);
      speedGoal*=.38+.62*Math.max(0,Math.cos(delta));
    }else{
      p.angVel=(p.angVel||0)*Math.max(0,1-dt*10);
    }
    const targetX=Math.cos(p.angle)*speedGoal,targetY=Math.sin(p.angle)*speedGoal;
    const ax=targetX-p.vx,ay=targetY-p.vy,n=Math.hypot(ax,ay);
    if(n>1e-4){
      const t=Math.min(1,(speedGoal>8?accel:accel*1.45)*dt/n);
      p.vx+=ax*t;p.vy+=ay*t;
    }
    p.x=clamp(p.x+p.vx*dt,left+5,right-5);p.y=clamp(p.y+p.vy*dt,top+4,bottom-4);
    const pace=Math.min(1,Math.hypot(p.vx,p.vy)/speed);
    const cycle=gait(p.id,pace);
    p.phase+=Math.PI*2*Math.hypot(p.vx,p.vy)*dt/(cycle.stride*traits[p.id][5]*GALOPEBBLE_ANIMAL_SCALE/103);
    p.contact=Math.max(0,(p.contact||0)-dt);
    p.fatigue=clamp(p.fatigue+(pace>.76?dt*(p.id===0?.021:p.id===4?.006:.012):-dt*.016),0,1);
  }
  function steer(p,x,y,dt,pace=1){
    const dx=x-p.x,dy=y-p.y;
    moveToward(p,dx,dy,Math.min(pace,Math.hypot(dx,dy)/32),dt);
  }
  function cpu(p,press,dt){
    const sign=direction(p.team), goal=p.team===0?right:left, own=p.team===0?left:right;
    if(p===possession){
      let nearest=1e9;
      for(let i=0;i<players.length;i++){const q=players[i]; if(q.team!==p.team){const d=dist(p,q); if(d<nearest)nearest=d;}}
      if(p.decision<=0){
        if(Math.abs(goal-p.x)<238 && Math.abs(center-p.y)<162){
          const keeper=players[(1-p.team)*6];
          const aim=(keeper.y>=center?-1:1)*(.22+Math.random()*.76);
          shoot(p,.28+Math.random()*.31,aim);
          return;
        }
        if(p.slot===0 || (nearest<49 && p.hold>.45) || p.hold>2.9){
          pass(p,{x:sign,y:(center-p.y)/490});return;
        }
        p.decision=.19;
      }
      steer(p,goal-sign*12,center+(p.y-center)*.32,dt,.88);return;
    }
    if(p.slot===0){
      const near=Math.abs(ball.x-own)<110 && Math.abs(ball.y-center)<102;
      if(!possession && ball.vx*sign < -80 && Math.abs(ball.x-own)<350){
        const intercept=clamp((p.x-ball.x)/ball.vx,0,.55);
        const targetY=clamp(ball.y+ball.vy*intercept,center-56,center+56);
        // Goalkeepers shuffle across the line without turning their backs to play (v6: eased, speed-capped shuffle).
        p.intS=1;
        let dy=(targetY-p.y)*(1-Math.exp(-dt*8)); dy=clamp(dy,-175*dt,175*dt);
        let dx=(own+sign*20-p.x)*(1-Math.exp(-dt*6)); dx=clamp(dx,-140*dt,140*dt);
        p.x+=dx;p.y+=dy;p.vx=dx/dt;p.vy=dy/dt;
        const da=Math.atan2(Math.sin(p.team*Math.PI-p.angle),Math.cos(p.team*Math.PI-p.angle));
        p.angle+=clamp(da,-6*dt,6*dt);
        p.phase+=Math.abs(dy)*.24;
        p.contact=Math.max(0,(p.contact||0)-dt);
      }else if(near && (!possession || possession.team!==p.team)) steer(p,ball.x,ball.y,dt);
      else steer(p,own+sign*(18+Math.min(36,Math.abs(ball.x-own)*.06)),clamp(ball.y,center-46,center+46),dt);
      return;
    }
    if(p===press || p===passTarget){
      // v5: a receiver waiting under a lob runs to where the rock will LAND, not to where it currently is
      // (tracking the moving ball made tall targets like the giraffe drift under the flight path and miss it).
      if(p===passTarget && !possession && ball.z>4){const L=landingSpot();steer(p,L.x,L.y,dt);}
      else steer(p,ball.x+ball.vx*.09,ball.y+ball.vy*.09,dt);
      return;
    }
    const [hx,hy]=homes[p.slot];
    const depth=(ball.x-600)*sign;
    const attack=possession?.team===p.team;
    const x=own+sign*clamp(hx*1000+depth*.52+(attack?146:-66),70,930);
    const y=clamp(top+hy*565+(ball.y-center)*(p.slot===3?.50:.22),top+26,bottom-26);
    steer(p,x,y,dt,.87);
  }
  function freeRock(dt){
    ball.x+=ball.vx*dt; ball.y+=ball.vy*dt;
    ball.z+=ball.vz*dt; ball.vz-=310*dt;
    if(ball.z<=0){ball.z=0;ball.vz=Math.abs(ball.vz)>42?-ball.vz*.28:0;}
    const speed=Math.hypot(ball.vx,ball.vy);
    const drag=Math.max(0,1-(ball.z>.5?.14:1.04)*dt);
    ball.vx*=drag;ball.vy*=drag;
    // v6: roll rate eases toward the current speed so the rock's surface spin never snaps on bounces/passes.
    const spinGoal=speed*.065;
    ball.spinV=(ball.spinV||0)+(spinGoal-(ball.spinV||0))*(1-Math.exp(-dt*10));
    ball.spin+=ball.spinV*dt;
  }
  function dribble(p,dt){
    const speed=Math.hypot(p.vx,p.vy);
    const pace=clamp(p.paceS||speed/traits[p.id][0],0,1);
    const {stride,hop,gallop}=gait(p.id,pace);
    const radius=traits[p.id][5]*.51;
    const dx=Math.cos(p.angle),dy=Math.sin(p.angle);
    const ahead=(ball.x-p.x)*dx+(ball.y-p.y)*dy;
    const gap=dist(ball,p);
    const receive=p.hold<=dt*1.01;
    const step=hop||gallop>.6?Math.PI*2:Math.PI;
    const foot=footCycle(p.id,p.phase,pace,!hop,false);
    if(receive||speed<9){
      const reach=radius*.88;
      // v6: frame-rate independent exponential follow (same feel as .42/.19 per 60Hz tick), rock stays on the grass while carried.
      const settle=1-Math.exp(-dt*(receive?33:13));
      ball.x+=(p.x+dx*reach-ball.x)*settle;
      ball.y+=(p.y+dy*reach-ball.y)*settle;
      ball.z=0;ball.vx=ball.vy=0;ball.spinV=speed*.02;
      p.nextTouch=p.phase;
      return;
    }
    if(gap>radius+32&&p.hold>.2){
      possession=null;p.cool=.14;aim=null;hud(true);return;
    }
    const contact=hop?foot.planted:foot.planted||footCycle(p.id,p.phase,pace,true,true).planted;
    if((p.phase>=p.nextTouch&&contact)||ahead<radius*.5){
      const travel=step*stride*traits[p.id][5]*GALOPEBBLE_ANIMAL_SCALE/(103*2*Math.PI);
      const interval=clamp(travel/speed,.10,.42);
      const lead=radius+travel*(p.id===0?.30:p.id===5?.07:.15);
      const gain=1.04/(1-Math.exp(-1.04*interval));
      ball.vx=(p.x+dx*(lead+speed*interval)-ball.x)*gain;
      ball.vy=(p.y+dy*(lead+speed*interval)-ball.y)*gain;
      if(p.contact<=0&&p.team===0)stadium.effect('touch');
      p.contact=.115;
      p.nextTouch=p.phase+step*.88;
    }
    freeRock(dt);
  }
  function keeperHold(p,dt){
    const w=Math.hypot(stick.x,stick.y);
    if(w>.25)keeperDir={x:stick.x/w,y:stick.y/w};
    const [speed,accel,turn]=traits[p.id];
    const want=Math.atan2(keeperDir.y,keeperDir.x);
    turnToward(p,want,turn*1.9,turn*8,dt);
    // Step back toward the goal line but never let the rock roll out of play (v6: eased exponential return).
    const safe=Math.max(p.x,left+58);
    p.x+=(safe-p.x)*(1-Math.exp(-dt*6));
    p.vx=p.vy=0;p.intS=0;p.paceS=0;
    p.contact=Math.max(0,(p.contact||0)-dt);
    p.phase+=dt*(2+w*13);
    const q=keeperTarget();
    if(q.slot!==keeperChoice){keeperChoice=q.slot;hud(true);}
  }
  // ===== v5: ゴール余韻 (goal celebration) =====
  // On a goal the match freezes for a 2.55s celebration (confetti, scorer banner, cheering jump/spin, gentle zoom)
  // followed by a 0.85s キックオフ ready beat. The clock stays paused the whole time (elapsed does not advance).
  function startCelebration(team){
    let sc=null;
    if(lastKicker && lastKicker.team===team) sc=lastKicker;
    else sc=players.filter(p=>p.team===team&&p.slot!==0).sort((a,b)=>dist(a,ball)-dist(b,ball))[0]||players[team*6+3];
    goalShow={phase:'celebrate',t:0,hold:2.55,ready:.85,team,slot:sc.slot,id:sc.id,refill:0};
    aim=null; charge=-1; headBuf=0; passLock=0; manualHold=0; lastHeader=null; headHint=false;
    players.forEach(p=>{p.vx=0;p.vy=0;p.cheer=0;p.jumpZ=0;p.cheerPace=0;p.angVel=0;p.intS=0;p.paceS=0;});
    confettiRain(team,80);
    message('⚽ '+names[sc.id]+' ゴール！　'+scores[0]+' – '+scores[1],goalShow.hold+1.1);
    hud(true);
  }
  function confettiRain(team,count){
    const gx0=team===0?right:left, inward=team===0?-1:1;
    for(let i=0;i<count;i++){
      const lf=1.15+Math.random()*1.35;
      sparks.push({x:gx0+inward*(40+Math.random()*330),y:center+(Math.random()-.5)*300,z:60+Math.random()*190,
        vx:inward*(Math.random()*90+10),vy:(Math.random()-.5)*240,vz:40+Math.random()*230,life:lf,max:lf,
        color:CONFETTI[(i+(count>100?0:3))%CONFETTI.length],size:4.2+Math.random()*4.6,spin:Math.random()*6});
    }
  }
  function tickGoal(dt){
    const gs=goalShow; gs.t+=dt;
    if(gs.phase==='celebrate'){
      freeRock(dt);
      for(const p of players){
        if(p.team===gs.team){ p.cheer=(p.cheer||0)+dt; p.phase+=dt*(p.slot===gs.slot?17:13); }
      }
      if(gs.t>gs.hold*0.48 && !gs.refill){ gs.refill=1; confettiRain(gs.team,46); }
      if(gs.t>=gs.hold){
        // v6: after the 2.55s celebration the teams line up and play WAITS for the user's キックオフ tap (no automatic restart).
        reset(1-gs.team,"キックオフ");
        stoppage=0;
        players.forEach(p=>{p.cheer=0;p.cheerPace=0;p.jumpZ=0;});
        if(notice==="キックオフ")notice="";
        goalShow=null; waiting=true; snapPrev(); hud(true);
      }
      return;
    }
    if(gs.t>=gs.ready){ goalShow=null; hud(true); }
  }
  function drawGoalShow(width,height,ratio){
    const gs=goalShow, team=gs.team;
    const deep=team===0?'#c06c05':'#0a938d';
    const base=Math.min(width,height*1.45);
    const F=(px,it)=>'900 '+(it?'italic ':'')+Math.round(px)+'px system-ui,-apple-system,"Hiragino Sans","Noto Sans JP",sans-serif';
    ctx.save(); ctx.textAlign='center'; ctx.textBaseline='middle'; ctx.lineJoin='round';
    if(gs.phase==='celebrate'){
      const t=gs.t, pop=1-Math.pow(1-clamp(t/.30,0,1),3), wob=1+Math.sin(t*8)*.025, bob=Math.sin(t*3.3)*base*.010;
      const big=Math.max(8,Math.round(base*.118*pop*wob));
      const cy=Math.max(height*.30,150*ratio+big*.62)+bob;
      const glow=ctx.createRadialGradient(width/2,cy,big*.1,width/2,cy,big*3.1);
      glow.addColorStop(0,team===0?'rgba(255,214,102,.40)':'rgba(90,240,230,.36)'); glow.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=glow; ctx.beginPath(); ctx.ellipse(width/2,cy,big*3.1,big*1.5,0,0,Math.PI*2); ctx.fill();
      ctx.font=F(big,true);
      // sticker lettering: navy outline → white rim → warm gradient fill
      ctx.lineWidth=big*.20; ctx.strokeStyle='#123a52'; ctx.strokeText('ゴール！',width/2,cy);
      ctx.lineWidth=Math.max(1,big*.085); ctx.strokeStyle='#ffffff'; ctx.strokeText('ゴール！',width/2,cy);
      const grd=ctx.createLinearGradient(0,cy-big*.42,0,cy+big*.42); grd.addColorStop(0,'#ffe647'); grd.addColorStop(.55,'#ffb12b'); grd.addColorStop(1,'#ff6a1a');
      ctx.fillStyle=grd; ctx.fillText('ゴール！',width/2,cy);
      // scorer pill: [ball] キリン ゴール！
      const ps=Math.max(6,Math.round(base*.046*clamp(t/.34,0,1)));
      const nameTxt=names[gs.id]+' ゴール！';
      ctx.font=F(ps,false);
      const tw=ctx.measureText(nameTxt).width, br=ps*.55, gap=ps*.3, padX=ps*.85;
      const pw=br*2+gap+tw+padX*2, ph=ps*1.7, py=cy+big*.52+ph*.75;
      const px=width/2-pw/2;
      ctx.fillStyle=deep; ctx.strokeStyle='#ffffff'; ctx.lineWidth=Math.max(2,ps*.14);
      ctx.beginPath(); ctx.roundRect(px,py-ph/2,pw,ph,ph/2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle='#123a52'; ctx.lineWidth=Math.max(1,ps*.06); ctx.beginPath(); ctx.roundRect(px,py-ph/2,pw,ph,ph/2); ctx.stroke();
      ctx.fillStyle='#fffaf0'; ctx.beginPath(); ctx.arc(px+padX+br,py,br,0,Math.PI*2); ctx.fill();
      ctx.strokeStyle='#123a52'; ctx.lineWidth=Math.max(1.2,ps*.09); ctx.stroke();
      ctx.fillStyle='#33415c'; for(const o of [[0,0],[-.45,.1],[.42,-.36],[.1,.6]]){ctx.beginPath();ctx.arc(px+padX+br+o[0]*br,py+o[1]*br,br*.26,0,Math.PI*2);ctx.fill();}
      ctx.textAlign='left'; ctx.fillStyle='#ffffff';
      ctx.strokeStyle='#123a52'; ctx.lineWidth=Math.max(1.5,ps*.1); ctx.strokeText(nameTxt,px+padX+br*2+gap,py+ps*.03);
      ctx.fillText(nameTxt,px+padX+br*2+gap,py+ps*.03);
      ctx.textAlign='center';
      // score pill
      const ss=Math.max(5,Math.round(base*.034));
      const scoreTxt=(team===0?'アンバー':'ジェイド')+'　'+scores[0]+' – '+scores[1]+'　'+(team===0?'ジェイド':'アンバー');
      ctx.font=F(ss,false);
      const sw=ctx.measureText(scoreTxt).width+ss*1.3, sy=py+ph*.5+ss*1.45;
      ctx.fillStyle='rgba(18,58,82,.9)'; ctx.beginPath(); ctx.roundRect(width/2-sw/2,sy-ss*.78,sw,ss*1.56,ss*.78); ctx.fill();
      ctx.fillStyle='#ffe066'; ctx.fillText(scoreTxt,width/2,sy+ss*.02);
    }else{
      const k=1-clamp(gs.t/gs.ready,0,1);
      const fs=Math.max(6,Math.round(base*.075*(1+(1-k)*.25)));
      ctx.globalAlpha=clamp(k*1.8,0,1);
      ctx.font=F(fs,true);
      const y=Math.max(height*.29,150*ratio+fs*.5);
      ctx.lineWidth=fs*.16; ctx.strokeStyle='#123a52'; ctx.strokeText('キックオフ！',width/2,y);
      ctx.fillStyle='#ffffff'; ctx.fillText('キックオフ！',width/2,y);
      ctx.globalAlpha=1;
    }
    ctx.restore();
  }
  function idleTick(dt){
    // v6: while waiting for キックオフ the clock stays frozen; the aligned players simply breathe on their spots.
    for(const p of players){
      p.breath+=dt;
      p.contact=Math.max(0,(p.contact||0)-dt);
      if(p.headAnim) p.headAnim=Math.max(0,p.headAnim-dt);
      p.intS=(p.intS||0)*Math.max(0,1-dt*10);
      p.angVel=(p.angVel||0)*Math.max(0,1-dt*10);
      p.paceS=(p.paceS||0)*Math.max(0,1-dt*10);
    }
  }
  function tick(dt){
    snapPrev();
    stepSparks(dt);
    if(waiting){idleTick(dt);return;}
    if(goalShow){tickGoal(dt);return;}
    if(stoppage>0){stoppage-=dt;return;}
    elapsed+=dt;remaining=Math.max(0,180-elapsed);
    if(!remaining){finished=true;hud(true);onEnd?.(scores.slice());return;}
    if(notice && elapsed>noticeUntil){notice="";hud(true);}
    exclusive=Math.max(0,exclusive-dt);
    const keeperShield=keeperHasRock();
    const press=[null,null];
    if(!keeperShield)for(let team=0;team<2;team++){
      if(possession?.team===team) continue;
      let best=null,bd=1e18;
      for(let i=0;i<players.length;i++){const p=players[i]; if(p.team!==team||p.slot===0||(team===0&&p.slot===active))continue; const d=dist(p,ball); if(d<bd){bd=d;best=p;}}
      press[team]=best;
    }
    for(const p of players){
      p.cool=Math.max(0,p.cool-dt);p.decision-=dt;
      if(p.headAnim) p.headAnim=Math.max(0,p.headAnim-dt);
      if(p===possession)p.hold+=dt;
      if(p===passTarget && p.team===0 && Math.hypot(stick.x,stick.y)<.16)cpu(p,press[p.team],dt);
      else if(p===players[0] && p===possession)keeperHold(p,dt);
      else if(p.team===0 && p.slot===active && p.slot!==0) moveToward(p,stick.x,stick.y,Math.hypot(stick.x,stick.y),dt);
      else cpu(p,press[p.team],dt);
    }
    // v6: gait blend target (smoothed pace) + idle-breath clock for every player, every step.
    for(let i=0;i<players.length;i++){
      const p=players[i], sp=traits[p.id][0];
      const target=Math.min(1,Math.hypot(p.vx,p.vy)/sp);
      p.paceS=(p.paceS||0)+(target-(p.paceS||0))*(1-Math.exp(-dt*(target>p.paceS?16:9)));
      p.breath+=dt;
    }
    for(let i=0;i<players.length;i++) for(let j=i+1;j<players.length;j++){
      const a=players[i],b=players[j],dx=b.x-a.x,dy=b.y-a.y;
      const gap=Math.hypot(dx,dy)||.01,space=(traits[a.id][5]+traits[b.id][5])*.19;
      if(gap<space){
        // v6: softer positional separation + normal-velocity damping so crowded players settle instead of vibrating.
        const nx=dx/gap,ny=dy/gap,scale=(space-gap)*.42/gap;
        a.x=clamp(a.x-dx*scale,left+5,right-5);b.x=clamp(b.x+dx*scale,left+5,right-5);
        a.y=clamp(a.y-dy*scale,top+4,bottom-4);b.y=clamp(b.y+dy*scale,top+4,bottom-4);
        const rv=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
        if(rv<0){const imp=rv*.5;a.vx+=nx*imp;a.vy+=ny*imp;b.vx-=nx*imp;b.vy-=ny*imp;}
      }
    }
    if(possession)dribble(possession,dt);
    else freeRock(dt);
    if(!possession&&aim){aim=null;hud(true);}
    // v5 — buffered シュート press becomes a header the moment a lob/cross enters the active player's aerial zone.
    headBuf=Math.max(0,headBuf-dt);
    if(!possession && headBuf>0){
      const hp=players[active];
      if(hp && hp.team===0 && inHeadZone(hp)) doHeader(hp);
    }
    if(ball.x<left || ball.x>right){
      if(Math.abs(ball.y-center)<55 && ball.z<55){
        const scorer=ball.x>right?0:1;scores[scorer]++;stadium.effect("goal");
        confettiRain(scorer,140);
        startCelebration(scorer);return;
      }
      restartOut(ball.x<left?0:1,true);return;
    }
    if(ball.y<top || ball.y>bottom){restartOut(0,false);return;}
    // v5: aerial control window derives from the species' measured head height (キリン 112px, シカ 79 … カメ 19).
    candBuf.length=0;
    for(let i=0;i<players.length;i++){
      const p=players[i];
      if(p===possession || p.cool>0 || keeperShield) continue;
      if(!(exclusive<=0 || claimTeam===p.team)) continue;
      if(possession && !(p.team!==possession.team && possession.hold>.42)) continue;
      if(!(ball.z<Math.max((p.id===10||p.id===16)?42:(p.slot===0?38:18),HEIGHTS[p.id]*0.45))) continue;
      candBuf.push(p);
    }
    candBuf.sort((a,b)=>dist(a,ball)-dist(b,ball));
    for(const p of candBuf){
      const reach=traits[p.id][3]*(possession ? .67 : .86)+(p.slot===0?12:0);
      if(dist(p,ball)<reach){
        if(possession)possession.cool=.5;
        give(p);break;
      }
    }
    // v4 — Smart auto-switch: while amber is off the ball, control goes to the amber teammate closest to the rock.
    // GK is only eligible right inside amber's goalmouth; hysteresis (24px) + 0.3s cooldown prevent flicker.
    switchCooldown=Math.max(0,switchCooldown-dt); manualHold=Math.max(0,manualHold-dt); passLock=Math.max(0,passLock-dt);
    if(!keeperShield && charge<0 && manualHold<=0 && switchCooldown<=0 && !aim && passLock<=0 && possession?.team!==0){
      const cur=players[active];
      const goalmouth=ball.x<left+135 && Math.abs(ball.y-center)<120;
      let best=null,bestD=Infinity;
      for(const q of players){
        if(q.team!==0) continue;
        if(q.slot===0 && !goalmouth) continue;
        const d=dist(q,ball);
        if(d<bestD){bestD=d;best=q;}
      }
      if(best && best.slot!==active){
        const curD=dist(cur,ball), curEligible=cur.slot!==0 || goalmouth;
        if(!curEligible || bestD+24<curD){
          active=best.slot; charge=-1; switchCooldown=.3; autoSwitches++; switchLog.push({t:+elapsed.toFixed(2),slot:active,auto:true}); if(switchLog.length>30)switchLog.shift(); hud(true);
        }
      }
    }
    nextTrail-=dt;
    if(nextTrail<=0){nextTrail=.035;trail.push({x:ball.x,y:ball.y,z:ball.z});if(trail.length>7)trail.shift();}
    // v5: tell the HUD when the active player can head a cross right now (or within the next 0.8s, the same window a シュート press buffers) so シュート lights up.
    const hp=players[active];
    // v5: tell the HUD when the active player can head a cross right now (or within the next 0.8s, the same window a シュート press buffers) so シュート lights up.
    const headNow=!keeperShield && possession?.team!==0 && !!hp && (headBuf>0 || inHeadZone(hp) || aerialIncoming(hp,0.8));
    if(headNow!==headHint){headHint=headNow;hud(true);}
    hud();
  }
  function rock(b=ball){
    if(!possession && Math.hypot(b.vx,b.vy)>190 && trail.length){
      ctx.save();ctx.strokeStyle="rgba(255,242,170,.5)";ctx.lineWidth=3.4;ctx.lineCap="round";ctx.lineJoin="round";
      ctx.beginPath();trail.forEach((p,i)=>i?ctx.lineTo(p.x,p.y-p.z*.57):ctx.moveTo(p.x,p.y-p.z*.57));
      ctx.lineTo(b.x,b.y-b.z*.57);ctx.stroke();ctx.restore();
    }
    ctx.fillStyle="rgba(15,64,35,.32)";ctx.beginPath();ctx.ellipse(b.x+2,b.y+3,7,3.2,0,0,Math.PI*2);ctx.fill();
    const y=b.y-b.z*.57;
    ctx.save();ctx.translate(b.x,y);ctx.scale(1.18,1.18);ctx.strokeStyle="#fffce0";ctx.lineWidth=1.3;ctx.beginPath();ctx.arc(0,0,6.8,0,Math.PI*2);ctx.stroke();ctx.rotate(b.spin);
    const grd=ctx.createRadialGradient(-2,-3,.2,0,0,7);
    grd.addColorStop(0,"#ffffff");grd.addColorStop(.45,"#e8e6d8");grd.addColorStop(.8,"#c7c9bf");grd.addColorStop(1,"#8f958f");
    ctx.fillStyle=grd;ctx.beginPath();ctx.ellipse(0,0,6.3,6,-.13,0,Math.PI*2);ctx.fill();
    ctx.fillStyle="#33415c";for(const [px,py] of [[-3,1],[2.4,-2.2],[0,4]]){ctx.beginPath();ctx.ellipse(px,py,1.7,1.5,0,0,Math.PI*2);ctx.fill()}
    ctx.restore();
  }
  function glyph(x,y,s,team,col){
    ctx.beginPath();
    if(team===0){ctx.moveTo(x-s,y-s*1.08);ctx.lineTo(x+s,y-s*1.08);ctx.lineTo(x,y);}
    else{ctx.moveTo(x,y-s*1.78);ctx.lineTo(x+s,y-s*.8);ctx.lineTo(x,y);ctx.lineTo(x-s,y-s*.8);}
    ctx.closePath();ctx.lineJoin='round';
    ctx.strokeStyle='rgba(7,40,28,.92)';ctx.lineWidth=Math.max(3.4,s*.6);ctx.stroke();
    ctx.fillStyle=col;ctx.fill();
    ctx.strokeStyle='#ffffff';ctx.lineWidth=Math.max(1.2,s*.22);ctx.stroke();
  }
  const camera={x:600,y:center,mode:0};
  // v6: camera smoothing state (look-at target spring stage, eased base scale, eased celebration zoom) + cached DOM/layout handles.
  const camSmooth={x:600,y:center}; let camReady=false, scaleNow=0, zoomNow=1;
  const keeperNode=document.getElementById("keeper");
  let cssW=0, cssH=0;
  const modes=['標準','近距離','全体'];
  function render(delta=.016, alpha=1){
    // v4: if the WebGL context was lost or the GL state went bad, keep the match running on the 2D fallback renderer.
    if(scene){ if(scene.lost() || (renderCount%30===29 && !scene.healthy())) scene=null; }
    renderCount++;
    const [w,h]=cssW&&cssH?[cssW,cssH]:measure();
    const ratio=Math.min(2,window.devicePixelRatio||1);
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    if(layer.width!==width||layer.height!==height){layer.width=width;layer.height=height;}
    // v6: interpolate every moving pose between the previous and the current fixed simulation step (alpha = debt/STEP).
    const a01=alpha<0?0:alpha>1?1:alpha;
    lastAlpha=a01;
    for(let i=0;i<players.length;i++){
      const s=players[i], d=viewP[i];
      d.team=s.team; d.slot=s.slot; d.id=s.id;
      d.x=s.px+(s.x-s.px)*a01; d.y=s.py+(s.y-s.py)*a01;
      const da=Math.atan2(Math.sin(s.angle-s.pa),Math.cos(s.angle-s.pa));
      d.angle=s.pa+da*a01;
      d.phase=s.pph+(s.phase-s.pph)*a01;
      d.vx=s.vx; d.vy=s.vy; d.contact=s.contact; d.cheer=s.cheer||0; d.breath=s.breath||0;
      d.paceS=s.paceS||0; d.headAnim=s.headAnim||0;
    }
    viewBall.x=ball.px+(ball.x-ball.px)*a01; viewBall.y=ball.py+(ball.y-ball.py)*a01; viewBall.z=ball.pz+(ball.z-ball.pz)*a01;
    viewBall.vx=ball.vx; viewBall.vy=ball.vy; viewBall.vz=ball.vz;
    viewBall.spin=ball.pspin+(ball.spin-ball.pspin)*a01;
    const rp=viewP, rb=viewBall;
    const keeper=keeperHasRock();
    // v5: the DOM GK banner sits above the canvas — remember its box so target pills never hide behind it (iPhone landscape).
    const keeperEl=keeperNode;
    let kb=null;
    if(keeper&&keeperEl&&!keeperEl.hidden){const r=keeperEl.getBoundingClientRect(); if(r.width>0&&r.height>0) kb={l:r.left*ratio,t:r.top*ratio,r:r.right*ratio,b:r.bottom*ratio};}
    const arrow=keeper?targeted(rp[0],rp[keeperChoice],keeperHigh):aim;
    // v5: cheering jump/spin during the goal celebration, and the little leap of a header.
    const cheerNow=!!(goalShow&&goalShow.phase==='celebrate');
    for(let i=0;i<rp.length;i++){
      const p=rp[i];
      if(cheerNow&&p.team===goalShow.team){
        const hero=p.slot===goalShow.slot, w=p.cheer||0;
        p.jumpZ=hero?Math.abs(Math.sin(w*7.6))*Math.max(0,27-w*4.2):Math.abs(Math.sin(w*6.4+p.slot*1.25))*11;
        p.cheerPace=hero?1:0.85;
      }else{
        p.jumpZ=p.headAnim>0?Math.sin((1-p.headAnim/.5)*Math.PI)*20:0;
        p.cheerPace=0;
      }
      // keep the drawn jump/cheer values readable from state() (visual-only fields, never used by the simulation)
      players[i].jumpZ=p.jumpZ; players[i].cheerPace=p.cheerPace;
    }
    // v4: catching the rock with the keeper no longer forces the full-pitch overview — the current camera mode/zoom stays put.
    const overview=camera.mode===2;
    let scaleT=overview?Math.min(width/(width<height?1120:1340),height/650):Math.min(height/(camera.mode===1?276:365),width/410);
    const focus=rp[active];
    let tx=rb.x+clamp((focus.x-rb.x)*.2,-60,60)+clamp(rb.vx*.1,-42,42);
    let ty=rb.y+clamp((focus.y-rb.y)*.18,-40,40)+clamp(rb.vy*.08,-35,35);
    if(arrow&&!overview&&!keeper){
      scaleT=Math.min(scaleT,width/(Math.abs(arrow.x-rb.x)+220),height/(Math.abs(arrow.y-rb.y)*.8+230));
      tx=(arrow.x+rb.x)/2;ty=(arrow.y+rb.y)/2;
    }
    const zoomT=cheerNow&&!overview?1.13:1;
    if(cheerNow){
      const hero=rp[goalShow.team*6+goalShow.slot]||focus;
      tx=hero.x+clamp((rb.x-hero.x)*.3,-60,60); ty=hero.y*.55+rb.y*.45;
    }
    // v6 camera: two-stage exponential damping on the look-at point (smooth start & stop — no snap or jerk on goal zoom,
    // celebration release, GK hold or kickoff re-alignment), plus eased base scale and eased celebration zoom.
    if(!camReady){camSmooth.x=tx;camSmooth.y=ty;camera.x=tx;camera.y=ty;camReady=true;}
    const kT=arrow?30:16, kC=arrow?22:12;
    const fT=1-Math.exp(-delta*kT), fC=1-Math.exp(-delta*kC);
    camSmooth.x+=(tx-camSmooth.x)*fT; camSmooth.y+=(ty-camSmooth.y)*fT;
    if(Math.abs(tx-camSmooth.x)<.03)camSmooth.x=tx; if(Math.abs(ty-camSmooth.y)<.03)camSmooth.y=ty;
    camera.x+=(camSmooth.x-camera.x)*fC; camera.y+=(camSmooth.y-camera.y)*fC;
    if(Math.abs(camSmooth.x-camera.x)<.03)camera.x=camSmooth.x; if(Math.abs(camSmooth.y-camera.y)<.03)camera.y=camSmooth.y;
    // base framing (camera mode / aim-fit) applies immediately like v5; the celebration zoom is the eased part (zoomNow),
    // so goal zoom-in and its release both ease smoothly while mode switching stays instant.
    scaleNow=scaleT;
    zoomNow+=(zoomT-zoomNow)*(1-Math.exp(-delta*6.5));
    if(Math.abs(zoomT-zoomNow)<.001)zoomNow=zoomT;
    const scale=scaleT*zoomNow;
    const halfW=width/scale/2,halfH=height/scale/1.32;
    const cx=overview||halfW>=600?600:clamp(camera.x,halfW,1200-halfW);
    const cy=overview?center+(keeper?52:25):halfH>=390?390:clamp(camera.y,halfH*.73,775-halfH*.79);
    const distance=scene?Math.max(1550,width/scale*1.55):Infinity;
    viewNow={cx,cy,scale,distance,width,height,ratio,baseScale:scaleNow,zoom:zoomNow,alpha:a01};
    const squash=scene?.66144:1;
    function project(x,y,z=0){
      const k=scale/(1-(.75*(y-cy)+.66144*z)/distance);
      return [width/2+(x-cx)*k,height/2+(squash*(y-cy)-z*(scene?.75:.57))*k];
    }
    ctx.clearRect(0,0,width,height);
    if(scene)scene.draw({x:cx,y:cy,scale,distance},rp,rb,traits);
    else{
      ctx.save();ctx.setTransform(scale,0,0,scale,width/2-cx*scale,height/2-cy*scale);
      ctx.drawImage(backdrop,0,0);
      for(const p of rp){
        drawAnimal(ctx,p.id,p.x,p.y-6-(p.jumpZ||0)*0.75,traits[p.id][5]*GALOPEBBLE_ANIMAL_SCALE,p.angle,p.phase,p.cheerPace||p.paceS||Math.hypot(p.vx,p.vy)/traits[p.id][0]);
      }
      rock(rb);ctx.restore();
      ctx.setTransform(1,0,0,1,0,0);
    }
    const now=performance.now();
    function label(x,y,text,color,avoid){
      ctx.font='bold '+Math.round(13*ratio)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
      const span=ctx.measureText(text).width+18*ratio;
      x=clamp(x,span/2+2*ratio,width-span/2-2*ratio);
      y=clamp(y,22*ratio,height-18*ratio);
      // v5: never let a target pill hide behind the white GK banner at top center (seen on iPhone landscape).
      let moved=false;
      if(avoid && x+span/2>avoid.l-4*ratio && x-span/2<avoid.r+4*ratio && y-12*ratio<avoid.b+4*ratio && y+12*ratio>avoid.t-4*ratio){
        const below=avoid.b+18*ratio, above=avoid.t-18*ratio;
        y = below<=height-18*ratio ? below : Math.max(22*ratio,above);
        moved=true;
      }
      lastLabel={x,y,span,text,avoided:moved,t:now};
      ctx.fillStyle='#14324aee';ctx.beginPath();ctx.roundRect(x-span/2,y-12*ratio,span,24*ratio,12*ratio);ctx.fill();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=2*ratio;ctx.stroke();
      ctx.fillStyle=color;ctx.fillText(text,x,y+0.5*ratio);
    }
    // ---- Ball trail (3D) ----
    if(scene && !possession && Math.hypot(rb.vx,rb.vy)>160 && trail.length){
      ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
      let prev=null;
      for(let i=0;i<trail.length;i++){
        const pt=project(trail[i].x,trail[i].y,trail[i].z+6);
        if(prev){
          ctx.strokeStyle='rgba(255,246,190,'+(.10+.085*i)+')';ctx.lineWidth=(1.6+i*1.15)*ratio;
          ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(pt[0],pt[1]);ctx.stroke();
        }
        prev=pt;
      }
      const end=project(rb.x,rb.y,rb.z+6);
      ctx.strokeStyle='rgba(255,246,190,.7)';ctx.lineWidth=(trail.length+2)*ratio;
      ctx.beginPath();ctx.moveTo(prev[0],prev[1]);ctx.lineTo(end[0],end[1]);ctx.stroke();
      ctx.restore();
    }
    // ---- Team-colored cursors: ring on the grass + overhead team glyph for every player ----
    for(const p of rp){
      const chosen=!keeper && p.team===0 && p.slot===active;
      const isKeeper=p.slot===0;
      const team=p.team, col=colors[team];
      const size=traits[p.id][5];
      const info=animalInfo(p.id,size*GALOPEBBLE_ANIMAL_SCALE);
      const [gx,gy]=project(p.x,p.y,0);
      const k=scale/(1-(.75*(p.y-cy))/distance);
      // Foot ring scaled to each species' footprint: giant for elephant/hippo/rhino, compact for sleek ones.
      const r=info.ringR*(chosen||isKeeper?1.1:1);
      const rx=r*k, ry=rx*squash;
      if(rx>1.2){
        const grd=ctx.createRadialGradient(gx,gy,rx*.15,gx,gy,rx*1.18);
        grd.addColorStop(0,team===0?'rgba(255,196,80,.38)':'rgba(70,245,232,.38)');
        grd.addColorStop(1,team===0?'rgba(255,196,80,0)':'rgba(70,245,232,0)');
        ctx.fillStyle=grd;ctx.beginPath();ctx.ellipse(gx,gy,rx*1.18,ry*1.18,0,0,Math.PI*2);ctx.fill();
        ctx.lineCap='round';
        ctx.strokeStyle='rgba(6,45,28,.58)';ctx.lineWidth=(chosen||isKeeper?7.4:5)*ratio;
        ctx.beginPath();ctx.ellipse(gx,gy,rx,ry,0,0,Math.PI*2);ctx.stroke();
        ctx.strokeStyle=col;ctx.lineWidth=(chosen||isKeeper?4.2:2.8)*ratio;
        if(isKeeper)ctx.setLineDash([3*ratio,4*ratio]);
        else if(team===1)ctx.setLineDash([7*ratio,5*ratio]);
        ctx.beginPath();ctx.ellipse(gx,gy,rx,ry,0,0,Math.PI*2);ctx.stroke();
        ctx.setLineDash([]);
        if(chosen){
          ctx.strokeStyle='#ffffff';ctx.lineWidth=1.9*ratio;
          ctx.beginPath();ctx.ellipse(gx,gy,rx+4.4*ratio,ry+3.2*ratio,0,0,Math.PI*2);ctx.stroke();
          ctx.save();ctx.translate(gx,gy);ctx.scale(1,squash);ctx.rotate(now*.003);
          ctx.strokeStyle=team===0?'#ffd166':'#7ff5ec';ctx.lineWidth=2.2*ratio;ctx.setLineDash([5*ratio,7*ratio]);
          ctx.beginPath();ctx.arc(0,0,rx+9*ratio,0,Math.PI*2);ctx.stroke();ctx.restore();
        }
      }
      // Head cursor floats above each species' measured silhouette top (giraffe's tall neck, elephant's fan ears…).
      const [hx,hy]=project(p.x,p.y,info.top+8+(isKeeper?3:0));
      const s=Math.max(4.2*ratio,Math.min(11*ratio,(chosen?10.5:7.5)*ratio*Math.max(.78,Math.min(1.6,scale/1.7))));
      const bounce=chosen?Math.sin(now*.011+p.slot)*3.4*ratio:0;
      glyph(hx,hy-5*ratio+bounce,s,team,col);
      if(chosen)glyph(hx,hy-5*ratio+bounce-s*1.3,s*.9,team,col);
      if(isKeeper){
        const txt='GK';
        ctx.font='bold '+Math.round(10*ratio)+'px system-ui';ctx.textAlign='center';ctx.textBaseline='middle';
        const tw=ctx.measureText(txt).width+10*ratio;
        const by=hy-5*ratio-16*ratio-((chosen?11:0)*ratio);
        ctx.fillStyle='#fffdf4';ctx.strokeStyle=col;ctx.lineWidth=2.2*ratio;
        ctx.beginPath();ctx.roundRect(hx-tw/2,by-8.5*ratio,tw,17*ratio,8.5*ratio);ctx.fill();ctx.stroke();
        ctx.fillStyle='#12343f';ctx.fillText(txt,hx,by+0.5*ratio);
      }
    }
    // ---- Aim arrow ----
    if(arrow){
      ctx.save();
      const pts=[];
      for(let i=0;i<=40;i++){
        const t=i/40;
        const f=arrow.high?(1-Math.exp(-.14*arrow.duration*t))/(1-Math.exp(-.14*arrow.duration)):t;
        const z=arrow.high?Math.max(0,3+arrow.lift*arrow.duration*t-155*(arrow.duration*t)**2):0;
        pts.push(project(arrow.p.x+(arrow.x-arrow.p.x)*f,arrow.p.y+(arrow.y-arrow.p.y)*f,z+7));
      }
      ctx.lineCap='round';ctx.lineJoin='round';
      ctx.beginPath();pts.forEach(([px,py],i)=>i?ctx.lineTo(px,py):ctx.moveTo(px,py));
      ctx.strokeStyle='rgba(8,45,32,.55)';ctx.lineWidth=6*ratio;ctx.stroke();
      ctx.strokeStyle=arrow.high?'#ffe66d':'#ffffff';ctx.lineWidth=3*ratio;
      ctx.setLineDash([9*ratio,6*ratio]);ctx.lineDashOffset=-now*.02*ratio;ctx.stroke();ctx.setLineDash([]);
      const [x,y]=project(arrow.x,arrow.y,3);
      const ringCol=arrow.receiver?colors[arrow.receiver.team]:colors[0];
      const text=(arrow.high?'浮き球　':'パス　')+(arrow.receiver?names[arrow.receiver.id]:Math.round(dist(arrow,arrow.p)*.046)+' m');
      const safeL=30*ratio,safeR=width-30*ratio,safeT=46*ratio,safeB=height-46*ratio;
      if(x>=safeL&&x<=safeR&&y>=safeT&&y<=safeB){
        ctx.strokeStyle='rgba(8,45,32,.5)';ctx.lineWidth=5.5*ratio;ctx.beginPath();ctx.ellipse(x,y,22*ratio,12*ratio,0,0,Math.PI*2);ctx.stroke();
        ctx.strokeStyle=ringCol;ctx.lineWidth=3.2*ratio;ctx.beginPath();ctx.ellipse(x,y,22*ratio,12*ratio,0,0,Math.PI*2);ctx.stroke();
        ctx.fillStyle='rgba(255,255,255,.92)';ctx.beginPath();ctx.ellipse(x,y,4*ratio,2.2*ratio,0,0,Math.PI*2);ctx.fill();
        const lblAbove=y-34*ratio;
        label(x,lblAbove<66*ratio?y+32*ratio:lblAbove,text,'#fff7b8',kb);
      }else{
        // v4: target is off-screen (e.g. GK aiming in 標準 view) — an unmistakable edge pointer still aims at the teammate, label inside the viewport.
        const [ox,oy]=project(rb.x,rb.y,8);
        let dirx=x-ox,diry=y-oy;
        if(Math.hypot(dirx,diry)<1){dirx=arrow.x-arrow.p.x||1;diry=arrow.y-arrow.p.y||0;}
        const dl=Math.hypot(dirx,diry)||1;dirx/=dl;diry/=dl;
        const sx=clamp(ox,safeL,safeR),sy=clamp(oy,safeT,safeB);
        let edge=Infinity;
        if(dirx>0)edge=Math.min(edge,(safeR-sx)/dirx);else if(dirx<0)edge=Math.min(edge,(safeL-sx)/dirx);
        if(diry>0)edge=Math.min(edge,(safeB-sy)/diry);else if(diry<0)edge=Math.min(edge,(safeT-sy)/diry);
        if(!isFinite(edge)||edge<0)edge=0;
        const ex=sx+dirx*edge,ey=sy+diry*edge,pr=16*ratio;
        ctx.save();ctx.translate(ex,ey);ctx.rotate(Math.atan2(diry,dirx));
        ctx.beginPath();ctx.moveTo(pr+7*ratio,0);ctx.lineTo(-pr*.55,-pr*.86);ctx.lineTo(-pr*.55,pr*.86);ctx.closePath();
        ctx.fillStyle=arrow.high?'#ffd23f':'#ffffff';ctx.strokeStyle='rgba(8,45,32,.92)';ctx.lineWidth=4.6*ratio;ctx.lineJoin='round';ctx.stroke();ctx.fill();
        ctx.strokeStyle=ringCol;ctx.lineWidth=2.4*ratio;ctx.stroke();
        ctx.restore();
        const horiz=Math.abs(dirx)>=Math.abs(diry);
        const lx=horiz?ex-dirx*22*ratio:ex;
        const ly=horiz?ey-36*ratio:ey-diry*38*ratio;
        label(lx,ly,text,'#fff7b8',kb);
      }
      ctx.restore();
    }
    // ---- Charge gauge for shots ----
    if(charge>=0&&!keeper){
      const fp=rp[active];
      const [fx,fy]=project(fp.x,fp.y,animalInfo(fp.id,traits[fp.id][5]*GALOPEBBLE_ANIMAL_SCALE).top+10);
      const cw=52*ratio,ch=8*ratio,bx=fx-cw/2,by=fy-8*ratio;
      ctx.fillStyle='rgba(10,45,35,.85)';ctx.beginPath();ctx.roundRect(bx-2*ratio,by-2*ratio,cw+4*ratio,ch+4*ratio,(ch+4*ratio)/2);ctx.fill();
      ctx.fillStyle='#ffd23f';ctx.beginPath();ctx.roundRect(bx,by,cw*clamp((elapsed-charge)/.85,0,1),ch,ch/2);ctx.fill();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=1.6*ratio;ctx.beginPath();ctx.roundRect(bx-2*ratio,by-2*ratio,cw+4*ratio,ch+4*ratio,(ch+4*ratio)/2);ctx.stroke();
    }
    // ---- Rock ring: team tint for the holder ----
    const [bx,by]=project(rb.x,rb.y,rb.z+8);
    const br=Math.max(6*ratio,scale*9.6)+(possession?Math.sin(now*.012)*1.1*ratio:0);
    ctx.strokeStyle='rgba(8,45,32,.55)';ctx.lineWidth=4.2*ratio;ctx.beginPath();ctx.arc(bx,by,br,0,Math.PI*2);ctx.stroke();
    ctx.strokeStyle=possession?colors[possession.team]:'#fffbe0';ctx.lineWidth=2.2*ratio;ctx.beginPath();ctx.arc(bx,by,br,0,Math.PI*2);ctx.stroke();
    // ---- Sparks & confetti ----
    for(const s of sparks){
      const [sx,sy]=project(s.x,s.y,s.z);
      const a=clamp(s.life/s.max,0,1);
      ctx.save();ctx.globalAlpha=Math.min(1,a*1.7);
      ctx.translate(sx,sy);ctx.rotate(s.spin);ctx.fillStyle=s.color;
      if(s.size>3.3)ctx.fillRect(-s.size*ratio*.6,-s.size*ratio*.35,s.size*ratio*1.2,s.size*ratio*.7);
      else{ctx.beginPath();ctx.arc(0,0,Math.max(1.2,s.size*ratio*.7),0,Math.PI*2);ctx.fill();}
      ctx.restore();
    }
    if(!overview && !goalShow){
      const narrow=w<600;
      const mapW=Math.min(126,w*.24),mapH=mapW*.565;
      ctx.save();ctx.scale(ratio,ratio);ctx.translate((w-mapW)/2,narrow?h-mapH-152:h-mapH-10);
      ctx.fillStyle='#ffffffe6';ctx.beginPath();ctx.roundRect(0,0,mapW,mapH,9);ctx.fill();
      ctx.strokeStyle='#14324a';ctx.lineWidth=2;ctx.stroke();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(1.5,1.5,mapW-3,mapH-3,7.5);ctx.stroke();
      ctx.strokeStyle='#14324a44';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(mapW/2,3);ctx.lineTo(mapW/2,mapH-3);ctx.stroke();
      ctx.beginPath();ctx.arc(mapW/2,mapH/2,mapH*.16,0,Math.PI*2);ctx.stroke();
      for(const p of rp){
        ctx.fillStyle=colors[p.team];ctx.strokeStyle='#14324a';ctx.lineWidth=1;
        ctx.beginPath();ctx.arc((p.x-left)*mapW/1000,(p.y-top)*mapH/565,p===rp[active]&&p.team===0?3.8:2.3,0,Math.PI*2);ctx.fill();ctx.stroke();
      }
      ctx.fillStyle='#14324a';ctx.beginPath();ctx.arc((rb.x-left)*mapW/1000,(rb.y-top)*mapH/565,2.6,0,Math.PI*2);ctx.fill();
      ctx.strokeStyle='#ffffff';ctx.lineWidth=1.4;ctx.stroke();
      ctx.restore();
    }
    // ---- v5: goal celebration banner (3D / 2D fallback, portrait / landscape) ----
    if(goalShow) drawGoalShow(width,height,ratio);
  }
  function run(stamp){
    if(disposed||finished)return;
    const delta=prev?Math.min(.12,(stamp-prev)/1000):0;prev=stamp;
    if(!paused && !document.hidden){
      // v6: fixed 60Hz simulation decoupled from the display refresh; render interpolates between the last two steps (alpha),
      // so 60Hz, 120Hz ProMotion and uneven frame pacing all move smoothly with no duplicated frames or jitter.
      debt+=delta*(aim?.16:1);
      let steps=0;
      while(debt>=STEP && !finished && steps<8){tick(STEP);debt-=STEP;steps++;}
      if(debt>STEP) debt=STEP;  // after a long stall (tab switch / GC pause) drop the backlog instead of fast-forwarding
      render(delta,clamp(debt/STEP,0,1));
    }
    if(!finished&&!disposed)frame=requestAnimationFrame(run);
  }
  // v5 — rotation / resize hardening for iPhone Safari.
  // v4 relied only on the next rAF frame re-reading canvas.clientWidth/Height, so a stalled frame loop or a late
  // layout update after rotating left the pitch (and its WebGL viewport) at the old orientation's size.
  // Now every rotation/resize redraws immediately (plus a few follow-ups for iOS Safari's late viewport update)
  // and restarts the animation loop if it had stalled.
  let resizeTimers=[], resizeQueued=false;
  function measure(){
    let w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h){const par=canvas.parentElement; w=w||par?.clientWidth||window.innerWidth||1200; h=h||par?.clientHeight||window.innerHeight||780;}
    return [w,h];
  }
  // v6: cache the CSS size and refresh it only on resize/rotation (reading clientWidth every frame forced a layout flush on mobile Safari).
  function refreshSize(){
    if(disposed)return;
    const m=measure();
    if(m[0]>0&&m[1]>0){cssW=m[0];cssH=m[1];}
  }
  function onViewportChange(){
    if(disposed)return;
    refreshSize();
    render(0);
    if(!resizeQueued){resizeQueued=true;requestAnimationFrame(()=>{if(disposed)return;resizeQueued=false;refreshSize();render(0);});}
    for(const d of [80,220,480,900]) resizeTimers.push(setTimeout(()=>{if(disposed)return;refreshSize();render(0);},d));
    hud(true);
    if(!finished){cancelAnimationFrame(frame);prev=0;frame=requestAnimationFrame(run);}
  }
  window.addEventListener("resize",onViewportChange);
  window.addEventListener("orientationchange",onViewportChange);
  if(window.visualViewport) window.visualViewport.addEventListener("resize",onViewportChange);
  if(window.screen&&window.screen.orientation&&window.screen.orientation.addEventListener) window.screen.orientation.addEventListener("change",onViewportChange);
  // v6: manual kickoff — the first match also starts in the waiting state (clock frozen, players aligned, キックオフ button shown).
  reset(0,"キックオフ"); if(notice==="キックオフ")notice=""; waiting=true; stoppage=0; snapPrev(); refreshSize(); render(); hud(true); frame=requestAnimationFrame(run);
  function manualKickoff(){
    if(disposed||finished||paused||goalShow||!waiting)return false;
    waiting=false; stoppage=0; snapPrev(); hud(true);
    return true;
  }
  return {
    camera(){camera.mode=(camera.mode+1)%3;render();return modes[camera.mode]},
    kickoff:manualKickoff,
    isWaiting(){return waiting;},
    move(x,y){stick={x:clamp(x||0,-1,1),y:clamp(y||0,-1,1)};},
    direct,
    release(){
      if(paused||finished||disposed||goalShow||waiting)return;
      if(keeperHasRock()){launchKeeper();return;}
      if(aim)launch(aim);
    },
    cancel(){aim=null;charge=-1},
    distribute(slot,high,confirm){
      if(!keeperHasRock()||paused||finished||disposed||!Number.isInteger(slot)||slot<1||slot>5)return;
      keeperChoice=slot;keeperHigh=high;
      const q=players[slot],dx=q.x-players[0].x,dy=q.y-players[0].y,m=Math.hypot(dx,dy)||1;keeperDir={x:dx/m,y:dy/m};
      if(confirm){stoppage=0;launchKeeper();}else hud(true);
    },
    action(name){
      if(paused||finished||disposed||stoppage>0||goalShow||waiting)return;
      if(keeperHasRock()){
        if(name==='pass'){keeperHigh=false;launchKeeper();}
        else if(name==='cross'){keeperHigh=true;launchKeeper();}
        return;
      }
      if(aim)return;
      const p=players[active];
      if(name==="switch"){
        if(possession?.team===0)return;
        const options=players.slice(0,6).filter(q=>q!==p&&q.slot!==0).sort((a,b)=>dist(a,ball)-dist(b,ball));
        active=options[0].slot;charge=-1;manualHold=.75;manualSwitches++;switchLog.push({t:+elapsed.toFixed(2),slot:active,auto:false});if(switchLog.length>30)switchLog.shift();hud(true);return;
      }
      if(name==="shootDown"){
        // v5: no rock at my feet but a lob/cross is arriving in my aerial zone → arm the header (buffered ~0.85s).
        if(!possession && p && p.team===0 && (inHeadZone(p)||aerialIncoming(p,0.8))){headBuf=.85;headHint=true;hud(true);return;}
        charge=elapsed;return;
      }
      if(name==="shootUp" && !possession && headBuf>0){
        // buffered header: fires now if the rock is in the zone, otherwise the buffer keeps running until it arrives.
        if(p && p.team===0 && inHeadZone(p)) doHeader(p);
        charge=-1;return;
      }
      if(p===possession){
        if(name==="pass")pass(p,Math.hypot(stick.x,stick.y)>.2?stick:{x:1,y:(center-p.y)/450});
        if(name==="shootUp")shoot(p,clamp(.25+(elapsed-(charge<0?elapsed:charge))/.85,.25,1),
          Math.abs(stick.y)>.15?stick.y:(players[6].y>=center?-.66:.66));
      }else if(name==="shootUp" && p.cool<=0){
        const range=traits[p.id][3]+16;
        if(dist(p,ball)<range && ball.z<30 && exclusive<=0){
          if(possession)possession.cool=.65; give(p);message("インターセプト",.65);
        }else p.cool=.36;
      }
      if(name==="shootUp")charge=-1;
    },
    pause(value){aim=null;paused=!!value;stick={x:0,y:0};charge=-1;prev=0;debt=0;},
    sub(slot,bench){
      if(disposed||finished||!Number.isInteger(slot)||slot<0||slot>5||!Number.isInteger(bench))return false;
      if(bench>=0&&bench<=2)bench+=6;if(bench<6||bench>8)return false;
      pending=[slot,bench];if(stoppage>0||keeperHasRock()){changes();message("選手交代");}
      else message("次のプレー停止で交代");return true;
    },
    destroy(){try{scene?.dispose();}catch(e){}canvas.removeEventListener("webglcontextlost",onContextLost);window.removeEventListener("resize",onViewportChange);window.removeEventListener("orientationchange",onViewportChange);if(window.visualViewport)window.visualViewport.removeEventListener("resize",onViewportChange);if(window.screen&&window.screen.orientation&&window.screen.orientation.removeEventListener)window.screen.orientation.removeEventListener("change",onViewportChange);resizeTimers.forEach(clearTimeout);resizeTimers=[];disposed=true;cancelAnimationFrame(frame);},
    __test:{
      renderer(){return scene?(scene.lost()?'lost':(scene.healthy()?'3d':'bad')):'2d';},
      state(){
        return {elapsed,remaining,possession:possession?players.indexOf(possession):-1,keeper:keeperHasRock(),keeperDir:{...keeperDir},
          keeperHigh,keeperChoice,aim:aim?{x:aim.x,y:aim.y,high:aim.high,receiver:aim.receiver?aim.receiver.slot:null,duration:+aim.duration.toFixed(2)}:null,
          active,scores:scores.slice(),finished,paused,waiting,waitingForKickoff:waiting,autoSwitches,manualSwitches,switchCooldown,manualHold,passLock,cameraMode:camera.mode,charge,switchLog:switchLog.slice(-12),
          goal:goalShow?{phase:goalShow.phase,t:+goalShow.t.toFixed(2),hold:goalShow.hold,ready:goalShow.ready,team:goalShow.team,slot:goalShow.slot,id:goalShow.id}:null,
          headBuf:+headBuf.toFixed(2),heading:headHint||headBuf>0,lastHeader:lastHeader?{...lastHeader}:null,heights:HEIGHTS.map(v=>+v.toFixed(1)),
          zoom:+zoomNow.toFixed(4),scaleNow:+scaleNow.toFixed(4),
          players:players.map(p=>({team:p.team,slot:p.slot,id:p.id,x:p.x,y:p.y,vx:p.vx,vy:p.vy,angle:+p.angle.toFixed(4),angVel:+p.angVel.toFixed(3),intS:+p.intS.toFixed(3),paceS:+p.paceS.toFixed(3),breath:+p.breath.toFixed(2),cool:p.cool,cheer:p.cheer||0,jumpZ:p.jumpZ||0})),
          ball:{x:ball.x,y:ball.y,z:ball.z,vx:ball.vx,vy:ball.vy,vz:ball.vz,spin:+ball.spin.toFixed(3),spinV:+ball.spinV.toFixed(3)}};
      },
      view(){return {...viewNow};},
      // v6: what the renderer actually drew on the last frame (interpolated pose between the last two 60Hz steps) vs the raw simulation pose.
      renderPose(){return {alpha:+lastAlpha.toFixed(4),debt:+debt.toFixed(4),players:viewP.map((p,i)=>({x:+p.x.toFixed(2),y:+p.y.toFixed(2),angle:+p.angle.toFixed(3),phase:+p.phase.toFixed(3),simX:+players[i].x.toFixed(2),simY:+players[i].y.toFixed(2),prevX:+players[i].px.toFixed(2),prevY:+players[i].py.toFixed(2)})),ball:{x:+viewBall.x.toFixed(2),y:+viewBall.y.toFixed(2),z:+viewBall.z.toFixed(2),simX:+ball.x.toFixed(2),simY:+ball.y.toFixed(2),prevX:+ball.px.toFixed(2),prevY:+ball.py.toFixed(2)}};},
      // v6 test hook: draw once with an explicit interpolation factor (0=previous step, 1=current step) and report the drawn pose of slot 3.
      renderAt(a){render(0,clamp(a,0,1));return {alpha:lastAlpha,p3:{x:+viewP[3].x.toFixed(3),y:+viewP[3].y.toFixed(3)},prevX:+players[3].px.toFixed(3),prevY:+players[3].py.toFixed(3),simX:+players[3].x.toFixed(3),simY:+players[3].y.toFixed(3)};},
      label(){return lastLabel?{...lastLabel}:null;},
      project(x,y,z=0){
        const {cx,cy,scale,distance,width,height}=viewNow;
        const k=scale/(1-(.75*(y-cy)+.66144*z)/distance);
        return [width/2+(x-cx)*k,height/2+((scene?.66144:1)*(y-cy)-z*(scene?.75:.57))*k];
      },
      kickoff(){return manualKickoff();},
      // v6 test hook: advance the fixed 60Hz simulation deterministically (used with pause(true) to trace per-tick motion profiles).
      step(n=1){if(disposed||finished)return 0;for(let i=0;i<n;i++)tick(STEP);return +elapsed.toFixed(4);},
      placeBall(x,y,z=0){if(possession)possession=null;ball.x=x;ball.y=y;ball.z=z;ball.vx=ball.vy=ball.vz=0;trail.length=0;snapPrev();},
      placePlayer(slot,x,y){const p=players[slot];if(!p)return;p.x=x;p.y=y;p.vx=p.vy=0;p.px=x;p.py=y;},
      setBall(x,y,z,vx,vy,vz){if(possession)possession=null;ball.x=x;ball.y=y;ball.z=z;ball.vx=vx;ball.vy=vy;ball.vz=vz;trail.length=0;snapPrev();},
      giveKeeper(){give(players[0]);}
    }
  };
}
