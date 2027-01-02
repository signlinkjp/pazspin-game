// World coordinates are shared by ball physics, the ground texture and the aiming overlay.
function createPitch3D(canvas, turf) {
  const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});
  if(!gl)return null;
  const program=gl.createProgram();
  function shader(type,source){
    const object=gl.createShader(type);
    gl.shaderSource(object,source);
    gl.compileShader(object);
    if(!gl.getShaderParameter(object,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(object));
    gl.attachShader(program,object);
  }
  shader(gl.VERTEX_SHADER,`#version 300 es
  layout(location=0) in vec3 point;
  layout(location=1) in vec3 ax;
  layout(location=2) in vec3 ay;
  layout(location=3) in vec3 az;
  layout(location=4) in vec3 origin;
  layout(location=5) in vec4 pigment;
  layout(location=6) in vec3 localNormal;
  uniform vec4 camera;
  uniform vec2 viewport;
  out vec3 pos;
  out vec3 nrm;
  out vec4 color;
  void main(){
    pos=mat3(ax,ay,az)*point+origin;
    color=pigment;
    // Inverse-transpose trick for ellipsoids: columns are rotated/scaled axes.
    vec3 inv=vec3(1.0/max(dot(ax,ax),1e-6),1.0/max(dot(ay,ay),1e-6),1.0/max(dot(az,az),1e-6));
    nrm=ax*(localNormal.x*inv.x)+ay*(localNormal.y*inv.y)+az*(localNormal.z*inv.z)+vec3(1e-7,0.0,0.0);
    vec3 d=pos-vec3(camera.xy,0.);
    float depth=1.-(.75*d.y+.66144*d.z)/camera.w;
    gl_Position=vec4(2.*camera.z*vec2(d.x,.75*d.z-.66144*d.y)/viewport,
       -(.75*d.y+.66144*d.z)/camera.w,depth);
  }`);
  shader(gl.FRAGMENT_SHADER,`#version 300 es
  precision highp float;
  in vec3 pos;
  in vec3 nrm;
  in vec4 color;
  uniform sampler2D grass;
  out vec4 pixel;
  void main(){
    if(color.r<0.0){
      vec2 uv=pos.xy/vec2(1200.,780.);
      vec3 surface=texture(grass,clamp(uv,0.,1.)).rgb;
      float edge=max(abs(uv.x-.5),abs(uv.y-.5));
      pixel=vec4(mix(surface,vec3(.36,.76,.50),smoothstep(.48,.56,edge)),1.);
    } else {
      vec3 n=normalize(nrm);
      vec3 L=normalize(vec3(-.36,.34,.87));
      vec3 V=vec3(0.,.75,.66144);
      float diff=max(dot(n,L),0.);
      float sky=n.z*.5+.5;
      // Bright sunny key light with cool sky fill and warm ground bounce.
      vec3 ambient=mix(vec3(.56,.72,.50),vec3(.82,.92,1.0),sky);
      float rim=pow(1.-max(dot(n,V),0.),3.)*.18;
      float spec=pow(max(dot(n,normalize(L+V)),0.),28.)*.34;
      vec3 lit=color.rgb*(ambient*.46+vec3(1.06,.98,.82)*diff*.72)+vec3(1.,.97,.86)*(spec+rim*.7);
      pixel=vec4(lit,clamp(color.a,0.,1.));
    }
  }`);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);

  // ---- Geometry: interleaved position(3)+normal(3) per vertex ----
  const fieldVertices=[],sphereVertices=[],cylinderVertices=[],coneVertices=[];
  const push=(out,p,n)=>out.push(p[0],p[1],p[2],n[0],n[1],n[2]);
  const tri=(out,p1,n1,p2,n2,p3,n3)=>{push(out,p1,n1);push(out,p2,n2);push(out,p3,n3);};
  {
    const n=[0,0,1];
    tri(fieldVertices,[-1200,-800,-1],n,[2400,-800,-1],n,[2400,1600,-1],n);
    tri(fieldVertices,[-1200,-800,-1],n,[2400,1600,-1],n,[-1200,1600,-1],n);
  }
  {
    const rows=12,cols=20;
    const P=(i,j)=>{const th=i/rows*Math.PI,ph=j/cols*Math.PI*2;return [Math.sin(th)*Math.cos(ph),Math.sin(th)*Math.sin(ph),Math.cos(th)];};
    for(let i=0;i<rows;i++)for(let j=0;j<cols;j++){
      const a=P(i,j),b=P(i+1,j),c=P(i+1,j+1),d=P(i,j+1);
      tri(sphereVertices,a,a,b,b,c,c);
      tri(sphereVertices,a,a,c,c,d,d);
    }
  }
  {
    const cols=10,down=[0,0,-1],up=[0,0,1];
    for(let j=0;j<cols;j++){
      const a0=j/cols*Math.PI*2,a1=(j+1)/cols*Math.PI*2;
      const u0=[Math.cos(a0),Math.sin(a0)],u1=[Math.cos(a1),Math.sin(a1)];
      const n0=[u0[0],u0[1],0],n1=[u1[0],u1[1],0];
      // cylinder side
      tri(cylinderVertices,[u0[0],u0[1],0],n0,[u1[0],u1[1],0],n1,[u1[0],u1[1],1],n1);
      tri(cylinderVertices,[u0[0],u0[1],0],n0,[u1[0],u1[1],1],n1,[u0[0],u0[1],1],n0);
      tri(cylinderVertices,[0,0,0],down,[u1[0],u1[1],0],down,[u0[0],u0[1],0],down);
      tri(cylinderVertices,[0,0,1],up,[u0[0],u0[1],1],up,[u1[0],u1[1],1],up);
      // cone side (radius 1 at z=0 -> tip at z=1)
      const c0=[u0[0],u0[1],1],c1=[u1[0],u1[1],1],apex=[0,0,1];
      tri(coneVertices,[u0[0],u0[1],0],c0,[u1[0],u1[1],0],c1,apex,[0,0,1]);
      tri(coneVertices,[0,0,0],down,[u1[0],u1[1],0],down,[u0[0],u0[1],0],down);
    }
  }
  const ranges=[];
  const allVertices=fieldVertices.concat(sphereVertices,cylinderVertices,coneVertices);
  let cursor=0;
  for(const list of [fieldVertices,sphereVertices,cylinderVertices,coneVertices]){
    ranges.push({start:cursor/6,count:list.length/6});cursor+=list.length;
  }
  const objects=[],instances=gl.createBuffer(),vertices=gl.createBuffer(),texture=gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D,texture);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,turf);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  const meshes=ranges.map(r=>({start:r.start,count:r.count,data:new Float32Array(8192*16),n:0}));
  gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(allVertices),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,24,0);
  gl.enableVertexAttribArray(6);gl.vertexAttribPointer(6,3,gl.FLOAT,false,24,12);
  gl.bindBuffer(gl.ARRAY_BUFFER,instances);
  const stride=64; // ax,ay,az,origin (12 floats) + rgba (4 floats)
  for(let i=1;i<=5;i++){
    const size=i===5?4:3,offset=(i-1)*12;
    gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,size,gl.FLOAT,false,stride,offset);
    gl.vertexAttribDivisor(i,1);
  }
  const cam=gl.getUniformLocation(program,'camera'),screen=gl.getUniformLocation(program,'viewport');
  const colors=new Map([['field',[-1,0,0,1]]]);
  let x=0,y=0,c=1,s=0,zBase=0;
  function transform(px,py,angle){x=px;y=py;c=Math.cos(angle);s=Math.sin(angle);zBase=0}
  function place(index,a,b,d,u,v,w,l,m,n,px,py,pz,color,alpha=1){
    const mesh=meshes[index];
    if(!colors.has(color)){
      const rgb=parseInt(color.slice(1),16);
      colors.set(color,[(rgb>>16)/255,((rgb>>8)&255)/255,(rgb&255)/255]);
    }
    const row=mesh.data,offset=mesh.n++*16;
    row[offset]=c*a-s*b;row[offset+1]=s*a+c*b;row[offset+2]=d;
    row[offset+3]=c*u-s*v;row[offset+4]=s*u+c*v;row[offset+5]=w;
    row[offset+6]=c*l-s*m;row[offset+7]=s*l+c*m;row[offset+8]=n;
    row[offset+9]=x+c*px-s*py;row[offset+10]=y+s*px+c*py;row[offset+11]=pz+zBase;
    const rgb=colors.get(color);
    row[offset+12]=rgb[0];row[offset+13]=rgb[1];row[offset+14]=rgb[2];row[offset+15]=alpha;
  }
  function ball(a,b,d,rx,ry,rz,color,alpha=1){place(1,rx,0,0,0,ry,0,0,0,rz,a,b,d,color,alpha)}
  function segment(index,a,b,d,e,f,g,r,color,alpha=1){
    const dx=e-a,dy=f-b,dz=g-d,len=Math.hypot(dx,dy,dz);
    if(len<.0001)return;
    const horizontal=Math.hypot(dx,dy);
    const u=horizontal?-dy/horizontal:1,v=horizontal?dx/horizontal:0;
    place(index,u*r,v*r,0,-dz*v*r/len,dz*u*r/len,(dx*v-dy*u)*r/len,dx,dy,dz,a,b,d,color,alpha);
  }
  const bone=(...args)=>segment(2,...args),cone=(...args)=>segment(3,...args);
  const paint={ball,bone,cone};
  function goal(a){
    const rear=a+(a<600?-34:34);
    const tape=a<600?'#ff9f1c':'#16d1c8';
    for(const b of [327.5,437.5]){
      bone(a,b,0,a,b,56,3.1,'#ffffff');
      bone(a,b,56,rear,b,38,1.6,'#e3f4ff');
      bone(rear,b,0,rear,b,38,1.9,'#e3f4ff');
      bone(a,b,24,a,b,27,3.5,tape);bone(a,b,46,a,b,49,3.5,tape);
    }
    bone(a,327.5,56,a,437.5,56,3.3,'#ffffff');
    bone(a,327.5,52,a,437.5,52,3.3,tape);
    const net='#f4fcff',alpha=.72;
    for(let b=327.5;b<438;b+=7.4){
      bone(rear,b,0,rear,b,38,.5,net,alpha);
      bone(rear,b,38,a,b,56,.5,net,alpha);
      bone(a,b,0,rear,b,0,.5,net,alpha);
    }
    for(let z=6;z<=38;z+=6.4){
      bone(rear,327.5,z,rear,437.5,z,.5,net,alpha);
      bone(a,327.5,z,rear,327.5,z*38/56,.5,net,alpha*.8);
      bone(a,437.5,z,rear,437.5,z*38/56,.5,net,alpha*.8);
    }
  }
  // Sunny sideline bumpers, corner flags and flower bushes give real depth to the pitch.
  function props(){
    const turn=performance.now()/1000;
    const bumper=['#ff9f1c','#ffffff','#16d1c8','#ffe066'];
    for(let i=0;i<11;i++){
      const px=150+i*90;
      ball(px,82,4,28,5,7,bumper[i%4]);
      ball(px,757,4,26,4.5,6,bumper[(i+2)%4]);
    }
    for(const [fx,fy] of [[100,100],[1100,100],[100,665],[1100,665]]){
      bone(fx,fy,0,fx,fy,21,1.25,'#ffffff');
      ball(fx,fy,21.5,2.3,2.3,1.4,'#ffe066');
      const wave=Math.sin(turn*5+fx*.05)*1.4;
      place(1,6.6,0,0,0,.9,0,0,0,3.5,fx+6.8,fy+wave,23.5,fx<600?'#ff9f1c':'#16d1c8');
    }
    for(const [bx,by] of [[42,64],[1158,64],[42,726],[1158,726]]){
      ball(bx,by,5,21,15,11,'#2fae58');
      ball(bx-14,by+4,4,12,10,8,'#4acb6c');
      ball(bx+13,by+3,4,13,10,9,'#3bbd61');
      ball(bx-2,by-1,16,9,7.5,5.5,'#8de37c');
      ball(bx+7,by-2,16,2.6,2.6,2.6,'#fff27a');
      ball(bx-9,by+1,13,2.4,2.4,2.4,'#ff8fb1');
      ball(bx+2,by+0,15,2.2,2.2,2.2,'#ffffff');
    }
  }
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(.50,.83,.98,1);
  return {
    draw(view,players,rock,traits,portrait=false){
      const {width,height}=canvas;
      gl.viewport(0,0,width,height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(cam,view.x,view.y,view.scale,view.distance);
      gl.uniform2f(screen,width,height);
      transform(0,0,0);
      place(0,3600,0,0,0,2400,0,0,0,0,-1200,-800,-1,'field');
      if(!portrait){goal(100);goal(1100);props();}
      for(const p of players){
        transform(p.x,p.y,p.angle);
        const size=traits[p.id][5]*GALOPEBBLE_ANIMAL_SCALE;
        // Soft two-layer contact shadow sized to each silhouette.
        const info=animalInfo(p.id,size);
        ball(0,0,.04,info.shadowA,info.shadowB,.3,'#0f4023',.24);
        ball(0,0,.03,info.shadowA*.72,info.shadowB*.72,.28,'#0b331c',.18);
        // v5: cheer/header hop lifts the animal off the grass while its shadow stays put; cheerPace drives the prance.
        // v6: pace is pre-smoothed by the simulation (p.paceS) so the run cycle blends in/out instead of snapping.
        p.pace=p.cheerPace||p.paceS||Math.min(1,Math.hypot(p.vx,p.vy)/traits[p.id][0]);
        zBase=p.jumpZ||0;
        animalModel(p,size,paint);
        zBase=0;
      }
      if(!portrait){
        transform(rock.x,rock.y,rock.spin);
        ball(0,0,.02,9,8,.5,'#0f4023',.30);
        ball(0,0,rock.z+8,8.4,8.4,8.4,'#fdfbf0');
        const patch='#33415c';
        place(1,.9,0,0,0,2.7,0,0,0,2.7,7.9,0,rock.z+8,patch);
        place(1,.9,0,0,0,2.7,0,0,0,2.7,-7.9,0,rock.z+8,patch);
        place(1,2.7,0,0,0,.9,0,0,0,2.7,0,7.9,rock.z+8,patch);
        place(1,2.7,0,0,0,.9,0,0,0,2.7,0,-7.9,rock.z+8,patch);
        place(1,2.5,0,0,0,2.5,0,0,0,.9,0,0,rock.z+15.8,patch);
        place(1,2.5,0,0,0,2.5,0,0,0,.9,0,0,rock.z+.4,patch);
      }
      for(const mesh of meshes){
        if(!mesh.n)continue;
        gl.bufferData(gl.ARRAY_BUFFER,mesh.data.subarray(0,mesh.n*16),gl.DYNAMIC_DRAW);
        gl.drawArraysInstanced(gl.TRIANGLES,mesh.start,mesh.count,mesh.n);
        mesh.n=0;
      }
    },
    dispose(){
      gl.deleteTexture(texture);gl.deleteBuffer(instances);gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
    },
    // v4: lets the game drop to the 2D fallback when the GPU context is lost or the GL state has gone bad.
    lost(){return gl.isContextLost();},
    healthy(){return !gl.isContextLost() && gl.getError()===gl.NO_ERROR;}
  };
}
