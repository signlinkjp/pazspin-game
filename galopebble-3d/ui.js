'use strict';
const $=id=>document.getElementById(id);
const names='チーター ライオン トラ ヒョウ オオカミ キツネ イヌ ウマ シマウマ シカ キリン ゾウ サイ カバ クマ ゴリラ カンガルー ウサギ イノシシ カメ'.split(' ');
const traits='直線突破 ボールキープ 飛び込み 細かいタッチ 持久力 急旋回 短いパス 長距離走 走り込み 跳躍 高い打点 鼻のリーチ 直線シュート ゴール前の壁 広い前脚 パスカット 連続ジャンプ 初速 低い突進 甲羅ブロック'.split(' ');
const coords=['GK','DF','DF','MF','FW','FW','控え','控え','控え'];
const places=['夕暮れのサバンナ','ナイトスタジアム','熱帯の滝'];
// Same movement numbers as the traits table in game.js, used only to draw the 速さ／力／技 stat bars on roster cards.
const raw=[[216,245,2.7,19,1.00,43],[163,210,4.1,27,1.15,47],[171,265,4.2,30,1.11,46],[182,330,6.7,21,.98,41],[173,285,5.2,22,1.01,40],[163,370,8.2,19,.84,34],[165,330,6.9,22,.94,36],[198,215,2.9,25,1.09,48],[186,240,3.8,24,1.06,47],[186,295,4.3,24,.96,43],[151,175,3.1,31,1.08,51],[118,152,2.6,37,1.24,53],[162,202,2.4,28,1.30,49],[118,150,2.9,33,1.18,48],[145,190,4.1,34,1.12,46],[148,220,4.5,34,1.08,42],[173,290,4.1,27,1.10,43],[156,370,7.3,15,.78,31],[168,265,3.2,26,1.14,39],[86,120,5.2,22,.84,33]];
const span=(i,lo,hi)=>[Math.min(...raw.map(t=>t[i])),Math.max(...raw.map(t=>t[i]))];
const norm=(v,i)=>{const [a,b]=span(i);return 16+84*(v-a)/(b-a)};
const ratings=raw.map(t=>{const spd=(norm(t[0],0)+norm(t[1],1))/2,pow=(norm(t[4],4)+norm(t[3],3))/2,tec=norm(t[2],2);return [Math.round(spd),Math.round(pow),Math.round(tec)]});
const statLabels=['速','力','技'];
let teams=[[11,12,4,5,0,10,16,18,19],[14,13,15,6,2,7,17,8,9]],team=0,venue=0,game=null,lastHud={},resumeOnClose=false;
let scoreT0=null,scoreMid=null,scoreT1=null;
function button(label,fn){const b=document.createElement('button');b.textContent=label;b.onclick=fn;return b}
function node(tag,text){const el=document.createElement(tag);if(text)el.textContent=text;return el}
const studio=node('canvas');
studio.width=360;studio.height=210;
const studioTurf=node('canvas');
studioTurf.width=128;studioTurf.height=128;
const field=studioTurf.getContext('2d');
const light=field.createLinearGradient(0,44,0,84);
light.addColorStop(0,'#c9f6e6');light.addColorStop(.55,'#8ae7cf');light.addColorStop(1,'#48c9ad');
field.fillStyle=light;field.fillRect(0,0,128,128);
field.fillStyle='#ffffff44';for(let i=0;i<6;i++)field.beginPath(),field.ellipse(18+i*20,70+((i%3)*7),14,4,0,0,7),field.fill();
const photographer=createPitch3D(studio,studioTurf);
const portraits=new Map();
// Frame each species from its measured silhouette box so the tall giraffe, wide elephant or low turtle is never cropped in the lobby cards.
const shots=new Map();
function shotFor(id){
  if(shots.has(id))return shots.get(id);
  const W=360,H=210,distance=540,angle=.34,unit=78*GALOPEBBLE_ANIMAL_SCALE/100;
  const b=animalBox(id),cs=Math.cos(angle),sn=Math.sin(angle),pts=[];
  for(const lx of [b.xmin,b.xmax]) for(const ly of [-b.half,b.half]) for(const lz of [0,b.top])
    pts.push([600+(lx*cs-ly*sn)*unit,390+(lx*sn+ly*cs)*unit,lz*unit]);
  let cx=600,cy=390,scale=2.4;
  for(let it=0;it<16;it++){
    let minx=1e9,maxx=-1e9,miny=1e9,maxy=-1e9;
    for(const p of pts){
      const k=scale/(1-(.75*(p[1]-cy)+.66144*p[2])/distance);
      const sx=W/2+(p[0]-cx)*k,sy=H/2+(.66144*(p[1]-cy)-.75*p[2])*k;
      minx=Math.min(minx,sx);maxx=Math.max(maxx,sx);miny=Math.min(miny,sy);maxy=Math.max(maxy,sy);
    }
    const dx=(minx+maxx)/2-W/2,dy=(miny+maxy)/2-H/2;
    cx+=dx/(scale*1.06);cy+=dy/(scale*.66144*1.06);
    scale*=Math.min(W*.9/(maxx-minx),H*.86/(maxy-miny));
  }
  const shot={x:cx,y:cy,scale,distance};shots.set(id,shot);return shot;
}
function portrait(c,id,side){
  const context=c.getContext('2d');
  if(!photographer){drawAnimal(context,id,100,60,105,0,.2,0);return}
  const key=side*20+id;
  if(!portraits.has(key)){
    const model={x:600,y:390,id,team:side,slot:1,phase:.24,vx:0,vy:0,angle:.34};
    const specs=[];specs[id]=[1,0,0,0,0,78];
    const shot=shotFor(id);
    photographer.draw({width:360,height:210,x:shot.x,y:shot.y,scale:shot.scale,distance:shot.distance},[model],null,specs,true);
    const image=node('canvas');image.width=360;image.height=210;
    image.getContext('2d').drawImage(studio,0,0);portraits.set(key,image);
  }
  context.drawImage(portraits.get(key),0,0,c.width,c.height);
}
function card(id,label,fn){
  const b=button('',fn);b.className='card';b.dataset.team=team;b.title=names[id]+'・'+traits[id];b.setAttribute('aria-label',label+' '+names[id]+' '+traits[id]);
  const pos=node('small',label);pos.className='pos';
  const c=node('canvas');c.width=200;c.height=110;portrait(c,id,team);
  const nm=node('b',names[id]);nm.className='nm';
  const trait=node('span',traits[id]);trait.className='trait';
  const box=node('span');box.className='stats';
  const vals=ratings[id];
  vals.forEach((v,i)=>{const st=node('span');st.className='st s'+i;const k=node('i',statLabels[i]);const u=node('u');const bar=node('b');bar.style.width=v+'%';u.append(bar);st.append(k,u);box.append(st)});
  b.append(pos,c,nm,trait,box);return b;
}
function modal(title,body,resume=false){const s=$('sheet');s.replaceChildren(node('h2',title));resumeOnClose=resume;body(s);if(!$('modal').open)$('modal').showModal()}
function done(s,label='閉じる'){s.append(button(label,()=>$('modal').close()))}
$('modal').onclose=()=>{if(resumeOnClose&&game){game.pause(false);stadium.play(true)};resumeOnClose=false};
function edit(slot){modal(coords[slot]+' に配置',s=>{s.append(node('p','選んだ動物と現在の選手を入れ替えます。'));const grid=node('div');grid.className='grid';for(let id=0;id<20;id++){
const other=teams.findIndex(t=>t.includes(id)),where=other<0?'未選出':(other?'ジェイド ':'アンバー ')+coords[teams[other].indexOf(id)];
const c=card(id,where,()=>{const old=teams[team][slot];if(other>=0)teams[other][teams[other].indexOf(id)]=old;teams[team][slot]=id;$('modal').close();render()});grid.append(c)}s.append(grid);done(s)})}
function render(){document.querySelectorAll('[data-t]').forEach((b,i)=>b.classList.toggle('on',i===team));const p=$('players');p.replaceChildren();for(const [start,end] of [[0,6],[6,9]]){const g=node('div');g.className=start?'grid bench':'grid';p.append(node('label',start?'交代メンバー':'スターティングメンバー'),g);for(let i=start;i<end;i++)g.append(card(teams[team][i],coords[i],()=>edit(i)))}}
document.querySelectorAll('[data-t]').forEach((b,i)=>b.onclick=()=>{team=i;render()});
$('shuffle').onclick=()=>{const ids=Array.from({length:20},(_,i)=>i);for(let i=19;i;i--){const j=Math.floor(Math.random()*(i+1));[ids[i],ids[j]]=[ids[j],ids[i]]}teams=[ids.slice(0,9),ids.slice(9,18)];render()};
places.forEach((name,i)=>{const b=button('',()=>{venue=i;document.querySelectorAll('#venues button').forEach((el,j)=>el.classList.toggle('selected',i===j))});const c=node('canvas');c.width=300;c.height=166;const ctx=c.getContext('2d');ctx.scale(.25,166/780);drawArena(ctx,i);b.append(c,name);b.classList.toggle('selected',i===0);$('venues').append(b)});
function mural(){const c=$('mural'),g=c.getContext('2d');const sky=g.createLinearGradient(0,0,0,420);sky.addColorStop(0,'#2fa8ff');sky.addColorStop(.52,'#8ee8ff');sky.addColorStop(1,'#fff2b0');g.fillStyle=sky;g.fillRect(0,0,1080,420);const glow=g.createRadialGradient(760,140,30,760,140,250);glow.addColorStop(0,'#fffde0');glow.addColorStop(.35,'#fff2a0cc');glow.addColorStop(1,'#fff2a000');g.fillStyle=glow;g.fillRect(480,-100,560,480);g.fillStyle='#fff36b';g.beginPath();g.arc(760,140,96,0,7);g.fill();g.fillStyle='#fffbd0';g.beginPath();g.arc(760,140,68,0,7);g.fill();for(const [x,y,s] of [[170,78,1.2],[430,54,.9],[1000,70,1.05],[640,100,.7]]){g.fillStyle='#ffffffdd';g.beginPath();g.ellipse(x,y,32*s,12*s,0,0,7);g.fill();g.beginPath();g.ellipse(x-20*s,y+5*s,20*s,9*s,0,0,7);g.fill();g.beginPath();g.ellipse(x+22*s,y+4*s,22*s,10*s,0,0,7);g.fill()}for(let layer=0;layer<4;layer++){g.fillStyle=['#ffe08a','#ffc56b','#ffab63','#ef9066'][layer];g.beginPath();g.moveTo(0,420);for(let x=0;x<=1090;x+=10){g.lineTo(x,238+layer*37+Math.sin(x*.011+layer*3)*16+Math.sin(x*.024+layer)*9)}g.lineTo(1090,420);g.fill()}for(let i=0;i<12;i++){let x=(i*273)%1060,y=262+i%4*20,w=12+(i*7)%25;g.fillStyle='#7a4a24';g.fillRect(x,y-w*.7,3,w*.8);g.beginPath();g.ellipse(x+2,y-w*.7,w,5+w*.12,-.04,0,7);g.fill();g.fillStyle='#3fae4b';g.beginPath();g.ellipse(x+2,y-w*.7-2,w*.9,5+w*.12,-.04,0,7);g.fill()}for(let i=0;i<28;i++){const x=(i*173+40)%1060,y=372+(i%5)*9;g.fillStyle=['#ffffff','#ffe15a','#ff9ec4'][i%3];for(let p=0;p<5;p++){g.beginPath();g.arc(x+Math.cos(p*1.257)*3,y+Math.sin(p*1.257)*3,2.2,0,7);g.fill()}}drawAnimal(g,8,500,322,150,-.05,.7,1);drawAnimal(g,1,745,316,232,.1,1.8,1);drawAnimal(g,0,925,372,158,3.1,2.5,1);g.fillStyle='#ffffff';g.strokeStyle='#33415c';g.lineWidth=4;g.beginPath();g.arc(886,382,15,0,7);g.fill();g.stroke();g.fillStyle='#33415c';g.beginPath();g.arc(881,378,4,0,7);g.arc(892,386,4,0,7);g.fill()}
function guide(){modal('遊び方',s=>{['岩を相手ゴールに入れよう。アンバーは右に攻めます。','左パッドで移動。シュートは長押しで強く。守備中はボールに近い味方へ自動で切り替わります。手動で変えたいときは「切替」。','ボタンの色：オレンジ＝シュート、コーラル＝奪う、緑＝パス、水色＝浮き球、白＝切替。','パスは味方の方向へドラッグ。浮き球はドラッグの方向と長さで着地点を決め、離すと蹴ります。タップだけなら味方を自動で狙います。','GKが岩を止めてもプレーは止まりません。カメラはそのまま。スティック（またはパスボタンのドラッグ）で方向を選び、「パス」か「浮き球」で味方へ出します。','カーソルはチーム色：アンバーはオレンジの三角、ジェイドは水色のダイヤ。白いリングと二重の矢印が操作中の選手です。','「標準」をタップすると近距離、全体の順に視点が変わります。音は「音 ON」で切り替えられます。','交代は出る選手と控えを選んで予約。次のプレー停止時に交代します。','キーボードは矢印で移動、Zでパス、Vで浮き球、Xでシュート、Cで切替。横向き推奨。'].forEach(v=>s.append(node('p',v)));done(s)})}
$('help').onclick=guide;
function lobby(){stadium.play(false);resumeOnClose=false;if($('modal').open)$('modal').close();game?.destroy();game=null;$('match').hidden=true;$('lobby').hidden=false;document.body.classList.remove('in-match');render()}
function begin(){$('view').textContent='標準';stadium.play(true);stadium.effect("whistle");if(game)game.destroy();$('lobby').hidden=true;$('match').hidden=false;document.body.classList.add('in-match');$('play').hidden=true;lastHud={};
  scoreT0=node('span','アンバー');scoreT0.className='tm t0';scoreMid=node('strong','0 – 0');scoreT1=node('span','ジェイド');scoreT1.className='tm t1';
  $('score').replaceChildren(scoreT0,scoreMid,scoreT1);
  const pitch=$('pitch');pitch.width=1200;pitch.height=780;
  game=startGame(pitch,teams.map(t=>t.slice()),venue,h=>{lastHud=h;updateControls(h)},score=>{stadium.play(false);modal('試合終了',s=>{s.append(node('p','アンバー　'+score.join('  –  ')+'　ジェイド'),node('h2',score[0]===score[1]?'引き分け':score[0]>score[1]?'アンバーの勝利':'ジェイドの勝利'),button('編成に戻る',lobby))})});}
