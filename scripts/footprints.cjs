'use strict';
// Building footprints as oriented rectangles, for the extract scripts.
// `metric` turns an OpenStreetMap point into metres from the map origin.
module.exports=metric=>{
const segmentsOf=e=>(e.geometry?[e.geometry]:e.members.map(m=>m.geometry).filter(Boolean)).flatMap(g=>{
 const pts=g.map(metric);return pts.slice(1).map((p,i)=>[pts[i],p]);
});
// Oriented rectangles covering a footprint. A plain house is one rectangle;
// wings of an L-shaped or courtyard building get one each.
function wings(e,full=.83){
 const edges=segmentsOf(e);
 const [a,b]=edges.reduce((best,s)=>Math.hypot(s[1][0]-s[0][0],s[1][1]-s[0][1])>Math.hypot(best[1][0]-best[0][0],best[1][1]-best[0][1])?s:best);
 const angle=Math.atan2(b[1]-a[1],b[0]-a[0]),c=Math.cos(angle),s=Math.sin(angle);
 const local=edges.map(pair=>pair.map(([x,y])=>[x*c+y*s,y*c-x*s]));
 const u=local.flat().map(p=>p[0]),v=local.flat().map(p=>p[1]),step=.5;
 const u0=Math.min(...u),u1=Math.max(...u),v0=Math.min(...v),v1=Math.max(...v);
 const cols=Math.max(1,Math.round((u1-u0)/step)),rows=Math.max(1,Math.round((v1-v0)/step));
 const du=(u1-u0)/cols,dv=(v1-v0)/rows,grid=new Uint8Array(cols*rows);
 let count=0;
 for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
  const x=u0+(i+.5)*du,y=v0+(j+.5)*dv;let inside=0;
  for(const [p,q] of local)if((p[1]>y)!==(q[1]>y)&&x<(q[0]-p[0])*(y-p[1])/(q[1]-p[1])+p[0])inside^=1;
  grid[j*cols+i]=inside;count+=inside;
 }
 const area=count*du*dv,out=[];
 const add=(i,j,w,d)=>{
  const x=u0+(i+w/2)*du,y=v0+(j+d/2)*dv;
  out.push([x*c-y*s,x*s+y*c,w*du,d*dv]);
 };
 if(count>full*cols*rows){add(0,0,cols,rows);return {angle,area,out};}
 for(let left=count;left>.13*count&&out.length<9;){
  // Largest rectangle under a histogram, row by row.
  const height=new Int32Array(cols+1);let best=null;
  for(let j=0;j<rows;j++){
   const stack=[];
   for(let i=0;i<=cols;i++){
    if(i<cols)height[i]=grid[j*cols+i]?height[i]+1:0;
    while(stack.length&&height[stack.at(-1)]>=(i<cols?height[i]:0)){
     const h=height[stack.pop()],from=stack.length?stack.at(-1)+1:0,w=i-from;
     if(Math.min(w*du,h*dv)>=2.4&&(!best||w*h>best[2]*best[3]))best=[from,j-h+1,w,h];
    }
    stack.push(i);
   }
  }
  if(!best)break;
  add(...best);
  for(let j=best[1];j<best[1]+best[3];j++)for(let i=best[0];i<best[0]+best[2];i++)grid[j*cols+i]=0;
  left-=best[2]*best[3];
 }
 if(!out.length)add(0,0,cols,rows);
 return {angle,area,out};
}
return {segmentsOf,wings};
};
