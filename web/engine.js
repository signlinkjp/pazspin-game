export const SYMBOLS=['A','J','Q','K','C'];
export const ALL=['A','J','Q','K','X','S','T','C'];
export const SPECIAL={a:'MIRAPY',j:'YOKOPY',q:'TATEPY',k:'BONPY',x:'JOPY',t:'STICKPY'};
export const isSpecial=s=>Object.hasOwn(SPECIAL,s);
export const pick=(a,rng=Math.random)=>a[Math.floor(rng()*a.length)];
// Orthogonally connected groups of >=3 identical tiles; diagonal-only contact is excluded.
export function matches(b,n){
 const size=b.length,seen=new Uint8Array(size),found=[];
 for(let i=0;i<size;i++){
  if(seen[i]||!SYMBOLS.includes(b[i]))continue;
  const symbol=b[i],group=[i];seen[i]=1;
  for(let k=0;k<group.length;k++){
   const j=group[k],x=j%n;
   if(x>0&&!seen[j-1]&&b[j-1]===symbol){seen[j-1]=1;group.push(j-1)}
   if(x<n-1&&j+1<size&&!seen[j+1]&&b[j+1]===symbol){seen[j+1]=1;group.push(j+1)}
   if(j>=n&&!seen[j-n]&&b[j-n]===symbol){seen[j-n]=1;group.push(j-n)}
   if(j+n<size&&!seen[j+n]&&b[j+n]===symbol){seen[j+n]=1;group.push(j+n)}
  }
  if(group.length>=3)found.push(...group)
 }
 return found
}
export function swap(b,i,j){const a=b.slice();[a[i],a[j]]=[a[j],a[i]];return a}
export function hasMove(b,n){for(let i=0;i<b.length;i++)if(!isSpecial(b[i]))for(let j=i+1;j<b.length;j++)if(!isSpecial(b[j])&&b[i]!==b[j]&&matches(swap(b,i,j),n).length)return true;return false}
export function newBoard(n=6,types=SYMBOLS,rng=Math.random){
 for(let attempt=0;attempt<200;attempt++){
  const b=[];let failed=false;
  for(let i=0;i<n*n;i++){
   const choices=types.filter(v=>{b[i]=v;return matches(b,n).length===0});
   if(!choices.length){failed=true;break}b[i]=pick(choices,rng)
  }
  if(!failed&&hasMove(b,n))return b
 }
 throw Error('board generation failed')
}
export function gravity(b,n,types=SYMBOLS,rng=Math.random){let out=b.slice();for(let x=0;x<n;x++){const col=[];for(let y=n-1;y>=0;y--)if(out[y*n+x]!=null)col.push(out[y*n+x]);for(let y=n-1;y>=0;y--)out[y*n+x]=col[n-1-y]??pick(types,rng)}return out}
export function cascade(board,n,types=SYMBOLS,rng=Math.random,first=null,limit=100){let b=board.slice(),waves=[];for(let k=0;k<limit;k++){const hit=k===0&&first?first:matches(b,n);if(!hit.length)break;waves.push({count:hit.filter(i=>SYMBOLS.includes(b[i])).length,indices:hit.slice(),board:b.slice(),groups:countGroups(b,hit,n)});for(const i of hit)b[i]=null;b=gravity(b,n,types,rng)}return {board:b,waves,overflow:matches(b,n).length>0}}
export function countGroups(board,indices,n){const hit=new Set(indices.filter(i=>SYMBOLS.includes(board[i]))),seen=new Set();let groups=0;for(const i of hit){if(seen.has(i))continue;groups++;const stack=[i];seen.add(i);for(const j of stack)for(const k of [j%n?j-1:-1,j%n<n-1?j+1:-1,j-n,j+n])if(hit.has(k)&&!seen.has(k)&&board[k]===board[j]){seen.add(k);stack.push(k)}}return groups}
export function effectCells(board,kind,index,n=6,target=null){const r=Math.floor(index/n),c=index%n;if(kind==='a')return board.flatMap((s,i)=>s==='A'?[i]:[]).concat(index);if(kind==='j')return Array.from({length:n},(_,x)=>r*n+x);if(kind==='q')return Array.from({length:n},(_,y)=>y*n+c);if(kind==='k')return Array.from({length:9},(_,z)=>(r+Math.floor(z/3)-1)*n+c+z%3-1).filter(i=>i>=0&&i<n*n&&Math.abs(i%n-c)<=1&&Math.abs(Math.floor(i/n)-r)<=1);if(kind==='x')return board.flatMap((s,i)=>s===target?[i]:[]).concat(index);return []}
export function placeRewards(board,rewards,rng=Math.random){const b=board.slice(),pending=[];let placed=[];for(const kind of rewards){const cells=b.flatMap((s,i)=>SYMBOLS.includes(s)?[i]:[]);if(!cells.length){pending.push(kind);continue}const index=cells[Math.floor(rng()*cells.length)];b[index]=kind;placed.push({kind,index})}return {board:b,pending,placed}}
export function shuffleNormals(board,n=6,rng=Math.random){for(let tries=0;tries<300;tries++){const fresh=newBoard(n,SYMBOLS,rng),candidate=board.map((s,i)=>isSpecial(s)?s:fresh[i]);if(!matches(candidate,n).length&&hasMove(candidate,n))return candidate}return board}
export function windowAt(reel,index){const len=reel.length;return [reel[(index+len-1)%len],reel[index%len],reel[(index+1)%len]]}
export function draw(reels,rng=Math.random){const stops=reels.map(r=>Math.floor(rng()*r.length));const cols=reels.map((r,i)=>windowAt(r,stops[i]));const grid=Array.from({length:9},(_,i)=>cols[i%3][Math.floor(i/3)]);return {stops,grid}}
export function evaluate(grid,lines){let wins=[];for(let l=0;l<lines.length;l++){const cells=lines[l].map(i=>grid[i]);let role=null;if(cells.every(s=>s==='X'))role='X';else if(cells.every(s=>s==='S'))role='S';else if(cells.every(s=>s==='T'))role='T';else if(cells.every(s=>s==='C'))role='C';else {const normal=cells.filter(s=>['A','J','Q','K'].includes(s));if(normal.length&&normal.every(s=>s===normal[0])&&cells.every(s=>s===normal[0]||s==='X'))role=normal[0]}if(role)wins.push({line:l,role,cells})}return wins}
export function scoreWaves(waves,score,fever=false){return waves.reduce((sum,w,i)=>sum+w.count*score.tile*score.chain[Math.min(i,score.chain.length-1)]*(fever?score.fever:1),0)}
export function addGauge(gauge,spins,removed,cost=12,cap=5){const allowed=(cap-spins)*cost+cost-1;const total=Math.max(0,Math.min(allowed,gauge+removed));const earned=Math.min(cap-spins,Math.floor(total/cost));return {gauge:Math.min(cost-1,total-earned*cost),spins:spins+earned}}

// A: each completed group of three waves in a single move or wand use grants one credit.
export function addChainCredits(spins,waves,source='move',every=3,cap=10){
 const requested=(source==='move'||source==='wand')?Math.floor(Math.max(0,waves)/every):0;
 const earned=Math.min(Math.max(0,cap-spins),requested);
 return {spins:spins+earned,earned,lost:requested-earned};
}

// Candidate recovery: normal player moves only; no carryover or effect feedback.
export function chainRecovery(waves,source='move',every=5){return source==='move'&&every>0?Math.floor(Math.max(0,waves)/every):0}
