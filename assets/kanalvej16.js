/* Kanalvej 12-16, Faaborg: the two dark brown timber houses with black
 * standing seam roofs beside the canal. Number 16 is the larger one, towards
 * the inner basin. Footprints © OpenStreetMap contributors, ODbL 1.0. Heights,
 * openings and colours are read by eye from drone and quay photographs and are
 * approximate. Roof slopes, court yard and outbuildings are measured on 2025
 * oblique photographs (Klimadatastyrelsen). u runs south-west from the canal end of the house, v south-east
 * into it, h up from the pavement. */
(function(g){
 'use strict';
 // The owner's choices of 1 January: dark red-brown boards, the close lath
 // screen, the roof as it was, and a table, chairs and a parasol on the
 // balconies. The frame by the gable end is still his to choose. Set
 // TackKanalvej16Try before this file loads to see another; the game never does.
 const pick={wood:'#663c31',laths:9,over:0,furniture:true,frame:false,...g.TackKanalvej16Try};
 const hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
 const U=[-.722,-.692],V=[.690,-.724];
 const WOOD=pick.wood,DARK='#282422',ROOF='#3a3d40',MOSS='#454947',TRIM='#8d9497',FRAME='#c4c9c8',GLASS='#465a66',SKY='#8fa4b0',BLIND='#e6e5de',STEEL='#687073',ZINC='#9aa1a4';
 const EAVE=6.15,RIDGE=9.75;
 // Towards the court each house wall stands DEEP metres back, and the roof runs
 // on at its own pitch out over the balconies to posts at their outer edge.
 // Under its edge hangs a close screen of level laths, down to SCREEN. The
 // roof lights on that side stop LIGHTS of the way up the slope.
 const DEEP=2,SCREEN=4.55,LIGHTS=.42,LATH='#2b2320',POST='#1d2022';
 // Where number 16 has its middle, and the house behind it, in harbour metres.
 const HOUSES={376425860:[35.9,19.4],376425861:[53.7,5.1]},HALF=8.35;

 function parts({out,extra,heightAt,cx,cy,CELL},[px,py],back){
  const x=cx+px+U[0]*back,y=cy+py+U[1]*back,floor=Math.max(heightAt(cx+px,cy+py),1.5);
  const {quad,box,rod}=g.TackHousePlot(x,y,U,V,floor);
  const sheet=(o,p,a,b,h0,h1,d,color,inside,cell=0,shade=1)=>quad(o,[p(a,h0,d),p(b,h0,d),p(b,h1,d),p(a,h1,d)],color,cell,inside,shade);
  // Boards in courses, so that every texture cell covers about the same height.
  const clad=(p,a,b,h0,h1,inside)=>{const rows=Math.max(1,Math.round((h1-h0)/1.1)),n=Math.max(1,Math.round((b-a)/2.8));for(let r=0;r<rows;r++)for(let i=0;i<n;i++)sheet(out,p,a+(b-a)*i/n,a+(b-a)*(i+1)/n,h0+(h1-h0)*r/rows,h0+(h1-h0)*(r+1)/rows,0,WOOD,inside,CELL.clad,.93+.12*hash(r*5+i*3+a));};
  // A window in a light grey frame; `blind` of it is drawn from the top.
  const window=(p,a,b,h0,h1,inside,{wings=2,blind=0,d=0}={})=>{
   sheet(out,p,a-.07,b+.07,h0-.07,h1+.07,d+.015,TRIM,inside);
   for(let i=0;i<wings;i++){
    const l=a+(b-a)*i/wings+.05,r=a+(b-a)*(i+1)/wings-.05;sheet(out,p,l,r,h0+.04,h1-.04,d+.03,GLASS,inside);
    if(blind)sheet(extra,p,l,r,h1-.04-(h1-h0-.08)*blind,h1-.04,d+.038,BLIND,inside);else sheet(extra,p,l,r,h1-(h1-h0)*.3,h1-.04,d+.036,SKY,inside);
   }
   sheet(extra,p,a-.1,b+.1,h0-.12,h0-.07,d+.09,FRAME,inside);
  };
  // A rail of dark slats around a deck.
  const rail=(a,b,h)=>{for(let k=1;k<=5;k++)rod(extra,[...a,h+k*.2],[...b,h+k*.2],.1,'#22262a');for(let i=0,n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/1.3));i<=n;i++){const q=[a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n];rod(out,[...q,h],[...q,h+1.05],.08,STEEL);}};
  // A ridge roof along u, with gables that close it. On the `court` side it
  // runs out over the balconies, with the screen below its edge.
  const roof=(u0,u1,v0,v1,inside,seed,court)=>{
   const mid=(v0+v1)/2,o=.22,pitch=(RIDGE-EAVE)/((v1-v0)/2),n=Math.max(1,Math.round((u1-u0)/6.5));
   // A point on either slope, `t` of the way from the eaves to the ridge.
   const at=(side,u,t,lift=0)=>{const out=o+(side===court?pick.over:0),v=side<0?v0-out:v1+out,h=EAVE-pitch*out;return [u,v+(mid-v)*t,h+(RIDGE-h)*t+lift];};
   for(const side of [-1,1]){
    for(let i=0;i<n;i++){const a=u0-.12+(u1-u0+.24)*i/n,b=u0-.12+(u1-u0+.24)*(i+1)/n;quad(out,[at(side,a,0),at(side,b,0),at(side,b,1),at(side,a,1)],ROOF,CELL.seam,inside);}
    if(side===court){
     const [,v,eave]=at(side,u0,0),m=Math.round((u1-u0)/2.7);
     for(let k=0;k<pick.laths;k++){const h=eave-.08-(eave-.08-SCREEN)*k/(pick.laths-1);rod(k%2?extra:out,[u0,v,h],[u1,v,h],.12,LATH);}
     // Thin posts carry the eaves down to the ground.
     for(let i=0;i<=m;i++){const u=u0+.08+(u1-u0-.16)*i/m;rod(out,[u,v-side*.05,0],[u,v-side*.05,eave],.11,POST);}
    }
    // Moss and lichen creep down from the ridge, thickest at the ends.
    for(let i=0,m=Math.round((u1-u0)/.9);i<m;i++){const a=u0+(u1-u0)*i/m,b=a+(u1-u0)/m,end=Math.min(a-u0,u1-b)<1.6?.16:0,t=1-(.08+.2*hash(seed+i*3+side)+1.6*end*hash(seed+i));
     if(hash(seed+i*7+side*2)<.2&&!end)continue;quad(extra,[at(side,a+.06,t,.02),at(side,b-.06,t+.16*(hash(seed+i*11+side)-.5),.02),at(side,b-.06,.99,.02),at(side,a+.06,.99,.02)],MOSS,CELL.concrete,inside,.75+.3*hash(seed+i));}
    rod(out,at(side,u0-.14,0),at(side,u1+.14,0),.13,TRIM);
   }
   for(const u of [u0,u1]){
    // A shorter roof cuts the gable's corner on the court side.
    const cut=Math.max(0,-pick.over-o),high=EAVE+pitch*cut;
    const base=!cut?[[u,v0,EAVE],[u,v1,EAVE]]:court<0?[[u,v0+cut,high],[u,v0+cut,EAVE],[u,v1,EAVE]]:[[u,v0,EAVE],[u,v1-cut,EAVE],[u,v1-cut,high]];
    quad(out,[...base,[u,mid,RIDGE-.03]],WOOD,CELL.clad,inside,.97);
    for(const side of [-1,1])rod(out,at(side,u,0),[u,mid,RIDGE+.02],.13,TRIM);
   }
   rod(out,[u0-.14,mid,RIDGE+.03],[u1+.14,mid,RIDGE+.03],.16,'#55595c');
   // A strip of roof light, or a grey box over part of it.
   return (side,a,b,t0,t1,grey)=>{
    if(side===court)t0=Math.max(t0,LIGHTS);
    quad(out,[at(side,a,t0,.05),at(side,b,t0,.05),at(side,b,t1,.05),at(side,a,t1,.05)],grey?ZINC:FRAME,0,inside);
    if(grey)return;const k=Math.max(1,Math.round((t1-t0)*4));
    for(let i=0;i<k;i++){const s=t0+(t1-t0)*i/k+.012,e=t0+(t1-t0)*(i+1)/k-.012;quad(out,[at(side,a+.09,s,.065),at(side,b-.09,s,.065),at(side,b-.09,e,.065),at(side,a+.09,e,.065)],GLASS,0,inside);}
    quad(extra,[at(side,a+.12,t0+.03,.07),at(side,a+.35,t0+.03,.07),at(side,b-.12,t1-.03,.07),at(side,b-.35,t1-.03,.07)],SKY,0,inside);
   };
  };
  // An open stair of galvanised steel straight out from the house, along v:
  // from a landing at `top` down to the pavement at `foot`, with thin wires
  // under its handrails.
  const stair=(u,top,foot,h)=>{
   for(const d of [-.55,.55]){rod(out,[u+d,foot,.05],[u+d,top,h],.16,ZINC);for(const [z,w] of [[1,.06],[.75,.025],[.52,.025],[.29,.025]])rod(extra,[u+d,foot,z],[u+d,top,h+z-.05],w,ZINC);for(let k=0;k<=4;k++){const t=k/4,v=foot+(top-foot)*t,z=.05+(h-.05)*t;rod(extra,[u+d,v,z],[u+d,v,z+.95],.045,ZINC);}}
   for(let k=1;k<15;k++){const t=k/15;box(extra,u,foot+(top-foot)*t,h*t,1.05,.04,.3,ZINC);}
  };
  const skirt=(p,a,b,inside)=>sheet(out,p,a,b,-.9,.14,.02,'#6f6c66',inside,CELL.concrete);
  return {out,extra,quad,box,rod,sheet,clad,window,rail,roof,stair,skirt,CELL};
 }

 // The balcony between the set-back wall and the posts, and the top floor's
 // behind the screen. `edge` is
 // the outer face of the house, `side` points out of it, `stairs` are where the
 // stairs arrive. Each runs straight out into the court, as they are seen
 // from Kanalvej, past the letter boxes. `seat` is where the table stands.
 function balconies({out,extra,quad,box,rod,rail,window,stair},u0,u1,edge,side,inside,stairs,seat){
  const wall=edge-side*DEEP,face=(a,h,d=0)=>[a,wall+side*d,h];
  box(out,(u0+u1)/2,wall+side*DEEP/2,2.82,u1-u0,.16,DEEP,'#4a3f39');
  for(const u of [u0+.05,u1-.05])rail([u,wall],[u,edge-side*.06],2.95);
  let from=u0+.05;
  for(const g of [...stairs,u1+.6]){if(g-.65>from)rail([from,edge-side*.06],[Math.min(g-.65,u1-.05),edge-side*.06],2.95);from=g+.65;}
  box(out,(u0+u1)/2,wall+side*.5,SCREEN,u1-u0,.16,1,'#4a3f39');
  for(const top of stairs){
   // Boarded fronts beside the place where the stair arrives.
   for(const [a,b] of [[top-2.2,top-.65],[top+.65,top+2.2]]){const l=Math.max(u0+.05,a),r=Math.min(u1-.05,b);if(r>l)box(out,(l+r)/2,edge,2.95,r-l,1,.08,LATH);}
   box(out,top,edge+side*.55,2.82,1.3,.16,1.1,'#565b5e');stair(top,edge+side*1.1,edge+side*4.25,2.98);
  }
  for(let u=u0+.7;u<u1-1.6;u+=2.6){window(face,u,u+1.5,3.05,5.1,inside,{wings:2});window(face,u,u+1.5,SCREEN+.3,6.95,inside,{wings:2});window(face,u,u+1.5,.85,2.15,inside);}
  if(pick.furniture)furnish(extra,box,rod,quad,seat,wall+side*1.1,side);
 }

 // A table, two chairs and a parasol on a balcony.
 function furnish(o,box,rod,quad,u,v,side){
  box(o,u,v,3.67,.75,.05,.75,'#e4e4de');rod(o,[u,v,2.95],[u,v,3.67],.07,STEEL);
  for(const du of [-.65,.65]){box(o,u+du,v,3.38,.42,.05,.42,'#d8dad6');box(o,u+du*1.3,v,3.43,.06,.45,.42,'#d8dad6');rod(o,[u+du,v,2.95],[u+du,v,3.38],.05,STEEL);}
  const top=[u,v+side*.5,5.05],rim=k=>[u+.95*Math.cos(k*Math.PI/4),v+side*.5+.95*Math.sin(k*Math.PI/4),4.62];
  rod(o,[u,v+side*.5,2.95],top,.06,STEEL);for(let k=0;k<8;k++)quad(o,[rim(k),rim(k+1),top],'#efede6',0,[u,v+side*.5,3],.9+.02*k);
 }

 // An open timber frame that carries the roof's line on past a gable end.
 function endFrame({extra,rod},u,dir,edge,side,width){
  const inner=edge-side*DEEP,far=u+dir*1.5,line=v=>EAVE+(edge-v)*side*(RIDGE-EAVE)/(width/2);
  for(const v of [inner,edge]){rod(extra,[far,v,0],[far,v,line(v)],.12,POST);rod(extra,[u,v,line(v)],[far,v,line(v)],.11,LATH);}
  for(let k=0;k<=4;k++){const v=inner+(edge-inner)*k/4;rod(extra,[u,v,line(v)],[far,v,line(v)],.08,LATH);}
  for(const at of [.35,.7,1])rod(extra,[u+dir*1.5*at,inner,line(inner)],[u+dir*1.5*at,edge,line(edge)],.08,LATH);
  for(let h=3.2;h<line(edge)-.2;h+=.45)rod(extra,[far,inner,h],[far,edge,h],.07,LATH);
 }

 // Number 16.
 function sixteen(drawn){
  const P=parts(drawn,HOUSES[376425860],-HALF),{out,extra,quad,box,rod,sheet,clad,window,rail,roof,skirt,CELL}=P;
  const L=16.7,N=-5.1,S=7.25,BAY=-7.1,core=[8,1,3];
  const nw=(t,h,d=0)=>[t,N-d,h],se=(t,h,d=0)=>[t,S-DEEP+d,h],ne=(t,h,d=0)=>[-d,t,h],sw=(t,h,d=0)=>[L+d,t,h];
  // The front, towards the parking by the footbridge.
  clad(nw,0,L,0,EAVE,core);clad(se,0,L,0,EAVE+1.12,core);clad(ne,N,S-DEEP,0,EAVE,core);clad(sw,N,S-DEEP,0,EAVE,core);
  skirt(nw,0,L,core);skirt(se,0,L,core);skirt(ne,N,S-DEEP,core);skirt(sw,N,S-DEEP,core);
  for(const [a,b] of [[7.6,9.8],[10.1,12.1]])window(nw,a,b,3.95,5.05,core);
  for(const [a,b] of [[7.9,10],[10.4,12.3]])window(nw,a,b,.95,2.1,core,{wings:a>10?3:2});
  rod(out,nw(9.9,.1,.07),nw(9.9,EAVE-.1,.07),.11,ZINC);
  // The canal corner: a glazed room over a deck that stands on a white post.
  window(nw,.25,2.9,3.15,5.45,core,{wings:2,blind:.85});window(nw,3.1,4.5,3.05,5.35,core,{wings:2});
  box(out,2.35,(N+BAY)/2,2.78,4.7,.2,N-BAY,'#565b5e');rail([0,BAY],[4.7,BAY],2.98);rail([0,BAY],[0,N],2.98);rail([4.7,BAY],[4.7,N],2.98);
  rod(out,[.6,BAY+.15,0],[.6,BAY+.15,2.8],.24,'#eceae3');rod(extra,[4.4,BAY+.15,.05],[4.4,BAY+.15,2.8],.06,STEEL);
  // Below it an awning, and a band of windows with a planter.
  quad(out,[[2.7,N-.03,2.55],[7.1,N-.03,2.55],[7.1,N-.75,2.05],[2.7,N-.75,2.05]],BLIND,0,[5,N,0]);
  quad(out,[[2.7,N-.75,2.05],[7.1,N-.75,2.05],[7.1,N-.75,1.62],[2.7,N-.75,1.62]],BLIND,0,[5,N+2,1.8]);
  window(nw,3,7,.55,1.5,core,{wings:4});sheet(out,nw,.5,2.6,.1,2.4,.02,'#1d2225',core);
  box(out,4.6,N-.9,0,3.2,.55,.7,DARK,CELL.clad);for(let i=0;i<9;i++)box(extra,3.2+i*.36,N-.9,.53,.32,.2+.14*hash(i),.5,['#5f7a44','#76904d','#4f6a3a'][i%3],CELL.leaves,hash(i));
  // The south-west bay: glass down to the ground, a slatted balcony on top.
  const bay=(t,h,d=0)=>[t,BAY-d,h],side=(u,s)=>(t,h,d=0)=>[u+s*d,t,h],inBay=[14.2,-6,1.2];
  clad(bay,12.3,16.15,0,2.85,inBay);for(const [u,s] of [[12.3,-1],[16.15,1]]){clad(side(u,s),BAY,N,0,2.85,inBay);window(side(u,s),BAY+.3,N-.25,.6,2.35,inBay,{wings:1,blind:s>0?.9:0});}
  window(bay,12.55,13.95,.08,2.35,inBay,{wings:2});window(bay,14.2,16,.55,2.4,inBay,{wings:4,blind:.96});
  box(out,14.22,(N+BAY)/2,2.82,3.95,.16,N-BAY+.1,'#565b5e');rail([12.3,BAY],[16.15,BAY],2.95);rail([12.3,BAY],[12.3,N],2.95);rail([16.15,BAY],[16.15,N],2.95);
  sheet(out,bay,12.32,16.13,2.95,3.95,-.05,'#2a2d30',inBay);
  window(nw,12.6,14.3,3.05,5.25,core,{wings:2});window(nw,14.45,16.2,3.85,5.35,core,{wings:2,blind:.92});
  sheet(out,nw,12.5,16.3,5.5,5.72,.12,BLIND,core);
  box(out,14.9,BAY-.45,0,3.2,.62,.8,'#a9602f',CELL.boards);
  box(extra,14.4,N-1.2,2.98,1,.7,.55,'#d8dad6');for(const t of [13.3,15.4])box(extra,t,N-1.1,2.98,.45,.85,.45,'#e4e4de');
  // Tables and chairs by the front door, a bin shed and its clipped hedge.
  for(const t of [8.2,9.1,10]){box(extra,t,N-.8,.72,.55,.05,.55,'#3b3f41');rod(extra,[t,N-.8,0],[t,N-.8,.72],.06,STEEL);box(extra,t+.35,N-.55,.42,.4,.05,.4,'#33383a');}
  box(out,11,-7.9,0,1.5,1.25,.85,'#7d827c',CELL.boards);box(extra,11,-7.9,1.25,1.6,.08,.95,'#5d625e');
  box(out,9.85,-7.7,0,.6,1.15,1.6,'#66823f',CELL.leaves);
  // The gable towards the lawn.
  window(sw,-4.6,-3.6,.15,2.4,core,{wings:1,blind:.9});window(sw,-4.6,-3.6,3.1,5.3,core,{wings:1,blind:.9});
  window(sw,.4,2.6,.95,2.1,core);window(sw,.4,2.6,3.9,5,core);window(sw,3.4,4.9,.95,2.1,core);window(sw,3.4,4.9,3.9,5,core);
  window(sw,-.9,3.1,6.55,7.6,core,{wings:3});
  // The canal gable.
  for(const t of [-3.4,.2,3.2]){window(ne,t,t+1.7,3.85,5.1,core);window(ne,t,t+1.7,.95,2.1,core);}
  window(ne,0,2.4,6.45,7.55,core,{wings:3});
  // The court side: two steel stairs up to the balconies under the roof.
  balconies(P,0,L,S,1,core,[5.2,13.3],15.5);
  if(pick.frame)endFrame(P,0,-1,S,1,S-N);
  const light=roof(0,L,N,S,core,11,1);
  light(-1,6.8,7.75,.02,.98);light(-1,11.8,12.85,.06,.46);light(-1,11.75,12.9,.46,.99,true);
  light(1,4.6,5.55,.05,.96);light(1,11.6,12.55,.05,.96);
  // A low black deck wall with the letter boxes, towards Kanalvej.
  const wall=(t,h,d=0)=>[15.4+d,t,h],inWall=[14,12,0];
  clad(wall,8.3,16.8,0,1.05,inWall);sheet(out,(t,h,d=0)=>[15.4-.35-d,t,h],8.3,16.8,0,1.05,0,DARK,[16,12,0]);
  box(out,15.22,12.55,1.05,.45,.07,8.5,'#2b2422');
  for(let i=0;i<7;i++)box(extra,15.45,9.3+i*.45,.5,.1,.42,.36,'#b9bfc1');
 }

 // The house behind it.
 function behind(drawn){
  const P=parts(drawn,HOUSES[376425861],0),{out,clad,window,roof,skirt}=P;
  const W=-5.3,E=5.25,N=-6.2,S=6.2,core=[0,0,3];
  const nw=(t,h,d=0)=>[t,N+DEEP-d,h],se=(t,h,d=0)=>[t,S+d,h],ne=(t,h,d=0)=>[W-d,t,h],sw=(t,h,d=0)=>[E+d,t,h];
  clad(nw,W,E,0,EAVE+1.12,core);clad(se,W,E,0,EAVE,core);clad(ne,N+DEEP,S,0,EAVE,core);clad(sw,N+DEEP,S,0,EAVE,core);
  skirt(nw,W,E,core);skirt(se,W,E,core);skirt(ne,N+DEEP,S,core);skirt(sw,N+DEEP,S,core);
  // Towards Kanalvej and the lawn: a window pair on each floor.
  for(const [h0,h1] of [[.95,2.15],[3.55,4.95],[6.55,7.6]])window(sw,-1,2.2,h0,h1,core);
  window(sw,-3.9,-2.4,3.05,5.25,core,{wings:1});window(sw,3.4,4.9,.95,2.1,core,{wings:1});
  for(const t of [-3.8,.8]){window(ne,t,t+1.8,.95,2.1,core);window(ne,t,t+1.8,3.85,5.05,core);window(se,t-.6,t+1.2,.95,2.1,core);window(se,t-.6,t+1.2,3.85,5.05,core);}
  // The court side, facing number 16: the same balconies and a stair.
  balconies(P,W,E,N,-1,core,[-.3],3.9);
  if(pick.frame)endFrame(P,E,1,N,-1,S-N);
  const light=roof(W,E,N,S,core,37,-1);
  light(-1,-2.9,-1.9,.04,.96);light(-1,2.2,3.2,.04,.96);light(1,-2.4,-1.4,.3,.92);light(1,2,3,.3,.92);
 }

 // The hedge along the lawn, south-west of number 16.
 function hedge(drawn){
  const {out,box,CELL}=parts(drawn,HOUSES[376425860],-HALF);
  for(let k=0;k<10;k++){const v=-6+k*1.8;box(out,20.5,v,-.15,1.05,1.28+.07*hash(k),1.86,['#71823f','#7b8a46','#67773a'][k%3],CELL.leaves);}
 }

 // The court between the two houses: a boarded deck, the dark shed towards the
 // canal and the walled sitting place by Kanalvej.
 function court(drawn){
  const {out,extra,box,CELL}=parts(drawn,HOUSES[376425860],-HALF);
  box(out,9,11.85,-.03,14,.1,9,'#bdb9b0',CELL.concrete);
  box(out,2.65,11.7,0,2.3,2.25,4.6,DARK,CELL.clad);box(out,2.65,11.7,2.25,2.5,.12,4.8,'#3b3e40',CELL.concrete);
  for(const [u,v,w,d] of [[14.35,19.5,4.1,.22],[14.35,23.2,4.1,.22],[12.4,21.35,.22,3.5],[16.3,21.35,.22,3.5]])box(out,u,v,0,w,.95,d,'#35292a',CELL.boards);
  for(const v of [20.2,22.5]){box(extra,14.35,v,.42,2.6,.07,.5,'#8a7a66');for(const u of [13.3,15.4])box(extra,u,v,0,.1,.42,.4,'#4a4a48');}
  box(extra,14.35,21.35,.7,1.5,.06,.8,'#6b6f72');box(extra,14.35,21.35,0,.12,.7,.12,'#4a4a48');
 }

 g.TackLandmarks[376425860]=drawn=>{sixteen(drawn);court(drawn);hedge(drawn);};
 g.TackLandmarks[376425861]=behind;
})(globalThis);
