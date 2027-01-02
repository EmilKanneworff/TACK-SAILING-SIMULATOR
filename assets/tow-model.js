/* The pickup, the boat trailer, the slipway and a mooring line. They are drawn
   over the measurements in simulation/tow.js and simulation/slipway.js, so what
   is seen and what the physics feels are the same. Everything fixed is merged
   into a few meshes; wheels, rollers, winch, straps and lamps follow the state. */
(function(global){
  'use strict';
  const {loft,pipe,clamp,mix,smooth}=global.TackCraftKit,line=global.PowerboatLines.line,Kit=global.SailingBoatDetails.Kit;
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n)),steps=(a,b,h)=>range(a,b,Math.max(1,Math.round((b-a)/h)));
  // Of two surfaces the outer counts. Nearer than k they run together in a round edge.
  const round=(a,b,k)=>{const h=Math.max(0,k-Math.abs(a-b))/k;return Math.max(a,b)+h*h*k*.25;};
  const RUBBER='#17191a',PLASTIC='#2a2e30',BUMPER='#34393b',DARK='#0d0f10',STEEL='#b9c0c2',SEAT='#2b2f33';

  /* ---- Tools ------------------------------------------------------------- */

  // Every vertex carries its own finish: roughness, metal and clear coat. One
  // material then does for paint, rubber, plastic and steel.
  class Parts extends Kit{
    constructor(T){super(T);this.finish=[];this.as(.6);}
    as(rough,metal=0,coat=0){this.look=[rough,metal,coat];return this;}
    fill(){for(let i=this.finish.length;i<this.position.length;i+=3)this.finish.push(...this.look);}
    add(geometry,color,matrix){super.add(geometry,color,matrix);this.fill();}
    // Vertices that are ready as they are.
    raw(position,normal,index,color){
      const base=this.position.length/3,c=new this.T.Color(color);
      for(let i=0;i<position.length;i+=3){this.position.push(position[i],position[i+1],position[i+2]);this.normal.push(normal[i],normal[i+1],normal[i+2]);this.color.push(c.r,c.g,c.b);}
      for(const i of index)this.index.push(base+i);this.fill();
    }
    // A box with rounded edges, cheap enough for the small parts.
    block(x,y,z,sx,sy,sz,color,{r=.012,rx=0,ry=0,rz=0,taper=1}={}){
      const T=this.T,h=[sx/2,sy/2,sz/2],R=Math.min(r,...h),g=new T.BoxGeometry(2,2,2,3,3,3),p=g.attributes.position,n=g.attributes.normal;
      for(let i=0;i<p.count;i++){
        const at=[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>Math.sign(v)*(Math.abs(v)>.9?h[k]:h[k]-R)),q=at.map((v,k)=>clamp(v,R-h[k],h[k]-R)),d=at.map((v,k)=>v-q[k]),l=Math.hypot(...d)||1,t=mix(1,taper,at[1]/sy+.5);
        p.setXYZ(i,(q[0]+d[0]/l*R)*t,q[1]+d[1]/l*R,(q[2]+d[2]/l*R)*t);n.setXYZ(i,d[0]/l,d[1]/l,d[2]/l);
      }
      this.place(g,color,x,y,z,rx,ry,rz);
    }
    // A flat bar between two points, w wide along the axis `flat` and h thick,
    // with its front edges broken so that they catch the light.
    bar(a,b,w,h,color,{flat=[0,0,1],end=1,chamfer=.25,ends=true}={}){
      const T=this.T,A=new T.Vector3(...a),B=new T.Vector3(...b),t=B.clone().sub(A).normalize(),s=new T.Vector3(...flat);s.addScaledVector(t,-s.dot(t)).normalize();const u=t.clone().cross(s).normalize();
      const c=Math.min(w,h)*chamfer,ring=[[-w/2,-h/2+c],[-w/2,h/2-c],[-w/2+c,h/2],[w/2-c,h/2],[w/2,h/2-c],[w/2,-h/2+c],[w/2-c,-h/2],[-w/2+c,-h/2]],position=[],normal=[],index=[];
      const put=(v,n)=>{position.push(v.x,v.y,v.z);normal.push(n.x,n.y,n.z);return position.length/3-1;},corner=(P,k,q)=>P.clone().addScaledVector(s,ring[k][0]*q).addScaledVector(u,ring[k][1]*q);
      for(let k=0;k<8;k++){const m=(k+1)%8,e=[ring[m][0]-ring[k][0],ring[m][1]-ring[k][1]],l=Math.hypot(...e)||1,n=s.clone().multiplyScalar(-e[1]/l).addScaledVector(u,e[0]/l),i=put(corner(A,k,1),n);put(corner(A,m,1),n);put(corner(B,m,end),n);put(corner(B,k,end),n);index.push(i,i+1,i+2,i,i+2,i+3);}
      for(const [P,q,way] of ends?[[A,1,-1],[B,end,1]]:[]){const n=t.clone().multiplyScalar(way),i=position.length/3;for(let k=0;k<8;k++)put(corner(P,k,q),n);for(let k=1;k<7;k++)index.push(...(way<0?[i,i+k+1,i+k]:[i,i+k,i+k+1]));}
      // The faces are turned outward whichever way the ring ran.
      const v=new T.Vector3(),w1=new T.Vector3(),n1=new T.Vector3();for(let i=0;i<index.length;i+=3){const [p,q,o]=[0,1,2].map(k=>new T.Vector3().fromArray(position,index[i+k]*3));v.copy(q).sub(p).cross(w1.copy(o).sub(p));if(v.dot(n1.fromArray(normal,index[i]*3))<0){const k=index[i+1];index[i+1]=index[i+2];index[i+2]=k;}}
      this.raw(position,normal,index,color);
    }
    // A shape turned about the z axis from [radius, z] pairs. A pair given
    // twice makes a sharp edge. With lugs every other step is cut a little in.
    turned(profile,color,{x=0,y=0,z=0,sides=36,lug=0,lugs=()=>false}={}){
      const n=profile.length,position=[],normal=[],index=[],slope=profile.map((p,i)=>{
        const same=(a,b)=>a&&b&&a[0]===b[0]&&a[1]===b[1],a=same(p,profile[i-1])||!i?p:profile[i-1],b=same(p,profile[i+1])||i===n-1?p:profile[i+1],dr=b[0]-a[0],dz=b[1]-a[1],l=Math.hypot(dr,dz)||1;return [dz/l,-dr/l];});
      for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a);
        profile.forEach(([r,d],i)=>{const R=r-(j%2&&lugs(i)?lug:0);position.push(x+R*c,y+R*s,z+d);normal.push(slope[i][0]*c,slope[i][0]*s,slope[i][1]);});}
      for(let j=0;j<sides;j++)for(let i=0;i<n-1;i++){if(profile[i][0]===profile[i+1][0]&&profile[i][1]===profile[i+1][1])continue;const a=j*n+i,b=a+n;index.push(a,b,a+1,a+1,b,b+1);}
      this.raw(position,normal,index,color);
    }
    // Something already coloured, such as a face, in a tone of its own.
    tinted(geometry,color,matrix){
      const from=this.color.length,g=geometry.clone(),own=geometry.attributes.color;this.add(g,color,matrix);
      if(own)for(let i=0;i<own.count;i++)for(let k=0;k<3;k++)this.color[from+i*3+k]*=own.getComponent(i,k);
    }
    build(material){
      const T=this.T,mesh=super.build(material),g=mesh.geometry;g.setAttribute('finish',new T.Float32BufferAttribute(this.finish,3));g.computeBoundingSphere();return mesh;
    }
  }
  let shared=null;
  function materials(T){
    if(shared)return shared;
    const finish=(material,key,extra=s=>s)=>{
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute vec3 finish;varying vec3 vFinish;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvFinish=finish;');
        shader.fragmentShader='varying vec3 vFinish;\n'+extra(shader.fragmentShader
          .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=vFinish.x;')
          .replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=vFinish.y;')
          // The sky lamp already lights the matt parts. The photo of the sky is
          // there for what is mirrored.
          .replace('#include <lights_fragment_maps>','#include <lights_fragment_maps>\niblIrradiance*=.35;')
          .replace('#include <lights_physical_fragment>','#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat=vFinish.z;\n#endif'));
      };
      material.customProgramCacheKey=()=>'tow-'+key;return material;
    };
    const solid=finish(new T.MeshPhysicalMaterial({vertexColors:true,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.9}),'solid');
    // Glass takes its darkness from the vertices, and hides more of what is
    // behind it where it mirrors the sky.
    const glass=new T.MeshStandardMaterial({vertexColors:true,transparent:true,roughness:.03,metalness:.0,envMapIntensity:1.25,depthWrite:false});
    glass.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec3 finish;varying float vClear;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvClear=finish.x;');
      shader.fragmentShader='varying float vClear;\n'+shader.fragmentShader.replace('#include <opaque_fragment>','float shine=dot(reflectedLight.directSpecular+reflectedLight.indirectSpecular,vec3(.3333));diffuseColor.a=clamp(vClear+shine*1.4,0.,1.);\n#include <opaque_fragment>');};
    glass.customProgramCacheKey=()=>'tow-glass';
    const cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.85,envMapIntensity:.25,side:T.DoubleSide});
    return shared={solid,glass,cloth,finish};
  }
  const glow=(T,kit,color)=>{const mesh=kit.build(new T.MeshBasicMaterial({color}));mesh.castShadow=mesh.receiveShadow=false;mesh.visible=false;return mesh;};

  /* A body panel. `shape` is a field that is zero on the skin and grows
     outward. Each grid point sends a ray out to the skin, and the panel is cut
     along the curves where the fields in `inside` are zero. All panels lie on
     the same skin, so light runs unbroken over the seams between them.
     out: how far the panel stands off the skin. lip: depth of its cut edges.
     within: cuts without an edge, where the next panel carries on.
     fine: how far a cut may stray from the curve before the grid is split. */
  function skin(kit,shape,ray,us,vs,{inside=[],within=[],color,out=0,lip=0,edge=color,flip=false,mirror=true,fine=.002}){
    const T=kit.T,cuts=[(x,y,z,p)=>p.start,...within,...inside],first=1+within.length,known=new Map(),position=[],normal=[],index=[],walls=[[],[],[]],e=.0015;
    const make=(u,v)=>{
      const [ox,oy,oz,dx,dy,dz,far]=ray(u,v),f=t=>shape(ox+dx*t,oy+dy*t,oz+dz*t)-out;let a=0,b=far,fa=f(0),fb;const start=fa;
      if(fa<0){fb=f(far);for(let i=0;i<13&&b-a>1e-6;i++){let t=i%3===2?(a+b)/2:a-(b-a)*fa/(fb-fa);t=clamp(t,a+(b-a)*.02,b-(b-a)*.02);const m=f(t);if(m<0){a=t;fa=m;}else{b=t;fb=m;}}a=(a*fb-b*fa)/(fb-fa);}
      const p={u,v,x:ox+dx*a,y:oy+dy*a,z:oz+dz*a,start,on:0,id:-1};p.f=cuts.map(c=>c(p.x,p.y,p.z,p));return p;
    };
    const at=(u,v)=>{const key=Math.round((u+9)*2e5)*4e6+Math.round((v+9)*2e5);let p=known.get(key);if(!p){p=make(u,v);known.set(key,p);}return p;};
    const cross=(p,q,k)=>{
      if(p.u>q.u||(p.u===q.u&&p.v>q.v))[p,q]=[q,p];
      let a=0,b=1,fa=p.f[k],fb=q.f[k];for(let i=0;i<9;i++){const t=i%2?(a+b)/2:clamp(a-(b-a)*fa/(fb-fa),a+(b-a)*.04,b-(b-a)*.04),m=make(mix(p.u,q.u,t),mix(p.v,q.v,t)).f[k];if((m<0)===(fa<0)){a=t;fa=m;}else{b=t;fb=m;}}
      const t=a-(b-a)*fa/(fb-fa),c=at(mix(p.u,q.u,t),mix(p.v,q.v,t));c.on|=(p.on&q.on)|1<<k;c.f[k]=0;return c;
    };
    const vertex=p=>{
      if(p.id>=0)return p.id;
      const nx=shape(p.x+e,p.y,p.z)-shape(p.x-e,p.y,p.z),ny=shape(p.x,p.y+e,p.z)-shape(p.x,p.y-e,p.z),nz=shape(p.x,p.y,p.z+e)-shape(p.x,p.y,p.z-e),l=(Math.hypot(nx,ny,nz)||1)*(flip?-1:1);
      p.n=[nx/l,ny/l,nz/l];p.id=position.length/3;position.push(p.x,p.y,p.z);normal.push(...p.n);return p.id;
    };
    // Squares that a bent edge runs through are split in four. Their whole
    // neighbours take the extra corners along, so no crack opens between them.
    const I=us.length-1,J=vs.length-1,cells=[],split=[],near=(a,b,k)=>a*(1-k)+b*k,half=(i,j,a,b)=>at(near(us[i],us[i+1],a),near(vs[j],vs[j+1],b));
    for(let i=0;i<I;i++)for(let j=0;j<J;j++){
      const ring=[at(us[i],vs[j]),at(us[i+1],vs[j]),at(us[i+1],vs[j+1]),at(us[i],vs[j+1])],m=.10*Math.max(Math.abs(us[i+1]-us[i]),Math.abs(vs[j+1]-vs[j]));let kind=1;
      for(let k=0;k<cuts.length;k++){const lo=Math.min(...ring.map(p=>p.f[k])),hi=Math.max(...ring.map(p=>p.f[k]));if(lo>m)kind=0;else if(hi>-m&&kind===1&&Math.abs(half(i,j,.5,.5).f[k]-ring.reduce((s,p)=>s+p.f[k],0)/4)>fine)kind=2;}
      split[i*J+j]=kind;
    }
    const cut=(i,j)=>i>=0&&j>=0&&i<I&&j<J&&split[i*J+j]===2;
    for(let i=0;i<I;i++)for(let j=0;j<J;j++){
      const kind=split[i*J+j];if(!kind)continue;
      if(kind===2){for(const a of [0,.5])for(const b of [0,.5])cells.push([half(i,j,a,b),half(i,j,a+.5,b),half(i,j,a+.5,b+.5),half(i,j,a,b+.5)]);continue;}
      const ring=[half(i,j,0,0)];if(cut(i,j-1))ring.push(half(i,j,.5,0));ring.push(half(i,j,1,0));if(cut(i+1,j))ring.push(half(i,j,1,.5));ring.push(half(i,j,1,1));if(cut(i,j+1))ring.push(half(i,j,.5,1));ring.push(half(i,j,0,1));if(cut(i-1,j))ring.push(half(i,j,0,.5));
      if(ring.length===4)cells.push(ring);else{const c=half(i,j,.5,.5);ring.forEach((p,k)=>cells.push([c,p,ring[(k+1)%ring.length]]));}
    }
    for(let ring of cells){
      for(let k=0;k<cuts.length&&ring.length;k++){
        if(ring.every(p=>p.f[k]<=0))continue;
        const next=[];ring.forEach((p,m)=>{const q=ring[(m+1)%ring.length],a=p.f[k]<=0,b=q.f[k]<=0;if(a)next.push(p);if(a!==b)next.push(p.f[k]===0?p:q.f[k]===0?q:cross(p,q,k));});
        ring=next.filter((p,m)=>p!==next[(m+1)%next.length]);
      }
      if(ring.length<3)continue;
      const ids=ring.map(vertex),P=ring[0];
      for(let k=1;k<ids.length-1;k++){
        const a=ring[0],b=ring[k],c=ring[k+1],ux=b.x-a.x,uy=b.y-a.y,uz=b.z-a.z,vx=c.x-a.x,vy=c.y-a.y,vz=c.z-a.z,s=(uy*vz-uz*vy)*P.n[0]+(uz*vx-ux*vz)*P.n[1]+(ux*vy-uy*vx)*P.n[2];
        index.push(ids[0],...(s>0?[ids[k],ids[k+1]]:[ids[k+1],ids[k]]));
      }
      if(lip)ring.forEach((p,m)=>{
        const q=ring[(m+1)%ring.length],on=p.on&q.on;if(!(on>>first))return;
        const c=ring.reduce((s,r)=>[s[0]+r.x/ring.length,s[1]+r.y/ring.length,s[2]+r.z/ring.length],[0,0,0]),d=[q.x-p.x,q.y-p.y,q.z-p.z],n=p.n;
        let w=[d[1]*n[2]-d[2]*n[1],d[2]*n[0]-d[0]*n[2],d[0]*n[1]-d[1]*n[0]];const l=Math.hypot(...w);if(l<1e-7)return;
        const away=w[0]*(p.x-c[0])+w[1]*(p.y-c[1])+w[2]*(p.z-c[2]);w=w.map(x=>x/l*(away<0?-1:1));
        const o=walls[0].length/3,h=flip?-lip:lip;for(const [r,s] of [[p,0],[q,0],[q,1],[p,1]]){walls[0].push(r.x-r.n[0]*h*s,r.y-r.n[1]*h*s,r.z-r.n[2]*h*s);walls[1].push(...w);}
        // Seen from outside the four corners must run anticlockwise.
        const s=(d[1]*-n[2]+d[2]*n[1])*w[0]+(d[2]*-n[0]+d[0]*n[2])*w[1]+(d[0]*-n[1]+d[1]*n[0])*w[2];
        walls[2].push(...(s*(flip?-1:1)>0?[o,o+1,o+2,o,o+2,o+3]:[o,o+2,o+1,o,o+3,o+2]));
      });
    }
    const both=(P,N,I,c)=>{if(!I.length)return;kit.raw(P,N,I,c);if(!mirror)return;const flat=a=>a.map((v,i)=>i%3===2?-v:v),turn=[];for(let i=0;i<I.length;i+=3)turn.push(I[i],I[i+2],I[i+1]);kit.raw(flat(P),flat(N),turn,c);};
    both(position,normal,index,color);both(...walls,edge);
  }
  // A convex outline as a field: below zero inside, with corners of radius k.
  function poly(points,k=.03){
    let area=0;points.forEach((a,i)=>{const b=points[(i+1)%points.length];area+=a[0]*b[1]-b[0]*a[1];});
    const edges=points.map((a,i)=>{const b=points[(i+1)%points.length],l=Math.hypot(b[0]-a[0],b[1]-a[1])*Math.sign(area),nx=(b[1]-a[1])/l,ny=(a[0]-b[0])/l;return [nx,ny,nx*a[0]+ny*a[1]];});
    return (x,y)=>{let d=-9;for(const [nx,ny,c] of edges)d=round(d,nx*x+ny*y-c,k);return d;};
  }
  const within=(f,d=0)=>(x,y,z)=>f(x,y,z)+d,outside=(f,d=0)=>(x,y,z)=>d-f(x,y,z);

  const canvas=(w,h,draw)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);return c;};
  function paint(w,h,f){return canvas(w,h,c=>{const image=c.createImageData(w,h),d=image.data,out=[0,0,0,255];for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k+=4){out[3]=255;f(x,y,out);d[k]=out[0];d[k+1]=out[1];d[k+2]=out[2];d[k+3]=out[3];}c.putImageData(image,0,0);});}
  const picture=(T,source,srgb=true)=>{const t=new T.CanvasTexture(source);if(srgb)t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;};
  // The soft dark patch on the ground under a vehicle, darkest round the tyres.
  // It holds her to the ground also where the sun throws no shadow.
  function shade(T,x0,x1,half,wheels,tyre,deep){
    const m=.45,L=x1-x0+2*m,B=2*(half+m),w=128,h=48;
    const map=picture(T,paint(w,h,(i,j,o)=>{
      const x=x0-m+(i+.5)/w*L,z=(j+.5)/h*B-half-m,box=smooth(-m,m,x-x0)*smooth(-m,m,x1-x)*smooth(-m,m*.7,half-Math.abs(z));let k=deep*box;
      for(const [u,v] of wheels)k=Math.max(k,.72*smooth(1.25,.35,Math.hypot((x-u)/tyre,(z-v)/.22)));o[0]=o[1]=o[2]=8;o[3]=255*k;
    })),g=new T.PlaneGeometry(L,B);g.rotateX(-Math.PI/2);g.translate((x0+x1)/2,.012,0);map.flipY=false;const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setY(i,1-uv.getY(i));
    const mesh=new T.Mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4}));mesh.renderOrder=-1;mesh.name='shade';return mesh;
  }

  /* ---- The pickup --------------------------------------------------------- */

  const CAR=global.SailingTow.CAR,AXLE=[CAR.wheelbase,0];
  // Lines of the body: half the width by height and by length, the nose and the
  // upper edge seen from the side. No make: the usual European pickup.
  const WIDTH=line([[.29,.845],[.44,.880],[.56,.898],[.70,.905],[.90,.910],[1.06,.919],[1.11,.918],[1.18,.905],[1.32,.872]]);
  const PLAN=line([[-1.3,-.030],[-.9,-.008],[-.4,0],[1.6,0],[2.9,0],[3.5,-.010],[3.9,-.038],[4.2,-.085]]);
  const NOSE=line([[.29,3.965],[.38,4.045],[.48,4.115],[.60,4.140],[.74,4.135],[.86,4.115],[.96,4.100],[1.04,4.080],[1.09,4.035],[1.16,3.92]]);
  const UPPER=line([[-1.2,1.285],[0,1.288],[.6,1.275],[1.6,1.250],[2.6,1.228],[2.9,1.212],[3.3,1.178],[3.7,1.130],[4.0,1.082],[4.2,1.03]]);
  const arch=(x,y)=>Math.min(Math.hypot(x-AXLE[0],Math.max(0,y-.43)),Math.hypot(x-AXLE[1],Math.max(0,y-.43)));
  const LOW={
    side(x,y,z){
      const door=smooth(.52,.95,x)*(1-smooth(2.28,2.72,x)),near=arch(x,y);
      return z-WIDTH(y)-PLAN(x)+.020*door+.008*door*Math.exp(-(((y-.70)/.10)**2))-.028*smooth(.86,.52,near);
    },
    front:(x,y,z)=>(x-NOSE(y)+.075*z*z+.075*z**4)*.98,
    rear:(x,y,z)=>-(x+1.105)-.012*(1-z*z)-.012*smooth(1.0,1.3,y),
    top(x,y,z){const hood=smooth(2.45,2.95,x),dome=smooth(.60+.05*(x-2.7),.50+.05*(x-2.7),z)*smooth(4.05,3.4,x);return (y-UPPER(x)-hood*(.048*(1-(z/.86)**2)+.011*dome))*.98;}
  };
  const low=(x,y,z)=>{z=Math.abs(z);return round(round(round(LOW.side(x,y,z),LOW.front(x,y,z),.24),LOW.rear(x,y,z),.09),LOW.top(x,y,z),.075);};
  const GLASSHOUSE=line([[1.18,.846],[1.26,.838],[1.40,.812],[1.55,.775],[1.68,.735],[1.77,.700],[1.86,.655]]),ROOF=line([[.5,1.752],[.9,1.798],[1.4,1.815],[1.9,1.797],[2.3,1.75]]);
  const SCREEN={x:2.72,y:1.20,s:[-.8088,.5882],n:[.5882,.8088]},BACK={x:.575,y:1.22,s:[.2337,.9723],n:[-.9723,.2337]};
  const HIGH={
    side:(x,y,z)=>z-GLASSHOUSE(y)+.030*smooth(1.9,2.7,x)+.018*smooth(1.0,.5,x),
    front:(x,y,z)=>(x-SCREEN.x)*SCREEN.n[0]+(y-SCREEN.y)*SCREEN.n[1]+.115*z*z,
    rear:(x,y,z)=>(x-BACK.x)*BACK.n[0]+(y-BACK.y)*BACK.n[1]+.035*z*z,
    top:(x,y,z)=>y-ROOF(x)+.062*z*z
  };
  const high=(x,y,z)=>{z=Math.abs(z);return round(round(round(HIGH.side(x,y,z),HIGH.front(x,y,z),.09),HIGH.rear(x,y,z),.10),HIGH.top(x,y,z),.15);};
  // Which way the rays go for each face, and where the next face takes over.
  const over=(set,own)=>{const rest=Object.keys(set).filter(k=>k!==own).map(k=>set[k]);return (x,y,z)=>Math.max(...rest.map(f=>f(x,y,z)))-set[own](x,y,z)-.010;};
  const slant=(P,lead)=>(z,t)=>[P.x+P.s[0]*t-P.n[0]*lead,P.y+P.s[1]*t-P.n[1]*lead,z,P.n[0],P.n[1],0,lead+.25];
  const FACE={
    side:[low,(x,y)=>[x,y,.30,0,0,1,.9],over(LOW,'side')],front:[low,(z,y)=>[3.30,y,z,1,0,0,1.1],over(LOW,'front')],
    rear:[low,(z,y)=>[-.60,y,z,-1,0,0,.8],over(LOW,'rear')],top:[low,(x,z)=>[x,.80,z,0,1,0,.6],over(LOW,'top')],
    pane:[high,(x,y)=>[x,y,.20,0,0,1,.9],over(HIGH,'side')],screen:[high,slant(SCREEN,.30),over(HIGH,'front')],
    back:[high,slant(BACK,.30),over(HIGH,'rear')],roof:[high,(x,z)=>[x,1.30,z,0,1,0,.8],over(HIGH,'top')]
  };
  const panel=(kit,o,...faces)=>{for(const [name,us,vs] of faces){const [shape,ray,edge]=FACE[name];skin(kit,shape,ray,us,vs,{...o,within:[edge]});}};
  // The point on a face at u,v and the way it looks.
  function spot(name,u,v,out=0){
    const [shape,ray]=FACE[name],[ox,oy,oz,dx,dy,dz,far]=ray(u,v);let a=0,b=far;for(let i=0;i<24;i++){const t=(a+b)/2;if(shape(ox+dx*t,oy+dy*t,oz+dz*t)<out)a=t;else b=t;}
    const p=[ox+dx*a,oy+dy*a,oz+dz*a],e=.004,n=[0,1,2].map(k=>{const q=[...p],r=[...p];q[k]+=e;r[k]-=e;return shape(...q)-shape(...r);}),l=Math.hypot(...n);return {p,n:n.map(v=>v/l)};
  }
  // How far round the front corner a point lies, measured from the middle.
  const wrap=(x,z)=>Math.abs(z)-.9*(x-4.05),nose=f=>(x,y,z)=>f(wrap(x,z),y),tail=f=>(x,y,z)=>f(Math.abs(z)-(x+1.10),y);
  const LAMP=poly([[.545,.905],[.520,1.020],[.92,1.050],[1.26,1.066],[1.20,1.000],[1.02,.925]],.025),GRILLE=poly([[-1,.735],[.615,.735],[.515,.895],[.490,1.030],[-1,1.030]],.03);
  const FOG=poly([[.70,.575],[.98,.590],[1.02,.715],[.74,.705]],.03),INTAKE=poly([[-1,.475],[.52,.475],[.60,.590],[-1,.590]],.03),SKID=poly([[-1,.40],[.62,.40],[.76,.615],[-1,.615]],.03),TAIL=poly([[.725,.855],[1.00,.870],[.985,1.195],[.735,1.210]],.035);
  const DOORS=[poly([[1.525,.545],[2.52,.545],[2.665,.69],[2.665,1.10],[2.50,1.257],[1.755,1.731],[1.525,1.755]],.03),poly([[.70,.545],[1.515,.545],[1.515,1.755],[1.00,1.748],[.80,1.675],[.655,1.27],[.655,.69]],.04)];
  const PANES=[poly([[1.50,1.268],[2.425,1.262],[1.850,1.668],[1.50,1.692]],.05),poly([[.845,1.285],[1.54,1.268],[1.54,1.692],[1.010,1.680]],.05)],PILLAR=poly([[1.45,1.270],[1.585,1.267],[1.585,1.686],[1.45,1.690]],.002);
  const WIND=poly([[-1,.06],[.745,.06],[.645,.885],[-1,.885]],.08),REAR=poly([[-1,.11],[.665,.11],[.605,.485],[-1,.485]],.07);
  // Fields along a slanting pane: across and up the glass.
  const along=(P,f)=>(x,y,z)=>f(Math.abs(z),(x-P.x)*P.s[0]+(y-P.y)*P.s[1]);
  const bumperSeam=(x,y)=>x-mix(3.585,3.735,clamp((y-.66)/.26,0,1)),hoodSeam=(x,y,z)=>z-(.792-.035*(x-2.7)),hoodLip=(x,y,z)=>1.050+.012*wrap(x,z)**2-y;
  // The bonnet, below zero inside it, and the height that parts what is over the lamp from what is under it.
  const hood=(x,y,z)=>Math.max(hoodSeam(x,y,z),hoodLip(x,y,z),2.70-.17*z*z-x),brow=(x,y,z)=>y-.925-.105*(wrap(x,z)-.55);
  const ROWS=[.52,.64,.78,.94,1.05,1.11,1.16,1.20,1.24,1.29];

  function* bodywork(kit,glass,paint){
    const gloss=()=>kit.as(.34,.5,1),trim=()=>kit.as(.72),p={color:paint,lip:.014,edge:'#4b5458'},gap=.0028,wheel=outside(arch,.478);
    gloss();
    // Bumper, wings, bonnet.
    const corner=[3.57,3.72,3.82,3.89,3.95,4.0,4.04,4.08],flank=[-1.115,-1.09,-1.06,-1.02,-.94,-.74,-.50,-.25,0,.25,.45,.54];
    yield;
    panel(kit,{...p,inside:[(x,y)=>gap-bumperSeam(x,y),outside(hoodLip,gap),outside(nose(LAMP),.004),outside(nose(GRILLE)),outside(nose(FOG)),outside(nose(SKID)),wheel,(x,y,z)=>Math.min(brow(x,y,z),wrap(x,z)-.95)]},
      ['front',steps(0,.90,.128),steps(.44,1.07,.126)],['side',corner,steps(.44,.98,.13)],['top',[3.75,3.84,3.92,4.0,4.08],[.55,.65,.75,.83,.90]]);
    yield;
    panel(kit,{...p,inside:[within(hood,gap)]},['top',steps(2.52,4.08,.223),steps(0,.84,.12)],['front',steps(0,.86,.143),[1.035,1.058,1.08,1.12]],['side',corner,[1.02,1.05,1.08,1.12]]);
    yield;
    panel(kit,{...p,inside:[(x,y,z)=>Math.min(bumperSeam(x,y)+gap,Math.max(-brow(x,y,z),Math.min(.95-wrap(x,z),hoodLip(x,y,z)))),outside(nose(LAMP),.004),wheel,outside(DOORS[0],gap),outside(hood,gap),(x,y,z)=>.70-z]},
      ['side',[2.55,2.69,2.85,3.02,3.19,3.36,3.52,...corner.slice(1)],[.52,.68,.84,.98,1.06,1.11,1.16,1.20,1.24]],['top',steps(2.42,4.0,.226),steps(.68,.92,.06)],['front',steps(.60,.90,.075),[1.0,1.05,1.10]]);
    // Doors, the corner of the cab behind them, and the side of the bed.
    for(const [i,door] of DOORS.entries()){const [a,b]=i?[.64,1.53]:[1.51,2.68];
      yield;
      panel(kit,{...p,inside:[within(door,gap)]},['side',steps(a,b,.24),ROWS],['top',steps(a,b,.30),steps(.80,.91,.055)]);
      yield;
      panel(kit,{...p,inside:[within(door,gap),outside(PANES[i]),outside(PILLAR)]},['pane',steps(a,b,.147),[1.21,1.29,1.45,1.61,1.68,1.72,1.77]],['roof',steps(a,b,.235),steps(.56,.76,.067)]);
      yield;
      kit.as(.30,0,.6);panel(kit,{color:DARK,out:-.004,inside:[within(PILLAR),within(door,gap)]},['pane',[1.44,1.516,1.60],steps(1.24,1.72,.24)]);gloss();
    }
    yield;
    panel(kit,{...p,inside:[outside(DOORS[1],gap),(x,y)=>.548-x]},['side',steps(.54,.80,.13),ROWS],['top',steps(.54,.80,.13),steps(.62,.91,.073)]);
    yield;
    panel(kit,{...p,inside:[(x,y)=>x-.532,wheel,outside(tail(TAIL),.003),(x,y,z)=>.700-z,(x,y,z)=>Math.min(.765-z,x+1.045)]},['side',flank,ROWS],['rear',[.66,.72,.78,.82,.855,.885,.915],steps(.52,1.29,.154)],['top',[-1.10,-1.07,-1.03,-.8,-.4,0,.3,.54],[.68,.74,.79,.83,.87,.91]]);
    yield;
    panel(kit,{...p,inside:[(x,y,z)=>z-.694,(x,y)=>.815-y,(x,y,z)=>Math.min(.27-z,y-1.150)]},['rear',steps(0,.72,.18),[.80,.95,1.10,1.18,1.23,1.28]],['top',[-1.12,-1.09,-1.06,-1.045],steps(0,.72,.24)]);
    // Roof, pillars and the frame round the screens in one piece.
    const frame={...p,inside:[outside(DOORS[0],gap),outside(DOORS[1],gap)]};
    yield;
    panel(kit,frame,['roof',[.60,.67,.73,.79,.85,.92,1.02,1.22,1.44,1.64,1.80,1.90,2.0,2.14],[0,.16,.32,.46,.56,.64,.70,.77]],['pane',steps(.50,2.72,.148),[1.18,1.34,1.52,1.64,1.70,1.75,1.80]]);
    yield;
    panel(kit,{...p,inside:[outside(along(SCREEN,WIND))]},['screen',steps(0,.88,.126),steps(-.05,1.06,.138)]);panel(kit,{...p,inside:[outside(along(BACK,REAR))]},['back',steps(0,.88,.126),[-.04,.08,.20,.32,.42,.49,.54,.58,.62]]);
    // What shows in the seams, behind the grille and in the lamps.
    kit.as(.9);const dark={color:'#22282b',out:-.022,fine:.08};
    yield;
    panel(kit,{...dark,inside:[wheel,(x,y)=>x-3.60]},['side',steps(-1.06,3.60,.33),[.55,.85,1.05,1.14,1.20,1.26]],['top',steps(.56,3.60,.38),steps(.66,.90,.12)]);
    for(let i=0;i<6;i++)for(const s of [-1,1]){
      const q=[[i,-1],[i,1],[i+1,1],[i+1,-1]].map(([k,o])=>{const {p}=spot('pane',mix(2.52,1.78,k/6)+o*.013,mix(1.244,1.715,k/6)+o*.020,-.018);return [p[0],p[1],s*p[2]];});kit.quad(...(s>0?q:q.reverse()),dark.color);}
    yield;
    panel(kit,{...dark,inside:[outside(PANES[0],.01),outside(PANES[1],.01)]},['pane',steps(.62,2.5,.235),steps(1.22,1.74,.13)],['roof',steps(.70,1.70,.25),steps(.52,.74,.11)]);
    yield;
    panel(kit,{...dark,color:'#0a0c0d',out:-.055},['front',steps(0,.92,.23),steps(.42,1.10,.17)],['side',steps(3.55,4.05,.167),steps(.70,1.12,.14)],['rear',steps(.60,.90,.15),steps(.80,1.24,.22)]);
    // Black plastic: arches, lip under the bumper, sills, cap on the bed rail.
    trim();const flare={color:PLASTIC,out:.013,lip:.030,edge:PLASTIC,inside:[(x,y)=>arch(x,y)-.533,(x,y)=>.468-arch(x,y)]};
    for(const x of AXLE)panel(kit,flare,['side',steps(x-.56,x+.56,.14),steps(.42,.98,.14)]);
    yield;
    panel(kit,{color:PLASTIC,out:-.012,inside:[wheel,(x,y)=>y-.437]},['front',steps(0,.92,.184),[.29,.37,.445]],['side',corner,[.29,.37,.445]]);
    yield;
    panel(kit,{color:DARK,out:-.030},['side',steps(.50,2.72,.55),[.40,.48,.56]],['side',steps(-.86,-.50,.18),[.50,.58,.66]]);
    yield;
    panel(kit,{color:PLASTIC,out:.007,lip:.012,inside:[(x,y,z)=>.772-z,(x,y,z)=>z-.868,(x,y)=>x-.526,(x,y)=>-1.050-x]},['top',steps(-1.11,.54,.41),[.755,.80,.84,.885]]);
    yield;
    panel(kit,{color:PLASTIC,out:.007,lip:.010,inside:[(x,y,z)=>z-.690,(x,y)=>x+1.058]},['top',[-1.10,-1.075,-1.05],steps(0,.72,.36)]);
    yield* front(kit,glass);yield* rear(kit,glass);yield* panes(kit,glass);
  }
  // Grille, lamps, intake and plate.
  function* front(kit,glass){
    const bar=(y,h,out,color,w,lip=0)=>panel(kit,{color,out,lip,inside:[(x,q)=>Math.abs(q-y)-h/2,nose(within(GRILLE,w))]},['front',steps(0,.66,.165),[y-h*.8,y+h*.8]]);
    yield;
    kit.as(.45,.2);for(const y of [.764,.794,.824,.852])bar(y,.011,-.024,'#1b1e20',.004);for(const y of [.915,.950,.985])bar(y,.017,-.018,'#1d2123',.004);
    kit.as(.20,.85);bar(.880,.020,-.004,'#c4cacc',-.004,.02);bar(1.019,.010,-.003,'#c4cacc',-.004,.02);
    // A pale guard round the lower intake, bars in it, and the fog lamps.
    yield;
    kit.as(.42,.55);panel(kit,{color:'#9aa1a4',out:.007,lip:.03,inside:[nose(SKID),(x,y)=>.440-y,outside(nose(INTAKE))]},['front',steps(0,.80,.16),steps(.43,.63,.067)]);
    yield;
    kit.as(.8);for(const y of [.503,.533,.563])panel(kit,{color:'#14171a',out:-.028,inside:[(x,q)=>Math.abs(q-y)-.006,nose(INTAKE)]},['front',steps(0,.64,.16),[y-.008,y+.008]]);
    yield;
    panel(kit,{color:'#15181a',out:-.030,inside:[nose(FOG)]},['front',steps(.60,.90,.07),steps(.56,.73,.06)],['side',steps(3.70,4.05,.07),steps(.56,.73,.06)]);
    const fog=spot('front',.80,.645,-.02);for(const s of [-1,1]){kit.as(.12,.9);kit.ball(fog.p[0],fog.p[1],s*fog.p[2],.012,.030,.036,'#dfe6e8',10);}
    // Head lamp: dark house, two lenses, a white strip below and clear glass over.
    yield;
    const lamp=nose(LAMP);kit.as(.35,.3);panel(kit,{color:'#1a1f22',out:-.045,inside:[lamp]},['front',steps(.48,.90,.07),steps(.88,1.08,.07)],['side',steps(3.60,4.06,.08),steps(.88,1.08,.07)]);
    for(const s of [-1,1])for(const [z,y,r] of LENSES){const {p}=spot('front',z,y,-.040);kit.as(.10,.95);kit.place(new kit.T.CylinderGeometry(r*1.12,r*1.05,.05,14,1,true),'#cfd6d8',p[0]+.004,p[1],s*p[2],0,0,-Math.PI/2);kit.as(.04,.4,1);kit.ball(p[0]+.002,p[1],s*p[2],.022,r,r,'#8fa3ad',12);}
    yield;
    kit.as(.3);panel(kit,{color:'#e9edec',out:-.014,lip:.010,inside:STRIP},['front',steps(.50,.90,.057),steps(.895,.96,.016)],['side',steps(3.70,4.06,.06),steps(.895,1.02,.031)]);
    yield;
    glass.as(.14);panel(glass,{color:'#cfdadd',out:-.001,fine:.004,inside:[lamp]},['front',steps(.48,.90,.07),steps(.88,1.08,.07)],['side',steps(3.60,4.06,.08),steps(.88,1.08,.07)]);
    plate(kit,spot('front',0,.660).p[0]+.012,.660,1);kit.as(.75);kit.box(4.05,.650,0,.17,.17,.60,PLASTIC);
  }
  const LENSES=[[.632,.968,.036],[.742,.977,.032]],STRIP=[nose(within(LAMP,.012)),nose((w,y)=>y-(.936+.13*Math.max(0,w-.90)))];
  // A blank Danish plate: white with a red edge and the blue band of the union.
  function plate(kit,x,y,way){
    kit.as(.35);kit.box(x-way*.004,y,0,.010,.124,.534,DARK);kit.box(x+way*.002,y,0,.006,.110,.520,'#b8252b');kit.box(x+way*.0045,y,0,.005,.100,.508,'#f2f3ef');kit.box(x+way*.0065,y,-way*.231,.004,.100,.046,'#1f3f94');
  }
  const WHITE=tail(poly([[.755,.965],[.86,.965],[.86,1.022],[.755,1.022]],.012)),AMBER=tail(poly([[.755,.892],[.93,.902],[.93,.950],[.755,.950]],.012)),RED=tail(poly([[.750,1.040],[.985,1.040],[.970,1.175],[.757,1.188]],.03));
  function* rear(kit,glass){
    // Tail lamps wrap the corner: red all round, white where she reverses.
    const lamp=tail(TAIL),faces=[['rear',steps(.70,.92,.036),steps(.84,1.22,.075)],['side',steps(-1.12,-.86,.043),steps(.84,1.22,.075)]];
    yield;
    kit.as(.25,.1,.8);panel(kit,{color:'#4d0a0d',out:-.014,fine:.02,inside:[lamp]},...faces);panel(kit,{color:'#8d1216',out:-.008,lip:.006,edge:'#30070a',inside:[RED]},...faces);
    yield;
    kit.as(.4);panel(kit,{color:'#dfe3e2',out:-.008,lip:.006,inside:[WHITE]},['rear',steps(.72,.90,.045),steps(.95,1.03,.04)]);
    yield;
    kit.as(.35);panel(kit,{color:'#a3541a',out:-.008,lip:.006,inside:[AMBER]},['rear',steps(.72,.90,.045),steps(.88,.96,.04)],['side',steps(-1.12,-.90,.044),steps(.88,.96,.04)]);
    yield;
    glass.as(.42);panel(glass,{color:'#b01217',out:.002,fine:.004,inside:[lamp]},...faces);
    // Handle, camera and the third brake lamp in the tailgate.
    yield;
    kit.as(.5);panel(kit,{color:'#15181a',out:-.012,inside:[(x,y,z)=>z-.28,(x,y)=>1.14-y]},['rear',steps(0,.30,.1),steps(1.13,1.28,.05)]);kit.block(-1.128,1.190,0,.030,.030,.26,PLASTIC,{r:.012});kit.as(.3);kit.block(-1.122,1.245,0,.016,.018,.24,'#6d1215',{r:.005});
    // The bumper under it, a step with a place for the plate.
    const B=(x,y,z)=>{z=Math.abs(z);const back=-(x+1.208)+.055*z*z+.040*smooth(.40,.33,z)*smooth(.728,.700,y)+.05*smooth(.58,.49,y)+.02*smooth(.66,.72,y);return round(round(back,z-.932+.03*smooth(.60,.49,y),.11),round(y-.728,.495-y,.02),.035);},around=[(x,y)=>[x,y,.30,0,0,1,.9],(z,y)=>[-.75,y,z,-1,0,0,.7],(x,z)=>[x,.62,z,0,1,0,.3],(x,z)=>[x,.62,z,0,-1,0,.3]];
    kit.as(.75);const side=(x,y,z)=>z-.932+1.208+x-.055*z*z,rows=[.494,.503,.53,.57,.61,.65,.69,.705,.717,.727];
    yield;
    skin(kit,B,around[1],[0,.12,.24,.32,.345,.37,.40,.50,.60,.70,.76,.80,.84,.88,.92],rows,{color:BUMPER,within:[(x,y,z)=>side(x,y,z)-.004]});
    yield;
    skin(kit,B,around[0],steps(-1.20,-.56,.064),rows,{color:BUMPER,within:[(x,y,z)=>-side(x,y,z)-.004],inside:[(x,y)=>x+.565,outside(arch,.536)],lip:.05,edge:BUMPER});
    yield;
    skin(kit,B,around[2],steps(-1.20,-.60,.1),steps(0,.93,.093),{color:'#1d2022',within:[(x,y)=>.719-y],inside:[(x,y,z)=>x+1.02-Math.max(0,z-.80)*3.5,outside(arch,.536)]});skin(kit,B,around[3],steps(-1.20,-.62,.145),steps(0,.93,.15),{color:DARK,within:[(x,y)=>y-.4965]});
    for(let i=0;i<4;i++)for(const s of [-1,1])kit.box(-1.135+i*.026,.731,s*.55,.012,.008,.42,'#101213');
    kit.as(.3);for(const s of [-1,1])kit.block(-1.158,.540,s*.64,.03,.030,.26,'#7d1418',{r:.006,ry:s*.066});
    plate(kit,-1.176,.625,-1);kit.as(.4);for(const s of [-1,1])kit.block(-1.18,.706,s*.12,.03,.014,.05,'#d9dcd6',{r:.004});
  }
  function* panes(kit,glass){
    // Rubber round the glass, the glass, and the black band inside the screens.
    kit.as(.7);
    for(const [i,pane] of PANES.entries()){const [a,b]=i?[.82,1.48]:[1.55,2.45];
      yield;
      panel(kit,{color:DARK,out:-.007,inside:[pane,outside(pane,-.013)]},['pane',steps(a,b,.082),steps(1.24,1.70,.066)]);
      yield;
      glass.as(i?.66:.46);panel(glass,{color:i?'#141b1e':'#1f292c',out:-.008,fine:.006,inside:[within(pane,.006)]},['pane',steps(a,b,.15),steps(1.24,1.70,.115)]);}
    for(const [name,P,outline,w,h,shade,o] of [['screen',SCREEN,WIND,.78,[.03,.91],'#1f2a2d',.40],['back',BACK,REAR,.70,[.09,.51],'#141b1e',.62]]){
      const f=along(P,outline);panel(kit,{color:'#090b0c',out:-.010,inside:[f,(x,y,z)=>-.045-f(x,y,z)]},[name,steps(0,w,.078),steps(...h,.074)]);
      yield;
      glass.as(o);panel(glass,{color:shade,out:-.004,fine:.006,inside:[f]},[name,steps(0,w,.13),steps(...h,.125)]);
    }
    // Scuttle under the windscreen and the wipers that rest on it.
    yield;
    panel(kit,{color:'#101214',out:-.014},['top',steps(2.35,2.80,.15),steps(0,.72,.18)]);
    const wiper=(z0,z1,t)=>{const at=(z,h,o)=>{const {p}=spot('screen',Math.abs(z),h,o);return [p[0],p[1],Math.sign(z)*p[2]];},m=mix(z0,z1,.25);kit.as(.6);kit.rod(at(z0,.09,.010),at(z1,t,.016),.007,DARK,5);kit.bar(at(m,.125,.010),at(z1,t+.05,.010),.012,.016,DARK);};
    wiper(-.62,-.02,.15);wiper(.02,.58,.15);
  }

  /* Everything under and inside the shell. */
  function chassis(kit){
    // Frame, floor, sump and tank keep the light from passing under the body.
    kit.as(.9);for(const s of [-1,1]){kit.box(1.35,.45,s*.44,4.7,.13,.08,'#141617');kit.box(1.62,.545,s*.70,2.1,.03,.42,'#101213');}
    kit.box(1.62,.56,0,2.1,.03,1.62,'#101213');kit.box(3.30,.52,0,1.3,.20,.80,'#121415');kit.box(-.30,.70,0,1.6,.03,1.60,'#101213');kit.box(.55,.42,.0,.9,.18,.62,'#17191a');
    for(const x of [-.75,-.1,.5,1.6])kit.box(x,.46,0,.08,.08,.86,'#141617');
    // Live rear axle on leaf springs, arms and shafts at the front.
    kit.as(.7,.3);kit.rod([0,CAR.tyre,-.70],[0,CAR.tyre,.70],.045,'#24282a',8);kit.ball(0,CAR.tyre,.06,.15,.14,.13,'#24282a',10);kit.rod([.10,.38,.06],[1.2,.42,.06],.035,'#2b2f31',7);
    for(const s of [-1,1]){pipe(kit,[[.62,.47,s*.55],[.25,.335,s*.55],[-.25,.335,s*.55],[-.72,.48,s*.55]],.024,'#1c1f20',{round:.2,sides:5});kit.rod([.12,.40,s*.50],[.02,.80,s*.52],.028,'#3a4144',7);
      kit.rod([CAR.wheelbase,.35,s*.30],[CAR.wheelbase,.31,s*.72],.030,'#24282a',6);kit.rod([CAR.wheelbase,CAR.tyre,s*.2],[CAR.wheelbase,CAR.tyre,s*.70],.024,'#2b2f31',7);kit.rod([CAR.wheelbase-.10,.36,s*.66],[CAR.wheelbase-.05,.90,s*.60],.045,'#1c1f20',7);}
    // Wells round the wheels.
    kit.as(.95);const T=kit.T;for(const x of AXLE)for(const s of [-1,1]){
      const position=[],normal=[],index=[],n=14;for(let i=0;i<=n;i++){const a=mix(-.10,Math.PI+.10,i/n),c=Math.cos(a),q=Math.sin(a),y=.43+.486*q;for(const z of [.56,.893]){position.push(x+.486*c,Math.max(.36,y),s*z);normal.push(-c,-q,0);}}
      for(let i=0;i<n;i++){const a=i*2;index.push(...(s>0?[a,a+1,a+3,a,a+3,a+2]:[a,a+3,a+1,a,a+2,a+3]));}
      kit.raw(position,normal,index,'#0c0e0f');kit.place(new T.CircleGeometry(.486,14,-.10,Math.PI+.20),'#0c0e0f',x,.43,s*.56,0,s>0?0:Math.PI,0);}
    // Mud flaps, exhaust, and the side steps.
    kit.as(.85);for(const s of [-1,1]){kit.box(-.538,.335,s*.80,.012,.36,.27,RUBBER,0,0,-.05);kit.box(CAR.wheelbase-.548,.34,s*.80,.012,.24,.25,RUBBER,0,0,.06);}
    kit.as(.45,.7);pipe(kit,[[1.9,.37,.32],[.62,.36,.34],[.30,.38,.62],[-.40,.42,.66],[-.92,.42,.66],[-1.06,.408,.67]],.032,'#4d5355',{round:.12,sides:7});kit.rod([.95,.36,.34],[.60,.36,.34],.085,'#585e60',9);
    for(const s of [-1,1]){
      kit.as(.7);kit.block(1.60,.455,s*.868,1.98,.050,.165,PLASTIC,{r:.018});for(let i=0;i<9;i++)kit.box(1.60+(i-4)*.205,.4815,s*.872,.14,.004,.105,'#0f1112');kit.as(.35,.8);kit.box(1.60,.452,s*.949,1.96,.026,.008,'#aab1b3');
      kit.as(.8);for(const x of [.85,1.6,2.35])kit.box(x,.43,s*.68,.05,.03,.36,DARK);}
  }
  function interior(kit){
    // The bed: liner with ribs, boxes over the wheels, and the gate.
    kit.as(.88);const wall=(x,y,z,sx,sy,sz,c='#1d2021')=>kit.box(x,y,z,sx,sy,sz,c);
    wall(-.28,.785,0,1.60,.03,1.50);for(let i=0;i<11;i++)kit.box(-.28,.804,(i-5)*.125,1.56,.014,.055,'#26292b');
    for(const s of [-1,1]){wall(-.28,1.03,s*.772,1.60,.49,.016);kit.block(0,.90,s*.67,.86,.24,.20,'#1f2324',{r:.05});for(let i=0;i<6;i++)kit.box(-.95+i*.27,1.05,s*.760,.05,.42,.016,'#272b2d');kit.as(.4,.8);for(const x of [-.92,.36])kit.place(new kit.T.TorusGeometry(.022,.006,5,10),STEEL,x,1.10,s*.744);kit.as(.88);}
    wall(.505,1.03,0,.022,.50,1.55);wall(-1.062,1.03,0,.018,.48,1.40);kit.as(.6);kit.box(.546,.97,0,.012,.66,1.60,'#090a0b');
    // Cab: floor, bulkheads, trim and lining.
    kit.as(.95);wall(1.62,.60,0,2.05,.02,1.56,'#141617');wall(2.70,.88,0,.03,.60,1.60,'#0e1011');wall(.60,.93,0,.03,.62,1.60,'#1a1d1f');for(const s of [-1,1])wall(1.56,.90,s*.800,1.93,.62,.02,'#222629');
    const lining={color:'#6f7473',out:-.030,flip:true,fine:.02};
    panel(kit,{...lining},['roof',steps(.66,2.05,.35),steps(0,.70,.233)]);panel(kit,{...lining,color:'#3a3f41',inside:[outside(PANES[0],-.01),outside(PANES[1],-.01)]},['pane',steps(.60,2.5,.27),steps(1.22,1.72,.167)]);
    panel(kit,{...lining,color:'#2b3032',inside:[outside(along(SCREEN,WIND),-.03)]},['screen',steps(.0,.84,.21),steps(0,1.02,.25)]);panel(kit,{...lining,color:'#2b3032',inside:[outside(along(BACK,REAR),-.03)]},['back',steps(0,.84,.21),steps(0,.60,.20)]);
    // Dash with its hood and screen, wheel on the left, mirror.
    kit.as(.8);kit.block(2.44,1.085,0,.50,.17,1.50,'#1b1f21',{r:.06});kit.box(2.36,.94,0,.30,.26,1.50,'#24292b');kit.block(2.27,1.155,-.38,.20,.10,.36,'#16191b',{r:.04});kit.box(2.22,1.10,0,.03,.22,.24,'#0c0e10');
    kit.box(1.80,.77,0,1.0,.30,.22,'#1f2426');kit.rod([2.05,.91,0],[2.00,1.05,0],.012,DARK,5);kit.ball(2.0,1.06,0,.028,.030,.028,DARK,7);kit.block(2.00,1.660,0,.03,.065,.24,DARK,{r:.015});
    kit.place(new kit.T.TorusGeometry(.185,.015,6,24),'#101213',2.055,1.075,-.38,0,Math.PI/2,-.42);kit.rod([2.07,1.07,-.38],[2.23,1.0,-.38],.030,DARK,7);kit.block(2.065,1.07,-.38,.04,.10,.13,'#15181a',{r:.03,rz:-.42});kit.bar([2.058,1.07,-.55],[2.058,1.07,-.21],.03,.018,'#15181a',{flat:[.4,.9,0]});
    // Seats.
    kit.as(.9);for(const z of [-.38,.38]){kit.block(1.62,.79,z,.52,.16,.50,SEAT,{r:.06,rz:.10});kit.block(1.315,1.09,z,.13,.58,.48,SEAT,{r:.055,rz:.20,taper:.88});kit.block(1.225,1.445,z,.09,.17,.25,SEAT,{r:.04,rz:.16});kit.box(1.62,.67,z,.40,.12,.40,DARK);}
    kit.box(.93,.79,0,.48,.16,1.36,SEAT);kit.block(.72,1.06,0,.12,.52,1.36,SEAT,{r:.05,rz:.16});for(const z of [-.42,0,.42])kit.block(.675,1.375,z,.08,.12,.23,SEAT,{r:.035,rz:.14});
  }
  function fittings(kit,paint){
    for(const s of [-1,1]){
      // Mirrors on a black foot, handles in their hollows.
      kit.as(.6);kit.bar([2.34,1.255,s*.850],[2.34,1.300,s*.975],.080,.040,PLASTIC,{flat:[1,0,0]});kit.as(.34,.5,1);kit.block(2.345,1.355,s*1.040,.125,.178,.210,paint,{r:.048,ry:s*.10,taper:.90});kit.as(.5);kit.block(2.338,1.277,s*1.036,.128,.042,.200,PLASTIC,{r:.02,ry:s*.10});kit.as(.03,1);kit.block(2.284,1.360,s*1.041,.012,.130,.158,'#9fb0b7',{r:.005,ry:s*.10});
      for(const x of [1.655,.80]){const {p}=spot('side',x,1.095);kit.as(.5);kit.ball(p[0]+.01,p[1]-.006,s*(p[2]-.004),.085,.026,.006,'#14181a',10);kit.as(.34,.5,1);kit.block(p[0],p[1]+.004,s*(p[2]+.030),.205,.030,.018,paint,{r:.009});for(const d of [-.085,.085])kit.box(p[0]+d,p[1]+.002,s*(p[2]+.010),.032,.028,.036,paint);}
      const w=spot('side',SIDELAMP[0],SIDELAMP[1]);kit.as(.3);kit.block(w.p[0],w.p[1],s*w.p[2],.070,.022,.008,'#b86a1c',{r:.004});
    }
    // Bar behind the cab, down along the rails.
    kit.as(.55,.15);for(const s of [-1,1]){pipe(kit,[[.36,1.300,s*.815],[.44,1.62,s*.700],[.44,1.708,s*.62],[.44,1.715,0]],.032,'#15181a',{round:.13,sides:8,caps:false});pipe(kit,[[.415,1.53,s*.733],[.14,1.405,s*.805],[-.40,1.400,s*.818],[-.50,1.300,s*.818]],.028,'#15181a',{round:.12,sides:7,caps:false});for(const x of [.36,-.50])kit.box(x,1.306,s*.818,.15,.018,.085,'#15181a');}
    // Whip on the roof.
    kit.as(.5);kit.block(.80,1.790,0,.09,.030,.045,DARK,{r:.012});kit.rod([.80,1.80,0],[.66,2.00,0],.0045,DARK,5,.002);
  }
  const SIDELAMP=[2.76,.99];
  function towbar(kit){
    // It stays with the wheels, not with the leaning body, so the ball is where the physics has it.
    const {x,y}=CAR.hitch;kit.as(.75,.2);kit.rod([-.98,.41,-.50],[-.98,.41,.50],.038,'#1b1e1f',8);for(const s of [-1,1])kit.box(-.86,.44,s*.47,.32,.14,.02,'#1b1e1f');
    pipe(kit,[[-.98,.385,0],[-1.10,.372,0],[x-.006,.372,0],[x,y-.03,0]],.021,'#26292a',{round:.075,sides:9});kit.as(.22,.9);kit.drum(x,y-.034,0,.021,.026,'#c3c9ca',.021,10);kit.ball(x,y,0,.025,.025,.025,'#d5dadb',11);
    kit.as(.6);kit.block(-1.115,.435,.17,.06,.075,.085,DARK,{r:.012});
  }
  // The driver from the crew's own head, with jacket and hands on the wheel.
  function driver(kit){
    const T=kit.T,graphics=global.SailingGraphics,z=-.38,skin='#c69a80',coat='#b8402f';kit.as(.75);
    const hip=[1.52,.93,z],neck=[1.405,1.405,z];kit.as(.9);
    loft(kit,[{y:.87,x:hip[0],z,a:.15,b:.19,p:2.6},{y:1.04,x:1.480,z,a:.135,b:.180,p:2.6},{y:1.22,x:1.440,z,a:.140,b:.205,p:2.8},{y:1.33,x:1.420,z,a:.115,b:.200,p:2.6},{y:1.385,x:1.410,z,a:.075,b:.110,p:2.2},{y:1.415,x:1.41,z,a:.058,b:.066,p:2}],coat,{sides:18});
    for(const s of [-1,1]){const shoulder=[1.415,1.315,z+s*.195],elbow=[1.66,1.11,z+s*.275],hand=[2.015,1.175,z+s*.165];kit.rod(shoulder,elbow,.066,coat,10,.052);kit.ball(...shoulder,.070,.070,.070,coat,10);kit.ball(...elbow,.054,.054,.054,coat,8);kit.rod(elbow,hand,.050,coat,10,.036);kit.ball(hand[0]+.02,hand[1]+.004,hand[2],.045,.036,.034,skin,8);
      kit.rod([1.55,.90,z+s*.10],[1.98,.95,z+s*.13],.082,'#2c3742',9,.066);}
    kit.rod(neck,[1.418,1.49,z],.052,skin,10);
    const head=graphics?.crewGeometry&&global.FRI_VIND_HUMAN_GLB?graphics.crewGeometry(T).headFar:null;
    if(head)kit.tinted(head,skin,new T.Matrix4().compose(new T.Vector3(1.435,1.580,z),new T.Quaternion().setFromEuler(new T.Euler(0,Math.PI/2,0)),new T.Vector3(1,1,1)));
    else{kit.ball(1.44,1.56,z,.10,.125,.080,skin,14);kit.ball(1.425,1.595,z,.105,.100,.086,'#3b2d24',14);}
  }
  function carWheel(T){
    const kit=new Parts(T),R=CAR.tyre;
    // Tyre: bead, wall, shoulder with lugs, and three grooves in the tread.
    kit.as(.93);const half=[[.236,.088],[.246,.106],[.264,.115],[.302,.1275],[.338,.1255],[.358,.119],[.372,.110],[R-.003,.096],[R,.084],[R,.058],[R,.058],[R-.010,.055],[R-.010,.043],[R,.040],[R,.040]],inner=[half[0],half[3],half[5],half[7],half[9]];
    const all=[...inner.map(([r,w])=>[r,-w]),...half.slice().reverse()],n=all.length;kit.turned(all,'#1c1d1e',{sides:36,lug:.006,lugs:i=>i===3||i===n-7||i===n-8});
    // Rim: barrel, lip, five split spokes, hub, brake.
    kit.as(.30,.85);kit.turned([[.242,.088],[.243,.095],[.237,.1005],[.227,.098],[.221,.086],[.216,.02],[.206,-.075]],'#aab0b3',{sides:20});
    kit.as(.55,.5);kit.turned([[.150,-.03],[.150,-.005],[.150,-.005],[.080,-.005],[.078,.02],[.05,.02]],'#54595b',{sides:16});kit.box(.128,.0,-.012,.07,.17,.07,'#3a3f41');kit.as(.9);kit.turned([[.21,-.074],[0,-.074]],'#0b0c0d',{sides:12});
    kit.as(.28,.8,.5);const face='#b4babd';for(let i=0;i<5;i++){const a=i*Math.PI*.4,at=(r,q,w)=>[r*Math.cos(a+q),r*Math.sin(a+q),w],flat=q=>[-Math.sin(a+q),Math.cos(a+q),0];
      kit.bar(at(.045,0,.062),at(.118,0,.070),.072,.036,face,{flat:flat(0),end:.92,ends:false});for(const s of [-1,1])kit.bar(at(.100,s*.06,.070),at(.224,s*.225,.080),.037,.034,face,{flat:flat(s*.35),end:.95,ends:false});}
    kit.turned([[.066,.045],[.064,.080],[.034,.086],[.030,.092],[0,.092]],face,{sides:14});kit.as(.4,.6);for(let i=0;i<6;i++){const a=i*Math.PI/3+.3;kit.place(new T.CylinderGeometry(.009,.009,.012,5,1,true),'#3c4143',.050*Math.cos(a),.050*Math.sin(a),.086,Math.PI/2);}
    return kit;
  }
  // Four wheels in one draw. The left ones are turned round, not mirrored.
  class Wheels{
    constructor(T,mesh,places,r){
      this.places=places;this.r=r;this.mesh=mesh;const v=()=>new T.Vector3(),q=()=>new T.Quaternion();
      Object.assign(this,{m:new T.Matrix4(),p:v(),one:new T.Vector3(1,1,1),up:new T.Vector3(0,1,0),axle:new T.Vector3(0,0,1),a:q(),b:q(),face:q().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI)});
    }
    set(i,spin,steer=0){
      const [x,z]=this.places[i];this.a.setFromAxisAngle(this.up,-steer);this.b.setFromAxisAngle(this.axle,-spin);this.a.multiply(this.b);if(z<0)this.a.multiply(this.face);
      this.mesh.setMatrixAt(i,this.m.compose(this.p.set(x,this.r,z),this.a,this.one));this.mesh.instanceMatrix.needsUpdate=true;
    }
  }
  function wheels(T,kit,places,r){
    const solid=kit.build(materials(T).solid),mesh=new T.InstancedMesh(solid.geometry,solid.material,places.length),w=new Wheels(T,mesh,places,r);mesh.castShadow=mesh.receiveShadow=true;
    places.forEach((_,i)=>w.set(i,0));mesh.computeBoundingSphere();mesh.boundingSphere.radius+=r;return w;
  }

  /* set: steer in radians, right positive. spin: how far the wheels have rolled
     ahead, in radians, one number or [front left, front right, rear left, rear
     right]. pitch and roll: lean of the body, nose up and to the right positive.
     blinkers: -1 left, 1 right, true both. */
  // Built in one go when she is needed at once, or a few panels at a time ahead
  // (`carMaking`): in one go it stood the picture still for half a second.
  function car(T,options){const making=carMaking(T,options);let step;while(!(step=making.next()).done);return step.value;}
  function* carMaking(T,{paint='#9da6ab'}={}){
    const group=new T.Group(),body=new T.Group(),kit=new Parts(T),glass=new Parts(T),{solid,glass:pane}=materials(T);group.name='pickup';body.name='pickup-body';
    yield* bodywork(kit,glass,paint);yield;chassis(kit);yield;interior(kit);yield;fittings(kit,paint);yield;
    const shell=kit.build(solid),windows=glass.build(pane);shell.name='pickup-shell';windows.name='pickup-glass';windows.castShadow=false;windows.receiveShadow=false;windows.renderOrder=2;body.add(shell,windows);
    yield;
    const bar=new Parts(T);towbar(bar);const fixed=bar.build(solid);fixed.name='pickup-towbar';group.add(body,fixed);
    yield;
    const figure=new Parts(T);driver(figure);const man=figure.build(solid);man.name='pickup-driver';body.add(man);
    yield;
    const t=CAR.track/2,L=CAR.wheelbase,set=wheels(T,carWheel(T),[[L,-t],[L,t],[0,-t],[0,t]],CAR.tyre);set.mesh.name='pickup-wheels';group.add(set.mesh,shade(T,-CAR.rear+.1,L+CAR.front-.1,CAR.width/2-.05,set.places,CAR.tyre,.52));
    // Lamps are laid over the lenses and only drawn while they burn.
    const lamp=(color,draw)=>{const k=new Parts(T);draw(k);const mesh=glow(T,k,color);body.add(mesh);return mesh;},lit=(k,out,inside,...faces)=>panel(k,{color:'#fff',out,inside},...faces);
    yield;
    const red=lamp('#ff2a18',k=>lit(k,.004,[RED],['rear',steps(.70,.92,.036),steps(1.02,1.20,.06)],['side',steps(-1.12,-.86,.043),steps(1.02,1.20,.06)]));
    const stop=lamp('#ff3a22',k=>k.box(-1.126,1.245,0,.014,.016,.236,'#fff'));
    const back=lamp('#fffdf2',k=>lit(k,.004,[WHITE],['rear',steps(.72,.90,.045),steps(.95,1.03,.04)]));
    yield;
    const head=lamp('#fffef4',k=>{for(const s of [-1,1])for(const [z,y,r] of LENSES){const {p}=spot('front',z,y,-.012);k.ball(p[0]-.004,p[1],s*p[2],.006,r*.88,r*.88,'#fff',12);}
      lit(k,-.010,STRIP,['front',steps(.50,.90,.057),steps(.895,.96,.016)],['side',steps(3.70,4.06,.06),steps(.895,1.02,.031)]);});
    yield;
    const amber=[-1,1].map(s=>lamp('#ffa31a',k=>{
      const one=new Parts(T);lit(one,.004,[AMBER],['rear',steps(.72,.90,.045),steps(.88,.96,.04)],['side',steps(-1.12,-.90,.044),steps(.88,.96,.04)]);lit(one,.001,[nose(within(LAMP,.012)),nose(w=>1.05-w)],['side',steps(3.60,4.0,.06),steps(.92,1.08,.05)]);
      // Only the triangles on this side.
      const keep=[];for(let i=0;i<one.index.length;i+=3)if(one.position[one.index[i]*3+2]*s>0)keep.push(one.index[i],one.index[i+1],one.index[i+2]);k.raw(one.position,one.normal,keep,'#fff');
      const w=spot('side',...SIDELAMP).p;k.box(w[0],w[1],s*(w[2]+.003),.066,.018,.006,'#fff');}));
    const arm=new T.Vector3(),PIVOT=[1.55,.52];
    function set_(state={}){
      const {steer=0,spin=0,brake=false,reverse=false,lights=false,blinkers=0,pitch=0,roll=0,bounce=0,driver=true}=state,k=Math.tan(steer)/L;
      // The inner wheel turns tighter than the outer one.
      for(let i=0;i<4;i++){const a=i<2?Math.atan(k*L/(1-k*(i?t:-t))):0;set.set(i,typeof spin==='number'?spin:spin[i]||0,a);}
      body.rotation.set(roll,0,pitch);arm.set(PIVOT[0],PIVOT[1],0).applyEuler(body.rotation);body.position.set(PIVOT[0]-arm.x,PIVOT[1]-arm.y+bounce,-arm.z);
      red.visible=lights||brake;red.material.color.setRGB(brake?1:.42,brake?.03:.008,brake?.015:.006);stop.visible=!!brake;back.visible=!!reverse;head.visible=!!lights;amber[0].visible=blinkers===true||blinkers===-1||blinkers===2;amber[1].visible=blinkers===true||blinkers===1||blinkers===2;man.visible=!!driver;
    }
    set_();return {group,set:set_};
  }

  /* ---- The boat trailer ---------------------------------------------------- */

  const ZINC=['#b0b8bb','#a5aeb2','#bac1c4','#abb3b7'],WEB='#2b5f9e',TIE='#d3611f',GRIP='#15171a',CARPET='#3b3f43';
  // The underside of the boat over a point of the trailer. Without drawn lines
  // the rollers say how high she lies.
  function underside(id,t){
    const lines=global.PowerboatLines.LINES[id],boat=lines&&global.SailingBoats.get(id);
    return lines?(x,z)=>global.PowerboatLines.bottom(boat,x-t.seat.x,z)+t.seat.y:(x,z)=>t.roller+Math.abs(z)*.40;
  }
  /* Where everything sits, worked out from the numbers in tow.js.
     b: middle of a side beam. bend: where the beams turn in to the drawbar.
     nose: where they end at the coupling. */
  function layout(id,t){
    const front=Math.max(...t.axles),rear=Math.min(...t.axles),b=t.track/2-t.tyreWidth/2-.15,bend=Math.max(front+t.tyre+.45,t.hitch.x*.44),nose=t.hitch.x-.66,under=underside(id,t);
    const wide=x=>x<bend?b:mix(b,.060,clamp((x-bend)/(nose-bend),0,1)),high=x=>x<bend?t.frame:mix(t.frame,t.hitch.y-.005,clamp((x-bend)/(nose-bend),0,1));
    // Keel rollers: the waist meets the keel, and no lower than the physics has it.
    const keel=t.keel.map(x=>({x,top:Math.max(t.roller,under(x,0))})),side=[];
    for(const x of t.bunks?[]:t.side?.at||[])for(const s of [-1,1]){
      const z=t.side.z,y=under(x,z),a=Math.atan((under(x,z+.05)-under(x,z-.05))/.1),r=.060;
      side.push({x,s,a,r,z:z+r*Math.sin(a),y:y-r*Math.cos(a),dz:Math.sin(a),dy:-Math.cos(a)});
    }
    // Bunks: straight planks under the bottom, turned to its slope.
    const bunk=t.bunks&&(()=>{const {z,from,to}=t.bunks,mid=(from+to)/2,a=Math.atan((under(mid,z+.05)-under(mid,z-.05))/.1);return {z,from,to,a,top:x=>mix(under(from,z),under(to,z),(x-from)/(to-from))};})();
    // A light trailer has slimmer beams and no brakes.
    const light=t.mass<400;
    return {front,rear,b,bend,nose,wide,high,keel,side,bunk,light,deep:light?.045:.06,R:t.tyre+.062,under};
  }
  // A curved sheet with two sides: a cross-section [z, height] swept along the
  // points {x,y,nx,ny}.
  function sheet(kit,path,section,color,s,thick=.004){
    for(const [d,way] of [[0,1],[-thick,-1]]){
      const position=[],normal=[],index=[],n=path.length;
      for(let k=0;k<section.length-1;k++){
        const [z0,h0]=section[k],[z1,h1]=section[k+1],l=Math.hypot(z1-z0,h1-h0),nz=-(h1-h0)/l*way,nr=(z1-z0)/l*way,base=position.length/3;
        for(const p of path)for(const [z,h] of [[z0,h0],[z1,h1]]){position.push(p.x+p.nx*(h+d),p.y+p.ny*(h+d),s*z);normal.push(p.nx*nr,p.ny*nr,s*nz);}
        for(let i=0;i<n-1;i++){const a=base+i*2;index.push(...(s*way>0?[a,a+1,a+3,a,a+3,a+2]:[a,a+3,a+1,a,a+2,a+3]));}
      }
      kit.raw(position,normal,index,color);
    }
  }
  function frame(kit,t,L){
    let tone=0;const zinc=()=>{kit.as(.44,.70);return ZINC[tone++%4];},{b,bend,nose,wide,high,front,rear,bunk,light,deep}=L,tail=t.tail+.13,py=t.hitch.y;
    // Side beams, bent in to a drawbar, with a plate over each bend.
    for(const s of [-1,1]){
      kit.bar([tail,t.frame,s*b],[bend+.004,t.frame,s*b],.060,deep*2,zinc(),{chamfer:.16});
      kit.bar([bend-.004,t.frame,s*b],[nose,high(nose),s*wide(nose)],.060,deep*2,zinc(),{chamfer:.16});
      kit.box(bend,t.frame,s*(b+.032),.30,.085,.006,zinc());kit.box(tail-.002,t.frame,s*b,.004,.10,.045,'#23282a');
      for(const d of [-.11,-.05,.05,.11])bolt(kit,[bend+d,t.frame,s*(b+.036)],[0,0,s]);
      kit.as(.35);for(const x of [tail+.22,mix(front+t.tyre,bend,.62)])kit.box(x,t.frame,s*(b+.032),.09,.034,.006,'#d07a16');
      for(const x of [mix(bend,nose,.34)]){kit.as(.3);kit.box(x,high(x),s*(wide(x)+.033),.09,.034,.006,'#d07a16',0,s*Math.atan((b-.06)/(nose-bend)),0);}
    }
    // Cross members with the brackets of the keel rollers.
    for(const {x,top} of L.keel){
      const w=wide(x),y=high(x)+.022,axle=top-WAIST;
      kit.bar([x,y,-w+.02],[x,y,w-.02],.070,.070,zinc(),{flat:[1,0,0],ends:false});
      kit.box(x,y+.038,0,.085,.006,.275,zinc());for(const s of [-1,1]){kit.box(x,(y+axle)/2+.022,s*.132,.056,axle-y+.032,.007,zinc());kit.as(.4,.6);kit.place(new kit.T.CylinderGeometry(.016,.016,.012,6),'#7e8689',x,axle,s*.141,Math.PI/2);}
    }
    // A bare one behind the last roller and one where the drawbar begins.
    for(const x of [tail+.05,bend-.12])kit.bar([x,high(x)-.012,-wide(x)+.02],[x,high(x)-.012,wide(x)-.02],.06,.06,zinc(),{flat:[1,0,0],ends:false});
    // Side rollers: two on a rocker, on a post clamped to the beam.
    for(const q of L.side){
      const {x,s,a,r}=q,ax=[0,Math.sin(a),s*Math.cos(a)],p=[x,q.y+q.dy*.062,s*(q.z+q.dz*.062)],pz=b-.060,top=p[1]-.055;
      for(const d of [-.050,.050])kit.bar([x-.20,q.y+ax[1]*d,s*q.z+ax[2]*d],[x+.20,q.y+ax[1]*d,s*q.z+ax[2]*d],.007,.050,zinc(),{flat:ax,chamfer:.4});
      kit.as(.4,.6);for(const o of [-ROCKER,ROCKER])kit.rod([x+o,q.y-ax[1]*.064,s*q.z-ax[2]*.064],[x+o,q.y+ax[1]*.064,s*q.z+ax[2]*.064],.011,'#7e8689',6);
      kit.rod([x,p[1]-ax[1]*.055,p[2]-ax[2]*.055],[x,p[1]+ax[1]*.055,p[2]+ax[2]*.055],.021,zinc(),8);for(const d of [-.050,.050])kit.bar([x,p[1]+ax[1]*d,p[2]+ax[2]*d],[x,q.y+ax[1]*d,s*q.z+ax[2]*d],.007,.07,zinc(),{flat:ax,ends:false});
      kit.bar([x,t.frame-.075,s*pz],[x,top,s*pz],.050,.050,zinc(),{chamfer:.2});kit.bar([x,top-.022,s*(pz+.012)],[x,p[1]-.008,p[2]],.044,.036,zinc(),{flat:[1,0,0]});
      kit.box(x,t.frame,s*(b+.034),.105,.10,.007,zinc());for(const [u,v] of [[-.036,-.034],[.036,-.034],[-.036,.034],[.036,.034]])bolt(kit,[x+u,t.frame+v,s*(b+.038)],[0,0,s]);
      for(const v of [-.066,.066])kit.box(x,t.frame+v,s*(b-.02),.09,.010,.115,zinc());
    }
    // Bunks: planks in dark carpet, on two brackets each from the cross members.
    if(bunk)for(const s of [-1,1]){
      const {a,z,from,to,top}=bunk,n=[0,Math.cos(a),-s*Math.sin(a)],across=[0,Math.sin(a),s*Math.cos(a)],at=(x,d,o=0)=>[x,top(x)-n[1]*d+across[1]*o,s*z-n[2]*d+across[2]*o];
      kit.as(.97);kit.bar(at(from,.025),at(to,.025),.105,.046,CARPET,{flat:across,chamfer:.22});for(const x of [from-.0015,to+.0015])kit.box(x,at(x,.025)[1],at(x,.025)[2],.002,.030,.080,'#2a2d30',s*-a);
      // The seam where the carpet meets, and its staples, are underneath.
      kit.bar(at(from+.01,.0485),at(to-.01,.0485),.020,.003,'#26292b',{flat:across,ends:false});
      for(const x of [L.keel[0].x,L.keel.at(-1).x]){
        const p=at(x,.050),y=high(x)+.057,pz=s*(z+.022);
        kit.bar([x,y-.04,pz],[x,p[1]-.012,pz],.052,.007,zinc(),{flat:[1,0,0]});kit.bar([x+.024,y-.04,pz-s*.022],[x+.024,p[1]-.012,pz-s*.022],.007,.046,zinc(),{flat:[1,0,0],ends:false});
        kit.bar([x-.045,p[1]-.004,p[2]],[x+.045,p[1]-.004,p[2]],.085,.007,zinc(),{flat:across});for(const o of [-.026,.026])bolt(kit,[x+.03,p[1]-.010+across[1]*o,p[2]+across[2]*o],[0,-1,0],.007);
        kit.box(x,y+.004,pz-s*.018,.09,.008,.075,zinc());for(const o of [-.028,.028])bolt(kit,[x+o,y+.011,pz-s*.036],[0,1,0],.008);
      }
    }
    // Rubber torsion axles: a square tube under the beams and trailing arms.
    const arm=b+.088;for(const x of t.axles){
      kit.bar([x+.17,t.tyre+.005,-arm+.005],[x+.17,t.tyre+.005,arm-.005],light?.058:.076,light?.058:.076,zinc(),{flat:[1,0,0],chamfer:.22});
      for(const s of [-1,1]){
        kit.box(x+.17,t.frame-deep-.004,s*b,.20,.009,.10,zinc());for(const d of [-.075,.075])kit.box(x+.17+d,t.frame-deep-.012,s*b,.02,.012,.02,'#6d7477');
        kit.bar([x+.205,t.tyre+.005,s*arm],[x-.035,t.tyre,s*arm],.032,.084,zinc());
        kit.as(.6,.4);kit.place(new kit.T.CylinderGeometry(.118,.112,.040,20),'#4a5053',x,t.tyre,s*(arm+.036),Math.PI/2);
        kit.as(.7);kit.rod([x+.06,t.tyre-.05,s*(arm-.02)],[x+.17,t.frame-.10,s*(b-.05)],.007,'#1a1c1d',5);
      }
    }
    // Mudguards over the wheels, on flat stays from the beam.
    const zi=b+.118,zo=t.width/2,R=L.R,path=[],arc=(cx,a,b,n)=>{for(let i=0;i<=n;i++){const q=mix(a,b,i/n),c=Math.cos(q),d=Math.sin(q);path.push({x:cx+R*c,y:t.tyre+R*d,nx:c,ny:d});}};
    if(front>rear){arc(rear,Math.PI+.10,Math.PI/2,9);arc(front,Math.PI/2,-.10,9);}else arc(rear,Math.PI+.02,-.02,18);
    for(const s of [-1,1]){
      const c=zinc();kit.as(.40,.74);sheet(kit,path,[[zi,-.030],[zi,-.004],[zi+.004,0],[zo-.040,0],[zo-.018,-.005],[zo-.004,-.018],[zo,-.036],[zo,-.052]],c,s);
      for(const q of front>rear?[-.62,0,.62]:[-.75,.75]){const x=(front+rear)/2+Math.sign(q)*(front-rear)/2+(R-.055)*Math.sin(q),y=t.tyre+(R-.055)*Math.cos(q)+.030,z=zi-.006;
        kit.bar([x,t.frame,s*(b+.028)],[x,t.frame,s*(z+.002)],.045,.007,zinc(),{flat:[1,0,0],ends:false});kit.box(x,(t.frame+y)/2,s*z,.045,y-t.frame+.004,.007,zinc());bolt(kit,[x,y-.05,s*(z+.004)],[0,0,s]);}
    }
    // Drawbar plates, the housing of the overrun brake, its boot and the coupling.
    const y=high(nose),w=wide(nose);
    for(const d of [-deep-.004,deep+.004])kit.box(nose-(light?.11:.16),y+d,0,light?.28:.40,.008,light?.21:.30,zinc());
    const hx=t.hitch.x;
    if(light)kit.bar([nose-.34,py-.002,0],[hx-.06,py+.018,0],.060,.060,zinc(),{chamfer:.14});
    else{kit.as(.55,.45);kit.block(nose+.075,py+.012,0,.31,.125,.135,'#7a8285',{r:.025});for(const d of [-.045,.12])for(const s of [-1,1])bolt(kit,[nose+d,py+.052,s*.069],[0,0,s]);
    kit.as(.85);const ribs=[];for(let i=0;i<=14;i++)ribs.push(new kit.T.Vector2(i%2?.031:.045,i/14*.155));kit.place(new kit.T.LatheGeometry(ribs,14),'#141617',nose+.225,py+.018,0,0,0,-Math.PI/2);
    kit.as(.40,.70);kit.rod([nose+.37,py+.018,0],[hx-.12,py+.022,0],.027,'#8b9396',12);}
    loft(kit,[{y:py-.028,x:hx-.010,a:.052,b:.040,p:2.6},{y:py-.020,x:hx-.012,a:.060,b:.048,p:2.8},{y:py+.016,x:hx-.016,a:.062,b:.046,p:2.8},{y:py+.034,x:hx-.022,a:.056,b:.038,p:2.6},{y:py+.044,x:hx-.030,a:.040,b:.026,p:2.4}],'#30363a',{sides:20});
    kit.bar([hx-.17,py+.022,0],[hx-.055,py+.020,0],.062,.052,'#30363a',{chamfer:.3});kit.bar([hx-.035,py+.050,0],[hx-.150,py+.074,0],.034,.016,'#30363a');kit.as(.6);kit.bar([hx-.125,py+.072,0],[hx-.225,py+.088,0],.036,.024,'#a81d1b',{chamfer:.35});
    if(light){for(const d of [-.13,-.075])for(const s of [-1,1])bolt(kit,[hx+d-.06,py+.020,s*.033],[0,0,s]);}
    kit.as(.44,.70);kit.block(nose-.02,py+.035,light?.085:.128,.085,.075,.075,ZINC[1],{r:.012});
    // Hand brake lying down, and its rod back to the axles.
    if(!light){kit.as(.45,.6);kit.bar([nose+.10,py+.07,-.045],[nose-.20,py+.205,-.045],.010,.032,'#7d8588');kit.as(.7);kit.bar([nose-.18,py+.196,-.045],[nose-.31,py+.255,-.045],.026,.034,GRIP,{chamfer:.35});
    kit.as(.45,.6);kit.rod([nose-.05,t.frame-.045,0],[rear+.25,t.frame-.072,0],.006,'#838b8e',5);for(const x of t.axles)kit.box(x+.27,t.frame-.072,0,.02,.05,.16,'#7d8588');}
    // Light cable along the beams.
    kit.as(.8);for(const s of [-1,1]){kit.rod([nose,y+.045,s*(w-.037)],[bend,t.frame+.045,s*(b-.037)],.006,'#101213',4);kit.rod([bend,t.frame+.045,s*(b-.037)],[tail,t.frame+.045,s*(b-.037)],.006,'#101213',4);}
    winchPost(kit,t,L,zinc);
    // The cables that hang by the ball: safety chain, breakaway wire, lamp lead.
    kit.as(.35,.8);const chain=hang([nose+.20,py-(light?.022:.055),light?.034:.055],[hx+.035,py-.075,.022],.075,20);for(let i=0;i<chain.length-1;i++){const p=chain[i],q=chain[i+1];kit.place(new kit.T.TorusGeometry(.0115,.0038,3,7),'#8f979a',(p[0]+q[0])/2,(p[1]+q[1])/2,(p[2]+q[2])/2,i%2?.6:.6+Math.PI/2,0,Math.atan2(q[1]-p[1],q[0]-p[0]),1.75,1,1);}
    if(!light){kit.as(.6);pipe(kit,hang([nose+.18,py-.02,-.071],[hx+.030,py-.070,-.020],.050,7),.0045,'#a3201c',{round:.03,sides:5,caps:false});}
    kit.as(.8);const lead=hang([nose+.02,py+.078,.045],[hx-.19,py+.062,.052],.012,4).concat(hang([hx-.12,py+.02,.072],[hx+.040,py-.055,.050],.045,5));pipe(kit,lead,.0075,'#101213',{round:.05,sides:6});kit.rod([hx+.030,py-.062,.052],[hx+.085,py-.045,.095],.017,'#1b1e20',8);
  }
  const WAIST=.050,ROCKER=.135;
  // Points along something that hangs between two others, `sag` low in the middle.
  const hang=(a,b,sag,n)=>range(0,1,n).map(t=>[mix(a[0],b[0],t),mix(a[1],b[1],t)-4*sag*t*(1-t),mix(a[2],b[2],t)]);
  // A hexagon head seen along the way n.
  function bolt(kit,[x,y,z],[nx,ny,nz],r=.010){
    kit.as(.4,.7);kit.place(new kit.T.CylinderGeometry(r,r,.008,6),'#80888b',x+nx*.003,y+ny*.003,z+nz*.003,nz?Math.PI/2:0,0,nx?Math.PI/2:0);
  }
  // The post on the drawbar: winch frame, stop for the bow and a strut.
  function winchPost(kit,t,L,zinc){
    const {x,y}=t.winch,px=x+.125,base=L.high(px)+L.deep+.002,w=L.wide(px);
    // Where the beams stand apart a tube carries the post, and another its strut.
    const foot=px+(L.light?.55:.42);if(L.light){const wide=L.wide(foot);kit.bar([px,base-.018,-w-.03],[px,base-.018,w+.03],.070,.050,zinc(),{flat:[1,0,0]});kit.bar([foot,L.high(foot)+.004,-wide+.02],[foot,L.high(foot)+.004,wide-.02],.050,.050,zinc(),{flat:[1,0,0],ends:false});for(const s of [-1,1])for(const d of [-.022,.022])bolt(kit,[px+d,base+.008,s*w],[0,1,0],.009);}
    else{kit.box(px-.02,base+.004,0,.24,.009,w*2+.09,zinc());for(const d of [-.085,.085])for(const s of [-1,1]){bolt(kit,[px-.02+d,base+.012,s*(w+.052)],[0,1,0]);kit.rod([px-.02+d,base-.15,s*(w+.052)],[px-.02+d,base+.02,s*(w+.052)],.006,'#8c9497',5);}
    for(const s of [-1,1])kit.box(px-.02,base-.135,s*w,.23,.008,.125,zinc());}
    kit.bar([px,base,0],[px,t.stop.y+.055,0],.070,.070,zinc(),{chamfer:.16});kit.bar([px+.02,y-.20,0],[foot,L.high(foot)+(L.light?.030:.055),0],.045,.045,zinc());
    // The frame of the winch, open towards the boat.
    kit.as(.42,.65);for(const s of [-1,1]){kit.box(x+.030,y-.012,s*.048,.150,.105,.005,'#8f989b');kit.box(x+.022,y+.050,s*.048,.10,.030,.005,'#8f989b');}
    kit.box(px-.040,y-.012,0,.006,.115,.13,zinc());kit.box(x+.02,y-.066,0,.13,.005,.10,'#8f989b');
    // Bow stop: a rubber V on an arm.
    const sx=t.stop.x,sy=t.stop.y;kit.bar([px,sy,0],[sx+.030,sy,0],.050,.050,zinc());kit.box(sx+.036,sy,0,.010,.085,.12,zinc());
    for(const s of [-1,1]){kit.bar([sx+.034,sy,s*.004],[sx-.075,sy,s*.118],.090,.010,zinc(),{flat:[0,1,0]});kit.as(.9);kit.bar([sx+.012,sy,-s*.002],[sx-.092,sy,s*.107],.082,.034,RUBBER,{flat:[0,1,0],chamfer:.3});}
  }
  // The light board: an aluminium angle with lamps, triangles and the plate.
  function board(kit,t){
    const x=t.tail,y=t.frame+.055,half=t.width/2-.14;
    kit.as(.45,.7);for(const s of [-1,1])kit.bar([x+.01,t.frame+.012,s*(half*.62)],[x+.75,t.frame+.012,s*(half*.62)],.036,.036,ZINC[1]);kit.bar([x+.70,t.frame+.012,-half*.62-.03],[x+.70,t.frame+.012,half*.62+.03],.040,.040,ZINC[0],{flat:[1,0,0]});
    kit.as(.36,.82);kit.box(x,y,0,.005,.145,half*2,'#c0c6c8');kit.box(x+.030,y-.072,0,.062,.005,half*2,'#b5bbbd');
    plate(kit,x-.010,y,-1);
    for(const s of [-1,1]){
      const z=s*(half-.135);kit.as(.5);kit.box(x-.012,y,z,.024,.132,.262,'#17191a');
      kit.as(.16,.1,.9);kit.block(x-.030,y,z,.030,.122,.252,'#8f1015',{r:.010});kit.box(x-.0465,y+.029,z+s*.062,.004,.050,.112,'#c0621a');kit.box(x-.0465,y-.032,z-s*.076,.004,.040,.076,'#d9dcda');kit.box(x-.0465,y-.032,z+s*.040,.004,.040,.130,'#a81318');
      // The triangles hang under a board that is too short for them.
      const room=half>.80,tz=s*(half-(room?.42:.16)),ty=y-(room?.012:.135);kit.as(.3,.1,.8);kit.place(new kit.T.CylinderGeometry(.082,.082,.008,3),'#b3171c',x-.007,ty,tz,0,Math.PI,Math.PI/2);kit.place(new kit.T.CylinderGeometry(.042,.042,.009,3),'#7c0d12',x-.0076,ty,tz,0,Math.PI,Math.PI/2);if(!room)kit.box(x-.001,ty+.03,tz,.005,.10,.05,'#b5bbbd');
      // Outline lamps on rubber stalks.
      kit.as(.8);kit.rod([x+.01,y+.02,s*(half-.01)],[x+.005,y+.075,s*(half+.085)],.013,RUBBER,7);kit.as(.2,.1,.8);kit.ball(x-.012,y+.085,s*(half+.10),.020,.028,.028,'#a01418',9);kit.ball(x+.016,y+.085,s*(half+.10),.018,.027,.027,'#e4e7e4',9);
    }
    kit.as(.8);pipe(kit,[[x+.02,y+.03,.10],[x+.10,y-.02,.18],[x+.13,t.frame+.045,t.track/2-t.tyreWidth/2-.187]],.007,'#101213',{round:.05,sides:5});
  }
  // A steel road wheel: tyre, painted rim with vents, bolts and the hub cap.
  function roadWheel(T,t){
    const kit=new Parts(T),R=t.tyre,h=t.tyreWidth/2,q=R-.33;kit.as(.93);
    const half=[[q+.186,h*.70],[q+.194,h*.86],[q+.212,h*.95],[q+.250,h],[q+.288,h*.985],[q+.308,h*.94],[q+.320,h*.86],[R-.002,h*.74],[R,h*.66],[R,h*.46],[R,h*.46],[R-.008,h*.43],[R-.008,h*.33],[R,h*.30],[R,h*.30]],inner=[half[0],half[3],half[6],half[8]];
    const all=[...inner.map(([r,w])=>[r,-w]),...half.slice().reverse()],n=all.length;kit.turned(all,'#1c1d1e',{sides:32,lug:.005,lugs:i=>i===2||i===n-7||i===n-8});
    const S='#b9bec0';kit.as(.42,.45,.3);kit.turned([[q+.190,h*.70],[q+.191,h*.775],[q+.186,h*.80],[q+.178,h*.76],[q+.172,h*.62],[q+.158,h*.50],[q+.152,h*.20],[q+.146,h*.12],[.128,h*.16],[.104,h*.40],[.086,h*.46],[.070,h*.40],[.036,h*.40]],S,{sides:26});
    kit.turned([[q+.150,h*.1],[q+.152,-h*.35],[q+.19,-h*.70]],'#8d9395',{sides:18});
    kit.as(.95);for(let i=0;i<14;i++){const a=i/14*Math.PI*2,g=new T.CircleGeometry(.0105,7);g.scale(.9,1.25,1);kit.place(g,'#0b0c0d',.116*Math.cos(a),.116*Math.sin(a),h*.285+.0035,0,0,a);}
    kit.as(.4,.7);for(let i=0;i<5;i++){const a=i/5*Math.PI*2;kit.place(new T.CylinderGeometry(.009,.011,.016,6),'#8d9598',.070*Math.cos(a),.070*Math.sin(a),h*.42+.004,Math.PI/2);}
    kit.turned([[.038,h*.36],[.036,h*.60],[.036,h*.60],[.030,h*.66],[0,h*.67]],'#aeb5b7',{sides:14});return kit;
  }
  // Rollers in one draw: the keel rollers first, then those on the rockers.
  class Rollers{
    constructor(T,meshes,places){this.meshes=meshes;this.places=places;const v=()=>new T.Vector3();Object.assign(this,{m:new T.Matrix4(),p:v(),one:new T.Vector3(1,1,1),q:new T.Quaternion(),e:new T.Euler(0,0,0,'XYZ')});this.at=NaN;}
    set(angle){
      if(angle===this.at)return;this.at=angle;
      for(let k=0;k<this.meshes.length;k++){const mesh=this.meshes[k],list=this.places[k];
        for(let i=0;i<list.length;i++){const o=list[i];this.e.set(o.tilt,0,-angle*o.gear,'XYZ');this.q.setFromEuler(this.e);mesh.setMatrixAt(i,this.m.compose(this.p.set(o.x,o.y,o.z),this.q,this.one));}
        mesh.instanceMatrix.needsUpdate=true;}
    }
  }
  function rollers(T,L){
    const keel=new Parts(T),side=new Parts(T),solid=materials(T).solid;
    // A waist for the keel and flanges that guide it, and a plain wheel.
    keel.as(.88);keel.turned([[.018,-.118],[.070,-.118],[.080,-.112],[.082,-.096],[.066,-.066],[.054,-.036],[WAIST,-.012],[WAIST,.012],[.054,.036],[.066,.066],[.082,.096],[.080,.112],[.070,.118],[.018,.118]],'#1d1f20',{sides:20});
    side.as(.88);side.turned([[.016,-.040],[.048,-.040],[.057,-.036],[.060,-.026],[.060,-.010],[.060,-.010],[.0575,-.008],[.0575,.008],[.060,.010],[.060,.010],[.060,.026],[.057,.036],[.048,.040],[.016,.040]],'#1d1f20',{sides:18});
    // A pale moulding mark, so that the turning is seen.
    keel.as(.8);for(const s of [-1,1])for(let i=0;i<3;i++){const a=i*Math.PI*2/3;keel.box(.050*Math.cos(a),.050*Math.sin(a),s*.1185,.020,.008,.002,'#8b8f90',0,0,a);}
    side.as(.8);for(const s of [-1,1])for(let i=0;i<3;i++){const a=i*Math.PI*2/3;side.box(.034*Math.cos(a),.034*Math.sin(a),s*.0405,.016,.007,.002,'#8b8f90',0,0,a);}
    const places=[L.keel.map(({x,top})=>({x,y:top-WAIST,z:0,tilt:0,gear:1})),L.side.flatMap(q=>[-ROCKER,ROCKER].map(o=>({x:q.x+o,y:q.y,z:q.s*q.z,tilt:-q.s*q.a,gear:WAIST/q.r})))];
    const meshes=[keel,side].map((kit,k)=>{const one=kit.build(solid),mesh=new T.InstancedMesh(one.geometry,solid,places[k].length);mesh.castShadow=mesh.receiveShadow=true;mesh.name=k?'trailer-side-rollers':'trailer-keel-rollers';return mesh;}).filter((m,k)=>places[k].length);
    const set=new Rollers(T,meshes,places);set.set(0);for(const m of meshes){m.computeBoundingSphere();m.boundingSphere.radius+=.1;}return set;
  }
  // A flat band between two points, w wide across the trailer.
  function ribbon(T,color,w,n=14){
    const p=new Float32Array((n+1)*6),m=new Float32Array((n+1)*6),c=new Float32Array((n+1)*6),index=[],tint=new T.Color(color);
    for(let i=0;i<=n;i++)for(let k=0;k<2;k++)c.set([tint.r,tint.g,tint.b],(i*2+k)*3);for(let i=0;i<n;i++){const a=i*2;index.push(a,a+2,a+1,a+1,a+2,a+3);}
    const g=new T.BufferGeometry(),position=new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage),normal=new T.BufferAttribute(m,3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',position);g.setAttribute('normal',normal);g.setAttribute('color',new T.BufferAttribute(c,3));g.setIndex(index);
    const mesh=new T.Mesh(g,materials(T).cloth);mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
    return {mesh,set(a,b,slack=0){
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      for(let i=0;i<=n;i++){const t=i/n,x=a[0]+dx*t,y=a[1]+dy*t-4*slack*t*(1-t),z=a[2]+dz*t,sy=dy-4*slack*(1-2*t),l=Math.hypot(dx,sy)||1;
        for(let k=0;k<2;k++){const o=(i*2+k)*3;p[o]=x;p[o+1]=y;p[o+2]=z+(k-.5)*w;m[o]=-sy/l*Math.sign(dx||1);m[o+1]=Math.abs(dx)/l;m[o+2]=0;}}
      position.needsUpdate=normal.needsUpdate=true;
    }};
  }

  /* The trailer, drawn from a set of numbers in SailingTow.TRAILERS. One or two
     axles; `side` may be left out, and `bunks` takes its place: {z,from,to}.
     set: spin as for the car. rollers: rolled as by a boat moving ahead. winch:
     angle of the crank. strap: {from,to,slack} in the trailer's frame, or
     nothing when it is off. slack: how far the middle hangs down, in metres. */
  function trailer(T,id='rib'){
    const t=global.SailingTow.TRAILERS[id],L=layout(id,t),group=new T.Group(),{solid}=materials(T);group.name='trailer';
    const part=(draw,name)=>{const kit=new Parts(T);draw(kit);const mesh=kit.build(solid);mesh.name='trailer-'+name;group.add(mesh);return mesh;};
    part(kit=>{frame(kit,t,L);board(kit,t);},'frame');
    const h=t.track/2,road=wheels(T,roadWheel(T,t),t.axles.flatMap(x=>[[x,-h],[x,h]]),t.tyre);road.mesh.name='trailer-wheels';group.add(road.mesh,shade(T,t.tail+.3,L.bend+1,h-.1,road.places,t.tyre,.30));
    const roll=rollers(T,L);for(const m of roll.meshes)group.add(m);
    // Drum, gear and crank turn together.
    const crank=part(kit=>{
      kit.as(.8);kit.place(new T.CylinderGeometry(.040,.040,.060,16),WEB,0,0,0,Math.PI/2);kit.as(.42,.65);for(const s of [-1,1])kit.place(new T.CylinderGeometry(.056,.056,.004,20),'#9aa3a6',0,0,s*.034,Math.PI/2);kit.rod([0,0,-.060],[0,0,.098],.009,'#7f888b',7);
      kit.place(new T.CylinderGeometry(.050,.050,.008,18),'#868f92',0,0,.058,Math.PI/2);kit.bar([-.014,0,.096],[.205,0,.108],.026,.007,'#9aa3a6',{flat:[0,1,0]});kit.as(.6);kit.rod([.195,0,.105],[.195,0,.205],.016,GRIP,9,.018);kit.ball(.195,0,.205,.018,.018,.010,GRIP,8);
    },'winch');crank.position.set(t.winch.x,t.winch.y,0);
    // The handle is on the side of the jetty, where the one who slacks away stands.
    crank.scale.z=-1;
    const jx=L.nose-.02,support=part(kit=>{
      kit.as(.9);kit.place(new T.CylinderGeometry(.100,.100,.055,20),'#1b1d1e',0,.10,0,Math.PI/2);kit.as(.45,.5);kit.place(new T.CylinderGeometry(.060,.060,.058,16),'#b4babc',0,.10,0,Math.PI/2);kit.rod([0,.10,-.045],[0,.10,.045],.011,'#7f888b',7);
      kit.as(.44,.70);for(const s of [-1,1])kit.box(-.006,.165,s*.040,.040,.165,.005,ZINC[1]);kit.box(-.006,.248,0,.045,.006,.085,ZINC[1]);kit.rod([0,.25,0],[0,.52,0],.021,ZINC[2],10);kit.rod([0,.36,0],[0,.86,0],.025,ZINC[0],12);
      kit.rod([0,.86,0],[0,.90,0],.011,'#7f888b',7);kit.bar([0,.895,0],[-.115,.905,0],.022,.008,'#9aa3a6');kit.as(.6);kit.rod([-.11,.90,0],[-.11,.985,0],.013,GRIP,8);
    },'jockey');support.position.set(jx,0,.155);
    const lash=part(kit=>{for(const s of [-1,1]){
      const {x,y,z}=t.straps||{x:0,y:.3,z:.5},a=[t.seat.x+x,t.seat.y+y,s*z],b=[Math.max(a[0]-.16,t.tail+.20),t.frame+L.deep+.004,s*(L.b+.034)],at=q=>a.map((v,k)=>mix(v,b[k],q)),out=[0,.12,s];
      kit.as(.85);kit.bar(a,b,.050,.004,TIE,{flat:[1,0,0]});kit.bar(b,[b[0],t.frame-L.deep-.008,s*(L.b+.036)],.050,.004,TIE,{flat:[1,0,0]});kit.as(.4,.75);kit.bar([b[0],t.frame-L.deep-.006,s*(L.b+.040)],[b[0],t.frame-L.deep-.006,s*(L.b-.045)],.045,.006,'#8f989b',{flat:[1,0,0]});
      const p=at(.62),q=at(.82),o=.012;kit.bar(p.map((v,k)=>v+out[k]*o),q.map((v,k)=>v+out[k]*o),.066,.022,'#9aa3a6',{flat:[1,0,0]});kit.bar(at(.60).map((v,k)=>v+out[k]*.026),at(.74).map((v,k)=>v+out[k]*.030),.058,.014,'#23282a',{flat:[1,0,0]});
      kit.place(new T.TorusGeometry(.024,.006,6,12),'#9aa3a6',a[0],a[1]+.012,a[2],0,.2);
    }},'lashings');
    const strap=ribbon(T,WEB,.048);strap.mesh.name='trailer-strap';group.add(strap.mesh);
    const hook=part(kit=>{kit.as(.35,.8);kit.place(new T.TorusGeometry(.017,.005,6,12),'#a8b0b3',.016,0,0);kit.bar([.030,0,0],[.075,0,0],.040,.010,'#a8b0b3');},'hook');
    // Lamps are laid over the lenses and only drawn while they burn.
    const x=t.tail-.0495,y=t.frame+.055,half=t.width/2-.14,lamp=(color,draw)=>{const kit=new Parts(T);draw(kit);const mesh=glow(T,kit,color);group.add(mesh);return mesh;};
    const red=lamp('#ff2a18',k=>{for(const s of [-1,1]){k.box(x,y-.032,s*(half-.095),.004,.040,.130,'#fff');k.box(x,y+.029,s*(half-.198),.004,.050,.112,'#fff');k.ball(x+.035,y+.085,s*(half+.10),.022,.029,.029,'#fff',9);}});
    const amber=[-1,1].map(s=>lamp('#ffa31a',k=>k.box(x,y+.029,s*(half-.073),.004,.050,.112,'#fff')));
    const from=[0,0,0],to=[0,0,0];
    function set_(state={}){
      const {spin=0,rollers:turned=0,winch=0,brake=false,lights=false,blinkers=0,lashed=false,jockey=false}=state,band=state.strap;
      for(let i=0;i<t.axles.length*2;i++)road.set(i,typeof spin==='number'?spin:spin[i%2]||0);
      roll.set(turned);crank.rotation.z=-winch;support.position.y=jockey?0:.30;lash.visible=!!lashed;
      strap.mesh.visible=hook.visible=!!band;
      if(band){
        for(let k=0;k<3;k++){from[k]=band.from[k];to[k]=band.to[k];}
        // The band leaves the top of the drum, and the hook sits in the eye.
        const dx=from[0]-to[0],dy=from[1]+.030-to[1],l=Math.hypot(dx,dy)||1;hook.position.set(to[0],to[1],to[2]);hook.rotation.set(0,0,Math.atan2(dy-4*(band.slack||0),dx));
        from[1]+=.038;to[0]+=dx/l*.060;to[1]+=dy/l*.060;strap.set(from,to,band.slack||0);
      }
      red.visible=lights||brake;red.material.color.setRGB(brake?1:.42,brake?.03:.008,brake?.015:.006);amber[0].visible=blinkers===true||blinkers===-1||blinkers===2;amber[1].visible=blinkers===true||blinkers===1||blinkers===2;
    }
    set_();return {group,set:set_};
  }

  // A mooring line hanging between two points, in the frame of whatever the
  // mesh is put into. slack: how far the middle hangs down, in metres.
  function line_(T,{r=.013,sides=6,n=22}={}){
    const p=new Float32Array((n+1)*(sides+1)*3),m=new Float32Array(p.length),c=new Float32Array(p.length),index=[],pale=new T.Color('#d8d4c6'),blue=new T.Color('#27456b'),row=sides+1;
    for(let i=0;i<=n;i++)for(let j=0;j<=sides;j++){const q=(i+j)%sides===0?blue:pale;c.set([q.r,q.g,q.b],(i*row+j)*3);}
    for(let i=0;i<n;i++)for(let j=0;j<sides;j++){const a=i*row+j,b=a+row;index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry(),position=new T.BufferAttribute(p,3).setUsage(T.DynamicDrawUsage),normal=new T.BufferAttribute(m,3).setUsage(T.DynamicDrawUsage);g.setAttribute('position',position);g.setAttribute('normal',normal);g.setAttribute('color',new T.BufferAttribute(c,3));g.setIndex(index);
    const mesh=new T.Mesh(g,materials(T).cloth);mesh.name='mooring-line';mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
    const cos=range(0,Math.PI*2,sides).map(Math.cos),sin=range(0,Math.PI*2,sides).map(Math.sin);
    return {mesh,set(a,b,slack=0){
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],flat=Math.hypot(dx,dz),sx=flat>1e-4?-dz/flat:1,sz=flat>1e-4?dx/flat:0;
      for(let i=0;i<=n;i++){
        const t=i/n,x=a[0]+dx*t,y=a[1]+dy*t-4*slack*t*(1-t),z=a[2]+dz*t,ty=dy-4*slack*(1-2*t),l=Math.hypot(flat,ty)||1,h=flat/l,ux=flat>1e-4?-dx/flat*ty/l:0,uz=flat>1e-4?-dz/flat*ty/l:-Math.sign(ty);
        for(let j=0;j<=sides;j++){const o=(i*row+j)*3,q=cos[j],s=sin[j],nx=sx*q+ux*s,ny=h*s,nz=sz*q+uz*s;p[o]=x+nx*r;p[o+1]=y+ny*r;p[o+2]=z+nz*r;m[o]=nx;m[o+1]=ny;m[o+2]=nz;}
      }
      position.needsUpdate=normal.needsUpdate=true;
    }};
  }

  /* ---- The slipway --------------------------------------------------------- */

  // Smooth random patches from a small table that repeats.
  const LATTICE=Float32Array.from({length:4096},(_,i)=>{const s=Math.sin(i*127.1+311.7)*43758.5453;return s-Math.floor(s);});
  function patch(x,y){
    const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,s=a*a*(3-2*a),t=b*b*(3-2*b),p=(i&63)+(j&63)*64,q=(i+1&63)+(j&63)*64,r=(i&63)+(j+1&63)*64,u=(i+1&63)+(j+1&63)*64;
    return mix(mix(LATTICE[p],LATTICE[q],s),mix(LATTICE[r],LATTICE[u],s),t);
  }
  /* What the sea does to concrete, by height over the water: dark while it is
     wet, green where the weed grows, brown and silted below. */
  function weather(rgb,h,rough,fine,scraped=0){
    const wet=smooth(.66,.36,h+.34*(rough-.5)),weed=smooth(.46,.08,h+.30*(rough-.5)+.12*(fine-.5))*(1-.62*smooth(-.25,-1.1,h))*(1-.55*scraped),silt=smooth(-.15,-1.2,h)*.7,dark=1-.40*wet;
    const g=[mix(74,58,fine),mix(98,76,fine),mix(38,34,fine)];
    for(let k=0;k<3;k++)rgb[k]=mix(mix(rgb[k]*dark,g[k]*mix(.8,1.15,rough),weed*mix(.62,.96,fine)),[92,90,72][k],silt);
    return rgb;
  }
  // Cells of the shared picture: cast concrete, planed wood, the sign, plain.
  const CELLS={concrete:[0,0,256,256],wood:[256,0,256,256],sign:[0,264,256,176],plain:[400,400,60,60]},SHEET=512;
  function sheetPicture(){
    return canvas(SHEET,SHEET,c=>{
      c.fillStyle='#fff';c.fillRect(0,0,SHEET,SHEET);
      c.drawImage(paint(256,256,(x,y,o)=>{const v=222+16*patch(x/19,y/19)-20*patch(x/3,y/3)-16*(patch(x/1.3,y/1.3)>.78)-10*(y%43<1.2);o[0]=v;o[1]=v-1;o[2]=v-4;}),0,0);
      c.drawImage(paint(256,256,(x,y,o)=>{const v=196+46*patch(x/70,y/2.2)-46*(patch(x/38+9,y/1.6)>.80)-22*patch(x/9,y/1.1);o[0]=v;o[1]=v-2;o[2]=v-7;}),256,0);
      c.translate(0,264);c.fillStyle='#f1f2ee';c.fillRect(0,0,256,176);c.fillStyle='#1d4f86';c.fillRect(6,6,244,164);c.fillStyle='#fff';c.textAlign='center';c.font='bold 38px Arial, sans-serif';c.fillText('Slæbested',128,52);
      c.fillRect(24,68,208,3);c.font='21px Arial, sans-serif';for(const [i,s] of ['Hold rampen fri','Maks. 3,5 t','Pas på: glat rampe'].entries())c.fillText(s,128,98+i*28);
    });
  }
  // Parts with a place in the shared picture. What has none lies on the plain cell.
  class Built extends Parts{
    constructor(T){super(T);this.uv=[];}
    fill(){super.fill();if(!this.uv)return;const [x,y,w,h]=CELLS.plain;for(let i=this.uv.length/2;i<this.position.length/3;i++)this.uv.push((x+w/2)/SHEET,1-(y+h/2)/SHEET);}
    // A four-sided face, anticlockwise from the front, with a colour for each
    // corner and corners [s,t] from 0 to 1 in the cell.
    face(points,colors,cell='plain',st=[[0,0],[1,0],[1,1],[0,1]]){
      const T=this.T,base=this.position.length/3,[a,b,,d]=points,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=d[0]-a[0],vy=d[1]-a[1],vz=d[2]-a[2];let n=[uy*vz-uz*vy,uz*vx-ux*vz,ux*vy-uy*vx];const l=Math.hypot(...n)||1;n=n.map(v=>v/l);
      const [x,y,w,h]=CELLS[cell];
      points.forEach((p,i)=>{const c=typeof colors==='string'?new T.Color(colors):colors[i];this.position.push(...p);this.normal.push(...n);this.color.push(c.r,c.g,c.b);this.uv.push((x+1.5+(w-3)*st[i][0])/SHEET,1-(y+1.5+(h-3)*(1-st[i][1]))/SHEET);});
      this.index.push(base,base+1,base+2,base,base+2,base+3);this.fill();
    }
    // A sawn board: x along, lying at y (its top), with the grain along `way`.
    board(x,y,z,sx,sy,sz,color,seed=0,bottom=false){
      const [x0,x1,y0,y1,z0,z1]=[x-sx/2,x+sx/2,y-sy,y,z-sz/2,z+sz/2],long=sx>=sz,g=seed*.6180339%1,side=(L,W)=>{const s=Math.min(1,L/2),t=Math.min(.5,W/1.6),v=g*(1-t),u=(seed*.37%1)*(1-s);return [[u,v],[u+s,v],[u+s,v+t],[u,v+t]];},turn=st=>[st[3],st[0],st[1],st[2]];
      const top=side(Math.max(sx,sz),Math.min(sx,sz)),edge=(L,W)=>side(L,W);
      this.face([[x0,y1,z1],[x1,y1,z1],[x1,y1,z0],[x0,y1,z0]],color,'wood',long?top:turn(top));if(bottom)this.face([[x0,y0,z0],[x1,y0,z0],[x1,y0,z1],[x0,y0,z1]],color,'wood',long?top:turn(top));
      this.face([[x0,y0,z1],[x1,y0,z1],[x1,y1,z1],[x0,y1,z1]],color,'wood',edge(sx,sy));this.face([[x1,y0,z0],[x0,y0,z0],[x0,y1,z0],[x1,y1,z0]],color,'wood',edge(sx,sy));
      this.face([[x1,y0,z1],[x1,y0,z0],[x1,y1,z0],[x1,y1,z1]],color,'wood',edge(sz,sy));this.face([[x0,y0,z0],[x0,y0,z1],[x0,y1,z1],[x0,y1,z0]],color,'wood',edge(sz,sy));
    }
    build(material){const mesh=super.build(material);mesh.geometry.setAttribute('uv',new this.T.Float32BufferAttribute(this.uv,2));return mesh;}
  }

  // The ramp: grooves cast across it, slabs, worn tracks and the weed belt.
  const GROOVE=.125;
  function rampPicture(S){
    const W=1536,H=320,slab=S.end/8;
    return paint(W,H,(x,y,o)=>{
      const u=(x+.5)/W*S.end,v=((y+.5)/H*2-1)*S.half,h=S.top-S.fall*u,a=patch(u*.55,v*.55+7),b=patch(u*2.6,v*2.6),c=patch(u*17,v*17),e=Math.abs(v),track=Math.exp(-(((e-.95)/.22)**2));
      let k=.84+.17*a+.10*b+.08*c;k*=1-.10*track*smooth(9,2,u)*(.5+b);
      o[0]=172*k;o[1]=167*k;o[2]=154*k;
      // Rubber and rust, in drops and streaks down the slope.
      const streak=patch(v*5.5+3,u*.45);if(streak>.72){const q=(streak-.72)*.9*smooth(0,1.5,u);o[0]*=1-q*.6;o[1]*=1-q*.8;o[2]*=1-q;}
      weather(o,h,a,b,track);if(h<.05&&c>.80&&b>.45){o[0]=mix(o[0],176,.6);o[1]=mix(o[1],172,.6);o[2]=mix(o[2],156,.6);}
      let dark=1;const groove=(u/GROOVE)%1;if(u>.72&&groove<.26&&e<S.half-.10)dark*=.70+.12*c;
      const joint=Math.abs(u/slab-Math.round(u/slab))*slab;if(joint<.014&&u>.5&&u<S.end-.5)dark*=.45;if(e>S.half-.07)dark*=.62;
      // The drain across the top.
      if(u>.36&&u<.56){const bar=(v*18+40)%1;dark=u<.38||u>.54?.62:bar<.42?.16:.58;o[0]=o[1]=150;o[2]=146;}
      for(let i=0;i<3;i++)o[i]*=dark;
    });
  }
  function grooves(T){
    const n=128,m=4,height=(x,y)=>{const p=(x/n*m)%1,q=p<.26?-1:p<.32?-1+(p-.26)/.06:p>.94?-(p-.94)/.06:0;return q*2.6+.9*patch(x/2,y/2)+.5*(LATTICE[(x&63)+(y&63)*64]);};
    const t=picture(T,paint(n,n,(x,y,o)=>{const a=height((x+n-1)%n,y)-height((x+1)%n,y),b=height(x,(y+n-1)%n)-height(x,(y+1)%n),l=Math.hypot(a,b,2);o[0]=128+127*a/l;o[1]=128-127*b/l;o[2]=128+127*2/l;}),false);
    t.wrapS=t.wrapT=T.RepeatWrapping;return t;
  }
  function ramp(T,S){
    const nu=40,nv=6,position=[],normal=[],uv=[],color=[],finish=[],index=[],c=Math.cos(S.angle),s=Math.sin(S.angle);
    for(let i=0;i<=nu;i++)for(let j=0;j<=nv;j++){const u=i/nu*S.end,v=mix(-S.half,S.half,j/nv),h=S.top-S.fall*u;position.push(u,h,v);normal.push(s,c,0);uv.push(i/nu,1-j/nv);color.push(1,1,1);finish.push(mix(.94,.40,smooth(.55,.25,h)),0,0);}
    for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){const a=i*(nv+1)+j,b=a+nv+1;index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();for(const [name,list,n] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3],['finish',finish,3]])g.setAttribute(name,new T.Float32BufferAttribute(list,n));g.setIndex(index);
    const bump=grooves(T);bump.repeat.set(S.end/(GROOVE*4),S.half*2/(GROOVE*4));
    const mesh=new T.Mesh(g,materials(T).finish(new T.MeshStandardMaterial({map:picture(T,rampPicture(S)),normalMap:bump,normalScale:new T.Vector2(.9,.9),envMapIntensity:.8}),'ramp'));mesh.name='slip-ramp';mesh.receiveShadow=true;return mesh;
  }
  // Walls, kerbs and the end of the ramp under water.
  function walls(kit,T,S){
    const w=S.wall,tone=(u,y,v)=>{const a=patch(u*.8+v*3,y*1.6+5),b=patch(u*3.1+v,y*4),k=.93+.09*a+.05*b,c=weather([166*k,160*k,146*k],y,a,b);return new T.Color().setRGB(c[0]/255,c[1]/255,c[2]/255,T.SRGBColorSpace);},wetness=y=>y<.45?.42:.92;
    const rows=[-3,-2,-1.4,-.9,-.5,-.25,0,.15,.3,.45,.65,.95,1.25,1.47],r=.03;
    const strip=(u0,u1,v,way,low,high)=>{
      const n=Math.max(1,Math.round(u1-u0));
      for(let i=0;i<n;i++){const a=mix(u0,u1,i/n),b=mix(u0,u1,(i+1)/n),list=rows.filter(y=>y>low(b)-.6&&y<high);list.push(high);
        for(let k=0;k<list.length-1;k++){const [y,z]=[list[k],list[k+1]],p=[[a,y,v],[b,y,v],[b,z,v],[a,z,v]],s=q=>((q%2)+2)%2/2,x0=s(a+.001),t0=s(y+.001),st=[[x0,t0],[x0+(b-a)/2,t0],[x0+(b-a)/2,t0+(z-y)/2],[x0,t0+(z-y)/2]].map(q=>q.map(v=>Math.min(1,v)));
          kit.as(wetness((y+z)/2));const c=p.map(q=>tone(...q));if(way>0)kit.face(p,c,'concrete',st);else kit.face([p[1],p[0],p[3],p[2]],[c[1],c[0],c[3],c[2]],'concrete',[st[1],st[0],st[3],st[2]]);}}
    };
    for(const s of [-1,1]){
      const inner=s*(w.at-w.half),outer=s*(w.at+w.half);
      for(const [u0,u1,top] of [[0,w.to,w.top],[w.to,S.end,w.kerb]]){
        strip(u0,u1,inner,-s,u=>S.top-S.fall*u,top-r);strip(u0,u1,outer,s,()=>-3,top-r);
        // The top with its broken edges.
        const n=Math.round(u1-u0),cross=[[inner,top-r],[inner+s*r,top],[outer-s*r,top],[outer,top-r]];
        for(let i=0;i<n;i++)for(let k=0;k<3;k++){const a=mix(u0,u1,i/n),b=mix(u0,u1,(i+1)/n),[v0,y0]=cross[k],[v1,y1]=cross[k+1],p=[[a,y0,v0],[b,y0,v0],[b,y1,v1],[a,y1,v1]],c=p.map(([u,y,v])=>tone(u,y,v).multiplyScalar(k===1?1.04:1.10)),x=(i%2)/2,st=[[x,k*.3],[x+.5,k*.3],[x+.5,k*.3+(k===1?.17:.03)],[x,k*.3+(k===1?.17:.03)]];
          kit.as(wetness(top));if(s<0)kit.face(p,c,'concrete',st);else kit.face([p[1],p[0],p[3],p[2]],[c[1],c[0],c[3],c[2]],'concrete',[st[1],st[0],st[3],st[2]]);}
      }
      // The seaward end of the wall, and joints where the pours meet.
      const end=[w.kerb,-.25,0,.15,.3,.45,.65,.95,1.25,w.top];for(let k=0;k<end.length-1;k++){const [y,z]=[end[k],end[k+1]],[a,b]=s>0?[outer,inner]:[inner,outer],p=[[w.to,y,a],[w.to,y,b],[w.to,z,b],[w.to,z,a]];kit.as(wetness(y));kit.face(p,p.map(q=>tone(...q)),'concrete',[[0,.2],[.2,.2],[.2,.35],[0,.35]]);}
      kit.as(.95);for(let u=S.end/8;u<w.to-.5;u+=S.end/8){kit.box(u,1.5-w.half,outer+s*.001,.016,w.half*2-.05,.006,'#5b574e');kit.box(u,w.top+.0005,s*w.at,.014,.004,w.half*2-.05,'#5f5b52');const low=S.top-S.fall*u;kit.box(u,(low+w.top)/2-.02,inner-s*.001,.016,w.top-low-.05,.006,'#5b574e');}
    }
    kit.as(.5,.6);kit.box(EDGE-.012,S.top-.022,0,.060,.058,S.half*2-.02,'#7d7f7b');
    const y=S.top-S.fall*S.end;kit.as(.5);const c=['#5b5a48','#5b5a48','#6b6a56','#6b6a56'].map(v=>new T.Color(v));kit.face([[S.end,-3.2,w.at+w.half],[S.end,-3.2,-w.at-w.half],[S.end,y,-w.at-w.half],[S.end,y,w.at+w.half]],c,'concrete');for(const s of [-1,1])kit.face([[S.end,y,s*(w.at+s*w.half)],[S.end,y,s*(w.at-s*w.half)],[S.end,w.kerb,s*(w.at-s*w.half)],[S.end,w.kerb,s*(w.at+s*w.half)]],c,'concrete');
  }
  // A horn cleat lying along u.
  function cleat(kit,u,y,v){
    kit.as(.38,.75);kit.block(u,y+.008,v,.15,.016,.060,'#9aa3a5',{r:.006});for(const d of [-.032,.032])kit.rod([u+d,y+.01,v],[u+d*.8,y+.075,v],.014,'#9aa3a5',7);
    pipe(kit,[[u-.135,y+.098,v],[u-.07,y+.082,v],[u+.07,y+.082,v],[u+.135,y+.098,v]],.013,'#a6aeb0',{round:.06,sides:6});
  }
  const WOOD=['#a8a08f','#b0a897','#9c9484','#a59c89','#b4ab98'],PILE='#6d675d';
  function pier(kit,T,S){
    const j=S.jetty,a=j.at-j.half,b=j.at+j.half,pitch=.150,steps=.62,n=Math.floor((j.to-steps)/pitch),L=(j.to-steps)/n;
    // Planks across, no two alike, then the beams and piles that carry them.
    kit.as(.86);for(let i=0;i<n;i++){const q=LATTICE[i*7+3],e=(LATTICE[i*5+1]-.5)*.03;kit.board(steps+(i+.5)*L,j.deck-.004*q,j.at+e*.5,L-.011,.045,j.half*2-.01+e*.4,WOOD[Math.floor(q*4.99)],i);}
    for(const v of [a+.12,j.at,b-.12])kit.board((steps+j.to)/2,j.deck-.047,v,j.to-steps-.04,.17,.09,'#857d6e',v*3);
    for(let u=1.3,k=0;u<j.to;u+=(j.to-1.7)/6,k++){
      kit.board(u+.16,j.deck-.217,j.at,.10,.16,j.half*2-.16,'#7c7466',k,true);
      for(const s of [-1,1]){const v=j.at+s*(j.half-.18),high=s>0&&k%2===0?j.deck+.92:j.deck-.06,out=s>0&&k%2===0?j.at+j.half-.09:v;kit.as(.9);
        for(const [y0,y1,c] of [[-3.2,-.5,'#4a4a3a'],[-.5,.18,'#45502f'],[.18,.42,'#4d4a40'],[.42,high,PILE]])kit.place(new T.CylinderGeometry(.115,.115,y1-y0,9,1,true),c,u,(y0+y1)/2,out);
        if(high>j.deck){kit.place(new T.ConeGeometry(.128,.07,9),'#3a3f42',u,high+.030,out);kit.place(new T.CylinderGeometry(.128,.128,.05,9,1,true),'#3a3f42',u,high-.025,out);}}
    }
    // Steps down from the quay.
    const drop=(S.top-j.deck)/3;kit.as(.86);for(let i=0;i<2;i++){kit.board(steps*(i+.5)/2,S.top-drop*(i+1),j.at,steps/2+.02,.05,j.half*2-.1,WOOD[i+1],i+40,true);kit.board(steps*(i+1)/2-.01,S.top-drop*(i+1)-.05,j.at,.03,drop,j.half*2-.16,'#8a8272',i+50);}
    for(const v of [a+.09,b-.09])kit.bar([.02,S.top-.20,v],[steps+.25,j.deck-.13,v],.05,.18,'#7c7466');
    // Rubbing strake and rubber blocks towards the ramp, a strake outside.
    kit.board((S.wall.to+.6+j.to)/2,j.deck-.06,a-.030,j.to-S.wall.to-.6,.14,.06,'#8b8373',61,true);kit.board((steps+j.to)/2,j.deck-.06,b+.020,j.to-steps,.12,.04,'#8b8373',62,true);kit.board(j.to+.022,j.deck-.05,j.at,.044,.17,j.half*2,'#8b8373',63,true);
    kit.as(.9);for(let u=S.wall.to+1;u<j.to;u+=1.45){kit.block(u,.52,a-.045,.20,.92,.09,'#17191a',{r:.03});for(const y of [.24,.80])kit.box(u,y,a-.091,.05,.05,.006,'#5b6265');}
    for(const v of [a+.02,b-.02])kit.block(j.to+.075,.55,v,.10,.85,.20,'#17191a',{r:.03});
    // Cleats. The first is where the bow line is made fast.
    for(const [u,v] of S.cleats)cleat(kit,u,j.deck,v);
    // A ladder on the outside.
    const lu=j.to-3.0,lv=b+.10;kit.as(.5,.1);for(const s of [-1,1]){pipe(kit,[[lu+s*.21,-.9,lv],[lu+s*.21,j.deck+.52,lv],[lu+s*.21,j.deck+.52,lv-.30],[lu+s*.21,j.deck,lv-.30]],.020,'#c9b23a',{round:.12,sides:6,caps:false});}for(let k=0;k<6;k++)kit.rod([lu-.21,-.72+k*.30,lv],[lu+.21,-.72+k*.30,lv],.014,k<2?'#6f6c34':'#c9b23a',6);
    // Rail beside the steps.
    kit.as(.42,.7);pipe(kit,[[.12,S.top-.10,b-.05],[.12,S.top+.92,b-.05],[steps+.55,j.deck+.94,b-.05],[steps+.55,j.deck-.05,b-.05]],.021,ZINC[1],{round:.10,sides:8,caps:false});kit.rod([.12,S.top+.45,b-.05],[steps+.55,j.deck+.47,b-.05],.014,ZINC[1],7);
  }
  // The lifebuoy on its board, as on the quays of the town, and the sign.
  function signs(kit,T,S){
    const j=S.jetty,u=2.35,v=j.at+j.half-.10,y=j.deck;kit.as(.55);kit.box(u,y+.95,v,.09,1.9,.09,'#e6e4da');kit.box(u,y+1.34,v-.055,.74,.80,.022,'#c9432c');kit.box(u,y+1.765,v-.09,.80,.03,.15,'#e6e4da',-.12);
    for(let i=0;i<8;i++){const g=new T.TorusGeometry(.27,.055,8,4,Math.PI/4);g.rotateZ(i*Math.PI/4);kit.as(.6);kit.place(g,i%2?'#e9e7dd':'#d8531f',u,y+1.33,v-.118);}
    kit.as(.8);const rope=[];for(let i=0;i<=16;i++){const a=i/16*Math.PI*2,r=.335+.018*Math.cos(a*8);rope.push([u+r*Math.cos(a),y+1.33+r*Math.sin(a),v-.125]);}pipe(kit,rope,.006,'#e0dccb',{round:.03,sides:4,caps:false});kit.coil?.(u,y+1.0,v-.075,.07,'#d9a62a',2);
    const w=S.wall,su=.75,sv=-w.at;kit.as(.42,.7);kit.rod([su,w.top-.02,sv],[su,w.top+2.02,sv],.030,ZINC[1],10);kit.box(su,w.top+.006,sv,.20,.012,.20,ZINC[0]);kit.box(su-.034,w.top+1.72,sv,.010,.50,.72,'#8d9598');
    kit.as(.5);kit.face([[su-.0405,w.top+1.475,sv-.355],[su-.0405,w.top+1.475,sv+.355],[su-.0405,w.top+1.965,sv+.355],[su-.0405,w.top+1.965,sv-.355]],'#ffffff','sign');for(const d of [-.14,.14])kit.box(su-.012,w.top+1.72+d,sv,.05,.03,.09,ZINC[2]);
  }
  /* The yard before the ramp, laid over the ground of the harbour. That ends
     EDGE metres out, where a steel nosing takes the wheels. It has a cast
     apron, tar in the joints, wheel marks, drips from wet trailers and the
     lines of two bays. It fades out where the asphalt goes on. */
  const YARD={depth:20,half:13.5,bay:[8.6,12.6],from:-18.5,to:-4.6},EDGE=.262;
  function yardPicture(S){
    const N=768,apron=6.5;
    return paint(N,N,(x,y,o)=>{
      const u=EDGE-(1-(x+.5)/N)*YARD.depth,v=((y+.5)/N*2-1)*YARD.half,e=Math.abs(v),a=patch(u*.5+20,v*.5),b=patch(u*2.3,v*2.3+11),c=patch(u*19,v*19);
      const slabs=u>-apron&&e<S.wall.at+4.6,q=slabs?.84+.14*a+.08*b+.12*(c-.5):.80+.24*a+.10*b+.16*(c-.5);let alpha=1;
      if(slabs){o[0]=170*q;o[1]=165*q;o[2]=152*q;const p=Math.abs((v+S.half*8)/S.half%1-.5)*S.half,t=Math.abs((-u/(apron/2))%1-.5)*apron/2;if(p>S.half/2-.016||t>apron/4-.016)for(let i=0;i<3;i++)o[i]*=.52;}
      else{o[0]=134*q;o[1]=131*q;o[2]=122*q;alpha=smooth(0,2.6,YARD.half-e+a*1.6-.8)*smooth(0,3.2,u+YARD.depth+a*1.6-.8)*mix(.42,.62,b);
        // Tar in the joints of the asphalt.
        if(Math.abs(e-S.wall.at-4.6)<.05||Math.abs(u+apron)<.05&&e<S.wall.at+4.6||Math.abs(u+13.1)<.035||Math.abs(v+1.7)<.03&&u<-apron){for(let i=0;i<3;i++)o[i]*=.42;alpha=Math.min(1,alpha*1.6);}}
      // Tracks that swing out from the ramp, darkest where the wheels are wet.
      const bend=.018*u*u,t=Math.min(Math.abs(v+.95),Math.abs(v+.95-bend),Math.abs(v+.95+bend),Math.abs(v-.95),Math.abs(v-.95-bend),Math.abs(v-.95+bend)),wear=Math.exp(-((t/.17)**2))*smooth(-17,-2,u)*(.35+.65*b);
      const drip=smooth(.58,.78,patch(u*3.1+5,v*3.7)*.7+c*.3)*smooth(-9,0,u)*smooth(3.4,1.0,e),spot=smooth(.74,.90,patch(u*1.3+31,v*1.3+3)*.70+b*.18+c*.12)*.34,dark=1-.24*wear-.22*drip-spot;
      if(!slabs)alpha=Math.min(1,alpha+.5*wear+spot*alpha);for(let i=0;i<3;i++)o[i]*=dark;
      const [b0,b1]=YARD.bay,line=u>YARD.from&&u<YARD.to&&(Math.abs(e-b0)<.06||Math.abs(e-b1)<.06)||e>b0&&e<b1&&Math.abs(u-YARD.from)<.06;
      if(line&&c+b*.5>.42){o[0]=216;o[1]=214;o[2]=204;alpha=.88;}
      o[3]=255*alpha;
    });
  }
  function yard(T,S){
    const g=new T.PlaneGeometry(YARD.depth,YARD.half*2);g.rotateX(-Math.PI/2);g.translate(EDGE-YARD.depth/2,S.top+.006,0);const map=picture(T,yardPicture(S)),uv=g.attributes.uv,p=g.attributes.position;
    for(let i=0;i<p.count;i++)uv.setXY(i,1+(p.getX(i)-EDGE)/YARD.depth,.5-p.getZ(i)/(2*YARD.half));
    const mesh=new T.Mesh(g,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.95,envMapIntensity:.25,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));mesh.name='slip-yard';mesh.receiveShadow=true;return mesh;
  }
  /* The slipway in the harbour. The group is placed in the world already: put
     it straight into the scene. Inside it x is u, z is v and y is up. */
  function slip(T,S=global.SailingSlipway){
    const group=new T.Group(),kit=new Built(T);group.name='slipway';group.position.set(S.x,0,-S.y);group.rotation.y=S.bearing;
    walls(kit,T,S);pier(kit,T,S);signs(kit,T,S);
    const works=kit.build(materials(T).finish(new T.MeshStandardMaterial({map:picture(T,sheetPicture()),vertexColors:true,envMapIntensity:.8}),'works'));works.name='slip-works';
    group.add(ramp(T,S),works,yard(T,S));return {group};
  }

  // Takes a model out of the harbour with all it owns on the graphics card:
  // its shapes, and its own materials with their pictures. The shared
  // materials stay for the next model.
  function release(object){
    const keep=new Set(Object.values(shared||{}));object.removeFromParent();
    object.traverse(o=>{o.geometry?.dispose();for(const m of [].concat(o.material||[])){if(keep.has(m))continue;for(const v of Object.values(m))if(v?.isTexture)v.dispose();m.dispose();}});
  }
  global.TackTow={car,carMaking,trailer,slip,line:line_,release};
})(globalThis);