$('kickoff').onclick=begin;
// v6: the only way to start / restart play is this button (tap, click, Enter or Space).
function tapKickoff(){if(!game)return;if(game.kickoff&&game.kickoff())stadium.effect('whistle');}
$('play').onclick=tapKickoff;$('pause').onclick=()=>{stadium.play(false);game.pause(true);modal('タイム',s=>{done(s,'試合に戻る');s.append(button('試合を終了して編成に戻る',lobby))},true)};
$('subs').onclick=()=>{stadium.play(false);game.pause(true);let slot=lastHud.active??0;const roster=lastHud.roster?.[0]||teams[0];const show=()=>modal('選手交代',s=>{s.append(node('p','① ピッチから出る選手'));const a=node('div');a.className='row';roster.slice(0,6).forEach((id,i)=>{const b=button(coords[i]+' '+names[id],()=>{slot=i;show()});if(slot===i)b.className='active';a.append(b)});s.append(a,node('p','② 入る選手を選んで予約'));roster.slice(6).forEach((id,i)=>s.append(button(names[id],()=>{game.sub(slot,6+i);$('modal').close()})));done(s)},true);show()};
const pad=$('pad'),stick=pad.firstElementChild;let finger=null;
function steer(e){const r=pad.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.36),y=(e.clientY-r.top-r.height/2)/(r.height*.36),m=Math.max(1,Math.hypot(x,y));game?.move(x/m,y/m);stick.style.transform='translate('+x/m*r.width*.2+'px,'+y/m*r.width*.2+'px)'}
function padEnd(e){if(e&&e.pointerId!==undefined&&finger!==null&&e.pointerId!==finger)return;finger=null;pad.classList.remove('on');game?.move(0,0);stick.style.transform=''}
pad.onpointerdown=e=>{finger=e.pointerId;try{pad.setPointerCapture(finger)}catch(_){}pad.classList.add('on');steer(e)};
pad.onpointermove=e=>{if(e.pointerId===finger)steer(e)};
pad.onpointerup=padEnd;pad.onlostpointercapture=padEnd;pad.onpointercancel=padEnd;
const actionButtons=document.querySelectorAll('[data-act]');
function updateControls(h){
  const current=h.roster[0][h.active];
  $('sel-text').textContent=coords[h.active]+'　'+names[current];
  if(scoreMid){
    scoreMid.textContent=h.score.join(' – ');
    scoreT0.classList.toggle('poss',h.possTeam===0);
    scoreT1.classList.toggle('poss',h.possTeam===1);
  }
  const t=Math.ceil(h.time);
  $('clock').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0');
  $('notice').textContent=h.notice||'';
  $('keeper').hidden=!h.keeper;
  const shoot=document.querySelector('.shoot');
  // v5: when a lob/cross is arriving in the active player's aerial zone the big button reads シュート and pulses → tap for ヘディング！
  // During the goal celebration all action buttons rest until the next kickoff.
  // v6: while waiting for the manual キックオフ tap everything also rests and the big キックオフ button is shown.
  const celebrating=!!h.goal;
  const waiting=!!h.waiting;
  const resting=celebrating||waiting;
  $('play').hidden=!waiting;
  const shooting=!!h.keeper||!!h.attack||!!h.heading||celebrating;
  shoot.querySelector('.lbl').textContent=shooting?'シュート':'奪う';
  shoot.classList.toggle('tackle',!shooting);
  shoot.setAttribute('aria-label',shooting?'シュート':'奪う');
  shoot.disabled=!!h.keeper||resting;
  shoot.classList.toggle('ready',(!!h.attack||!!h.heading)&&!h.keeper&&!resting);
  document.querySelector('[data-act=switch]').disabled=h.attack||h.keeper||resting;
  for(const k of ['cross','pass']){const b=document.querySelector('[data-act='+k+']');b.disabled=!h.attack||resting;b.classList.toggle('ready',!!h.attack&&!resting);}
  if(!h.keeper)return;
  const tray=$('keeper');
  const to=coords[h.keeperChoice]+' '+names[h.roster[0][h.keeperChoice]];
  const ico=node('i','🧤');ico.className='gk-ico';
  const tag=node('span','GK');tag.className='gk-tag';
  const txt=node('span');txt.className='gk-txt';
  const act=node('b',h.keeperHigh?'浮き球':'パス');
  const arrow=node('em','→');arrow.className='gk-arrow';
  const who=node('b',to);who.className='gk-who';
  const tip=node('small','スティック / ドラッグで方向　パス・浮き球で発射');
  txt.append(act,arrow,who,tip);
  tray.replaceChildren(ico,tag,txt);
}
let gesture=null;
for(const b of actionButtons){
  const kind=b.dataset.act;
  b.onpointerdown=e=>{
    if(gesture||!game)return;
    e.preventDefault();
    if(kind==='switch'){game.action('switch');return}
    if(kind==='shootDown')game.action(kind);
    else if(!game.direct(kind,0,0))return;
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY};
    try{b.setPointerCapture(e.pointerId)}catch(_){}
    b.classList.add('pressed');
    if(kind!=='shootDown')$('notice').textContent='ドラッグで狙い、離して蹴る';
  };
  b.onpointermove=e=>{
    if(gesture?.id!==e.pointerId||kind==='shootDown')return;
    game?.direct(kind,e.clientX-gesture.x,e.clientY-gesture.y);
  };
  function stop(e,commit){
    if(gesture?.id!==e.pointerId)return;
    gesture=null;b.classList.remove('pressed');
    if(!commit)game?.cancel();
    else if(kind==='shootDown')game?.action('shootUp');
    else game?.release();
    $('notice').textContent=lastHud.notice||'';
  }
  b.onpointerup=e=>stop(e,true);
  b.onlostpointercapture=b.onpointercancel=e=>stop(e,false);
}
const keys=new Set();function keyMove(){game?.move(Number(keys.has('ArrowRight'))-Number(keys.has('ArrowLeft')),Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp')))}
onkeydown=e=>{if(!game||$('modal').open)return;const k=e.key.toLowerCase();if((e.key==='Enter'||e.key===' '||k==='enter')&&game.isWaiting&&game.isWaiting()){e.preventDefault();if(!e.repeat)tapKickoff();return}if(e.key.startsWith('Arrow')){e.preventDefault();keys.add(e.key);keyMove()}else if(!e.repeat&&k==='v')game.direct('cross',0,0);else if(!e.repeat&&['z','x','c'].includes(k))game.action(({z:'pass',x:'shootDown',c:'switch'})[k])};onkeyup=e=>{keys.delete(e.key);if(game&&!$('modal').open){if(e.key.startsWith('Arrow'))keyMove();if(e.key.toLowerCase()==='v')game.release();if(e.key.toLowerCase()==='x')game.action('shootUp')}};document.addEventListener('visibilitychange',()=>{if(document.hidden&&game&&!$('modal').open){keys.clear();game.move(0,0);$('pause').click()}});
window.__galopebble={get game(){return game},get lastHud(){return lastHud},get stadium(){return stadium}};
render();mural();

// iOS Safari: the first touch/key press primes Web Audio so match music and whistle effects are allowed to play.
for(const type of ['pointerdown','touchstart','keydown'])document.addEventListener(type,()=>stadium.unlock(),{capture:true,passive:true});
document.addEventListener('gesturestart',e=>e.preventDefault());
document.addEventListener('dblclick',e=>e.preventDefault());

$('sound').onclick=()=>{$('sound').textContent=stadium.toggle()?'音 ON':'音 OFF'};
$('view').onclick=()=>{if(game)$('view').textContent=game.camera()};
$('modal').oncancel=e=>{if(game&&!resumeOnClose){e.preventDefault();lobby()}};
