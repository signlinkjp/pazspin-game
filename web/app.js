import {playIntro} from './intro.js';
import {winCards,WIN_COLORS} from './slot-presentation.js';
import {recordWins,readCollection} from './world-collection.js';
import {SYMBOLS,ALL,pick,matches,swap,hasMove,newBoard,cascade,draw,evaluate,scoreWaves,addChainCredits,chainRecovery,isSpecial,SPECIAL,effectCells,placeRewards,shuffleNormals,gravity} from './engine.js';
const cfg=await (await fetch('./config.json')).json();
const $=id=>document.getElementById(id),wait=ms=>new Promise(r=>setTimeout(r,ms));
const names={A:'ACE',J:'JACK',Q:'QUEEN',K:'KING',X:'JOKER',S:'SEVEN',T:'STICK',C:'PURPIN',a:'MIRAPY',j:'YOKOPY',q:'TATEPY',k:'BONPY',x:'JOPY',t:'STICKPY'};
const roleName=role=>names[role]||role;
const pos5={A:[0,0],J:[50,0],Q:[100,0],K:[0,100],C:[50,100]};
const pos8={A:[0,0],J:[33.333,0],Q:[66.667,0],K:[100,0],X:[0,100],S:[33.333,100],T:[66.667,100],C:[100,100]};
const words={ja:{score:'スコア',moves:'残り時間',bank:'保留',spinButton:'スピン',board:'パズル',charge:'直近の連鎖',wand:'魔法の杖',share:'スコアを共有',settings:'設定',language:'言語',sfx:'効果音',bgm:'BGM',motion:'演出を軽減',font:'文字サイズ',restart:'最初からやり直す',again:'もう一度',home:'5人のキャラクターを交換して同じ色を3個以上つなげよう。3連鎖ごとにスピン＋1、10連鎖ごとに時間＋10秒！',start:'ゲームを始める',resume:'続きから',ready:'離れた2マスも交換できます',invalid:'同じ絵柄が3個以上つながらない交換です',chain:'連鎖',choose:'効果の対象を選択',spin:'スロットを回しました',noWin:'今回は役なし',shuffle:'操作できる交換がないためシャッフルしました',item:'杖で変えるブロックを選択',kind:'変換先を選択',full:'スピン保留は10回まで',end:'終了！',resultBest:'ハイスコア',shareText:'パズスピ‼️で {score} 点！'},en:{score:'SCORE',moves:'TIME',bank:'BANK',spinButton:'SPIN',board:'PUZZLE BOARD',charge:'LAST CHAIN',wand:'MAGIC STICK',share:'SHARE SCORE',settings:'Settings',language:'Language',sfx:'Sound effects',bgm:'Music',motion:'Reduce motion',font:'Text size',restart:'Start over',again:'Play again',home:'Swap two characters to connect 3 or more identical tiles. Earn one spin per 3 chains and 10 seconds per 10 chains!',start:'New game',resume:'Continue',ready:'Swap any two tiles',invalid:'No match — swap reverted',chain:'CHAIN',choose:'Choose an effect target',spin:'Reels stopped',noWin:'No winning line',shuffle:'No moves available — shuffled',item:'Choose a tile for the wand',kind:'Choose its new character',full:'Spin bank is full',end:'Game over!',resultBest:'Best score',shareText:'I scored {score} in PAZSPIN!!'}};
words.ja.help='遊び方・配点表';words.en.help='How to play / paytable';words.ja.showChain='直近の連鎖を表示';words.en.showChain='Show last chain';
words.ja.haptics='バイブレーション';words.en.haptics='Vibration';words.ja.backHome='ホームへ戻る';words.en.backHome='Back to home';
const defaults={haptics:true,lang:'ja',showChain:true,sfx:true,bgm:true,motion:matchMedia('(prefers-reduced-motion: reduce)').matches,font:'normal'};
let settings={...defaults,...JSON.parse(localStorage.getItem('ps-settings')||'{}')};delete settings.dragTime;
let state=null,selected=null,drag=null,busy=false,spinRunning=false,visualBoard=null,activeEffect=null,wandIndex=null,lastWins=[],autoTimer=null,finished=false,spawned=new Set(),choice=null;
const specialColors={k:'#22232b',j:'#f5f5f7',q:'#f5f5f7',t:'#ffd23f'};
// v0.2.8 rev3: STICK is yellow, SEVEN is the rainbow character.
const roleColors={A:'#36b9ff',J:'#77ec41',Q:'#ff66ba',K:'#b06a3c',X:'#9d6bff',S:'#f0443c',T:'#ffcf24',C:'#c33cff'};
const hapticPatterns={match:18,chain:[20,35,30],special:[35,40,35],win:[35,50,35],bonus:[45,45,55],rare:[60,50,80,50,100],jackpot:[90,65,90,65,160]};
let hapticUntil=0,hapticPriority=0,celebrationTimer=null;
function hasHaptics(){return typeof navigator.vibrate==='function'||!!globalThis.webkit?.messageHandlers?.pazspinHaptic}
function stopHaptic(){try{navigator.vibrate?.(0);globalThis.webkit?.messageHandlers?.pazspinHaptic?.postMessage('stop')}catch{}hapticUntil=0;hapticPriority=0}
function haptic(kind){if(!settings.haptics||document.hidden||mutedScene()||!hasHaptics())return;const p=hapticPatterns[kind],rank=({match:1,chain:2,special:2,win:3,bonus:4,rare:5,jackpot:6})[kind],now=performance.now();if(now<hapticUntil&&rank<hapticPriority)return;try{const bridge=globalThis.webkit?.messageHandlers?.pazspinHaptic;if(bridge)bridge.postMessage(kind);else navigator.vibrate(p);hapticPriority=rank;hapticUntil=now+(Array.isArray(p)?p.reduce((a,b)=>a+b,0):p)}catch{}}
const svgNS='http://www.w3.org/2000/svg';
function svgNode(tag,attrs){const e=document.createElementNS(svgNS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e}
function overlayLines(el,cls){const r=el.getBoundingClientRect(),svg=svgNode('svg',{viewBox:`0 0 ${r.width} ${r.height}`,class:cls,'aria-hidden':'true'});el.append(svg);return {svg,r}}
function center(el,r){const q=el.getBoundingClientRect();return [q.left-r.left+q.width/2,q.top-r.top+q.height/2]}
function beam(svg,a,b,color){for(const [width,stroke,opacity] of [[9,color,.52],[4,color,1],[1.5,'#fff',.9]])svg.append(svgNode('line',{x1:a[0],y1:a[1],x2:b[0],y2:b[1],stroke,'stroke-width':width,'stroke-opacity':opacity,'stroke-linecap':'round'}))}
const clampNum=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
function symbolColor(id){return specialColors[id]||roleColors[String(id).toUpperCase()]||'#ffe28a'}
// Straight runs (>=2 cells) of one symbol inside a matched wave, in sweep order (left→right / top→bottom).
function matchRuns(board,hit){const n=6,runs=[],covered=new Set();for(let y=0;y<n;y++){let x=0;while(x<n){const i=y*n+x,s=board[i];if(!hit.has(i)||s==null){x++;continue}let e=x+1;while(e<n&&hit.has(y*n+e)&&board[y*n+e]===s)e++;if(e-x>=2){const cells=[];for(let k=x;k<e;k++){cells.push(y*n+k);covered.add(y*n+k)}runs.push({cells,symbol:s,axis:'h'})}x=e}}for(let x=0;x<n;x++){let y=0;while(y<n){const i=y*n+x,s=board[i];if(!hit.has(i)||s==null){y++;continue}let e=y+1;while(e<n&&hit.has(e*n+x)&&board[e*n+x]===s)e++;if(e-y>=2){const cells=[];for(let k=y;k<e;k++){cells.push(k*n+x);covered.add(k*n+x)}runs.push({cells,symbol:s,axis:'v'})}y=e}}return {runs,singles:[...hit].filter(i=>!covered.has(i))}}
// v0.2.9 rev5: the matched color line lights up and runs end-to-end (glowing head, lit trail, residual glow);
// tiles pop in its wake. Geometry is read once per wave while no tile transform is active.
function playCascadeFx(board,layer,w){
 const br=board.getBoundingClientRect(),ox=br.left+board.clientLeft,oy=br.top+board.clientTop;
 const tiles=board.querySelectorAll('.tile'),hit=new Set(w.indices),rect=i=>{const r=tiles[i].getBoundingClientRect();return{x:r.left-ox,y:r.top-oy,w:r.width,h:r.height}};
 const {runs,singles}=matchRuns(w.board,hit),delays=new Map(),POP=135;let maxPop=0;
 const mark=(i,ms)=>{const p=delays.get(i);if(p===undefined||ms<p)delays.set(i,ms)};
 for(const run of runs){
  const a=rect(run.cells[0]),b=rect(run.cells[run.cells.length-1]),color=symbolColor(run.symbol),h=run.axis==='h';
  const dur=Math.round(clampNum(40+run.cells.length*26,110,200)),th=Math.max(7,Math.round(Math.min(a.w,a.h)*.27)),G=Math.round(th*2.8),hs=Math.round(th*2.4);
  const yc=a.y+a.h/2,xc=a.x+a.w/2,x0=h?a.x+2:a.x+a.w/2,y0=h?a.y+a.h/2:a.y+2;
  const L=Math.max(8,h?(b.x+b.w-2)-(a.x+2):(b.y+b.h-2)-(a.y+2));
  const line=document.createElement('div');line.className='glow-line '+run.axis;
  line.style.cssText=h?`left:${x0}px;top:${yc-G/2}px;width:${L}px;height:${G}px;--c:${color};--th:${th}px`:`left:${xc-G/2}px;top:${y0}px;width:${G}px;height:${L}px;--c:${color};--th:${th}px`;
  const trail=document.createElement('i');trail.className='glow-trail';
  const head=document.createElement('i');head.className='glow-head';
  head.style.cssText=h?`left:${x0-hs/2}px;top:${yc-hs/2}px;width:${hs}px;height:${hs}px;--c:${color}`:`left:${xc-hs/2}px;top:${y0-hs/2}px;width:${hs}px;height:${hs}px;--c:${color}`;
  line.append(trail);layer.append(line,head);
  const ease='cubic-bezier(.22,.6,.32,1)';
  line.animate([{clipPath:h?'inset(0 100% 0 0)':'inset(100% 0 0 0)'},{clipPath:'inset(0 0 0 0)'}],{duration:dur,easing:ease,fill:'both'});
  line.animate([{opacity:1},{opacity:0}],{duration:180,delay:dur+30,easing:'ease-out',fill:'both'});
  head.animate([{transform:'translate3d(0,0,0)'},{transform:h?`translate3d(${L}px,0,0)`:`translate3d(0,${L}px,0)`}],{duration:dur,easing:ease,fill:'both'});
  head.animate([{opacity:1},{opacity:0}],{duration:130,delay:dur,easing:'ease-out',fill:'both'});
  for(const idx of run.cells){const r=rect(idx),frac=clampNum(h?(r.x+r.w/2-(a.x+2))/L:(r.y+r.h/2-(a.y+2))/L,0,1);mark(idx,Math.round(frac*dur*.72))}
 }
 for(const idx of singles){const color=symbolColor(w.board[idx]),r=rect(idx),ps=Math.round(Math.min(r.w,r.h)*.95);
  const ping=document.createElement('i');ping.className='glow-ping';
  ping.style.cssText=`left:${r.x+r.w/2-ps/2}px;top:${r.y+r.h/2-ps/2}px;width:${ps}px;height:${ps}px;--c:${color}`;layer.append(ping);
  ping.animate([{transform:'scale(.4)',opacity:.9},{transform:'scale(1.35)',opacity:0}],{duration:230,easing:'cubic-bezier(.2,.6,.4,1)',fill:'both'});
  mark(idx,(idx%3)*14);
 }
 for(const [i,delay] of delays){const el=tiles[i];if(!el)continue;el.style.setProperty('--line-color',symbolColor(w.board[i]));el.style.setProperty('--pop-delay',delay+'ms');el.style.setProperty('--pop-dur',POP+'ms');el.classList.add('line-pop');maxPop=Math.max(maxPop,delay+POP)}
 return Math.max(40,maxPop);
}
// v0.2.9 rev5: gravity drop. Surviving tiles slide down from their old row, new tiles fall in from above the board.
async function dropBoard(next,indices){
 const board=$('board'),tiles=[...board.querySelectorAll('.tile')];if(tiles.length!==next.length)return;
 for(const t of tiles)t.getAnimations().forEach(a=>a.cancel());
 const br=board.getBoundingClientRect(),rowTop=y=>tiles[y*6].getBoundingClientRect().top-br.top;
 const step=rowTop(1)-rowTop(0),hit=new Set(indices),moves=[];
 for(let x=0;x<6;x++){const surv=[];for(let y=5;y>=0;y--){const i=y*6+x;if(!hit.has(i))surv.push(i)}let dy=5;for(const i of surv){moves.push({to:dy*6+x,dy:-(dy-Math.floor(i/6))*step});dy--}for(let y=dy;y>=0;y--)moves.push({to:y*6+x,dy:-(y+1)*step})}
 for(let j=0;j<next.length;j++)paintTile(tiles[j],next[j],j);
 const anims=[];
 for(const m of moves){if(Math.abs(m.dy)<.5)continue;const rows=Math.abs(m.dy)/step,dur=Math.round(clampNum(118+rows*22,140,250));const el=tiles[m.to];anims.push(el.animate([{transform:`translate3d(0,${m.dy}px,0)`},{transform:'translate3d(0,0,0)'}],{duration:dur,easing:'cubic-bezier(.3,.02,.36,1)',fill:'backwards'}))}
 if(anims.length)await Promise.all(anims.map(a=>a.finished.catch(()=>{})));
}
async function animateWave(wave,waves,fever,finalBoard){
 const w=waves[wave],board=$('board');
 play('chain'+Math.min(8,wave+1));
 visualBoard=w.board;renderBoard();
 tell(t('chain')+' '+(wave+1)+'! · +'+scoreWaves(waves.slice(0,wave+1),cfg.score,fever).toLocaleString()+'pt');
 const layer=document.createElement('div');layer.className='cascade-layer';board.append(layer);
 const hold=playCascadeFx(board,layer,w);
 await wait(hold);
 const next=waves[wave+1]?.board||finalBoard;
 visualBoard=next;play('drop');
 await dropBoard(next,w.indices);
 layer.remove();
}
// 演出を軽減: no travel and no fall; only a short static outline glow in the matched color.
async function quietWaves(startWave,waves){
 const board=$('board');let shown=0;
 for(let wave=startWave;wave<waves.length&&shown<4;wave++,shown++){
  const w=waves[wave];visualBoard=w.board;renderBoard();
  for(const idx of w.indices){const el=board.children[idx];if(el){el.style.setProperty('--line-color',symbolColor(w.board[idx]));el.classList.add('line-quiet')}}
  await wait(75);
 }
 visualBoard=null;
}
function drawWinLines(el,wins){const {svg,r}=overlayLines(el,'win-lines');for(const w of wins){const ids=cfg.lines.five[w.line],cells=ids.map(i=>el.children[i%3].children[Math.floor(i/3)]),color=roleColors[w.role];for(const cell of cells)cell.style.setProperty('--win-color',color);beam(svg,center(cells[0],r),center(cells[2],r),color)}}
let storyQueue=[],storyTimer=null,storyCurrent=null;
function clearStory(){clearTimeout(storyTimer);storyTimer=null;storyQueue=[];storyCurrent=null;$('slotStory').replaceChildren()}
function queueWinStory(wins,jackpot){storyQueue.push(...winCards(wins,cfg.score.spin,jackpot,settings.lang));if(!storyCurrent)nextWinStory()}
function nextWinStory(){clearTimeout(storyTimer);storyCurrent=storyQueue.shift()||null;const host=$('slotStory');host.replaceChildren();if(!storyCurrent)return;const card=storyCurrent,board=$('reels'),machine=document.querySelector('.machine');host.dataset.tier=card.tier;host.style.setProperty('--story-color',card.color);
 if(card.line!==null){const ids=cfg.lines.five[card.line],cells=ids.map(i=>board.children[i%3]?.children[Math.floor(i/3)]),r=machine.getBoundingClientRect();if(cells.every(Boolean)){const a=center(cells[0],r),b=center(cells[2],r),length=Math.hypot(b[0]-a[0],b[1]-a[1]),angle=Math.atan2(b[1]-a[1],b[0]-a[0]);const track=document.createElement('div');track.className='story-track';track.style.left=a[0]+'px';track.style.top=a[1]+'px';track.style.width=length+'px';track.style.transform='rotate('+angle+'rad)';const line=document.createElement('i');line.className='story-beam';const name=document.createElement('b');name.className='story-name';name.textContent=card.name;name.style.setProperty('--travel',Math.max(0,length-Math.min(length,card.name.length*11+18))+'px');track.append(line,name);host.append(track);for(const cell of cells){cell.style.setProperty('--win-color',card.color);cell.classList.add('story-hit')}}}
 const badge=document.createElement('div');badge.className='story-badge';const headline=document.createElement('strong');headline.textContent=card.name+'  +'+card.points.toLocaleString()+'pt';const reward=document.createElement('span');reward.textContent=card.reward+(card.ability?' · '+card.ability:'');badge.append(headline,reward);host.append(badge);if(card.tier==='jackpot'&&!settings.motion){for(let i=0;i<18;i++){const confetti=document.createElement('i');confetti.className='story-confetti';confetti.style.left=((i*47)%100)+'%';confetti.style.top=((i*29)%75)+'%';confetti.style.background=i%2?'#ffcf54':['#ff79b6','#76ddff','#aaf391'][i%3];host.append(confetti)}}
 storyTimer=setTimeout(()=>{for(const el of document.querySelectorAll('.story-hit'))el.classList.remove('story-hit');storyCurrent=null;nextWinStory()},card.tier==='jackpot'?2900:card.tier==='summary'?3000:2400)}
function clearCelebration(){clearTimeout(celebrationTimer);celebrationTimer=null;$('winFx').className='win-fx';$('winFx').replaceChildren();document.querySelector('.machine').removeAttribute('data-win-tier')}
function celebrate(wins,points,jackpot){clearCelebration();const tier=jackpot?'jackpot':wins.some(w=>w.role==='S')?'fever':wins.some(w=>w.role==='X')?'rare':points>=5000?'bonus':'normal',fx=$('winFx');document.querySelector('.machine').dataset.winTier=tier;fx.classList.add(tier);const label=document.createElement('strong');label.textContent=jackpot?'JACKPOT! +'+jackpot.toLocaleString():tier==='fever'?'777 · FEVER!':tier==='rare'?'JOKER! +'+points.toLocaleString():tier==='bonus'?'BIG WIN +'+points.toLocaleString():'WIN +'+points.toLocaleString();fx.append(label);if(!settings.motion){const n=({normal:4,bonus:9,rare:14,fever:18,jackpot:26})[tier];for(let i=0;i<n;i++){const el=document.createElement('i');el.style.setProperty('--x',((i*37)%100)+'%');el.style.setProperty('--y',((i*53)%100)+'%');el.style.setProperty('--delay',(i%5)*50+'ms');el.style.setProperty('--spark',Object.values(roleColors)[i%8]);fx.append(el)}}celebrationTimer=setTimeout(clearCelebration,({normal:650,bonus:900,rare:1300,fever:1500,jackpot:2100})[tier])}
function t(k){return words[settings.lang]?.[k]||words.ja[k]}
function persist(){if(state&&!finished)localStorage.setItem('ps-timed-game-v1',JSON.stringify(state))}
function saveSettings(){if(!settings.haptics)stopHaptic();localStorage.setItem('ps-settings',JSON.stringify(settings));applySettings()}
function applySettings(){document.documentElement.lang=settings.lang;document.body.classList.toggle('reduced',settings.motion);document.body.classList.toggle('large',settings.font==='large');$('chainDock').classList.toggle('chain-hidden',!settings.showChain);$('chainDock').setAttribute('aria-hidden',String(!settings.showChain));for(const el of document.querySelectorAll('[data-i]'))el.textContent=t(el.dataset.i);$('homeInfo').textContent=t('home');$('brandName').textContent=settings.lang==='ja'?'パズスピ‼️':'PAZSPIN!!';renderHelp();$('hapticInfo').textContent=hasHaptics()?(settings.lang==='ja'?'連鎖・特殊能力・当たりで振動します。':'Vibration on matches, abilities and wins.'):(settings.lang==='ja'?'このブラウザは振動非対応です。対応端末・ネイティブ版で有効になります。':'Vibration is unavailable in this browser. Supported devices or native apps can use it.');$('newBtn').textContent=t('start');$('resumeBtn').textContent=t('resume');$('homeSettings').textContent=settings.lang==='ja'?'⚙ 設定':'⚙ Settings';for(const key of Object.keys(defaults)){const el=$(key);if(el)el.type==='checkbox'?el.checked=!!settings[key]:el.value=settings[key]}if(!settings.sfx)stopEffects();else if(spinRunning)startReel();startMusic();render();scheduleFit()}
function renderHelp(){
 const ja=settings.lang==='ja',body=$('helpBody');body.replaceChildren();
 const p=document.createElement('p');p.textContent=ja?'パズピーを2点交換。上下左右で同じ通常パズピーが3個以上つながると消去。初期120秒、3連鎖ごとにスピン＋1、通常交換で10連鎖ごとに時間＋10秒（累積上限なし）。保留は10回まで、超過1回につき300pt。1スピンの回転は約4〜5.55秒、オートの連続抽選は約4.45〜6秒間隔。回転中もパズルを操作できます。':'Swap two PAZPY tiles. Clear connected groups of 3+ along shared edges. Start with 120 seconds. Every 3 chain waves grants a spin; every 10 waves in a normal swap adds 10 seconds, with no cumulative cap. The bank holds 10; excess credits pay 300pt each. Each spin takes about 4–5.55 seconds; continuous auto spins start about 4.45–6 seconds apart. Play while reels spin.';body.append(p);
 const regular=document.createElement('h3');regular.textContent=ja?'通常パズピー・リール絵柄8種類':'Eight reel characters';body.append(regular);
 const list=document.createElement('div');list.className='guide-grid';for(const role of ALL){let card=document.createElement('div');card.className='guide-card';card.append(asset(role,true));let label=document.createElement('b');label.textContent=roleName(role);card.append(label);list.append(card)}body.append(list);
 const title=document.createElement('h3');title.textContent=ja?'特殊パズピー図鑑':'Special PAZPY guide';body.append(title);
 const effects={a:ja?'通常Aを全消去':'Clear all A',j:ja?'自身の横一列':'Clear own row',q:ja?'自身の縦一列':'Clear own column',k:ja?'自身の周囲3×3':'Clear surrounding 3×3',x:ja?'選んだ通常1種類を全消去':'Clear chosen normal type',t:ja?'タップしたブロックの種類に変身':'Become the tapped tile type'};
 const guide=document.createElement('div');guide.className='guide-grid';for(const kind of Object.keys(SPECIAL)){let card=document.createElement('div');card.className='guide-card special-guide';card.append(asset(kind));let label=document.createElement('b');label.textContent=names[kind];let small=document.createElement('small');small.textContent=effects[kind];card.append(label,small);guide.append(card)}body.append(guide);
 const table=document.createElement('table');table.className='paytable';table.innerHTML='<thead><tr><th>'+(ja?'成立役':'Role')+'</th><th>pt</th><th>'+(ja?'報酬':'Reward')+'</th></tr></thead>';const tbody=document.createElement('tbody');for(const role of ALL){const tr=document.createElement('tr'),a=document.createElement('td'),b=document.createElement('td'),c=document.createElement('td');a.append(asset(role,true),document.createTextNode(roleName(role)+' ×3'));b.textContent=cfg.score.spin[role].toLocaleString();c.textContent=role==='S'?'FEVER ×3':role==='C'?(ja?'得点のみ':'Points only'):names[({A:'a',J:'j',Q:'q',K:'k',X:'x',T:'t'})[role]];tr.append(a,b,c);tbody.append(tr)}table.append(tbody);body.append(table);
 const note=document.createElement('p');note.textContent=ja?'8連鎖でボンピー、同一段階に独立4グループでヨコピーかタテピー。各1操作につきそれぞれ最大1体。特殊パズピーはタップで発動し、時間回復の対象外です。範囲内の別の特殊パズピーは誘爆せず消えます。ジョーピーは本体をタップした後、消したい通常ブロックを直接タップ。スティッピーは本体をタップした後、変身したい種類のブロックをタップするとその種類に変化。どちらも同じ特殊パズピーをもう一度タップすると解除。確認ダイアログは出ません。オートスピンは開始時ONで、同じボタンでON/OFFを切替。スティッピーの連鎖はスピン対象、その他の特殊消去は対象外。時間切れ後は新規操作・抽選を停止し、残り保留は1回300ptに換算。回転中の1スピンは得点のみ確定し、未使用特殊報酬は終了時に失効します。設定・ヘルプ・バックグラウンド中は時計を停止します。':'Eight waves grant BONPY; four independent groups in one wave grant YOKOPY or TATEPY, at most one each per move. Tap a special tile to activate it. Others in its area vanish without chaining abilities. Tap JOPY, then tap a normal tile directly to clear that type. Tap STICKPY, then tap a tile of the type you want to become. Tapping the same special again cancels. No confirmation dialogs. Auto spin starts ON; toggle with one button. STICKPY cascades earn credits, other special effects do not. Special abilities do not add time. At time-up, no new moves or spins; remaining credits convert to 300 points each, the active spin settles points only, and unused specials expire. The clock pauses in settings, help, and background.';body.append(note);const odds=document.createElement('p');odds.textContent=ja?'1回の抽選でいずれかの役が成立する確率：22.30%。777・JOKER×3は各0.45%。FEVERは次の通常交換3回までの消去得点が3倍（特殊消去も対象）。スロットの直接得点・時間・クレジットは倍率対象外。再当選で残り3回に更新。':'Chance of any winning line: 22.30% per spin. 777 and triple JOKER: 0.45% each. FEVER triples tile-clear points (including special clears) until three successful normal swaps are completed. Slot points, time and credits are unchanged. A repeat win refreshes to three swaps.';body.append(odds);const jp=document.createElement('p');jp.textContent=ja?'777の累積成立3回ごとにJACKPOT＋50,000pt。通常の20,000ptとは別に加算。ゲームをまたいで保存し、時間延長はありません。':'Every third saved 777 win awards 50,000 extra points, in addition to the regular 20,000. Progress persists across games; no extra time.';body.append(jp)
}
for(const id of ['homeHelp','settingsHelp'])$(id).onclick=()=>{tickClock();$('helpModal').classList.remove('hidden');startMusic();stopEffects()};$('closeHelp').onclick=()=>{clockLast=performance.now();$('helpModal').classList.add('hidden');startMusic();if(spinRunning)startReel();endCheck();scheduleAutoSpin()};
function asset(id,reel=false){if(isSpecial(id)){const e=document.createElement('img');e.className='portrait special-art';e.src='assets/special/'+SPECIAL[id].toLowerCase()+'.webp?v=6';e.alt=roleName(id);return e}const e=document.createElement('div');e.className='portrait';const [x,y]=(reel?pos8:pos5)[id];e.style.setProperty('--x',x+'%');e.style.setProperty('--y',y+'%');return e}
function render(includeBoard=true){if(!state)return;const jc=readCollection(),progress=jc.sevenCount%3;$('jackProgress').textContent=progress+'/3';$('homeJackpot').textContent='JACKPOT  '+progress+' / 3  ·  +50,000 pt';$('score').textContent=Math.floor(state.score).toLocaleString();renderClock();$('best').textContent=(+localStorage.getItem('ps-timed-best-v1')||0).toLocaleString();$('spins').innerHTML=state.spins+'<span>/'+cfg.board.spinCap+'</span>';$('fever').textContent=state.fever;$('gaugeText').textContent=(state.lastChain||0)+(settings.lang==='ja'?'連鎖':' chain')+' · +'+(state.lastCredit||0)+' · '+'TIME +'+(state.lastRecovery||0)+'s';$('gaugeFill').style.width=(Math.min(cfg.board.creditEvery,state.lastChain||0)/cfg.board.creditEvery*100)+'%';$('autoBtn').setAttribute('aria-pressed',String(!!state.autoSpin));$('autoBtn').setAttribute('aria-label',(settings.lang==='ja'?'オートスピン':'Auto spin')+' '+(state.autoSpin?'ON':'OFF'));$('autoBtn').querySelector('span').textContent=settings.lang==='ja'?'オート':'AUTO';$('autoState').textContent=state.autoSpin?'ON':'OFF';document.body.classList.toggle('fever-on',state.fever>0);if(includeBoard)renderBoard();renderReels()}
function paintTile(b,s,i){const cls='tile'+(selected===i?' selected':'')+(isSpecial(s)?' special-tile':'')+(spawned.has(i)?' special-spawn':'');if(b.className!==cls)b.className=cls;if(b.dataset.symbol!==s||!b.firstElementChild){b.getAnimations().forEach(a=>a.cancel());b.dataset.symbol=s;b.dataset.mark=({a:'A',j:'↔',q:'↕',k:'✦',x:'★',t:'✧'})[s]||s;b.setAttribute('aria-label',(Math.floor(i/6)+1)+'行 '+(i%6+1)+'列 '+roleName(s));b.replaceChildren(asset(s))}b.dataset.index=i}
function renderBoard(){const e=$('board'),src=visualBoard||state.board;if(e.children.length!==src.length){e.replaceChildren();for(let i=0;i<src.length;i++){const b=document.createElement('button');b.type='button';b.setAttribute('role','gridcell');e.append(b)}}for(let i=0;i<src.length;i++)paintTile(e.children[i],src[i],i)}
function renderReels(){const e=$('reels');e.replaceChildren();for(let c=0;c<3;c++){const col=document.createElement('div');col.className='reel';for(let row=0;row<3;row++){const i=row*3+c,s=state.reel[i];const cell=document.createElement('div');cell.className='slot'+(row===1?' center':'')+(lastWins.some(w=>cfg.lines.five[w.line].includes(i))?' winning':'');cell.dataset.symbol=s;cell.append(asset(s,true));col.append(cell)}e.append(col)}if(lastWins.length)drawWinLines(e,lastWins)}
function tell(message,channel='board'){const el=$(channel==='slot'?'slotStatus':'status');el.textContent=message;el.title=message;}
function makeState(){return {scoreSchema:2,matchSchema:3,board:newBoard(),reel:Array(9).fill('A').map(()=>pick(ALL)),remainingMs:cfg.board.initialTimeMs,spins:0,creditSchema:1,lastChain:0,lastCredit:0,lastRecovery:0,wands:0,fever:0,score:0,jackpotEarned:0,startBest:+localStorage.getItem('ps-timed-best-v1')||0,autoSpin:true,queue:[],rewardQueue:[],pending:null,pendingSpin:null,started:Date.now(),elapsed:0}}
function newGame(){stopHaptic();clearCelebration();clearStory();stopEffects();if(autoTimer)clearTimeout(autoTimer);autoTimer=null;state=makeState();selected=null;lastWins=[];activeEffect=null;wandIndex=null;busy=false;spinRunning=false;visualBoard=null;drag=null;finished=false;choice=null;spawned.clear();clockLast=performance.now();$('modal').classList.add('hidden');$('resultModal').classList.add('hidden');tell(t('ready'));tell('','slot');persist();render();startMusic();scheduleAutoSpin()}
function canAutoSpin(){return !!(clockActive()&&state?.remainingMs>0&&state?.autoSpin&&state.spins>0&&!spinRunning&&!finished&&$('modal').classList.contains('hidden')&&$('settingsModal').classList.contains('hidden')&&$('helpModal').classList.contains('hidden')&&!state.pendingSpin)}
function scheduleAutoSpin(){if(autoTimer||!canAutoSpin())return;autoTimer=setTimeout(()=>{autoTimer=null;if(canAutoSpin())spin()},cfg.spinTiming.autoGapMs)}
// Foreground play clock, independent of animation rate; accepted moves commit rewards before animation.
let clockLast=null,lastClockSave=0;
function clockActive(){return !!(state&&!finished&&$('worldModal').classList.contains('hidden')&&!document.hidden&&$('modal').classList.contains('hidden')&&$('settingsModal').classList.contains('hidden')&&$('helpModal').classList.contains('hidden')&&$('resultModal').classList.contains('hidden'))}
function renderClock(){if(!state)return;const sec=Math.ceil(Math.max(0,state.remainingMs)/1000);$('moves').textContent=String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0');$('moves').classList.toggle('time-low',sec<=10)}
function tickClock(now=performance.now()){if(clockLast===null)clockLast=now;const delta=Math.max(0,now-clockLast);clockLast=now;if(!clockActive())return;state.remainingMs=Math.max(0,state.remainingMs-delta);renderClock();if(state.remainingMs===0){endCheck();return}if(now-lastClockSave>=1000){lastClockSave=now;persist()}}
function playable(){tickClock();return clockActive()&&state.remainingMs>0}
function endCheck(){if(!state||finished||!$('modal').classList.contains('hidden'))return;
 if(state.remainingMs<=0){if(autoTimer)clearTimeout(autoTimer);autoTimer=null;drag=null;selected=null;choice=null;activeEffect=null;wandIndex=null;state.pending=null;state.rewardQueue=[];if(state.spins){addPoints(state.spins*cfg.special.overflowPoints);state.spins=0}persist();render(false);if(busy||state.pendingSpin)return;finished=true;stopMusic();stopEffects();play(state.score>state.startBest?'new_record':'game_over');const best=Math.max(+localStorage.getItem('ps-timed-best-v1')||0,state.score);localStorage.setItem('ps-timed-best-v1',best);$('finalScore').textContent=state.score.toLocaleString();$('finalBest').textContent=t('resultBest')+': '+best.toLocaleString();$('finalJackpot').hidden=!state.jackpotEarned;$('finalJackpot').textContent='JACKPOT +'+(state.jackpotEarned||0).toLocaleString()+' pt';$('resumeBtn').hidden=true;$('settingsModal').classList.add('hidden');$('helpModal').classList.add('hidden');$('resultModal').classList.remove('hidden');localStorage.removeItem('ps-timed-game-v1');return}
 if(!clockActive()||busy||drag||choice||spinRunning||state.pendingSpin)return;drainRewards();persist();render();scheduleAutoSpin()}
function drainRewards(){if(!clockActive()||state.remainingMs<=0||busy||drag||choice||visualBoard||spinRunning)return;let roles=state.rewardQueue||[];if(!roles.length)return;let specials=[];while(roles.length){const role=roles.shift();if(role==='S'){state.fever=cfg.fever.moves;play('fever_start');startMusic()}else if(role==='C'){/* Direct points were already paid. No time award. */}else if(SPECIAL[role])specials.push(role)}const placed=placeRewards(state.board,specials);state.board=placed.board;state.rewardQueue=placed.pending;if(placed.placed.length){spawned=new Set(placed.placed.map(v=>v.index));tell(placed.placed.map(v=>names[v.kind]).join(' · ')+' GET!');play('special_spawn')}persist();render();if(spawned.size)setTimeout(()=>{spawned.clear();for(const el of $('board').children)el.classList.remove('special-spawn')},550)}
function addPoints(n){state.score+=n;const best=Math.max(+localStorage.getItem('ps-timed-best-v1')||0,state.score);localStorage.setItem('ps-timed-best-v1',best)}
function sanitizeBoard(){if(!hasMove(state.board,6)&&state.remainingMs>0){state.board=shuffleNormals(state.board,6);tell(t('shuffle'))}}
// Commit the whole board transaction before animation so spin saves never capture an intermediate board.
async function resolve(first=null,source='move'){
 const swept=sweepUsed;sweepUsed=false;
 const c=cascade(state.board,6,SYMBOLS,Math.random,first),fever=state.fever>0;
 const eligible=source==='move'||source==='wand';let earned=0,lost=0,points=0,recovered=0;
 if(eligible){state.lastChain=c.overflow?0:c.waves.length;state.lastCredit=0;state.lastRecovery=0}
 if(c.overflow){state.board=newBoard();tell(t('shuffle'))}else{
  state.board=c.board;
  if(c.waves.length){points=scoreWaves(c.waves,cfg.score,fever);addPoints(points);
   const result=addChainCredits(state.spins,c.waves.length,source,cfg.board.creditEvery,cfg.board.spinCap);
   state.spins=result.spins;earned=result.earned;lost=result.lost;if(eligible)state.lastCredit=earned;if(lost){addPoints(lost*(cfg.special?.overflowPoints??300));play('overflow')}
   recovered=chainRecovery(c.waves.length,source,cfg.board.timeEvery)*cfg.board.timeBonusSec;state.remainingMs+=recovered*1000;if(eligible)state.lastRecovery=recovered;if(source==='move'){if(c.waves.length>=(cfg.special?.bonpyWaves||8))state.rewardQueue.push('k');if(c.waves.some(w=>w.groups>=(cfg.special?.multiGroups||4)))state.rewardQueue.push(Math.random()<.5?'j':'q')}
  }
  sanitizeBoard();
 }
 if(source==='move'&&state.fever>0){state.fever--;if(!state.fever)startMusic()}
 persist();
 if(!c.overflow&&c.waves.length)haptic(source==='effect'||source==='wand'?'special':c.waves.length>=5?'chain':'match');
 const startWave=swept&&source==='effect'?1:0;
 if(!c.overflow&&!settings.motion){
  if(swept&&source==='effect'&&c.waves.length){if(c.waves.length>1){visualBoard=c.waves[1].board;renderBoard();await wait(90)}}
  else if(source==='effect'&&c.waves.length){visualBoard=c.waves[0].board;renderBoard();for(const idx of c.waves[0].indices)$('board').children[idx]?.classList.add('effect-glow');await wait(500)}
  for(let wave=startWave;wave<c.waves.length;wave++)await animateWave(wave,c.waves,fever,state.board);
 }else if(settings.motion&&c.waves.length&&!c.overflow)await quietWaves(startWave,c.waves);
 visualBoard=null;
 if(settings.motion&&c.waves.length)play('chain'+Math.min(8,c.waves.length));
 if(c.waves.length&&!c.overflow){let msg=(c.waves.length>=2?t('chain')+' '+c.waves.length+'! · ':'')+'+'+points.toLocaleString()+'pt';if(earned){msg+=' · SPIN +'+earned;play('credit')}if(recovered){msg+=' · '+'TIME +'+recovered+'s';play('recover')}if(lost)msg+=' · +'+(lost*(cfg.special?.overflowPoints??300))+'pt';tell(msg)}
 render();if(!settings.motion&&c.waves.length>1)await wait(220);
}
// v0.2.8 rev3 — TATEPY / YOKOPY carry their line away: the character runs down the
// column (or across the row), the blocks ahead of it are swept along, the ones
// behind collapse into it, and it pops at the far end. Motion only; the board
// transaction is committed before the animation by resolve().
let sweepUsed=false;
const sweepStyles={j:{ux:1,uy:0,color:'#ffc2ea'},q:{ux:0,uy:1,color:'#9ef2ff'}};
function sweepSpin(kind){return kind==='q'?16:-16}
async function lineSweep(kind,index){
 const board=$('board'),tiles=[...board.children],n=6;
 if(tiles.length<n*n||!tiles[index])return false;
 const row=Math.floor(index/n),col=index%n;
 const cells=kind==='q'?Array.from({length:n},(_,y)=>y*n+col):Array.from({length:n},(_,x)=>row*n+x);
 const br=board.getBoundingClientRect(),pos=i=>{const r=tiles[i].getBoundingClientRect();return{x:r.left-br.left,y:r.top-br.top,w:r.width,h:r.height}};
 const p0=pos(cells[0]),p1=pos(cells[n-1]),start=pos(index);
 const {ux,uy,color}=sweepStyles[kind];
 const step=(kind==='q'?p1.y-p0.y:p1.x-p0.x)/(n-1);
 const ri=Math.max(0,cells.indexOf(index)),pre=cells.slice(0,ri),post=cells.slice(ri+1);
 const travel=post.length*step,travelDur=post.length?Math.max(150,post.length*55):0,popDur=170;
 const layer=document.createElement('div');layer.className='sweep-layer';layer.style.setProperty('--sweep-color',color);board.append(layer);
 const endAt=Math.max(pre.length?(pre.length-1)*32+170:0,40+travelDur+popDur)+40;
 const art=tiles[index].querySelector('.special-art');
 const runner=document.createElement('div');runner.className='sweep-runner '+(kind==='j'?'h':'v');
 runner.style.cssText=`left:${start.x}px;top:${start.y}px;width:${p0.w}px;height:${p0.h}px;--tx:${ux*travel}px;--ty:${uy*travel}px;--dur:${travelDur}ms`;
 const inner=document.createElement('div');inner.className='sweep-runner-in';
 if(art)inner.append(art.cloneNode());
 runner.append(inner);layer.append(runner);
 const hide=[...pre,...post,index];
 for(const i of hide)tiles[i].style.visibility='hidden';
 const carry=i=>{
  const r=pos(i),d=document.createElement('div'),pt=tiles[i].querySelector('.special-art');
  d.className='sweep-cell'+(pt?' special-cell':'');
  d.style.cssText=`left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
  if(pt){const img=document.createElement('img');img.src=pt.getAttribute('src');img.alt='';d.append(img)}
  else{const f=document.createElement('i');f.className='sweep-face';const p=tiles[i].querySelector('.portrait');if(p){f.style.backgroundPosition=p.style.getPropertyValue('--x')+' '+p.style.getPropertyValue('--y')}d.append(f)}
  layer.append(d);return d;
 };
 for(const [k,ci] of pre.entries()){
  const c=carry(ci),d=(ri-k)*step;
  c.style.setProperty('--tx',ux*d+'px');c.style.setProperty('--ty',uy*d+'px');c.style.setProperty('--delay',(ri-1-k)*32+'ms');
  c.classList.add('sweep-collapse');
 }
 if(travel)for(const [k,ci] of post.entries()){
  const c=carry(ci),d=step*(post.length-k)*.95;
  c.style.setProperty('--tx',ux*d+'px');c.style.setProperty('--ty',uy*d+'px');c.style.setProperty('--spin',sweepSpin(kind)+'deg');
  c.style.setProperty('--delay',(40+(k+.4)*(travelDur/post.length))+'ms');
  c.classList.add('sweep-carry');
 }
 const ring=document.createElement('b');ring.className='sweep-ring';
 ring.style.cssText=`left:${start.x+ux*travel}px;top:${start.y+uy*travel}px;width:${p0.w}px;height:${p0.h}px;--dur:${travelDur}ms`;
 layer.append(ring);
 await wait(endAt);
 layer.remove();
 for(const i of hide)if(tiles[i])tiles[i].style.visibility='';
 return true;
}
async function exchange(i,j){if(!playable()||busy||choice||isSpecial(state.board[i])||isSpecial(state.board[j])||i===j||i<0||j<0)return;const candidate=swap(state.board,i,j);if(!matches(candidate,6).length){tell(t('invalid'));selected=null;render();play('invalid');endCheck();return}busy=true;state.board=candidate;selected=null;render();play('swap');await resolve(null,'move');busy=false;persist();render();endCheck()}
// Every special fires with no confirmation step. Target types fire on the very next tap; tapping the same special again cancels.
function beginSpecial(index){if(!playable()||busy||drag||!isSpecial(state.board[index]))return;const kind=state.board[index];if(kind==='x'&&!state.board.some(s=>SYMBOLS.includes(s))){activateSpecial(index,kind,null);return}if(kind==='t'&&!state.board.some(s=>SYMBOLS.includes(s))){state.board[index]='A';persist();render();drainRewards();endCheck();return}if(kind==='x'||kind==='t'){choice={kind,index};selected=index;render();tell(kind==='x'?(settings.lang==='ja'?'ジョーピー：消したい通常ブロックをタップ':'JOPY: tap a normal tile to clear its type'):(settings.lang==='ja'?'スティッピー：変身したい種類のブロックをタップ':'STICKPY: tap the tile of the type you want'));return}activateSpecial(index,kind)}
async function activateSpecial(index,kind,target=null){if(!playable()||busy||state.board[index]!==kind)return;choice=null;selected=null;let cells=effectCells(state.board,kind,index,6,target);if(kind==='t')return;busy=true;state.board[index]=kind;renderBoard();
 if((kind==='j'||kind==='q')&&!settings.motion){sweepUsed=await lineSweep(kind,index)}
 else{sweepUsed=false;for(const i of cells)$('board').children[i]?.classList.add('effect-glow')}
 play(({a:'mirapy',j:'yokopy',q:'tatepy',k:'bonpy',x:'jopy'})[kind]);await resolve([...new Set(cells)],'effect');busy=false;persist();render();drainRewards();endCheck()}
async function stickTransform(index,type){if(!playable()||busy||state.board[index]!=='t')return;choice=null;selected=null;busy=true;state.board[index]=type;render();play('stickpy');await resolve(null,'wand');busy=false;if(!state.lastChain)tell(t('ready'));persist();render();drainRewards();endCheck()}
function boardTarget(i){if(!playable()||busy)return;const s=state.board[i];if(choice){const c=choice.index,kind=choice.kind;if(i===c){choice=null;selected=null;render();tell(t('ready'));endCheck();return}if(kind==='x'&&SYMBOLS.includes(s)){activateSpecial(c,'x',s);return}if(kind==='t'&&SYMBOLS.includes(s)){stickTransform(c,s);return}choice=null;selected=null;if(isSpecial(s)){beginSpecial(i);return}render();tell(t('ready'));endCheck();return}if(isSpecial(s)){beginSpecial(i);return}if(selected===null){selected=i;renderBoard()}else if(selected===i){selected=null;renderBoard()}else{const from=selected;exchange(from,i)}}

// Draw exactly once per consumed credit. Visual frames are deterministic, not extra draws.
async function spin(){if(!playable()||spinRunning||state.spins<1||state.pendingSpin||finished)return;
 const result=draw(cfg.reels);const duration=cfg.spinTiming.minMs+Math.floor(Math.random()*(cfg.spinTiming.maxMs-cfg.spinTiming.minMs+1));
 state.spins--;state.pendingSpin={id:globalThis.crypto?.randomUUID?.()||String(Date.now())+':'+Math.random(),grid:result.grid,stops:result.stops,duration,startedAt:Date.now()};persist();await finishSpin();
}
async function finishSpin(){if(spinRunning||!state.pendingSpin)return;const owner=state,p=state.pendingSpin;spinRunning=true;lastWins=[];render(false);startReel();
 const start=performance.now(),remaining=Math.max(0,p.duration-(Date.now()-p.startedAt));
 const stopsAt=[Math.max(0,remaining-1200),Math.max(0,remaining-600),remaining];let stopped=[false,false,false],tick=0;
 while(state===owner){const elapsed=performance.now()-start;
 for(let col=0;col<3;col++){if(elapsed>=stopsAt[col]){for(let row=0;row<3;row++)state.reel[row*3+col]=p.grid[row*3+col];if(!stopped[col]){stopped[col]=true;play('reel_stop')}}else if(!settings.motion){for(let row=0;row<3;row++)state.reel[row*3+col]=cfg.reels[col][(tick+row+col*3)%cfg.reels[col].length]}}
 renderReels();if(elapsed>=remaining)break;tick++;await wait(Math.min(settings.motion?200:100,Math.max(1,remaining-elapsed)))}
 stopReel();if(state!==owner)return;tickClock();state.reel=p.grid.slice();lastWins=evaluate(state.reel,cfg.lines.five);const points=lastWins.reduce((n,w)=>n+cfg.score.spin[w.role],0);const receipt=lastWins.length?recordWins(lastWins.map(w=>w.role),p.id||String(p.startedAt)+':'+p.stops.join(',')):{jackpots:0};const jackpot=receipt.jackpots*cfg.score.jackpot;state.jackpotEarned=(state.jackpotEarned||0)+jackpot;addPoints(points+jackpot);if(lastWins.length){queueWinStory(lastWins,jackpot);play(jackpot?'jackpot':lastWins.some(w=>w.role==='S'||w.role==='X')?'rare_win':'slot_win');haptic(jackpot?'jackpot':lastWins.some(w=>w.role==='S'||w.role==='X')?'rare':points>=5000?'bonus':'win');celebrate(lastWins,points,jackpot)}if(state.remainingMs>0)state.rewardQueue.push(...lastWins.map(w=>({A:'a',J:'j',Q:'q',K:'k',X:'x',T:'t',S:'S',C:'C'})[w.role]));state.pendingSpin=null;spinRunning=false;persist();render(false);tell(lastWins.length?(jackpot?'JACKPOT +'+jackpot.toLocaleString()+' · TOTAL +'+(points+jackpot).toLocaleString()+' pt':lastWins.map(w=>roleName(w.role)+' ×3').join(' · ')+' +'+points.toLocaleString()+' pt'):t('noWin'),'slot');drainRewards();endCheck();}

// Original PAZSPIN audio pack. All assets local; playback requires a trusted interaction on iOS.
var audioReady=false, bgTrack=null, bgName=null, reelAudio=null, voices=new Map();
const BGM={home:'home_royal_garden',game:'game_card_carnival',fever:'fever_starlight_parade'};
function audioFile(name,group='sfx'){return './assets/audio/'+group+'/'+name+(group==='bgm'?'.m4a':'.wav')}
function audioElement(name,group='sfx'){const a=new Audio(audioFile(name,group));a.preload='auto';return a}
function safePlay(a){try{a.play()?.catch(()=>{})}catch{}}
function mutedScene(){return document.hidden||!$('worldModal').classList.contains('hidden')||!$('settingsModal').classList.contains('hidden')||!$('helpModal').classList.contains('hidden')}
function play(name){if(!audioReady||!settings.sfx||mutedScene()||typeof Audio==='undefined')return;const prior=voices.get(name);if(prior){prior.pause();prior.currentTime=0}const a=prior||audioElement(name);a.volume=name.startsWith('chain')?.34:.52;voices.set(name,a);safePlay(a)}
function stopReel(){if(reelAudio){reelAudio.pause();reelAudio.currentTime=0;reelAudio=null}}
function startReel(){if(!audioReady||!settings.sfx||mutedScene()||reelAudio||typeof Audio==='undefined')return;reelAudio=audioElement('reel_loop');reelAudio.loop=true;reelAudio.volume=.22;safePlay(reelAudio)}
function stopEffects(){stopReel();for(const a of voices.values()){a.pause();a.currentTime=0}}
function stopMusic(){if(bgTrack)bgTrack.pause()}
function startMusic(){if(!audioReady||!settings.bgm||mutedScene()||(finished&&$('modal').classList.contains('hidden'))||typeof Audio==='undefined'){stopMusic();return}const key=!$('modal').classList.contains('hidden')?'home':state?.fever>0?'fever':'game';if(bgName!==key||!bgTrack){stopMusic();if(!bgTrack){bgTrack=audioElement(BGM[key],'bgm');bgTrack.loop=true;bgTrack.volume=.25}else{bgTrack.src=audioFile(BGM[key],'bgm');bgTrack.load()}bgName=key}safePlay(bgTrack)}
function unlockAudio(){if(typeof Audio==='undefined')return;audioReady=true;startMusic();if(spinRunning)startReel()}
document.addEventListener('pointerdown',()=>{unlockAudio();play('ui_tap')},true);
document.addEventListener('pointerup',unlockAudio,true);
document.addEventListener('click',unlockAudio,true);
document.addEventListener('keydown',unlockAudio,true);
// PUZDEBI-style direct hit testing: do not snap across gaps or outside the board.
function pointerIndex(e){const board=$('board'),tile=document.elementFromPoint(e.clientX,e.clientY)?.closest('.tile');return tile&&board.contains(tile)?Number(tile.dataset.index):null}
function clearDragMarks(){for(const el of $('board').querySelectorAll('.tile'))el.classList.remove('dragging','target','drag-origin')}
$('board').addEventListener('pointerdown',e=>{if(e.button!==0||!playable()||busy||drag||finished)return;const from=pointerIndex(e);if(from===null)return;e.preventDefault();drag={from,x:e.clientX,y:e.clientY,moved:false,id:e.pointerId};$('board').setPointerCapture(e.pointerId);$('board').children[from]?.classList.add('drag-origin')});
$('board').addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.preventDefault();if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>8)drag.moved=true;if(drag.moved){const from=drag.from,to=pointerIndex(e);$('board').children[from]?.classList.add('dragging');for(const tile of $('board').querySelectorAll('.tile'))tile.classList.toggle('target',+tile.dataset.index===to&&to!==from&&!choice&&!isSpecial(state.board[to]))}});
$('board').addEventListener('pointerup',e=>{if(!drag||drag.id!==e.pointerId)return;const d=drag;drag=null;clearDragMarks();const moved=d.moved||Math.hypot(e.clientX-d.x,e.clientY-d.y)>8;if(moved){const to=pointerIndex(e);if(to!==null&&to!==d.from&&!choice&&!isSpecial(state.board[d.from])&&!isSpecial(state.board[to]))exchange(d.from,to);else{if(!choice)selected=null;renderBoard()}}else boardTarget(d.from);endCheck()});
function cancelDrag(e){if(!drag||e.pointerId!==drag.id)return;drag=null;clearDragMarks();if(!choice)selected=null;renderBoard();endCheck()}
$('board').addEventListener('pointercancel',cancelDrag);$('board').addEventListener('lostpointercapture',cancelDrag);
$('worldBtn').onclick=async()=>{tickClock();stopMusic();stopEffects();const mod=await import('./world.js?v=6');await mod.openWorld();};window.addEventListener('pazpy-world-close',()=>{clockLast=performance.now();startMusic();if(spinRunning)startReel();endCheck();scheduleAutoSpin()});$('autoBtn').onclick=()=>{if(!playable())return;state.autoSpin=!state.autoSpin;if(!state.autoSpin&&autoTimer){clearTimeout(autoTimer);autoTimer=null}persist();render(!drag);scheduleAutoSpin()};function openSettings(){tickClock();$('settingsModal').classList.remove('hidden');stopMusic();stopEffects()}$('settingsBtn').onclick=()=>{if(finished||state.remainingMs<=0)return;openSettings()};$('homeSettings').onclick=openSettings;$('closeSettings').onclick=()=>{clockLast=performance.now();$('settingsModal').classList.add('hidden');startMusic();if(spinRunning)startReel();endCheck();scheduleAutoSpin()};for(const k of Object.keys(defaults)){const el=$(k);if(el)el.onchange=()=>{settings[k]=el.type==='checkbox'?el.checked:el.value;saveSettings()}}$('resetBtn').onclick=()=>{if(busy||state.pendingSpin)return;newGame();$('settingsModal').classList.add('hidden');startMusic()};$('resultHome').onclick=()=>{if(!finished)return;clearCelebration();stopHaptic();stopEffects();$('resultModal').classList.add('hidden');$('modal').classList.remove('hidden');$('resumeBtn').hidden=true;lastWins=[];render();startMusic()};$('newBtn').onclick=newGame;$('againBtn').onclick=newGame;$('resumeBtn').onclick=()=>{state.autoSpin=true;persist();clockLast=performance.now();$('modal').classList.add('hidden');render();startMusic();if(state.pendingSpin)finishSpin();drainRewards();endCheck()};
async function share(){const text=t('shareText').replace('{score}',state?.score?.toLocaleString()||'0');if(navigator.share){try{await navigator.share({text,url:location.href})}catch{}}else{try{await navigator.clipboard.writeText(text+' '+location.href);tell(settings.lang==='ja'?'コピーしました':'Copied')}catch{tell(text)}}}$('shareBtn').onclick=share;$('resultShare').onclick=share;
for(const s of SYMBOLS){const hero=document.createElement('div');hero.className='hero';hero.style.setProperty('--x',pos5[s][0]+'%');hero.style.setProperty('--y',pos5[s][1]+'%');$('heroes').append(hero)}
let fitFrame=null;
try{const old=JSON.parse(localStorage.getItem('ps-timed-game-v1'));if(old&&Number.isFinite(old.remainingMs)&&old.remainingMs>=0&&Array.isArray(old.board)&&old.board.length===36&&Array.isArray(old.reel)&&old.reel.length===9){state={...old,startBest:Number.isFinite(old.startBest)?old.startBest:(+localStorage.getItem('ps-timed-best-v1')||0),autoSpin:!!old.autoSpin,rewardQueue:old.rewardQueue||[]};if(old.queue?.length){state.rewardQueue.push(...old.queue.map(r=>({A:'a',J:'j',Q:'q',K:'k',X:'x',T:'t',S:'S',C:'C'})[r]).filter(Boolean));state.queue=[]}if(old.wands){state.rewardQueue.push(...Array(old.wands).fill('t'));state.wands=0}if(!old.scoreSchema){const legacy={A:400,J:400,Q:400,K:400,X:1200,S:1000,T:600,C:800};state.score+=(old.pending?legacy[old.pending]||0:0)+(old.queue||[]).reduce((n,r)=>n+(legacy[r]||0),0);state.scoreSchema=2;persist()} if(old.matchSchema!==3){state.board=state.board.map(v=>v==='X'?'C':v);if(matches(state.board,6).length||!hasMove(state.board,6))state.board=newBoard();state.matchSchema=3;persist()} if(old.creditSchema!==1){state.creditSchema=1;state.lastChain=0;state.lastCredit=0;delete state.gauge;persist()} $('resumeBtn').hidden=false}else state=makeState()}catch{state=makeState()}applySettings();render();scheduleFit();

// Resize only the artwork areas when browser chrome or a safe-area inset reduces the visible height.
function fitGame(){/* CSS flex and grid use the available viewport, preserving full width. */}
function scheduleFit(){if(fitFrame)cancelAnimationFrame(fitFrame);fitFrame=requestAnimationFrame(()=>{fitFrame=null;fitGame()})}
window.addEventListener('resize',scheduleFit);
window.visualViewport?.addEventListener('resize',scheduleFit);

setInterval(tickClock,100);
document.addEventListener("visibilitychange",()=>{clockLast=performance.now();persist();if(document.hidden){stopHaptic();stopMusic();stopEffects()}else{startMusic();if(spinRunning)startReel();endCheck();scheduleAutoSpin()}});
window.addEventListener("pagehide",()=>{tickClock();persist()});

// Opening animation: the seven PAZPY run in and flip into the title.
try{playIntro({reduce:!!settings.motion})}catch(error){console.warn('intro skipped',error)}
