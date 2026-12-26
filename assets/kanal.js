/* The canal through Faaborg, from the inner basin at Det Hvide Pakhus along
 * Kanalvej to the road, where it runs on under the street in a culvert. Its
 * water is cut out of the land in archipelago.js and its walls are quays. Here
 * are the parts on top: the humped steel footbridge over the mouth, the end wall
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

 // The footbridge is humped, as the map has it (incline up/down): it rests on
 // the two quays and rises over the water, so that a jetski or a small
 // motorboat goes under its middle and a mast does not. `top` is the deck.
 const RISE=1.35,LONG=Math.hypot(FOOT.to[0]-FOOT.from[0],FOOT.to[1]-FOOT.from[1]);
 const top=l=>FOOT.top+RISE*Math.max(0,1-((2*l/LONG)-1)**2),BEAM=.34,RAIL=1.05;
 // The walls of the canal cross the bridge 0.95 m and 6.41 m from its south end.
 // Over the water the bars are short, so that what stops a boat follows the arch.
 const CUTS=[0,...Array.from({length:13},(_,k)=>+(.95+k*(6.41-.95)/12).toFixed(3)),LONG];
 const bars=CUTS.slice(1).map((l1,i)=>{
  const l0=CUTS[i],at=l=>[FOOT.from[0]+(FOOT.to[0]-FOOT.from[0])*l/LONG,FOOT.from[1]+(FOOT.to[1]-FOOT.from[1])*l/LONG];
  const low=Math.min(top(l0),top(l1))-BEAM,high=Math.max(top(l0),top(l1),top((l0+l1)/2))+RAIL;
  return [...at(l0).map(x=>+x.toFixed(2)),...at(l1).map(x=>+x.toFixed(2)),FOOT.width/2,+low.toFixed(2),+high.toFixed(2)];
 });

 function draw({out,extra,cx,cy,CELL,deck}){
  const WOOD='#8c7b62',STEEL='#3a4044',BRIDGE='#c9ccc8',RAIL_COLOR='#d8dad6';
  {
   const [a,b]=FOOT.from,[u,v]=FOOT.to,len=LONG,c=(u-a)/len,s=(v-b)/len,half=FOOT.width/2;
   const at=(l,w,h)=>[cx+a+l*c-w*s,h,-(cy+b+l*s+w*c)],n=Math.round(len/.32),step=len/n;
   // A piece that follows the hump: its cross section from w0 to w1, from h0
   // below the deck to h1 above it, between l0 and l1. Seen from all sides.
   const piece=(l0,l1,w0,w1,h0,h1,color,cell)=>{
    const p=(l,w,h)=>at(l,w,top(l)+h),A=[p(l0,w0,h0),p(l1,w0,h0),p(l1,w0,h1),p(l0,w0,h1)],B=[p(l0,w1,h0),p(l1,w1,h0),p(l1,w1,h1),p(l0,w1,h1)];
    out.face([A[0],A[1],A[2],A[3]],color,cell);out.face([B[3],B[2],B[1],B[0]],color,cell);
    out.face([A[3],A[2],B[2],B[3]],color,cell);out.face([B[0],B[1],A[1],A[0]],color,cell);
   };
   // Two steel beams from quay to quay, planks across them, and a steel handrail each side.
   for(let k=0;k<n;k++){
    const l0=k*step,l1=l0+step;
    for(const w of [-.7,.7])piece(l0,l1,w-.09,w+.09,-BEAM,-.08,BRIDGE,0);
    piece(l0+.015,l1-.015,-half,half,-.08,0,k%3?WOOD:'#968569',CELL.deck);
   }
   for(const w of [-half+.05,half-.05]){
    const posts=Math.round(len/1.25);
    for(let k=0;k<=posts;k++){const l=len*k/posts;extra.box(...at(l,w,top(l)),.09,RAIL-.03,.09,Math.atan2(v-b,u-a),RAIL_COLOR);}
    for(let k=0;k<n;k++)for(const h of [.5,1])piece(k*step,(k+1)*step,w-.035,w+.035,h,h+.06,RAIL_COLOR,0);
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
 g.TackCanal={bars:{'faaborg-havn':bars},draw:{'faaborg-havn':draw},boats,FOOT,CULVERT,top};
});
