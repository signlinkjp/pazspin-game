// Original illustrated field guide. Coordinates describe a right-facing silhouette.
(() => {
  const species = [
    ['cat','#f0be61','#b28240',33,12,28, 27,-9, .86], // cheetah
    ['lion','#d8a659','#986534',31,16,24, 26,-8, 1.04],
    ['cat','#ec8d3c','#a85628',32,16,24, 27,-8, 1.04],
    ['cat','#e9b655','#ac792e',32,14,24, 27,-9, .94],
    ['wolf','#a8ac9e','#616c69',29,14,26, 26,-12, 1],
    ['fox','#e98038','#a14c2c',26,12,21, 23,-9,.84],
    ['dog','#ad7951','#684b3e',28,14,22,25,-8,.94],
    ['horse','#ad6642','#6e402f',30,15,29,28,-20,1.02],
    ['horse','#e7e2cf','#a39e91',29,15,28,26,-17,1],
    ['deer','#b78057','#78543e',26,12,28,24,-15,.90],
    ['giraffe','#deb467','#ae813f',26,13,33,26,-36,.79],
    ['elephant','#99a6a3','#677778',32,20,20,26,-8,1.12],
    ['rhino','#9ba69b','#67766e',33,17,19,27,-6,1.05],
    ['hippo','#a98d91','#715e68',32,19,14,25,-4,1.04],
    ['bear','#986c49','#614637',29,18,20,25,-7,1.05],
    ['ape','#687176','#41494d',23,18,17,20,-12,1.06],
    ['roo','#c89767','#8c654a',24,14,22,24,-20,.99],
    ['rabbit','#c6aa8b','#90745e',20,13,12,18,-9,.86],
    ['boar','#9c7d62','#6c5141',28,16,17,25,-5,1.01],
    ['turtle','#929755','#646d43',26,14,8,25,2,.98]
  ];
  const paths = new Map();
  function path(shape) {
    if (!paths.has(shape)) paths.set(shape,new Path2D(shape));
    return paths.get(shape);
  }
  const commonBody = 'M-1 -.26 Q-.93 -.96 -.57 -1 Q-.14 -.85 .15 -.92 Q.55 -1.22 .84 -.72 Q1.1 -.23 .91 .22 Q.65 .85 .39 .88 Q-.02 .56 -.28 .72 Q-.56 1.04 -.79 .7 Q-1.08 .34 -1 -.26Z';
  const heavyBody = 'M-1 -.15 Q-.98 -.72 -.74 -.91 Q-.45 -1.16 .1 -.97 Q.69 -1.2 .89 -.67 Q1.12 -.12 .92 .54 Q.7 1.01 .32 .92 Q-.04 .99 -.37 .92 Q-.98 .96 -1 -.15Z';
  function drawAnimal(c,id,x,y,size,heading=0,phase=0,speed=0,touch=0) {
    const s=species[id]; if (!s || !size) return;
    const [kind,coat,shade,L,H,legs,hx,hy,headScale]=s;
    const outline='#343a32', cream='#f1e0bc', hoof='#453f39';
    const hopping=id===16||id===17, heavy=id>=11&&id!==16&&id!==17;
    const move=Math.min(1,Math.abs(speed)), swing=Math.sin(phase)*move;
    const {stride,stance,gallop}=gait(id,move);
    const hop=hopping?footCycle(id,phase,move,false,false).lift*move:0;
    const extension=Math.cos(phase-1.4)*gallop;
    const scale=size/103;
    const side=Math.abs(Math.cos(heading));
    const bearing=Math.sin(heading);
    const facing=Math.cos(heading)<0?-1:1;
    c.save();c.translate(x,y);
    c.scale(scale*facing,scale);
    c.transform(.52+.48*side,.54*bearing,0,1,0,0);
    c.scale(1+extension*(id===0?.2:.056),1);
    c.lineJoin='round';c.lineCap='round';
    const q=(d,color,edge,width=1)=>{const p=path(d); if(color){c.fillStyle=color;c.fill(p);} if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(p);}};
    const oval=(a,b,rx,ry,col,rot=0)=>{c.beginPath();c.ellipse(a,b,rx,ry,rot,0,Math.PI*2);c.fillStyle=col;c.fill();};
    const stroke=(points,col,width)=>{c.beginPath();c.moveTo(...points[0]);for(let n=1;n<points.length;n++) c.lineTo(...points[n]); c.lineWidth=width;c.strokeStyle=col;c.stroke();};
    c.translate(0,-2-hop*10-(hopping?0:Math.abs(swing)*(heavy?1.55:3.6)));
    c.rotate(-.036*extension + (hopping?-.045*hop:.018*swing));
    // The tail bends from its root; its tip follows body pitch.
    c.save();c.translate(-L*.81,-H*.21);c.rotate(swing*.25+extension*.09);
    if(id===0){
      // cheetah: whip-long ringed tail with a big cream tuft
      q('M2 0 C-10 2 -18 20 -32 29 Q-46 37 -54 26 Q-58 18 -50 10',null,coat,3.2);
      oval(-34,25,2.2,3.4,hoof,-.5);oval(-47,33,2,3,hoof,-.4);oval(-55,22,2,2.6,hoof,-.2);
      oval(-52,10,5.2,5.6,cream,-.3);oval(-56,4,3.6,4.2,cream,-.3);
    }else if(id<4){
      q('M1 0 C-10 3 -14 18 -26 16 Q-33 14 -32 6',null,coat,3.6);
      if(id===1){oval(-32,6,3.7,5.4,hoof,-.35);oval(-35,2,2.6,3.6,hoof,-.3);}
      else q('M-30 13 Q-33 11 -32 6',null,hoof,3.6);
    }else if(id>=4&&id<=6){
      q('M2 -2 Q-11 -2 -20 -12 Q-21 -5 -29 -8 Q-25 5 -15 8 Q-7 10 3 4Z',coat);
      q('M-20 -12 Q-21 -5 -29 -8 Q-25 1 -20 4 L-16 3 L-18 -1 L-15 -2Z',id===5?cream:shade);
    }else if(id===7||id===8) q('M3 -6 Q-7 -9 -10 2 Q-12 12 -17 18 Q-5 18 -3 10 Q0 6 3 -6Z',hoof);
    else if(id===16) q('M5 -6 Q-7 2 -16 12 Q-30 23 -45 23 Q-26 28 -12 19 L6 6Z',coat);
    else if(id===9||id===17)oval(-3,-4,5,4,cream,-.45);
    else if(id!==19&&id!==15&&id!==14){ q('M2 -2 Q-5 4 -6 17',null,shade,2);if(id===10||id===11)oval(-6,17,2.2,4,hoof); }
    c.restore();
    function limb(front,far){
      const hoofed=id>=7&&id<=10, arm=id===15&&front;
      let a=(front?.62:-.65)*L+(far?-2:0), b=(front?.10:.12)*H;
      const cycle=footCycle(id,phase,move,front,far);
      const step=cycle.reach*stride*stance*Math.min(1,move*3.5)*103/size;
      const lift=cycle.lift*(heavy?5:8+8*gallop)*Math.min(1,move*3);
      const end=H*.55+legs-(far?3:0);
      const lateral=(far?1:-1)*bearing*9*facing;
      const swingX=step+lateral;
      const kick=front&&!far?touch:0;
      const knee=[a+(front?-2:7)+swingX*.42+(front?-1:1)*lift*.43,b+(end-b)*.48-lift*.25];
      const ankle=[a+swingX+kick*12,end-lift-3-kick*4];
      if(hopping&&!front){knee[0]=a+12+hop*7;knee[1]-=hop*5;ankle[0]=a+step*.75-hop*8;ankle[1]-=hop*4;}
      if(id===16&&front){knee[0]=a+5;knee[1]=b+7;ankle[0]=a+10;ankle[1]=b+9;}
      if(arm){knee[0]+=5;ankle[0]+=12;}
      const width=id===11?8:arm?8:heavy?6.4:hoofed?4.5:4.8;
      const col=far?shade:coat;
      stroke([[a,b],knee],col,width*1.35);const hock=[knee[0]*.45+ankle[0]*.55+(front?1:-5),knee[1]*.4+ankle[1]*.6];
      stroke([knee,hock,ankle],col,width*.85);
      oval(a,b+3,width*.92,width*1.4,col);
      if(!far)stroke([[knee[0]-width*.29,knee[1]+1],[ankle[0]-width*.23,ankle[1]-1]],shade,1.05);
      const footWidth=(hopping&&!front?6.3:hoofed?3:arm?4.4:width*.67);
      oval(ankle[0]+footWidth*.38,ankle[1]+1,footWidth,hoofed?2.5:2.6,hoofed||id===5?hoof:col);
    }
    limb(false,true);limb(true,true);
    c.save();c.scale(L,H);
    const body=path(heavy?heavyBody:commonBody);
    // A gradient is created in normalized torso space so highlights track each animal.
    const g=c.createLinearGradient(0,-1,0,1);g.addColorStop(0,coat);g.addColorStop(.54,coat);g.addColorStop(1,shade);
    c.fillStyle=g;c.fill(body);c.clip(body);c.scale(1/L,1/H);
    if(id===0||id===3||id===10){
      for(let j=0;j<4;j++)for(let i=0;i<9;i++){
        const xx=-L+i*7+(j%2)*3, yy=-H+1+j*6+Math.sin(i*3+j)*1.4;
        if(id===10){oval(xx,yy,3.5,2.9,'#976133',i*.8);}
        else{oval(xx,yy,1.85,1.28,hoof,i*.7);if(id===3)oval(xx+.3,yy, .82,.55,coat);}
      }
    }
    if(id===8||id===2){
      for(let i=0;i<9;i++){
        c.save();c.translate(i*8-L-3,-H-2);c.rotate((i-4)*-.045);
        q('M-2 -1 Q0 10 -3 17 Q3 12 4 -1Z',id===8?'#383d3c':'#554535');c.restore();
      }
    }
    if(id===4||id===6||id===18)q('M-36 -7 Q-19 -21 10 -18 L26 -8 Q13 -9 8 -3 L3 -7 L-2 -2 L-7 -6 L-16 -2Z',shade);
    if(id===19){
      oval(0,-3,28,15,'#616c42');
      for(let j=0;j<3;j++)for(let i=0;i<5;i++){
        c.save();c.translate(-24+i*11+(j%2)*5,-14+j*9);q('M-5 -3 L0 -5 L5 -3 L5 2 L0 4 L-5 2Z',j===0?'#b1ac63':'#91944e');c.restore();
      }
    }
    if(id===11||id===12)q('M-20 -9 Q-14 -4 -17 4 M12 -9 Q8 -2 14 5 M16 -9 Q12 -3 16 1',null,shade,1.1);
    c.restore();
    limb(false,false);limb(true,false);
    // Neck treatments distinguish upright grazers from low-slung predators.
    if(id===7||id===8||id===9||id===10||id===16){
      q('M8 2 Q15 -7 19 -18 L23 -25 L30 -24 Q29 -7 22 3Z',coat);
      if(id===10){q('M15 -7 L22 -43 L29 -40 L26 -10 L21 2Z',coat);q('M18 -15 L20 -26 M21 -29 L23 -35',null,'#986233',3.3);}
      if(id===7||id===8)q('M9 -8 Q14 -13 19 -24 L26 -27 L22 -17 L17 -14 L18 -12 L12 -9Z',hoof);
      if(id===8)for(let k=0;k<5;k++){const t=k/4,px=13+t*10.5,py=-12-t*8.5;q(`M${px-2.4} ${py+2} L${px+2.8} ${py+2} L${px-1.6} ${py-13.5}Z`,k%2?'#383b46':'#fbf7ea');}
    }
    c.save();c.translate(hx+touch*3,hy+touch*(id===10?3:6)+swing*1.5);c.rotate(swing*(heavy?.018:.055));c.scale(headScale,headScale);
    const pointEar='M-7 -5 L-9 -16 Q-5 -16 0 -8Z';
    if(id===1){
      // giant sunburst mane crown
      for(let k=0;k<14;k++){const a=k/14*Math.PI*2,r1=(k%2?28:25.5);c.beginPath();c.moveTo(-3+Math.cos(a-.22)*17,-1+Math.sin(a-.22)*17);c.lineTo(-3+Math.cos(a)*r1,-1+Math.sin(a)*r1);c.lineTo(-3+Math.cos(a+.22)*17,-1+Math.sin(a+.22)*17);c.closePath();c.fillStyle=k%2?'#b26a1f':'#d18c34';c.fill();}
      oval(-3,-1,20,20,'#8a5320');oval(-3,-1,16.5,16.5,'#c07a2a');
    }
    if(id===11){
      oval(2,-1,13,13,coat);q('M9 -4 Q19 -5 17 8 Q16 21 24 17 Q26 24 18 24 Q10 23 10 8Z',coat);
      q('M8 7 Q13 15 19 11 Q14 19 7 12Z',cream);
      q('M0 -8 Q-15 -18 -15 -4 Q-15 5 -8 9 Q-2 11 2 -2Z',shade);q('M-4 -9 Q-12 -10 -12 -2',null,coat,1.5);
    }else if(id===12||id===13||id===18){
      oval(1,0,13,10,coat);oval(11,4,10,id===13?7:5,coat);
      oval(-4,-9,3.1,4,shade,-.4);oval(15,4,3.7,2.9,shade);
      if(id===12){q('M9 0 Q13 -3 14 -10 L16 -1Z',cream);q('M15 1 Q21 -2 23 -13 Q25 -6 21 3Z',cream);}
      if(id===18)q('M11 7 Q17 8 19 2 Q19 12 12 10Z',cream);
    }else if(id===19){
      oval(4,0,10.3,6.5,coat);q('M5 3 Q10 5 13 2',null,shade,1);
    }else{
      if(id===17||id===16){
        oval(-3,-12,3.7,id===17?11:7.7,coat,-.35);oval(1,-10,3.1,id===17?12:8,coat,.15);
        oval(1,-13,1.3,id===17?7.5:4,'#ae7b65',.15);
      }else if(id===10||id===9){
        oval(-5,-7,5,2.7,coat,.4);oval(3,-9,4,2.5,coat,-.55);
        if(id===10){stroke([[-2,-8],[-3,-14]],shade,2.1);oval(-3,-15,2,1.8,hoof);}
        else{q('M-1 -9 Q-3 -15 -11 -18 L-14 -24 M-8 -17 L-6 -23 M-12 -20 L-17 -21',null,'#77624a',1.9);}
      }else if([4,5,7,8].includes(id)){
        q(pointEar,shade);q('M-2 -5 L1 -16 L5 -6Z',coat);q('M0 -8 L1 -13 L3 -7Z',shade);
      }else if(id===6){oval(-5,-6,5,7,shade,-.15);}
      else if(id!==15){oval(-5,-7,3.8,3.8,shade);oval(-4,-7,1.9,2,coat);}
      const muzzle=(id===7||id===8||id===10)?15:id>=4&&id<=6?15:id===15?9:10;
      oval(0,0,id===15?10:9,8.2,coat);
      c.save();c.scale(muzzle/12,1);
      q('M0 -5 Q7 -6 9 -1 L14 1 Q16 5 12 7 L5 8 Q0 7 -2 3Z',id===15?shade:coat);
      q('M3 5 Q7 7 14 4 Q14 8 6 8Z',id===15?shade:cream);oval(13,2,2.2,1.7,hoof);
      c.restore();
      if(id===0)q('M4 -3 Q5 0 8 3',null,hoof,1.15);
      if(id===2||id===8)q('M-5 -5 L-2 -3 L-6 -3Z M-6 0 L-2 1 L-6 2Z',hoof);
      if(id===15)q('M-5 -4 Q1 -8 7 -5 L7 -2 Q1 -4 -4 -1Z',shade);
    }
    const eyeX=id===11?7:id===19?7:4;
    oval(eyeX,-2.6,1.54,1.4,outline);oval(eyeX+.39,-3.05,.52,.51,'#fff4d9');
    c.restore();c.restore();
  }
  globalThis.drawAnimal=drawAnimal;
})();
