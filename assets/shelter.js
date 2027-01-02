/* Directional wave exposure from the same land polygons as the sailing world.
 * x east, y north. Bearings give the direction the waves or wind come from. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
 'use strict';
 const worldBounds=g.ArchipelagoData?.fieldBounds;
 const N=worldBounds?461:136,B=Object.freeze(worldBounds??{minX:-2100,maxX:2100,minY:-2680,maxY:620});
 const LIMIT=6500,stepX=(B.maxX-B.minX)/(N-1),stepY=(B.maxY-B.minY)/(N-1);
 const OPEN_WATER=300,CALM=.10;
 const cache=new Map(),pairs=new Map();
 const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
 const quantize=d=>((Math.round(d)%360)+360)%360;
 const smooth=x=>{const n=clamp(x,0,1);return n*n*(3-2*n);};
 const mix=(a,b,t)=>a+(b-a)*t;

 function coastRays(direction){
  const rad=direction*Math.PI/180,dx=Math.sin(rad),dy=Math.cos(rad),buckets=new Map(),bucketSize=8;
  for(const island of g.SailingWorld?.ISLANDS||[]){
   const points=(island.sea||island.points).map(p=>[p.x*dx+p.y*dy,p.x*dy-p.y*dx]);
   for(let k=0,j=points.length-1;k<points.length;j=k++){
    const a=points[j],b=points[k],width=b[1]-a[1];
    if(Math.abs(width)<1e-8)continue;
    const edge={u:a[0],v:a[1],min:Math.min(a[1],b[1]),max:Math.max(a[1],b[1]),rate:(b[0]-a[0])/width};
    for(let i=Math.floor(edge.min/bucketSize);i<=Math.floor(edge.max/bucketSize);i++){
     if(!buckets.has(i))buckets.set(i,[]);
     buckets.get(i).push(edge);
    }
   }
  }
  return (x,y)=>{
   const u=x*dx+y*dy,v=x*dy-y*dx;
   let nearest=LIMIT,crossings=0;
   const edges=buckets.get(Math.floor(v/bucketSize));
   if(!edges)return nearest;
   for(const e of edges){
    if(v<e.min||v>=e.max)continue;
    const distance=e.u+(v-e.v)*e.rate-u;
    if(distance>=0){crossings++;nearest=Math.min(distance,nearest);}
   }
   // Land pixels share a zero-fetch waterline with the adjacent lee water.
   return crossings%2?0:nearest;
  };
 }

 // Moles and quays on nearly every side stop the waves, whichever way they come.
 // Holds the share of waves let in, for the grid cells around each harbour.
 let harbourCells;
 function harbours(){
  if(harbourCells)return harbourCells;
  harbourCells=new Map();
  const ports=(g.ArchipelagoData?.harbours||[]).filter(p=>p.radius>0);
  if(!ports.length)return harbourCells;
  const rays=Array.from({length:16},(_,i)=>coastRays(i*22.5+3));
  for(const port of ports){
   const reach=port.radius+60;
   for(let j=Math.max(0,Math.ceil((port.y-reach-B.minY)/stepY));j<N&&B.minY+stepY*j<=port.y+reach;j++)
    for(let i=Math.max(0,Math.ceil((port.x-reach-B.minX)/stepX));i<N&&B.minX+stepX*i<=port.x+reach;i++){
     const x=B.minX+stepX*i,y=B.minY+stepY*j,k=j*N+i;
     if(harbourCells.has(k)||Math.hypot(x-port.x,y-port.y)>reach)continue;
     let open=0;
     for(const ray of rays)open+=smooth(ray(x,y)/OPEN_WATER)/rays.length;
     const letIn=CALM+(1-CALM)*smooth((open-.14)/.34);
     if(letIn<.999)harbourCells.set(k,letIn);
    }
  }
  return harbourCells;
 }

 function* build(direction){
  const centre=coastRays(direction);yield;
  const left=coastRays(direction-9);yield;
  const right=coastRays(direction+9);yield;
  const data=new Uint8Array(N*N*4);
  const short=f=>.012+.988*Math.pow(clamp(f/1250,0,1),.67);
  const formed=f=>Math.pow(clamp(f/1370,0,1),.86);
  const openSwell=Math.exp(-1450/355);
  for(let j=0;j<N;j++,yield 0)for(let i=0;i<N;i++){
   const x=B.minX+stepX*i,y=B.minY+stepY*j,fetch=centre(x,y);
   const a=left(x,y),b=right(x,y);
   const k=(j*N+i)*4;
   if(fetch===LIMIT&&a===LIMIT&&b===LIMIT){
    data[k]=data[k+1]=data[k+2]=data[k+3]=255;
    continue;
   }
   const edge=smooth(Math.min(i,j,N-1-i,N-1-j)/5);
   // Swell already at sea is partly scattered around headlands. Sea generated
   // locally grows from the last shore, with a small off-axis contribution.
   const swell=1-.82*Math.max(0,Math.exp(-fetch/355)-openSwell)/(1-openSwell);
   const shortSea=.89*short(fetch)+.055*(short(a)+short(b));
   const longSea=swell*(.20+.80*(.92*formed(fetch)+.04*(formed(a)+formed(b))));
   data[k]=Math.round(255*mix(1,swell,edge));
   data[k+1]=Math.round(255*mix(1,shortSea,edge));
   data[k+2]=Math.round(255*mix(1,longSea,edge));
   data[k+3]=Math.round(255*mix(1,fetch/LIMIT,edge));
  }
  for(const [cell,letIn] of harbours())for(let c=0;c<3;c++)data[cell*4+c]=Math.round(data[cell*4+c]*letIn);
  return {direction,data,size:N,bounds:B};
 }

 function store(key,value){
  cache.delete(key);
  cache.set(key,value);
  if(cache.size>12)cache.delete(cache.keys().next().value);
  return value;
 }

 const pending=new Map();
 function field(direction){
  const key=quantize(direction),old=cache.get(key);
  if(old)return store(key,old);
  const job=pending.get(key)||build(key);
  pending.delete(key);
  let next;
  do next=job.next();while(!next.done);
  return store(key,next.value);
 }

 // A few rows at a time, so that a new sea does not make its map in one picture.
 // True when it is there.
 function prepare(direction){
  const key=quantize(direction);
  if(cache.has(key))return true;
  if(pending.has(key))return false;
  const job=build(key);
  pending.set(key,job);
  const work=()=>{
   if(pending.get(key)!==job)return;
   const until=performance.now()+2.5;
   let next;
   do next=job.next();while(!next.done&&performance.now()<until);
   if(!next.done){setTimeout(work,0);return;}
   pending.delete(key);store(key,next.value);
  };
  setTimeout(work,0);
  return false;
 }

 function combinedField(swell,wind){
  const s=quantize(swell),w=quantize(wind),key=s+':'+w;
  const old=pairs.get(key);
  if(old)return old;
  const source=field(s);
  if(s===w)return source;
  const data=new Uint8Array(source.data),short=field(w).data;
  for(let i=0;i<data.length;i+=4){data[i+1]=short[i+1];data[i+3]=short[i+3];}
  const value={data,size:N,bounds:B};
  pairs.set(key,value);
  if(pairs.size>8)pairs.delete(pairs.keys().next().value);
  return value;
 }

 function sampleGradient(f,x,y,channel=0){
  const u=(x-B.minX)/stepX,v=(y-B.minY)/stepY;
  if(u<0||v<0||u>N-1||v>N-1)return {v:1,dx:0,dy:0};
  const i=Math.min(N-2,Math.floor(u)),j=Math.min(N-2,Math.floor(v)),a=u-i,b=v-j,d=f.data,k=(j*N+i)*4+channel;
  const p=d[k]/255,q=d[k+4]/255,r=d[k+N*4]/255,t=d[k+N*4+4]/255;
  return {v:mix(mix(p,q,a),mix(r,t,a),b),dx:mix(q-p,t-r,b)/stepX,dy:mix(r-p,t-q,a)/stepY};
 }
 const sample=(f,x,y,channel=0)=>sampleGradient(f,x,y,channel).v;
 // Each component travels along its wavevector. Incoming direction is opposite.
 function waveDirection(angle){
  const w=g.SailPhysics.WAVE_COMPONENTS[0],c=Math.cos(angle),s=Math.sin(angle),x=w.kx*c-w.ky*s,y=w.kx*s+w.ky*c;
  return ((Math.atan2(-x,-y)*180/Math.PI)%360+360)%360;
 }
 // ---- Quays throw the waves back ---------------------------------------------
 // An upright wall sends a wave out again as if it came from behind it. Each
 // straight run of quay is a mirror: where it starts, which way it runs and
 // faces, how long it is, and how far out its waves are still felt.
 const FAR=36,THROWN=.85,CELL=40,NONE=[];
 let mirrors,mirrorCells;
 function quays(){
  if(mirrors)return mirrors;
  const runs=[];
  for(const q of g.SailingContact?.walls?.()||NONE){
   const last=runs[runs.length-1],x=q.ax+q.tx*q.len,y=q.ay+q.ty*q.len;
   const run=last&&Math.hypot(last.x-q.ax,last.y-q.ay)<.3&&last.tx*q.tx+last.ty*q.ty>.99?last:{ax:q.ax,ay:q.ay};
   if(run!==last)runs.push(run);
   run.x=x;run.y=y;run.len=Math.hypot(x-run.ax,y-run.ay);run.tx=(x-run.ax)/run.len;run.ty=(y-run.ay)/run.len;run.nx=run.ty;run.ny=-run.tx;
  }
  mirrors=runs.filter(q=>q.len>=5).map((q,id)=>({...q,id,reach:clamp(q.len,8,FAR)}));
  mirrorCells=new Map();
  for(const q of mirrors)for(let i=Math.floor((Math.min(q.ax,q.x)-FAR)/CELL);i<=Math.floor((Math.max(q.ax,q.x)+FAR)/CELL);i++)
   for(let j=Math.floor((Math.min(q.ay,q.y)-FAR)/CELL);j<=Math.floor((Math.max(q.ay,q.y)+FAR)/CELL);j++){const k=i+':'+j;if(!mirrorCells.has(k))mirrorCells.set(k,[]);mirrorCells.get(k).push(q);}
  return mirrors;
 }
 // Can any part of a boat that lies here be among waves from a quay?
 function nearQuay(x,y){
  quays();const i=Math.floor(x/CELL),j=Math.floor(y/CELL);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)if(mirrorCells.has(a+':'+b))return true;
  return false;
 }
 // Waves that run along (fx,fy) hit it with this much of their strength.
 const facing=(q,fx,fy)=>smooth(-(fx*q.nx+fy*q.ny)/.45);
 // The two quays that give a place the most, and what it gets of the height that
 // reaches it. The waves come back less far off, and less beyond the ends.
 function echoes(x,y,fx,fy){
  quays();
  const near=mirrorCells.get(Math.floor(x/CELL)+':'+Math.floor(y/CELL));if(!near)return NONE;
  let first=null,second=null,most=0,more=0;
  for(const q of near){
   const d=(x-q.ax)*q.nx+(y-q.ay)*q.ny;if(d<-1||d>=q.reach)continue;
   const along=(x-q.ax)*q.tx+(y-q.ay)*q.ty,wide=1+.35*Math.max(0,d);
   const gain=THROWN*facing(q,fx,fy)*smooth((along+wide)/(2*wide))*smooth((q.len-along+wide)/(2*wide))*(1-smooth((d/q.reach-.35)/.65));
   if(gain<.01)continue;
   if(gain>most){second=first;more=most;first=q;most=gain;}else if(gain>more){second=q;more=gain;}
  }
  if(!first)return NONE;
  const both=Math.max(1,most+more);
  return second?[{quay:first,gain:most/both},{quay:second,gain:more/both}]:[{quay:first,gain:most}];
 }
 const n=value=>Number(value).toFixed(4);
 const shader=`
    uniform float waveShelterEnabled;
    uniform sampler2DArray waveExposures;
    // Layer 0 is the coast before a change of sea, layer 1 after it.
    vec4 coastWaveFields(float layer,vec2 p){
      if(waveShelterEnabled<.5)return vec4(1.);
      vec2 uv=(vec2(p.x,-p.y)-vec2(${n(B.minX)},${n(B.minY)}))/vec2(${n(B.maxX-B.minX)},${n(B.maxY-B.minY)});
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec4(1.);
      return texture(waveExposures,vec3((uv*${n(N-1)}+.5)/${n(N)},layer));
    }
    vec3 coastExposure(float layer,vec2 p){return coastWaveFields(layer,p).rgb;}
 `;
 // The same for the picture. The quays near the eye, x east and z south.
 const MOST=12,echoShader=`
    uniform int quayCount;uniform vec4 quayWall[${MOST}],quayRun[${MOST}];
    float quaySmooth(float x){x=clamp(x,0.,1.);return x*x*(3.-2.*x);}
    // Where a place sees itself mirrored, the foot of the wall, and the share.
    int quayEchoes(vec2 p,out vec2 mirrored[2],out vec2 foot[2],out vec2 face[2],out vec2 share){
      share=vec2(0.);
      for(int i=0;i<quayCount;i++){
        vec2 from=p-quayWall[i].xy,out_=quayWall[i].zw,run=vec2(out_.y,-out_.x);
        float d=dot(from,out_),reach=quayRun[i].y;if(d<-1.||d>=reach)continue;
        float along=dot(from,run),wide=1.+.35*max(0.,d);
        float gain=quayRun[i].z*quaySmooth((along+wide)/(2.*wide))*quaySmooth((quayRun[i].x-along+wide)/(2.*wide))*(1.-quaySmooth((d/reach-.35)/.65));
        if(gain<.01)continue;
        if(gain>share.x){share.y=share.x;mirrored[1]=mirrored[0];foot[1]=foot[0];face[1]=face[0];share.x=gain;mirrored[0]=p-2.*d*out_;foot[0]=p-d*out_;face[0]=out_;}
        else if(gain>share.y){share.y=gain;mirrored[1]=p-2.*d*out_;foot[1]=p-d*out_;face[1]=out_;}
      }
      share/=max(1.,share.x+share.y);
      return share.y>0.?2:share.x>0.?1:0;
    }
 `;
 g.SailingShelter={quays,nearQuay,MOST,facing,echoes,echoShader,THROWN,field,prepare,combinedField,sample,sampleGradient,waveDirection,shader,bounds:B,size:N,fetchLimit:LIMIT,
   contains:(x,y)=>x>=B.minX&&x<=B.maxX&&y>=B.minY&&y<=B.maxY};
});
