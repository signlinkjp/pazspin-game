// Presentation only: no draws, credits, rewards, or scoring are performed here.
export const WIN_COLORS={A:'#4aa8ff',J:'#55dc74',Q:'#ff76bd',K:'#b06a3c',X:'#9d6bff',S:'#f0443c',T:'#ffcf24',C:'#c33cff'};
export const WIN_REWARDS={
 A:{title:'MIRAPY GET!',ja:'A全消去',en:'Clear all A'},
 J:{title:'YOKOPY GET!',ja:'横一列消去',en:'Clear row'},
 Q:{title:'TATEPY GET!',ja:'縦一列消去',en:'Clear column'},
 K:{title:'BONPY GET!',ja:'周囲3×3消去',en:'Clear 3×3'},
 X:{title:'JOPY GET!',ja:'好きな種類を全消去',en:'Clear chosen type'},
 S:{title:'FEVER!!',ja:'得点3倍',en:'Triple tile score'},
 T:{title:'STICKPY GET!',ja:'ブロック変換',en:'Convert a tile'},
 C:{title:'PURPIN BONUS',ja:'得点のみ',en:'Points only'}
};
export const WIN_NAMES={A:'ACE',J:'JACK',Q:'QUEEN',K:'KING',X:'JOKER',S:'SEVEN',T:'STICK',C:'PURPIN'};
const WIN_NAMES_JA={C:'パーピン'};
export function winCards(wins,score,jackpot=0,lang='ja'){
 const cards=wins.map(w=>({line:w.line,role:w.role,name:(lang==='ja'?WIN_NAMES_JA[w.role]:null)||WIN_NAMES[w.role],color:WIN_COLORS[w.role],points:score[w.role],reward:WIN_REWARDS[w.role].title,ability:WIN_REWARDS[w.role][lang==='en'?'en':'ja'],tier:w.role==='S'?'fever':w.role==='X'?'rare':score[w.role]>=5000?'bonus':'normal'}));
 if(jackpot)cards.push({line:wins.find(w=>w.role==='S')?.line??null,role:'JP',name:'JACKPOT',color:'#ffe67c',points:jackpot,reward:'JACKPOT!!',ability:lang==='ja'?'追加ボーナス':'Extra bonus',tier:'jackpot'});
 if(cards.length>1)cards.push({line:null,role:'SUMMARY',name:lang==='ja'?'獲得一覧':'WIN SUMMARY',color:'#ffe9a5',points:cards.reduce((n,c)=>n+c.points,0),reward:cards.map(c=>c.name+' +'+c.points.toLocaleString()).join(' · '),ability:lang==='ja'?'すべての成立役を獲得':'All winning lines awarded',tier:'summary'});
 return cards;
}
