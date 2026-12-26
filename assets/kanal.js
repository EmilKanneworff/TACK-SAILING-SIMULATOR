/* The canal through Faaborg, from the inner basin at Det Hvide Pakhus along
 * Kanalvej to the road, where it runs on under the street in a culvert. Its
 * water is cut out of the land in archipelago.js and its walls are quays. Here
 * are the parts on top: the wooden footbridge over the mouth, the end wall
 * with the culvert and the railing of the road, and the small motorboats that
 * lie along the north wall, as an aerial photograph shows them. Lines from
 * © OpenStreetMap contributors, ODbL 1.0 (ways 1218771421, 215783866, 215783864).
 * Local metres from the centre of the harbour, x east, y north. The data is
 * read by the drawing and by contact.js, also in the worker and in node. */
(function(install){if(typeof module!=='undefined'&&module.exports)module.exports=install;else install(globalThis);})(function(g){
 'use strict';
 const FOOT={from:[29.68,39.11],to:[35.12,44.35],width:2,top:1.72};
 // The end wall runs with the road, which crosses the canal on the slant.
 const CULVERT={north:[138,-10.68],south:[131.2,-16.33]};
 // Along the north wall from its bend: [wall start, wall end, metres along, length].
 const WALLS=[[[70.52,5.28],[113.19,-4.15]],[[112.9,-5.09],[138,-10.68]]];
 const MOORED=[[0,9,5.6],[0,17.5,6.4],[0,26,5.2],[0,34.5,6.6],[1,6,5.8],[1,14.5,6.2]];
 const boats=MOORED.map(([w,along,L],i)=>{
  const [a,b]=WALLS[w],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy),c=dx/len,s=dy/len,off=.36*L/2+.35;
  // The water lies to the right of the wall walked east.
  return [+(a[0]+c*along+s*off).toFixed(2),+(a[1]+s*along-c*off).toFixed(2),+((Math.atan2(dy,dx)*180/Math.PI)+(i%2?180:0)).toFixed(1),L,1];
 });
 const port=(g.SeaChart?.ports||[]).find(p=>p.id==='faaborg-havn');
 if(port&&!port.canal){port.canal=true;port.boats.push(...boats);}

 // The deck of the footbridge, as a bar that stops a mast and lets a hull pass under.
 const bars=[[...FOOT.from,...FOOT.to,FOOT.width/2,FOOT.top-.34,FOOT.top+1.05]];

 function draw({out,extra,cx,cy,CELL,deck}){
  const WOOD='#8c7b62',DARK='#5d5346',STEEL='#3a4044',RAIL='#6f6a60';
  {
   const [a,b]=FOOT.from,[u,v]=FOOT.to,len=Math.hypot(u-a,v-b),c=(u-a)/len,s=(v-b)/len,angle=Math.atan2(v-b,u-a);
   const at=(l,w)=>[cx+a+l*c-w*s,cy+b+l*s+w*c],half=FOOT.width/2,low=FOOT.top-.34;
   // Two beams from wall to wall, planks across them, and a handrail each side.
   for(const w of [-.7,.7]){const [x,y]=at(len/2,w);out.box(x,low,-y,len+.6,.26,.18,angle,DARK,CELL.deck);}
   const n=Math.round(len/.32);
   for(let k=0;k<n;k++){const [x,y]=at(len*(k+.5)/n,0);out.box(x,low+.26,-y,len/n-.03,.08,FOOT.width,angle,k%3?WOOD:'#968569',CELL.deck,true);}
   for(const w of [-half+.05,half-.05]){
    const posts=Math.round(len/1.25);
    for(let k=0;k<=posts;k++){const [x,y]=at(len*k/posts,w);extra.box(x,FOOT.top,-y,.09,1.02,.09,angle,RAIL);}
    for(const h of [.5,1]){const [x,y]=at(len/2,w);extra.box(x,FOOT.top+h,-y,len,.06,.07,angle,RAIL);}
   }
  }
  {
   // The end wall: the black mouth of the culvert at the water and the railing
   // of the road along its top.
   const [a,b]=CULVERT.north,[u,v]=CULVERT.south,len=Math.hypot(u-a,v-b),c=(u-a)/len,s=(v-b)/len,angle=Math.atan2(v-b,u-a);
   const at=(l,w,h)=>[cx+a+l*c-w*s,h,-(cy+b+l*s+w*c)],mid=len/2,r=2.1,spring=.25;
   const ring=[];for(let k=0;k<=12;k++){const t=Math.PI*k/12;ring.push([mid+r*Math.cos(t),spring+r*.55*Math.sin(t)]);}
   const mouth=[[mid+r,-.6],...ring,[mid-r,-.6]].map(([l,h])=>at(l,-.06,h));
   out.face(mouth,'#15181a');out.face(mouth.slice().reverse(),'#15181a');
   for(const [l,h] of ring.filter((_,k)=>k%2===0))out.box(...at(l,-.08,h-.12),.34,.24,.1,angle,'#6e6a62',CELL.stone);
   const posts=Math.round(len/1.6);
   for(let k=0;k<=posts;k++)extra.box(...at(len*k/posts,.3,deck),.08,1.05,.08,angle,STEEL);
   for(const h of [.45,1])extra.box(...at(mid,.3,deck+h),len,.05,.06,angle,STEEL);
  }
 }
 g.TackCanal={bars:{'faaborg-havn':bars},draw:{'faaborg-havn':draw},boats,FOOT,CULVERT};
});
