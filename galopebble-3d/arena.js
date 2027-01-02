// Original courts rendered once per venue. All coordinates use the match's logical view.
const drawArena = (() => {
  const W = 1200, H = 780, cache = new Map();
  const looks = [
    { // Sunny Savanna
      sky:['#2fa8ff','#7ad7ff','#ffe9a3'], ground:['#f9cf72','#f3b155','#e8964a'], turf:['#62d24e','#4cc24a','#35a94a'],
      edge:'#37a94e', rim:'#8ae96a', ink:'#ffffff'
    },
    { // Pop Night Stadium
      sky:['#2a2b8f','#6a4fe0','#ff86c8'], ground:['#4a3da6','#322b7a','#221f58'], turf:['#48c95a','#35b452','#259c47'],
      edge:'#2a8e46', rim:'#7ff08a', ink:'#ffffff'
    },
    { // Tropical Lagoon
      sky:['#2fd0ff','#9af5ff','#fff8c4'], ground:['#8fe36b','#63cf74','#4abf74'], turf:['#5fd95a','#46c74f','#2eaf4a'],
      edge:'#24974d', rim:'#8ff08a', ink:'#ffffff'
    }
  ];
  function build(k) {
    const image = document.createElement('canvas');
    image.width=W; image.height=H;
    const c=image.getContext('2d'), p=looks[k];
    let seed=95549+133*k;
    const rand=()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
    const pick=arr=>arr[Math.floor(rand()*arr.length)];
    function gradient(x,y,u,v,colors){
      const g=c.createLinearGradient(x,y,u,v);
      colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g;
    }
    function box(x,y,w,h,col){c.fillStyle=col;c.fillRect(x,y,w,h)}
    function oval(x,y,rx,ry,col,rot=0){c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,Math.PI*2);c.fill()}
    function poly(points,col){c.fillStyle=col;c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.fill()}
    function path(points,col,width=1){c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.strokeStyle=col;c.lineWidth=width;c.stroke()}
    function hill(y,height,fill,frequency){
      const pts=[[0,120]];
      for(let x=0;x<=W;x+=12)pts.push([x,y+height*(Math.sin(x*frequency+seed%9)*.55+Math.cos(x*frequency*2.4)*.25)+rand()*2]);
      pts.push([W,120]);poly(pts,fill);
    }
    function cloud(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s);c.globalAlpha=.9;
      oval(0,0,26,10,'#ffffff');oval(-16,4,16,8,'#ffffff');oval(17,3,18,8,'#ffffff');oval(4,-7,16,10,'#ffffff');
      c.globalAlpha=1;c.restore();
    }
    function acacia(x,y,s,color) {
      c.save();c.translate(x,y);c.scale(s,s);
      poly([[-1,0],[-1,-15],[-10,-23],[-7,-23],[1,-18],[6,-25],[8,-24],[2,-14],[3,0]],color);
      [[-12,-23,9,2.3],[-4,-26,12,3.7],[8,-25,11,3.4],[14,-22,6,2.8]].forEach(([a,b,r,h])=>oval(a,b,r,h,color));
      c.restore();
    }
    function boulder(x,y,s,colors) {
      c.save();c.translate(x,y);c.scale(s,s);
      oval(3,3,10,3,'#1f3a2244');
      poly([[-9,0],[-7,-6],[-2,-9],[5,-7],[9,-2],[7,1],[0,3]],colors[0]);
      poly([[-9,0],[-7,-6],[-2,-9],[2,-4],[-1,1]],colors[1]);
      poly([[2,-4],[-2,-9],[5,-7],[9,-2]],colors[2]);c.restore();
    }
    function floodlights(x,y,s){
      c.save();c.translate(x,y);c.scale(s,s);
      path([[-4,57],[-2,3],[3,3],[6,57]],'#eef2ff',3.4);
      box(-20,-6,40,13,'#ffd84d');
      for(let i=0;i<5;i++)for(let j=0;j<2;j++)box(-17+i*7,-4+j*5,5,4,'#fffbe0');
      const glow=c.createRadialGradient(0,1,2,0,1,64);glow.addColorStop(0,'#fff6b899');glow.addColorStop(.5,'#ffe68033');glow.addColorStop(1,'#ffe68000');box(-64,-63,128,128,glow);c.restore();
    }
    function spectators(y,rows,palette){
      for(let j=0;j<rows;j++){
        box(0,y+j*8,W,8,j%2?'#5b49c9':'#6a58dd');
        for(let x=2;x<W;x+=8){
          if(rand()<.06)continue;
          const shade=pick(palette);
          oval(x+rand()*1.5,y+j*8+4.5,3.2,3.2,shade);oval(x+1.2,y+j*8+2.6,2,2,'#ffe0b8');
        }
        // bunting flags on every second row
        if(j%2===0)for(let x=6;x<W;x+=34)poly([[x,y+j*8+8],[x+9,y+j*8+8],[x+4.5,y+j*8+14]],pick(palette));
      }
    }
    function frond(x,y,s,col){
      c.save();c.translate(x,y);c.scale(s,s);
      for(let n=0;n<7;n++){
        c.save();c.rotate((n-3)*.48);
        c.beginPath();c.moveTo(0,1);c.quadraticCurveTo(-6,-11,-1,-22-rand()*9);c.quadraticCurveTo(6,-10,0,1);c.fillStyle=col;c.fill();c.restore();
      }c.restore();
    }
    function flower(x,y,col,r=2.6){
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2;oval(x+Math.cos(a)*r*.8,y+Math.sin(a)*r*.8,r*.7,r*.7,col)}
      oval(x,y,r*.55,r*.55,'#fff59a');
    }

    // ---- Sky & ground base ----
    box(0,0,W,H,gradient(0,0,0,H,p.ground));
    box(0,0,W,96,gradient(0,0,0,96,p.sky));

    if(k===0){
      // Sunny savanna: bright blue sky, warm sun, clouds and acacias.
      const glow=c.createRadialGradient(880,34,8,880,34,96);glow.addColorStop(0,'#fffde0ff');glow.addColorStop(.35,'#fff3a088');glow.addColorStop(1,'#fff3a000');
      box(760,-40,240,180,glow);
      oval(880,34,30,30,'#fff36b');oval(880,34,23,23,'#fffbd0');
      cloud(180,30,1.15);cloud(470,20,.85);cloud(640,42,.62);cloud(1070,24,1.0);
      hill(58,16,'#ffc76a',.008);hill(76,13,'#f2a34f',.015);
      for(let i=0;i<34;i++)acacia(rand()*W,70+rand()*19,.14+rand()*.34,pick(['#c47a3f','#a96434']));
      hill(89,7,'#d8863e',.029);
      [[40,94,1.7],[192,91,.66],[439,88,.63],[810,89,.52],[1082,92,1.23],[1164,95,1.66]].forEach(([x,y,s])=>acacia(x,y,s,'#6e4428'));
      // warm flying birds
      for(const [x,y,s] of [[300,26,1],[560,36,.8],[700,18,.7],[1010,44,.9]])path([[x-8*s,y],[x,y-5*s],[x+8*s,y]],'#5b7fa6',1.6);
    }else if(k===1){
      // Pop night stadium: purple-pink sky, bright confetti stars, colourful crowd.
      for(let i=0;i<130;i++){const x=rand()*W,y=rand()*46;oval(x,y,rand()*1.6+.6,rand()*1.6+.6,pick(['#fff6a8','#ff9ed8','#8ff4ff','#ffffff']))}
      const palette=['#ff6b8b','#ffd166','#5ee7ff','#9d7bff','#7bf1a8','#ff9a4d','#ffffff'];
      spectators(46,5,palette);
      for(const x of [44,353,844,1154])floodlights(x,13,.75);
      path([[0,42],[185,47],[387,39],[595,45],[797,40],[1010,48],[1200,42]],'#c6b5ff',2);
      cloud(310,24,.9);cloud(900,20,.75);
    }else{
      // Tropical lagoon: turquoise water, waterfall, rainbow and flowers.
      cloud(220,26,1.1);cloud(560,18,.8);cloud(1010,30,.95);
      // rainbow
      const rainbow=['#ff5a6e','#ffa14d','#ffe15a','#6ee36a','#4fc9ff','#a98bff'];
      rainbow.forEach((col,i)=>{c.strokeStyle=col;c.lineWidth=5;c.beginPath();c.arc(425,96,92-i*5,Math.PI*1.08,Math.PI*1.92);c.stroke()});
      hill(46,26,'#63d878',.007);hill(62,15,'#34b97a',.014);
      for(let i=0;i<170;i++){const x=rand()*W,y=56+rand()*28;oval(x,y,8+rand()*23,7+rand()*11,pick(['#3fd27e','#2bb673','#55dd86']))}
      poly([[716,84],[724,54],[762,49],[783,31],[868,37],[892,62],[940,90]],'#2f8f68');
      poly([[752,82],[761,53],[781,34],[811,36],[806,83]],'#79c98f');
      poly([[797,37],[832,38],[836,82],[850,92],[778,92],[793,78]],gradient(0,36,0,92,['#ffffff','#8ee9ff','#d9fbff']));
      for(let i=0;i<14;i++){let x=800+rand()*30;path([[x,42+rand()*12],[x-2,81+rand()*7]],'#ffffffcc',1.4)}
      oval(814,91,64,7,'#c9fbffcc');oval(814,94,46,4,'#ffffffcc');
      for(let i=0;i<54;i++){let x=rand()*W;if(x<752||x>866)frond(x,92+rand()*7,.45+rand()*.75,pick(['#1f9a5c','#2bb66a','#3fca74']))}
    }

    // ---- Outer sideline canvas / service track ----
    for(let i=0;i<620;i++){
      const x=rand()*W,y=98+rand()*682;
      if(x>62&&x<1138&&y<712&&y>80)continue;
      if(k===1){if(i%3===0)oval(x,y,2,2,pick(['#ff8fd0','#8ff4ff','#ffe680','#b8a4ff']));else box(x,y,2,1,'#ffffff18');continue}
      if(i%17===0)boulder(x,y,.45+rand()*.88,k===0?['#e5a05a','#ffc47c','#ffe0a6']:['#3fa85a','#75d47f','#a6efa0']);
      else if(i%5===0&&k===2)frond(x,y,.25+rand()*.5,pick(['#3fc66a','#5fdc7c','#2aa85e','#7be88f']));
      else if(k===0){const m='#ffe39a88',h=2+rand()*5;path([[x-2,y-h],[x,y],[x+2,y-h*1.25]],m,1)}
      else {const m='#eaffb088',h=2+rand()*5;path([[x-2,y-h],[x,y],[x+2,y-h*1.25]],m,1)}
    }
    if(k===1)spectators(712,8,['#ff6b8b','#ffd166','#5ee7ff','#9d7bff','#7bf1a8','#ffffff']);
    // confetti dots sparsely on the grass outside
    for(let i=0;i<70;i++){const x=rand()*W,y=695+rand()*80;if(y<712&&k===1)continue;oval(x,y,1.6,1.6,pick(['#ff6b8b','#ffe15a','#5ee7ff','#ffffff','#7bf1a8']))}

    // ---- Pitch slab ----
    box(65,84,1070,606,'#17301f33');
    box(68,87,1064,600,p.edge);
    box(73,91,1054,592,p.rim);
    box(77,95,1046,584,gradient(70,96,1130,672,p.turf));
    // mown stripes (vivid alternating bands) - static to avoid sparkle
    for(let j=0;j<12;j++)if(j%2===0)box(77+j*87.2,95,87.2,584,'#eaff8f2e');
    // grass grain
    for(let i=0;i<14000;i++){
      const x=78+rand()*1044,y=96+rand()*582;
      box(x,y,rand()*1.7+.5,.65+rand()*.7,i%2?'#e8ffb540':'#0f5a2a22');
    }
    // sunny glow + gentle corner shade
    const light=c.createRadialGradient(k===0?900:600,150,30,k===0?900:600,150,1000);
    light.addColorStop(0,'#fff6a633');light.addColorStop(.6,'#ffffff00');light.addColorStop(1,'#0c5a3a33');
    box(77,95,1046,584,light);
    // cute daisies in the grass margin (outside the lines)
    if(k!==1)for(let i=0;i<26;i++){
      const x=104+rand()*992,y=rand()<.5?101+rand()*8:657+rand()*8;
      flower(x,y,pick(['#ffffff','#ffe15a','#ff9ec4']),2.2);
    }

    // ---- Crisp white lines with a soft drop shadow ----
    function lines(offset,color,width){
      c.save();c.translate(offset,offset*1.3);
      c.strokeStyle=color;c.lineWidth=width;c.lineJoin='round';
      c.strokeRect(100,100,1000,565);
      path([[600,100],[600,665]],color,width);
      c.beginPath();c.ellipse(600,382.5,66,66,0,0,2*Math.PI);c.stroke();
      oval(600,382.5,3.6,3.6,color);
      for(const left of [true,false]){
        c.save();if(!left){c.translate(W,0);c.scale(-1,1)}
        path([[100,240],[248,240],[248,525],[100,525]],color,width);
        path([[100,300],[160,300],[160,465],[100,465]],color,width);
        c.beginPath();c.arc(209,382.5,64,-.915,.915);c.stroke();
        oval(209,382.5,3.6,3.6,color);
        for(const bottom of [false,true]){
          const cy=bottom?665:100;
          c.beginPath();c.arc(100,cy,10,bottom?-Math.PI/2:0,bottom?0:Math.PI/2);c.stroke();
        }
        c.restore();
      }
      c.restore();
    }
    lines(1.6,'#0a4a2a55',3.4);
    lines(0,p.ink,2.8);

    // ---- Pop goal nets painted flat (3D frames stand on top) ----
    for(const left of [true,false]){
      c.save();if(!left){c.translate(W,0);c.scale(-1,1)}
      poly([[100,327.5],[79,320],[79,445],[100,437.5]],'#0b3d2466');
      poly([[100,327.5],[80,321],[80,444],[100,437.5]],left?'#ffd54f':'#6ff3ea');
      poly([[100,330],[82,324],[82,441],[100,435]],'#ffffffd9');
      c.save();c.beginPath();c.moveTo(100,327.5);c.lineTo(80,321);c.lineTo(80,444);c.lineTo(100,437.5);c.closePath();c.clip();
      for(let y=322;y<=444;y+=7)path([[101,y],[79,y+(y-382.5)*.1]],'#2aa35fcc',1.2);
      for(let x=80;x<=100;x+=4.5)path([[x,321],[x,445]],'#2aa35fcc',1.2);
      c.restore();
      path([[100,327.5],[80,321],[80,444],[100,437.5]],'#ffffff',2.6);
      path([[100,327.5],[100,437.5]],'#ffffff',3.4);
      c.restore();
    }
    // corner flags painted base shadow + tiny painted flag (3D flags stand above)
    for(const x of [100,1100])for(const y of [100,665]){
      oval(x,y+2,5,2.2,'#0a3d2255');
      path([[x,y],[x,y-11]],'#ffffff',1.8);
      poly([[x,y-11],[x+8,y-8.5],[x,y-6]],x<600?'#ff9f1c':'#16d1c8');
    }
    return image;
  }
  return function drawArena(ctx,venue=0){
    const key=[0,1,2].includes(+venue)?+venue:0;
    if(!cache.has(key))cache.set(key,build(key));
    ctx.drawImage(cache.get(key),0,0,W,H);
  };
})();
window.drawArena=drawArena;
