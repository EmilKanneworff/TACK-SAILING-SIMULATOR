/* The streets of a harbour town close to: asphalt, kerb stones and flags of the
 * pavement, and the painted lines, laid as ribbons over the ground. The map of
 * the streets is in sea-chart.js, and the ground under them in simulation/town.js.
 * Four layers lie a few millimetres apart, so a crossing needs no cutting. */
(function(global){
  'use strict';
  const PI=Math.PI,hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
  const STEP=2.4;let paint;
  // Down by the water the whole square is asphalt, with no kerb along the way.
  const bare=p=>{const y=p.filter((_,i)=>i%2);return y.reduce((a,b)=>a+b,0)/y.length<6;};
  function textures(T){
    if(paint)return paint;
    const sheet=(size,draw)=>{const canvas=document.createElement('canvas');canvas.width=canvas.height=size;const c=canvas.getContext('2d');c.fillStyle='#fff';c.fillRect(0,0,size,size);draw(c,size);const map=new T.CanvasTexture(canvas);map.wrapS=map.wrapT=T.RepeatWrapping;map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;};
    const dot=(c,i,size,r,shade)=>{c.fillStyle=shade;c.fillRect(hash(i)*size,hash(i+.41)*size,r,r);};
    // Stone in tar: light and dark grains, with a few seams of fresh tar.
    const asphalt=sheet(256,(c,S)=>{for(let i=0;i<9000;i++)dot(c,i,S,1+hash(i+.2)*1.6,hash(i+.7)<.45?`rgba(255,255,255,${.35*hash(i+.3)})`:`rgba(0,0,0,${.30*hash(i+.3)})`);
      c.strokeStyle='rgba(0,0,0,.20)';for(let k=0;k<3;k++){c.lineWidth=1.2;c.beginPath();let x=hash(k+4)*S,y=hash(k+9)*S;c.moveTo(x,y);for(let i=0;i<7;i++)c.lineTo(x+=(hash(k*9+i)-.5)*60,y+=(hash(k*5+i)-.4)*60);c.stroke();}});
    // Two rows of flags with a strip of cobbles on each side of them. One tile is
    // 1.6 metres along the street and 2 metres across it.
    const flags=sheet(256,(c,S)=>{
      for(let i=0;i<2600;i++)dot(c,i+.5,S,1+hash(i+.2)*2,`rgba(${hash(i+.7)<.5?'255,255,255':'0,0,0'},${.12*hash(i+.3)})`);
      const stones=(y0,rows)=>{for(let r=0;r<rows;r++)for(let k=0;k<16;k++){const v=Math.round(120+70*hash(r*17+k+y0)),x=(k+(r%2)*.5)*S/16;c.fillStyle='#55524c';c.fillRect(x,y0+r*16,S/16,16);c.fillStyle=`rgb(${v},${v-5},${v-12})`;c.fillRect(x+1.4,y0+r*16+1.4,S/16-3,13);}};
      stones(0,3);stones(S-48,3);c.strokeStyle='rgba(30,30,28,.55)';c.lineWidth=2;for(const y of [48,S/2,S-48]){c.beginPath();c.moveTo(0,y);c.lineTo(S,y);c.stroke();}
      for(let r=0;r<2;r++)for(let k=0;k<2;k++){const x=(k+r*.5)*S/2;c.beginPath();c.moveTo(x,48+r*80);c.lineTo(x,128+r*80);c.stroke();}
    });
    return paint={asphalt,flags};
  }
  // A line with its corners kept, and points close enough to follow the ground.
  function follow(p){
    const out=[];for(let i=0;i<p.length;i+=2){const x=p[i],y=p[i+1];if(!i){out.push([x,y]);continue;}const [a,b]=[p[i-2],p[i-1]],n=Math.max(1,Math.ceil(Math.hypot(x-a,y-b)/STEP));for(let k=1;k<=n;k++)out.push([a+(x-a)*k/n,b+(y-b)*k/n]);}
    return out;
  }
  const near=(q,x,y)=>{let best=Infinity;for(let k=2;k<q.length;k+=2){const dx=q[k]-q[k-2],dy=q[k+1]-q[k-1],t=Math.max(0,Math.min(1,((x-q[k-2])*dx+(y-q[k-1])*dy)/(dx*dx+dy*dy||1)));best=Math.min(best,Math.hypot(x-q[k-2]-t*dx,y-q[k-1]-t*dy));}return best;};
  function build(T,port,heightAt){
    const {cx,cy}=port,reach=port.radius-3,known=new Map(),level=(x,y)=>{const k=Math.round(x*20)*1e6+Math.round(y*20);let h=known.get(k);if(h===undefined)known.set(k,h=heightAt(cx+x,cy+y));return h;};
    const layers=['flags','kerb','asphalt','lines'].map(name=>({name,p:[],uv:[],c:[],i:[],over:[],n:0}));
    // The colour of asphalt goes by the place, so where two streets meet no seam
    // shows: dark in the town, and pale on the open square by the water.
    const tar=new T.Color('#6e6f71'),open=new T.Color('#98958d'),tint=new T.Color(),point=(o,x,y,u,v,color,shade=1)=>{o.p.push(cx+x,level(x,y)+[.0,.005,.010,.015][layers.indexOf(o)],-(cy+y));o.uv.push(u,v);o.over.push(o.n);if(color)tint.set(color);else tint.copy(tar).lerp(open,Math.max(0,Math.min(1,(16-y)/18)));tint.multiplyScalar(shade);o.c.push(tint.r,tint.g,tint.b);return o.p.length/3-1;};
    // A ribbon from `from` to `to` metres right of the line. Corners are mitred.
    function ribbon(o,line,from,to,color,uv,cut){
      const n=Math.max(1,Math.round(Math.abs(to-from)/2.6));let last=null,run=0;o.n++;
      line.forEach(([x,y],i)=>{
        const a=line[Math.max(0,i-1)],b=line[Math.min(line.length-1,i+1)],d1=[x-a[0],y-a[1]],d2=[b[0]-x,b[1]-y],l1=Math.hypot(...d1)||1,l2=Math.hypot(...d2)||1;
        const t=[(i?d1[0]/l1:0)+(i<line.length-1?d2[0]/l2:0),(i?d1[1]/l1:0)+(i<line.length-1?d2[1]/l2:0)],l=Math.hypot(...t)||1,nx=t[1]/l,ny=-t[0]/l,widen=i&&i<line.length-1?Math.min(1.6,2/l):1;if(i)run+=l1;
        const wide=[];for(let k=0;k<=n;k++){const w=(from+(to-from)*k/n)*widen,q=x+nx*w,r=y+ny*w,m=uv(run,from+(to-from)*k/n,q,r);wide.push(point(o,q,r,m[0],m[1],color,.985+.03*hash(Math.floor(q/3)+Math.floor(r/3)*57)));}
        if(last&&!cut?.(run,x+nx*from,y+ny*from))for(let k=0;k<n;k++)o.i.push(last[k],wide[k],last[k+1],wide[k],wide[k+1],last[k+1]);
        last=wide;
      });
    }
    const disc=(o,x,y,r,color,uv)=>{o.n++;const m=uv(0,0,x,y),mid=point(o,x,y,m[0],m[1],color),n=18,ring=Array.from({length:n},(_,k)=>{const q=x+r*Math.cos(k*2*PI/n),w=y+r*Math.sin(k*2*PI/n),e=uv(0,0,q,w);return point(o,q,w,e[0],e[1],color);});for(let k=0;k<n;k++)o.i.push(mid,ring[k],ring[(k+1)%n]);};
    // Asphalt is mapped from above, so one street runs into the next unseen.
    const flat=(s,w,x,y)=>[x/3.1,y/3.1],along=(s,w)=>[s/1.6,w/2],[flags,kerb,asphalt,lines]=layers;
    for(const [width,...p] of port.roads){
      // Streets that lead out of town stop where the mapped ground does.
      if(width<4)continue;const line=follow(p).filter(([x,y])=>Math.hypot(x,y)<reach);if(line.length<2)continue;
      const half=width/2,quay=bare(p),ends=[line[0],line.at(-1)];
      ribbon(asphalt,line,-half,half,null,flat);for(const [x,y] of ends)disc(asphalt,x,y,half,null,flat);
      if(!quay){
        // In the old streets the flags reach the walls of the houses.
        const side=width>6?2:2.7;
        for(const s of [-1,1])ribbon(flags,line,s*(half+(s>0?0:side)),s*(half+(s>0?side:0)),'#b9b3a6',along);
        ribbon(kerb,line,-half-.16,half+.16,'#c2bfb6',flat);for(const [x,y] of ends){disc(flags,x,y,half+side*.8,'#aba599',()=>[.12,.35]);disc(kerb,x,y,half+.16,'#c2bfb6',flat);}
      }
      // The road along the harbour: a broad line at each side, dashes between
      // them, and nothing painted where another street comes in.
      if(width<=6)continue;const crossed=(x,y)=>port.roads.some(([w,...q])=>w>=4&&w<=6&&near(q,x,y)<w/2+.7);
      ribbon(lines,line,-.06,.06,'#e9e7dd',flat,(s,x,y)=>s%9.6>4.8||crossed(x,y));
      for(const s of [-1,1])ribbon(lines,line,s*(half-.42)-.13,s*(half-.42)+.13,'#e4e2d9',flat,(s,x,y)=>crossed(x,y));
    }
    // One mesh for it all, drawn from the flags up to the paint. Each layer is
    // pulled a little nearer the eye than the one below, and within a layer the
    // later piece lies over the earlier, so they never flicker.
    const all={p:[],uv:[],c:[],i:[],layer:[]};
    for(const [k,o] of layers.entries()){
      const first=all.p.length/3;
      // Every face is turned up, whichever way its line was drawn.
      for(let i=0;i<o.i.length;i+=3){const [a,b,c]=[o.i[i]*3,o.i[i+1]*3,o.i[i+2]*3],p=o.p,up=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2])>=0;all.i.push(first+o.i[i],first+o.i[i+(up?1:2)],first+o.i[i+(up?2:1)]);}
      for(const name of ['p','uv','c'])for(const v of o[name])all[name].push(v);
      for(const n of o.over)all.layer.push(k+.4*n/(o.n+1));
    }
    if(!all.i.length)return null;
    const g=new T.BufferGeometry();for(const [name,list,size] of [['position',all.p,3],['uv',all.uv,2],['color',all.c,3],['layer',all.layer,1]])g.setAttribute(name,new T.Float32BufferAttribute(list,size));g.setIndex(all.i);g.computeVertexNormals();
    const mesh=new T.Mesh(g,surface(T));mesh.name='Gader';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;mesh.renderOrder=.1;
    return mesh;
  }
  // Flags and asphalt have a texture each; kerbs and paint are plain.
  function surface(T){
    const {asphalt,flags}=textures(T),material=new T.MeshLambertMaterial({map:flags,vertexColors:true,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-4});
    material.onBeforeCompile=shader=>{
      shader.uniforms.tar={value:asphalt};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nattribute float layer;varying float vLayer;')
        .replace('#include <project_vertex>','#include <project_vertex>\nvLayer=layer;vec4 nearer=projectionMatrix*vec4(mvPosition.xyz*(1.-.0007*(layer+1.)),1.);gl_Position.z=nearer.z/nearer.w*gl_Position.w;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform sampler2D tar;varying float vLayer;')
        .replace('#include <map_fragment>','vec4 stone=texture2D(map,vMapUv),black=texture2D(tar,vMapUv);diffuseColor*=vLayer<.5?stone:vLayer>1.9&&vLayer<2.5?black:vec4(1.);');
    };
    return material;
  }
  // How near a street with room for a car is to a point, from its edge. Further
  // off than `most` it is all the same. The streets are looked up in squares.
  function reach(port,most=8){
    const S=24,squares=new Map(),key=(i,j)=>i*4096+j,at=v=>Math.floor(v/S)+2048;
    for(const [w,...p] of port.roads)if(w>=4)for(let k=2;k<p.length;k+=2){
      const [a,b,c,d]=p.slice(k-2,k+2),far=most+w/2,piece=[a,b,c-a,d-b,w/2];
      for(let i=at(Math.min(a,c)-far);i<=at(Math.max(a,c)+far);i++)for(let j=at(Math.min(b,d)-far);j<=at(Math.max(b,d)+far);j++){const q=key(i,j);if(squares.has(q))squares.get(q).push(piece);else squares.set(q,[piece]);}
    }
    return (x,y)=>{let best=most;for(const [a,b,dx,dy,h] of squares.get(key(at(x),at(y)))||[]){const t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-a-t*dx,y-b-t*dy)-h;if(d<best)best=d;}return best;};
  }
  global.TackTownStreets={build,reach,bare,grain:T=>textures(T).asphalt};
})(globalThis);
