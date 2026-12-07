// Original lightweight 3D character recipes. Coordinates are relative to each model's feet.
export const CHARACTERS=[
 ['A','エース','ACE','#3986ed','A','最初から解放','Available from the start'],
 ['J','ジャック','JACK','#49bd66','J','最初から解放','Available from the start'],
 ['Q','クイーン','QUEEN','#f273b4','Q','最初から解放','Available from the start'],
 ['K','キング','KING','#8b4a2b','K','最初から解放','Available from the start'],
 ['X','ジョーカー','JOKER','#c07bff','★','最初から解放','Available from the start'],
 ['S','セブン','SEVEN','#e8392f','7','最初から解放','Available from the start'],
 ['T','スティック','STICK','#ffcb2e','✦','最初から解放','Available from the start'],
 ['C','パーピン','PURPIN','#8b2ed6','◉','最初から解放','Available from the start'],
 ['a','ミラピー','MIRAPY','#3986ed','◇','AAAを初成立','First AAA win'],
 ['j','ヨコピー','YOKOPY','#f5f5f7','↔','JJJを初成立','First JJJ win'],
 ['q','タテピー','TATEPY','#f5f5f7','↕','QQQを初成立','First QQQ win'],
 ['k','ボンピー','BONPY','#22232b','✹','KKKを初成立','First KKK win'],
 ['x','ジョーピー','JOPY','#9662dc','✷','JOKER×3を初成立','First triple JOKER win'],
 ['t','スティッピー','STICKPY','#ffcb2e','✦','STICK×3を初成立','First triple STICK win']
].map(([id,ja,en,color,mark,unlockJa,unlockEn],i)=>({id,ja,en,color,mark,unlockJa,unlockEn,special:i>=8,slot:i}));
export const SPECIAL_ROLE={A:'a',J:'j',Q:'q',K:'k',X:'x',T:'t'};
export const DESCRIPTION={a:['通常Aをすべて消去','Clear all normal A tiles'],j:['自身の横一列を消去','Clear its row'],q:['自身の縦一列を消去','Clear its column'],k:['周囲3×3マスを消去','Clear a 3×3 area'],x:['選んだ通常1種類を全消去','Clear a chosen normal type'],t:['タップしたブロックの種類に変身','Become the tapped tile type']};
