/* The canal through Faaborg, from the inner basin at Det Hvide Pakhus along
 * Kanalvej to the road, and under the road on into the channel that runs out to
 * the sea east of the harbour. Its water is cut out of the land in archipelago.js
 * and its walls are quays. Here are the parts on top: the humped steel
 * footbridge over the mouth, the road bridge of Kanalvej, and the small
 * motorboats that lie along the north wall, as an aerial photograph shows them.
 * Lines from © OpenStreetMap contributors, ODbL 1.0 (ways 1218771421,
 * 215783866, 215783864).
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

 // Kanalvej crosses the water on a low bridge where the canal meets the channel
 // from the sea, so that a small boat goes through from end to end. In truth the
 // canal runs on in a culvert; the owner wanted to come out on the other side
 // (27 December). The road rises gently from the quays on both sides, slowly
 // enough for a car with a trailer, and its underside clears a jetski, a RIB
 // and the small motorboats. Corners of the water under it, local metres.
 const GAP={nw:[138,-10.68],sw:[131.2,-16.33],ne:[151.4,-12.8],se:[149.9,-20.6]};
 const ROAD=(()=>{
  const mid=(p,q)=>[(p[0]+q[0])/2,(p[1]+q[1])/2],o=mid(mid(GAP.nw,GAP.ne),mid(GAP.sw,GAP.se));
  // Along the road, from north to south, and across it, from west to east.
  let rx=(GAP.sw[0]-GAP.nw[0]+GAP.se[0]-GAP.ne[0])/2,ry=(GAP.sw[1]-GAP.nw[1]+GAP.se[1]-GAP.ne[1])/2;const l=Math.hypot(rx,ry);rx/=l;ry/=l;
  const ax=-ry,ay=rx,along=p=>(p[0]-o[0])*rx+(p[1]-o[1])*ry,across=p=>(p[0]-o[0])*ax+(p[1]-o[1])*ay;
  const water=Math.max(...Object.values(GAP).map(p=>Math.abs(along(p)))),wide=Math.max(...Object.values(GAP).map(p=>Math.abs(across(p))));
  return {o,rx,ry,ax,ay,half:water+12,width:wide+1.2,water,rise:1.8,thick:.3,along,across};
 })();
 // Height of the road over the deck of the quays, by distance along it.
 const lift=l=>Math.abs(l)>=ROAD.half?0:ROAD.rise*(1+Math.cos(Math.PI*l/ROAD.half))/2;
 const road=(x,y,deck=1.5)=>{const p=[x,y],l=ROAD.along(p),w=ROAD.across(p);return Math.abs(l)<ROAD.half&&Math.abs(w)<ROAD.width?deck+lift(l):null;};
 // What stops a mast: the deck in short lengths across the water.
 const roadBars=Array.from({length:10},(_,k)=>{
  const l0=-ROAD.water-1+k*(2*ROAD.water+2)/10,l1=l0+(2*ROAD.water+2)/10,at=l=>[ROAD.o[0]+ROAD.rx*l,ROAD.o[1]+ROAD.ry*l];
  return [...at(l0).map(x=>+x.toFixed(2)),...at(l1).map(x=>+x.toFixed(2)),ROAD.width,+(1.5+Math.min(lift(l0),lift(l1))-ROAD.thick).toFixed(2),+(1.5+Math.max(lift(l0),lift(l1))+1.1).toFixed(2)];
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
   // The road bridge: asphalt on top, a concrete deck under it, a parapet of
   // grey stone on each side with a steel railing, and walls down to the quays.
   const {o,rx,ry,ax,ay,half,width,thick}=ROAD,n=24,angle=Math.atan2(ry,rx);
   const at=(l,w,h)=>[cx+o[0]+rx*l+ax*w,h,-(cy+o[1]+ry*l+ay*w)],top=l=>deck+lift(l);
   // Over the water the sides stop at the underside; on land they go down to it.
   const foot=(l,t)=>Math.abs(l)>ROAD.water?deck-.1:t-thick;
   for(let k=0;k<n;k++){
    const l0=-half+2*half*k/n,l1=l0+2*half/n,[t0,t1]=[top(l0),top(l1)],over=Math.max(Math.abs(l0),Math.abs(l1))<=ROAD.water+1.5;
    // The ground of the town rises with the road onto the bridge; the deck is over the water.
    if(over)out.face([at(l1,-width,t1+.02),at(l1,width,t1+.02),at(l0,width,t0+.02),at(l0,-width,t0+.02)],k%2?'#8a8882':'#8d8b85',CELL.deck);
    if(over)out.face([at(l0,-width,t0-thick),at(l0,width,t0-thick),at(l1,width,t1-thick),at(l1,-width,t1-thick)],'#8f908b');
    for(const side of [-1,1]){
     const w=side*width,face=[at(l0,w,foot(l0,t0)),at(l1,w,foot(l1,t1)),at(l1,w,t1+.55),at(l0,w,t0+.55)];
     out.face(side>0?face:face.slice().reverse(),'#a29d92',CELL.stone);
     const cap=[at(l0,w-side*.25,t0+.55),at(l1,w-side*.25,t1+.55),at(l1,w,t1+.55),at(l0,w,t0+.55)];out.face(side>0?cap:cap.slice().reverse(),'#b9b4a8');
     const inner=[at(l0,w-side*.25,t0),at(l1,w-side*.25,t1),at(l1,w-side*.25,t1+.55),at(l0,w-side*.25,t0+.55)];out.face(side>0?inner.slice().reverse():inner,'#a29d92');
    }
   }
   for(const side of [-1,1]){
    const posts=Math.round(2*half/1.6);
    for(let k=0;k<=posts;k++){const l=-half+2*half*k/posts;extra.box(...at(l,side*(width-.12),top(l)+.55),.06,.5,.06,angle,STEEL);}
    for(let k=0;k<n;k++){const l=-half+2*half*(k+.5)/n;extra.box(...at(l,side*(width-.12),top(l)+1.03),2*half/n+.02,.05,.05,angle-Math.atan2(top(l+.5)-top(l-.5),1)*0,STEEL);}
   }
  }
 }
 g.TackCanal={bars:{'faaborg-havn':[...bars,...roadBars]},draw:{'faaborg-havn':draw},boats,FOOT,CULVERT,GAP,ROAD,road,top};
});
