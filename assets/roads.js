/* The roads of every village on every map: tarmac, gravel and paths in their
 * true width, verges, kerbs and pavements where the map has them, and parking
 * places, all laid on the ground. They go into the mesh of the village's houses,
 * so they cost no draw call of their own. The data is road-data.js and
 * <map>-roads.js, made by scripts/bake-roads.cjs. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
'use strict';
const TARMAC='#55575a',GRAVEL='#978b70',PATH='#8d877a',PAVEMENT='#a5a197',KERB='#c6c3b9',VERGE='#858064',LOT='#66676a',PAINTED='#dcdacf';
// harbour-model.js's cell for plain paint.
const PAINT=-1;
const map=()=>g.TackRegion?.id||'faaborg';
// A village's roads; without baked data, the ones it was charted with.
function of(town){
 const found=g.TackRoadData?.[map()]?.towns[town.id];
 return found||{roads:(town.roads||[]).map(([w,gravel,...line])=>[w,gravel,0,...line]),paved:[]};
}
// How far a point is from the nearest wall, inside a house below nought.
function walls(houses){
 const squares=new Map(),S=30;
 for(const [,,,,angle,...parts] of houses)for(let k=0;k<parts.length;k+=4){
  const [x,y,w,d]=parts.slice(k,k+4),box=[x,y,Math.cos(angle),Math.sin(angle),w/2,d/2],r=Math.hypot(w,d)/2+6;
  for(let i=Math.floor((x-r)/S);i<=Math.floor((x+r)/S);i++)for(let j=Math.floor((y-r)/S);j<=Math.floor((y+r)/S);j++){const key=i*65536+j;if(!squares.has(key))squares.set(key,[]);squares.get(key).push(box);}
 }
 return (x,y)=>{let best=6;for(const [u,v,c,s,w,d] of squares.get(Math.floor(x/S)*65536+Math.floor(y/S))||[]){const a=Math.abs((x-u)*c+(y-v)*s)-w,b=Math.abs((y-v)*c-(x-u)*s)-d;best=Math.min(best,a>0||b>0?Math.hypot(Math.max(a,0),Math.max(b,0)):Math.max(a,b));}return best;};
}
// Points close enough to follow the ground: never further apart than `step`,
// and closer where the ground bends between them.
function follow(line,step,heightAt,bend){
 const out=[[line[0],line[1]]];
 const split=(a,b,depth)=>{
  const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(depth<6&&length>2&&(length>step||Math.abs(heightAt((a[0]+b[0])/2,(a[1]+b[1])/2)-(heightAt(...a)+heightAt(...b))/2)>bend)){const m=[(a[0]+b[0])/2,(a[1]+b[1])/2];split(a,m,depth+1);split(m,b,depth+1);}
  else out.push(b);
 };
 for(let k=2;k<line.length;k+=2)if(line[k]!==out.at(-1)[0]||line[k+1]!==out.at(-1)[1])split(out.at(-1),[line[k],line[k+1]],0);
 return out;
}
// A line with the corners left out that lie within `slack` of it.
function fewer(line,slack){
 const n=line.length/2,keep=[0,n-1],todo=[[0,n-1]];
 while(todo.length){
  const [i,j]=todo.pop(),ax=line[2*i],ay=line[2*i+1],dx=line[2*j]-ax,dy=line[2*j+1]-ay;let far=slack,at=0;
  for(let k=i+1;k<j;k++){const x=line[2*k]-ax,y=line[2*k+1]-ay,t=Math.max(0,Math.min(1,(x*dx+y*dy)/(dx*dx+dy*dy||1))),d=Math.hypot(x-t*dx,y-t*dy);if(d>far){far=d;at=k;}}
  if(at){keep.push(at);todo.push([i,at],[at,j]);}
 }
 return keep.sort((a,b)=>a-b).flatMap(k=>[line[2*k],line[2*k+1]]);
}
function lay(T,out,{roads,paved},houses,heightAt,lean){
 // On Low the roads are cruder and lie a little higher, to stay above ground.
 const wall=walls(houses),step=lean?32:6,bend=lean?.14:.07,raise=lean?.07:0;
 // Every face is turned up. A band twisted in a sharp corner is cut in two,
 // and each half turned by itself.
 const down=(a,b,c)=>(b[2]-a[2])*(c[0]-a[0])-(b[0]-a[0])*(c[2]-a[2])<0;
 const face=([a,b,c,d],color)=>{
  if(d&&down(a,b,c)!==down(a,c,d)){face([a,b,c],color);face([a,c,d],color);return;}
  const points=d?[a,b,c,d]:[a,b,c];// Turned about the first corner, so that it is cut along the same diagonal.
  out.face(down(a,b,c)?[a,...points.slice(1).reverse()]:points,color,PAINT);
 };
 const at=(x,y,lift)=>[x,heightAt(x,y)+lift,-y];
 for(const [width,kind,walk,...line] of roads){
  if(line.length<4)continue;
  const points=follow(lean?fewer(line,1.3):line,step,heightAt,bend),half=width/2;
  // Across the road: the direction at each point, mitred, and its half width,
  // drawn in where a house stands close.
  const rows=points.map(([x,y],i)=>{
   const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)],d1=[x-a[0],y-a[1]],d2=[b[0]-x,b[1]-y],l1=Math.hypot(...d1)||1,l2=Math.hypot(...d2)||1;
   const t=[d1[0]/l1+d2[0]/l2,d1[1]/l1+d2[1]/l2],l=Math.hypot(...t)||1,nx=-t[1]/l,ny=t[0]/l;
   const widen=i&&i<points.length-1?Math.min(1.5,2/l):1,room=wall(x,y);
   return {x,y,nx:nx*widen,ny:ny*widen,room,half:Math.min(half,Math.max(Math.min(half,kind===2?.6:1.5),room-.15))};
  });
  // A band from `from` to `to` metres left of the middle line.
  const band=(from,to,lift,color,cut)=>{
   for(let i=1;i<rows.length;i++){
    const p=rows[i-1],q=rows[i];
    if(cut?.(i,p,q))continue;
    const corner=(r,v)=>at(r.x+r.nx*v,r.y+r.ny*v,lift,r.h);
    let u=from(p),v=to(p),w=to(q),z=from(q);
    // Right before left, so that every face is turned up.
    if(u>v||z>w){[u,v]=[v,u];[z,w]=[w,z];}
    if(u===v&&w===z)continue;
    face([corner(p,u),corner(q,z),corner(q,w),corner(p,v)],color);
   }
  };
  // The wider road lies a little higher, so that crossings never flicker.
  const lift=raise+(kind===2?.11:.13+Math.min(width,9)*.005);
  band(r=>-r.half,r=>r.half,lift,kind===1?GRAVEL:kind===2?PATH:TARMAC);
  // A round end, where one road runs into the next.
  for(const r of [rows[0],rows.at(-1)])if(!lean&&r.room>r.half&&kind!==2){
   const n=10,ring=Array.from({length:n},(_,k)=>at(r.x+r.half*Math.cos(k*2*Math.PI/n),r.y+r.half*Math.sin(k*2*Math.PI/n),lift-.004));
   for(let k=0;k<n;k++)face([at(r.x,r.y,lift-.004),ring[k],ring[(k+1)%n]],kind===1?GRAVEL:TARMAC);
  }
  if(kind===2)continue;
  for(const [side,bit] of [[1,1],[-1,2]]){
   // Nothing is paved where the house itself takes the room.
   const tight=(i,p,q)=>p.half<half||q.half<half;
   if(walk&bit){
    const outer=r=>side*Math.max(r.half+.2,Math.min(r.half+1.8,r.room-.1));
    band(r=>side*r.half,outer,raise+.21,PAVEMENT,tight);
    if(!lean)band(r=>side*(r.half-.02),r=>side*(r.half+.18),.22,KERB,tight);
   }else if(!lean)band(r=>side*r.half,r=>side*(r.half+(kind===1?.25:.45)),.09,VERGE,tight);
  }
  if(!lean&&kind===0&&width>=6){let run=0;band(()=>-.07,()=>.07,lift+.02,PAINTED,(i,p,q)=>{run+=Math.hypot(q.x-p.x,q.y-p.y);return run%12>6;});}
 }
 // Parking places: cut into triangles, and those again until they follow the ground.
 for(const flat of paved){
  const ring=Array.from({length:flat.length/2},(_,k)=>new T.Vector2(flat[2*k],flat[2*k+1]));
  const cut=(a,b,c,depth)=>{
   const sides=[[a,b,c],[b,c,a],[c,a,b]].map(s=>[Math.hypot(s[1][0]-s[0][0],s[1][1]-s[0][1]),s]).sort((u,v)=>v[0]-u[0])[0];
   if(sides[0]>(lean?24:8)&&depth<7){const [p,q,r]=sides[1],m=[(p[0]+q[0])/2,(p[1]+q[1])/2];cut(p,m,r,depth+1);cut(m,q,r,depth+1);return;}
   if(wall((a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3)<0)return;
   face([a,b,c].map(p=>at(p[0],p[1],raise+.12)),LOT);
  };
  for(const face of T.ShapeUtils.triangulateShape(ring,[]))cut(...face.map(i=>[ring[i].x,ring[i].y]),0);
 }
}
// The village's hedges and trees without those that would stand in a road.
function clear(town,{roads}){
 const squares=new Map(),S=30,key=(i,j)=>i*65536+j;
 for(const [width,,,...line] of roads)for(let k=2;k<line.length;k+=2){
  const s=[...line.slice(k-2,k+2),width/2],[a,b,c,d]=s;
  for(let i=Math.floor((Math.min(a,c)-8)/S);i<=Math.floor((Math.max(a,c)+8)/S);i++)for(let j=Math.floor((Math.min(b,d)-8)/S);j<=Math.floor((Math.max(b,d)+8)/S);j++){if(!squares.has(key(i,j)))squares.set(key(i,j),[]);squares.get(key(i,j)).push(s);}
 }
 const free=(x,y,room)=>!(squares.get(key(Math.floor(x/S),Math.floor(y/S)))||[]).some(([a,b,c,d,half])=>{const dx=c-a,dy=d-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy)<half+room;});
 // A hedge is kept in the stretches that are clear of the road.
 const hedges=[];
 for(const line of town.hedges||[])for(let k=2;k<line.length;k+=2){
  const [a,b,c,d]=line.slice(k-2,k+2);
  if([0,.25,.5,.75,1].every(t=>free(a+(c-a)*t,b+(d-b)*t,.4)))hedges.push([a,b,c,d]);
 }
 return {hedges,piers:town.piers||[],trees:(town.trees||[]).filter(([x,y,r])=>free(x,y,r*.4))};
}
// The other maps' harbours take the measured widths and parking places.
const ports=g.TackRoadData?.[map()]?.ports;
for(const port of g.SeaChart?.ports||[]){const found=ports?.[port.id];if(found){port.roads=found.roads;port.parking=found.parking;}}
g.TackRoads={of,lay,clear,walls};
});
