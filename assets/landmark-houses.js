/* Houses along the quays that are built one by one: the thatched
 * half-timbered house in Dyreborg and the two slatted timber houses in
 * Faaborg. Footprints © OpenStreetMap contributors, ODbL 1.0. Heights,
 * openings and colours are read by eye from photographs and approximate.
 * u runs along the main front, v into the house, h up from the floor. */
(function(g){
 'use strict';
 const hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
 const lerp=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
 // Drawing in the house's own axes. `U` and `V` are unit vectors east, north.
 function plot(x,y,U,V,floor){
  const P=(u,v,h)=>[x+u*U[0]+v*V[0],floor+h,-(y+u*U[1]+v*V[1])],angle=Math.atan2(U[1],U[0]);
  // Four corners, low left first. The face is turned so that it looks away
  // from `inside`, and its texture stays upright.
  const quad=(o,p,color,cell=0,inside=null,shade=1)=>{
   let q=p.map(c=>P(...c));
   if(inside){
    const [a,b,,d]=q.length>3?q:[...q,q[2]],i=P(...inside),e=[0,1,2].map(k=>b[k]-a[k]),f=[0,1,2].map(k=>d[k]-a[k]);
    const n=[e[1]*f[2]-e[2]*f[1],e[2]*f[0]-e[0]*f[2],e[0]*f[1]-e[1]*f[0]],m=q.reduce((s,c)=>s.map((v,k)=>v+c[k]/q.length),[0,0,0]);
    if(n[0]*(m[0]-i[0])+n[1]*(m[1]-i[1])+n[2]*(m[2]-i[2])<0)q=q.length===4?[q[1],q[0],q[3],q[2]]:q.length===3?[q[1],q[0],q[2]]:q.reverse();
   }
   o.face(q,color,cell,null,shade);
  };
  const box=(o,u,v,h,w,t,d,color,cell=0,turn=0)=>o.box(...P(u,v,h),w,t,d,angle+turn,color,cell);
  const rod=(o,a,b,size,color,end)=>o.spar(P(...a),P(...b),size,color,end);
  return {P,quad,box,rod,angle};
 }
 // A slope between two edges, each given as points from the eaves to the
 // ridge, cut into pieces so the straw keeps its scale.
 function slope(draw,o,left,right,inside,color,cell,rows,step){
  const along=(edge,t)=>{
   const h=edge[0][2]+(edge.at(-1)[2]-edge[0][2])*t;
   for(let i=1;i<edge.length;i++){const a=edge[i-1],b=edge[i];if(h<=b[2]+1e-6||i===edge.length-1)return b[2]-a[2]<1e-6?b:lerp(a,b,(h-a[2])/(b[2]-a[2]));}
   return edge[0];
  };
  for(let r=0;r<rows;r++){
   const a=along(left,r/rows),b=along(right,r/rows),c=along(right,(r+1)/rows),d=along(left,(r+1)/rows);
   const n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/step));
   for(let i=0;i<n;i++)draw.quad(o,[lerp(a,b,i/n),lerp(a,b,(i+1)/n),lerp(d,c,(i+1)/n),lerp(d,c,i/n)],color,cell,inside,.93+.12*hash(r*7+i*3+n));
  }
 }
 function boulder(draw,o,u,v,h,size,seed){
  const n=6,ring=(r,k,z)=>Array.from({length:n},(_,i)=>{const a=(i+k)*2*Math.PI/n,q=r*(.8+.34*hash(seed+i*3.1+k*7));return [u+q*Math.cos(a),v+q*.8*Math.sin(a),h+z*(.9+.2*hash(seed+i+k))];});
  const color=['#8f8a82','#9d968b','#7f7d7a','#a3917f','#8a8d8c','#a08478'][Math.floor(hash(seed)*6)],low=ring(size*.5,0,0),mid=ring(size*.56,.2,size*.34),top=ring(size*.32,.4,size*.66),inside=[u,v,h+size*.3];
  for(let i=0;i<n;i++){const j=(i+1)%n;draw.quad(o,[low[i],low[j],mid[j],mid[i]],color,16,inside,.86);draw.quad(o,[mid[i],mid[j],top[j],top[i]],color,16,inside);}
  draw.quad(o,top,color,16,inside,1.08);
 }

 // Dyreborgvej 73: two thatched wings in an L, black timbers on white
 // panels, blue windows and a blue door, behind a dry stone wall.
 function thatched({out,extra,heightAt,cx,cy,CELL}){
  const U=[.8155,.5787],V=[-.5787,.8155],x=cx+11.4,y=cy+49.76;           // the southern corner of the L
  const at=(u,v)=>heightAt(x+u*U[0]+v*V[0],y+u*U[1]+v*V[1]);
  const floor=Math.max(at(0,0),at(6,0),at(12.3,0),.6)+.3,draw=plot(x,y,U,V,floor),{quad,box,rod}=draw,ground=(u,v)=>at(u,v)-floor;
  const L=12.3,D=7.35,W=7.5,E=12.5,WHITE='#f3f1ea',BLACK='#1f1d1c',BLUE='#56719c',NIGHT='#475566',STRAW='#8c8173',GLASS='#42525a';
  const EAVE=2.2,TOP=2.5,RIDGE=5.95,rise=(RIDGE-TOP)/(D/2),over=.52,low=TOP-over*rise,half=3.85,cut=(half-TOP)/rise;
  const core=[4,4,1];
  // Walls. The gables rise to the half hips.
  const wall=(a,b,inside)=>{quad(out,[[...a,-1.2],[...b,-1.2],[...b,0],[...a,0]],'#55514b',CELL.rubble,inside);quad(out,[[...a,0],[...b,0],[...b,EAVE+.25],[...a,EAVE+.25]],WHITE,CELL.plain,inside);};
  wall([0,0],[L,0],core);wall([L,0],[L,D],core);wall([L,D],[W,D],[9,4,1]);wall([W,D],[W,E],[4,10,1]);wall([W,E],[0,E],core);wall([0,E],[0,0],core);
  const gable=(p,n,inside)=>quad(out,[p(0,EAVE),p(n,EAVE),p(n-cut,half-.12),p(cut,half-.12)],WHITE,CELL.plain,inside);
  const east=(t,h,d=0)=>[L+d,t,h],north=(t,h,d=0)=>[W-t,E+d,h];
  gable(east,D,core);gable(north,W,core);
  // Timbers lie a finger's breadth proud of the panels.
  const side={front:(t,h,d=0)=>[t,-d,h],east,court:(t,h,d=0)=>[W+t,D+d,h],inner:(t,h,d=0)=>[W+d,D+t,h],north,west:(t,h,d=0)=>[-d,t,h]};
  const post=(s,t,a,b,w=.17)=>quad(out,[side[s](t-w/2,a,.02),side[s](t+w/2,a,.02),side[s](t+w/2,b,.02),side[s](t-w/2,b,.02)],BLACK,0,core);
  const rail=(s,a,b,h,w=.17)=>quad(out,[side[s](a,h-w/2,.024),side[s](b,h-w/2,.024),side[s](b,h+w/2,.024),side[s](a,h+w/2,.024)],BLACK,0,core);
  const brace=(s,a,ha,b,hb,w=.16)=>{const d=Math.hypot(b-a,hb-ha),n=-(hb-ha)/d*w/2,m=(b-a)/d*w/2;quad(out,[side[s](a-n,ha-m,.028),side[s](b-n,hb-m,.028),side[s](b+n,hb+m,.028),side[s](a+n,ha+m,.028)],BLACK,0,core);};
  // A casement: painted frame, two wings and glazing bars.
  const window=(s,a,b,h0,h1,color,panes=[2,3],wings=2)=>{
   const p=(t,h,d)=>side[s](t,h,d),sheet=(o,t0,t1,k0,k1,d,c)=>quad(o,[p(t0,k0,d),p(t1,k0,d),p(t1,k1,d),p(t0,k1,d)],c,0,core);
   sheet(out,a,b,h0,h1,.045,color);
   const span=(b-a)/wings;
   for(let w=0;w<wings;w++){
    const l=a+w*span+.09,r=a+(w+1)*span-.09;sheet(out,l,r,h0+.1,h1-.1,.055,GLASS);sheet(extra,l,r,h1-.1-(h1-h0)*.3,h1-.1,.057,'#7d929a');
    for(let i=1;i<panes[0];i++)sheet(extra,l+(r-l)*i/panes[0]-.014,l+(r-l)*i/panes[0]+.014,h0+.1,h1-.1,.064,color);
    for(let i=1;i<panes[1];i++){const h=h0+.1+(h1-h0-.2)*i/panes[1];sheet(extra,l,r,h-.014,h+.014,.064,color);}
   }
   sheet(extra,a-.05,b+.05,h0-.07,h0,.075,color);
  };
  const SILL=.95;
  rail('front',0,L,.08,.2);rail('front',0,L,SILL);rail('front',0,L,EAVE-.04,.14);
  for(const t of [.09,1.56,3.12,4.85,6.5,8.62,10.43,L-.09])post('front',t,0,EAVE);
  for(const t of [.73,2.3,3.95,5.7,9.5,11.4])post('front',t,0,SILL,.14);
  brace('front',3.2,1.66,3.75,SILL);brace('front',L-1.05,.12,L-.12,1.55);
  for(const [a,b] of [[.27,1.45],[1.68,2.88],[3.75,4.75],[4.96,5.97],[9.3,10.32],[10.56,11.58]])window('front',a,b,SILL+.09,2.12,BLUE,[1,3]);
  // Door: diagonal boards that meet in the middle and a diamond of glass.
  const leaf=(a,b,h0,h1,d,c,o=out)=>quad(o,[side.front(a,h0,d),side.front(b,h0,d),side.front(b,h1,d),side.front(a,h1,d)],c,0,core);
  leaf(6.6,8.08,.02,2.14,.05,BLUE);leaf(6.98,7.98,.08,2.05,.062,'#5f7ba6');
  for(let k=0;k<9;k++)for(const m of [-1,1]){const h=.2+k*.2;quad(extra,[side.front(7.48,h,.07),side.front(7.48+m*.46,h+.3,.07),side.front(7.48+m*.46,h+.325,.07),side.front(7.48,h+.025,.07)],'#3d567f',0,core);}
  quad(out,[side.front(7.48,1.42,.075),side.front(7.7,1.66,.075),side.front(7.48,1.9,.075),side.front(7.26,1.66,.075)],'#c9d3d6',0,core);
  leaf(6.68,6.92,.2,2,.064,'#506b95',extra);leaf(8.25,8.52,1.55,1.75,.06,'#1c2a52',extra);
  for(let k=0;k<2;k++)box(out,7.34,-.32-.34*(1-k),-.34+k*.17,1.5,.17,.7-.34*k,'#9b9489',CELL.concrete);
  for(const u of [6.42,8.3]){box(extra,u,-.45,0,.36,.42,.36,'#a08c6c');for(let k=0;k<7;k++)box(extra,u-.2+hash(k+u)*.4,-.6+hash(k*3+u)*.3,.4+hash(k)*.14,.13,.13,.13,['#7a5aa8','#e8e4f0','#6f8c4a'][k%3]);}
  for(const u of [1.56,6.5])box(extra,u,-.12,1.68,.13,.26,.13,'#2b2a28');
  // East gable towards Dyreborgskovvej.
  rail('east',0,D,.08,.2);rail('east',0,D,SILL);rail('east',0,D,EAVE);rail('east',cut,D-cut,half-.2,.2);
  for(const t of [.1,D-.1])post('east',t,0,EAVE,.2);
  for(const t of [2.62,4.4,5.95])post('east',t,0,half-.25);
  for(const t of [3.5,5.2])post('east',t,0,SILL,.14);
  brace('east',.95,.1,2.55,1.75);brace('east',D-.25,.15,6,1.8);brace('east',.12,EAVE+.05,cut+.05,half-.16,.2);brace('east',D-.12,EAVE+.05,D-cut-.05,half-.16,.2);
  window('east',2.74,4.3,2.86,3.58,BLUE,[5,2],1);window('east',4.52,5.85,2.86,3.58,BLUE,[5,2],1);
  // Court side: darker blue windows and black doors.
  rail('court',0,L-W,.08,.2);rail('court',0,L-W,SILL);rail('inner',0,E-D,.08,.2);rail('inner',1.1,E-D,SILL);
  for(const t of [.1,1.35,2.8,L-W-.1])post('court',t,0,EAVE);
  for(const t of [.8,2.05,3.75])post('court',t,0,SILL,.14);
  window('court',.35,1.15,SILL+.1,2.1,NIGHT,[2,3],1);window('court',1.55,2.6,SILL+.1,2.1,NIGHT);window('court',3,4.3,SILL+.1,2.1,NIGHT);
  for(const t of [.08,1.15,2,2.8,4.2,E-D-.08])post('inner',t,0,EAVE);
  quad(out,[side.inner(.2,.03,.05),side.inner(1.08,.03,.05),side.inner(1.08,2.05,.05),side.inner(.2,2.05,.05)],'#24262a',0,core);
  quad(out,[side.inner(4.3,.03,.05),side.inner(5.05,.03,.05),side.inner(5.05,2.05,.05),side.inner(4.3,2.05,.05)],'#24262a',0,core);
  window('inner',2.9,4.1,SILL+.1,2.1,NIGHT);
  for(const s of ['west','north']){const n=s==='west'?E:W;rail(s,0,n,.08,.2);rail(s,0,n,SILL);if(s==='north'){rail(s,0,n,EAVE);rail(s,cut,n-cut,half-.2,.2);}for(let k=0;k<=5;k++)post(s,.1+(n-.2)*k/5,0,s==='north'&&k>1&&k<4?half-.25:EAVE);brace(s,1.6,.1,.4,1.8);}
  window('west',1.1,2.1,SILL+.1,2.1,BLUE);window('west',5.4,6.5,SILL+.1,2.1,BLUE);window('west',8.1,9.2,SILL+.1,2.1,BLUE);window('north',2.9,4.2,2.8,3.5,BLUE,[5,2],1);

  // Thatch. The front runs down over the eaves; both ends have half hips.
  const J=[W/2,D/2,RIDGE],K=[L-1.75,D/2,RIDGE],Q=[W/2,E-1.75,RIDGE],o=over,straw=(l,r,inside,step=1.7)=>slope(draw,out,l,r,inside,STRAW,CELL.thatch,4,step);
  const inside=[4,4,0],hipE=[L+o,cut,half],hipB=[L+o,D-cut,half],hipN=[W-cut,E+o,half],hipW=[cut,E+o,half],inner=[W+o,D+o,low];
  straw([[-o,-o,low],J],[[L+o,-o,low],hipE,K],inside);
  straw([[-o,E+o,low],hipW,Q],[[-o,-o,low],J],inside);
  straw([[L+o,D+o,low],hipB,K],[inner,J],[9,3.5,0]);
  straw([inner,J],[[W+o,E+o,low],hipN,Q],[4,10,0]);
  slope(draw,out,[hipE,K],[hipB,K],inside,STRAW,CELL.thatch,3,1.6);slope(draw,out,[hipN,Q],[hipW,Q],inside,STRAW,CELL.thatch,3,1.6);
  // The cut edge of the straw and its underside.
  const edge=(a,b,ia,ib)=>{const d=p=>[p[0],p[1],p[2]-.3];quad(out,[d(a),d(b),b,a],'#74695b',CELL.thatch,inside);quad(out,[d(a),d(b),ib,ia],'#4c443a',0,[5,5,9]);};
  edge([-o,-o,low],[L+o,-o,low],[0,0,EAVE+.02],[L,0,EAVE+.02]);edge([-o,E+o,low],[-o,-o,low],[0,E,EAVE+.02],[0,0,EAVE+.02]);
  edge([L+o,D+o,low],inner,[L,D,EAVE+.02],[W,D,EAVE+.02]);edge(inner,[W+o,E+o,low],[W,D,EAVE+.02],[W,E,EAVE+.02]);
  for(const [a,b,ia,ib] of [[[L+o,-o,low],hipE,[L,0,EAVE],[L,cut,half-.15]],[hipE,hipB,[L,cut,half-.15],[L,D-cut,half-.15]],[hipB,[L+o,D+o,low],[L,D-cut,half-.15],[L,D,EAVE]],[[W+o,E+o,low],hipN,[W,E,EAVE],[W-cut,E,half-.15]],[hipN,hipW,[W-cut,E,half-.15],[cut,E,half-.15]],[hipW,[-o,E+o,low],[cut,E,half-.15],[0,E,EAVE]]])edge(a,b,ia,ib);
  // Straw along the ridge held down by crossed oak sticks.
  for(const [a,b] of [[J,K],[J,Q]]){
   const len=Math.hypot(b[0]-a[0],b[1]-a[1])+.3,m=lerp(a,b,.5),run=a[0]===b[0]?Math.PI/2:0;
   for(const s of [-1,1]){const n=run?[s*.5,0]:[0,s*.5],e=lerp(a,b,-.02),f=lerp(a,b,1.03);quad(out,[[e[0]+n[0],e[1]+n[1],RIDGE-.32],[f[0]+n[0],f[1]+n[1],RIDGE-.32],[f[0],f[1],RIDGE+.17],[e[0],e[1],RIDGE+.17]],'#756b5e',CELL.thatch,[m[0],m[1],0]);}
   for(let k=.15;k<len;k+=.56){const p=lerp(a,b,k/len),lean=(hash(k)-.5)*.16;for(const s of [-1,1]){const n=run?[s,0]:[0,s],w=run?[0,1]:[1,0];rod(extra,[p[0]+n[0]*.56+w[0]*lean,p[1]+n[1]*.56+w[1]*lean,RIDGE-.33],[p[0]-n[0]*.14,p[1]-n[1]*.14,RIDGE+.42],.075,hash(k*3+s)<.5?'#a39d92':'#8b857b',.8);}}
  }
  // White chimney with a collar at the foot and at the top.
  const cu=7.85;box(out,cu,D/2,RIDGE-.6,.72,1.75,.62,'#eeece5',CELL.plain);box(out,cu,D/2,RIDGE-.1,.86,.42,.76,'#e6e3da',CELL.plain);box(out,cu,D/2,RIDGE+1.1,.82,.12,.72,'#eeece5');box(extra,cu,D/2,RIDGE+1.22,.34,.12,.34,'#2a2928');
  // Eyebrow dormers: the straw is drawn over a half-round white window.
  for(const u of [4.55,9.25]){
   const base=3.42,v0=.82,n=10,arch=(r,k,q=1)=>{const a=Math.PI*k/n;return [u+r*Math.cos(a),base+r*q*Math.sin(a)];};
   for(let k=0;k<n;k++){
    const [a,ha]=arch(.98,k),[b,hb]=arch(.98,k+1),back=(p,h)=>[u+(p-u)*1.42,Math.max(v0+.02,(h-TOP)/rise+.14),h+.03];
    quad(out,[[a,v0,ha],[b,v0,hb],back(b,hb),back(a,ha)],'#857a6b',CELL.thatch,[u,1.6,base-.4],.9+.2*Math.sin(Math.PI*(k+.5)/n));
    const [c,hc]=arch(.6,k),[d,hd]=arch(.6,k+1);
    quad(out,[[a,v0,ha],[c,v0+.16,hc],[d,v0+.16,hd],[b,v0,hb]],'#4f463b',CELL.thatch,[u,3,base]);
    quad(out,[[u,v0+.12,base],[c,v0+.12,hc],[d,v0+.12,hd]],'#f1efe8',0,[u,3,base]);
    const [e,he]=arch(.5,k),[f,hf]=arch(.5,k+1);quad(out,[[u,v0+.1,base+.05],[e,v0+.1,he+.05],[f,v0+.1,hf+.05]],GLASS,0,[u,3,base]);
   }
   const bar=(a,h0,b,h1,w)=>rod(extra,[a,v0+.08,h0],[b,v0+.08,h1],w,'#f1efe8');bar(u,base,u,base+.58,.08);for(const m of [-1,1])bar(u+m*.26,base+.02,u+m*.26,base+.45,.03);bar(u-.48,base+.25,u+.48,base+.25,.03);
   box(out,u,v0-.02,base-.16,1.32,.16,.3,'#26282a');box(extra,u,v0-.12,base-.24,1.42,.09,.16,'#26282a');
  }

  // Dry stone wall round the front garden, with a white picket gate.
  const line=[[-11,-2.6],[-6,-3.5],[0,-3.75],[6.55,-3.7],null,[8.15,-3.7],[11.4,-3.5],[12.9,-2.5],[13.2,-1.2]];
  for(let i=1;i<line.length;i++){
   const a=line[i-1],b=line[i];if(!a||!b)continue;
   const d=Math.hypot(b[0]-a[0],b[1]-a[1]),p=[-(b[1]-a[1])/d*.33,(b[0]-a[0])/d*.33],g0=ground(...a)-.25,g1=ground(...b)-.25,h0=g0+1.1,h1=g1+1.1,mid=[(a[0]+b[0])/2,(a[1]+b[1])/2,(h0+g0)/2];
   for(const s of [-1,1])quad(out,[[a[0]+s*p[0],a[1]+s*p[1],g0],[b[0]+s*p[0],b[1]+s*p[1],g1],[b[0]+s*p[0]*.8,b[1]+s*p[1]*.8,h1],[a[0]+s*p[0]*.8,a[1]+s*p[1]*.8,h0]],'#8d877e',CELL.rubble,mid);
   quad(out,[[a[0]-p[0]*.8,a[1]-p[1]*.8,h0],[b[0]-p[0]*.8,b[1]-p[1]*.8,h1],[b[0]+p[0]*.8,b[1]+p[1]*.8,h1],[a[0]+p[0]*.8,a[1]+p[1]*.8,h0]],'#8a8062',CELL.rubble,mid);
   for(let row=0;row<3;row++)for(let k=(row%2)*.28;k<d;k+=[.78,.58,.5][row]){
    const t=k/d,s=k*3.7+row*11+i*31,q=lerp(a,b,t),size=[.86,.64,.52][row]*(.85+.35*hash(s));
    boulder(draw,extra,q[0]-p[0]*(.62-.12*row)+hash(s)*.08,q[1]-p[1]*(.62-.12*row),g0+(g1-g0)*t+.12+[0,.44,.78][row],size,s);
    if(row===2&&hash(s+2)<.6)box(extra,q[0],q[1],h0+(h1-h0)*t+.02,.3,.1,.26,['#b4754c','#a4924f','#8f9a58'][Math.floor(hash(s+3)*3)],CELL.leaves,hash(s)*3);
   }
  }
  for(const u of [6.62,8.08])box(out,u,-3.72,ground(u,-3.7)-.3,.22,1.42,.5,'#8b857c',CELL.concrete);
  {const z=ground(7.35,-3.7)+.06;for(let k=0;k<11;k++){box(extra,6.8+k*.11,-3.86,z+.06,.065,.82+.1*Math.sin(Math.PI*k/10),.025,'#f4f2ec');}for(const h of [.22,.68])box(extra,7.35,-3.83,z+h,1.2,.07,.03,'#f4f2ec');rod(extra,[6.85,-3.83,z+.24],[7.85,-3.83,z+.72],.05,'#f4f2ec');}
  quad(out,[[6.75,-3.6,ground(7,-3.4)+.05],[7.95,-3.6,ground(7.8,-3.4)+.05],[8,-.6,-.33],[6.7,-.6,-.33]],'#a59d8f',CELL.stone,[7.3,-2,-9]);
  // Hollyhocks and low flowers along the wall and the house.
  const FLOWER=['#d98aa6','#e9b9c6','#b8263b','#f0ead8','#7d1f33','#e2ce8e','#d56f93'];
  for(let k=0;k<58;k++){
   const u=k<34?-.4+k*.37:-9.5+(k-34)*.42,v=k<34?(k%3?-.55-hash(k)*.5:-2.9-hash(k)*.4):-3+2.4*hash(k*5),tall=1.2+hash(k+.3)*1.05,z=ground(u,v)-.05;
   if(u>6.4&&u<8.4||u<-9.8)continue;
   rod(extra,[u,v,z],[u+(hash(k)-.5)*.14,v,z+tall],.035,'#6d8a4a',.6);
   for(let i=0;i<3;i++)box(extra,u+(hash(k*7+i)-.5)*.3,v+(hash(k*9+i)-.5)*.25,z+.08+i*.2,.34-.06*i,.16,.3-.05*i,['#6f8f4c','#7f9c55','#5f7f42'][i],CELL.leaves,hash(k+i)*3);
   for(let i=0;i<5;i++)box(extra,u+(hash(k*11+i)-.5)*.14,v+(hash(k*13+i)-.5)*.14,z+tall*(.5+.1*i),.13-.012*i,.1,.13-.012*i,FLOWER[k%7],0,hash(i+k)*3);
  }
  for(let k=0;k<26;k++)box(extra,-1.4-hash(k)*7,-2.6+hash(k+.5)*7,ground(-3,0)-.02,.5+.4*hash(k+.2),.3+.3*hash(k+.7),.5,k%4?'#6f8a48':'#c0607f',CELL.leaves,hash(k)*3);
  // Garden table, benches and a parasol with its cover on.
  {const z=ground(10.3,-2)+.02,wood='#a39b8c';box(extra,10.4,-2,z+.68,1.9,.06,.85,wood);for(const a of [-.8,.8])for(const b of [-.32,.32])box(extra,10.4+a,-2+b,z,.08,.68,.08,wood);
   for(const s of [-1,1]){box(extra,10.4,-2+s*.78,z+.42,1.7,.05,.42,wood);for(const a of [-.75,.75])box(extra,10.4+a,-2+s*.78,z,.07,.42,.38,wood);}box(extra,10.4,-2.98,z+.62,1.7,.34,.05,wood);
   rod(out,[8.75,-2.6,z],[8.75,-2.6,z+2.45],.3,'#e9e6de',.8);}
  // Flagpole beside the house; the black fence along the lane and the court.
  rod(out,[-4.4,3.6,ground(-4.4,3.6)],[-4.4,3.6,ground(-4.4,3.6)+9.4],.12,'#f0eee8',.55);box(extra,-4.4,3.6,ground(-4.4,3.6)+9.4,.16,.12,.16,'#a03a32');
  const fence=[[L+.15,D+.2],[L+.35,D+2.2],[L-.9,D+5],[L-3,D+7.4]];
  for(let i=1;i<fence.length;i++){const a=fence[i-1],b=fence[i],z0=ground(...a),z1=ground(...b),high=i===1?.95:1.65;for(let h=.08;h<high;h+=.105)rod(h<.2||h>high-.12?out:extra,[...a,z0+h],[...b,z1+h],.075,'#232324');quad(out,[[...a,z0],[...b,z1],[...b,z1+high],[...a,z0+high]],'#1d1d1e',0,[9,9,0]);quad(out,[[...a,z0],[...b,z1],[...b,z1+high],[...a,z0+high]],'#1d1d1e',0,[20,20,0]);rod(out,[...a,z0],[...a,z0+high+.1],.13,'#1d1d1e');}
  quad(out,[[W+.1,D+.1,-.24],[L,D+.1,-.24],[L-1,D+4.6,-.24],[W+.1,D+5,-.24]],'#8d8778',CELL.rubble,[9,9,-9]);
  {const z=-.24,u=W+.55,v=D+3.4;for(const h of [.42])box(extra,u,v,z+h,.45,.05,1.5,'#efede6');box(extra,u-.24,v,z+.45,.05,.5,1.5,'#efede6');for(const d of [-.7,.7])box(extra,u,v+d,z,.42,.62,.06,'#efede6');}
 }

 // Kanalvej, Faaborg: three floors behind overlapping dark boards. One long
 // side carries balconies, steel stairs and a trellis that follows the roof.
 function slatted(mirror){return ({out,extra,heightAt,cx,cy,CELL,part:[px,py,length],angle})=>{
  const T=[-Math.cos(angle),-Math.sin(angle)],turn=mirror?-1:1,SIDE=[T[1]*turn,-T[0]*turn],full=13.8,B=11.2;
  // u crosses the gable from the glazed corner, v runs from the south gable.
  const x=cx+px-T[0]*length/2-SIDE[0]*full/2,y=cy+py-T[1]*length/2-SIDE[1]*full/2,floor=Math.max(heightAt(x,y),heightAt(cx+px,cy+py),.8)+.3;
  const draw=plot(x,y,SIDE,T,floor),{quad,box,rod}=draw,core=[5.5,length/2,3];
  const WOOD='#75604f',DARK='#57463a',STEEL='#7b8588',FRAME='#8f979a',SEAM='#9aa1a3',LOW=6.8,HIGH=8.35,TIP=10.75,peak=6.75,LAYER=.92;
  const roofH=u=>u<peak?LOW+(TIP-LOW)*u/peak:TIP-(TIP-HIGH)*(u-peak)/(B-peak);
  // Boards in courses, so that every texture cell covers the same height.
  const clad=(p,a,b,h0,h1)=>{const rows=Math.max(1,Math.round((h1-h0)/LAYER)),n=Math.max(1,Math.round(Math.abs(b-a)/2.6));for(let r=0;r<rows;r++)for(let i=0;i<n;i++){const l=a+(b-a)*i/n,q=a+(b-a)*(i+1)/n,k0=h0+(h1-h0)*r/rows,k1=h0+(h1-h0)*(r+1)/rows;quad(out,[p(l,k0),p(q,k0),p(q,k1),p(l,k1)],WOOD,CELL.clad,core,.9+.2*hash(r*5+i*3+a));}};
  const south=(t,h,d=0)=>[t,-d,h],north=(t,h,d=0)=>[t,length+d,h],west=(t,h,d=0)=>[-d,t,h],east=(t,h,d=0)=>[B+d,t,h];
  const skirt=p=>(a,b)=>quad(out,[p(a,-1.4,-.05),p(b,-1.4,-.05),p(b,.02,-.05),p(a,.02,-.05)],'#a7a59d',CELL.concrete,core);
  skirt(south)(0,B);skirt(north)(0,B);skirt(west)(0,length);skirt(east)(0,length);
  for(const p of [south,north]){
   clad(p,0,B,0,LOW);
   // Above the lower eaves the gable narrows course by course.
   const rows=5;for(let r=0;r<rows;r++){
    const h0=LOW+(TIP-LOW)*r/rows,h1=LOW+(TIP-LOW)*(r+1)/rows,l=h=>peak*(h-LOW)/(TIP-LOW),q=h=>h<=HIGH?B:peak+(B-peak)*(TIP-h)/(TIP-HIGH);
    if(h0<HIGH&&h1>HIGH){quad(out,[p(l(h0),h0),p(B,h0),p(B,HIGH),p(l(HIGH),HIGH)],WOOD,CELL.clad,core);quad(out,[p(l(HIGH),HIGH),p(B,HIGH),p(q(h1),h1),p(l(h1),h1)],WOOD,CELL.clad,core);}
    else quad(out,[p(l(h0),h0),p(q(h0),h0),p(Math.max(q(h1),l(h1)),h1),p(l(h1),h1)],WOOD,CELL.clad,core);
   }
  }
  clad(west,0,length,0,LOW);clad(east,0,length,0,HIGH);
  const window=(p,a,b,h0,h1,splits,curtain=.5)=>{
   const sheet=(o,t0,t1,k0,k1,d,c,s=1)=>quad(o,[p(t0,k0,d),p(t1,k0,d),p(t1,k1,d),p(t0,k1,d)],c,0,core,s);
   sheet(out,a-.07,b+.07,h0-.07,h1+.07,.06,FRAME);sheet(extra,a-.12,b+.12,h0-.13,h0-.05,.13,'#c9cdcd');
   const marks=[0,...splits,1];for(let i=1;i<marks.length;i++){const l=a+(b-a)*marks[i-1]+.05,q=a+(b-a)*marks[i]-.05;sheet(out,l,q,h0+.04,h1-.04,.075,hash(a*3+i+h0)<curtain?'#c3cac8':'#5d707a');sheet(extra,l,q,h1-.04-(h1-h0)*.24,h1-.04,.08,'#93a4ab');for(let k=1;k<6;k++)if(hash(a+i+k)<.5)sheet(extra,l+(q-l)*k/6-.012,l+(q-l)*k/6+.012,h0+.04,h1-.04,.083,'#a4afb0');}
  };
  for(const p of [south,north]){
   window(p,4.45,9.4,7.1,8.2,[.46,.82],.8);window(p,6.95,9.6,4,5.2,[.66],.3);window(p,4.4,9.7,.72,2,[.45,.82],.75);
   // Floor to ceiling glass at the corner, in a steel frame.
   for(const [h0,h1,c] of [[.12,2.25,'#c2cccb'],[2.33,2.78,'#8d989d'],[2.86,3.72,'#727f88'],[3.8,5.55,'#c2cccb']]){quad(out,[p(.14,h0,.05),p(2.32,h0,.05),p(2.32,h1,.05),p(.14,h1,.05)],c,0,core);}
   quad(out,[p(0,.05,.035),p(2.46,.05,.035),p(2.46,5.65,.035),p(0,5.65,.035)],FRAME,0,core);
   for(const [u,h] of [[4.3,3.55],[9.9,5.35],[10.35,2.05]])box(extra,...p(u,h,.05),.2,.2,.08,'#6e7a7e');
  }
  for(const [a,b] of [[0,3],[length-3,length]]){quad(out,[west(a,.05,.035),west(b,.05,.035),west(b,5.65,.035),west(a,5.65,.035)],FRAME,0,core);for(const [h0,h1,c] of [[.12,2.25,'#7f9198'],[2.4,3.7,'#727f88'],[3.8,5.55,'#8fa0a6']])for(const k of [0,1])quad(out,[west(a+.1+k*1.45,h0,.05),west(a+1.45+k*1.45,h0,.05),west(a+1.45+k*1.45,h1,.05),west(a+.1+k*1.45,h1,.05)],c,0,core);}
  for(let v=5;v<length-5;v+=5.2){window(west,v,v+2.6,.72,2.1,[.5],.4);window(west,v+.3,v+2.3,3.3,5,[.5],.4);if(v<length-8)window(east,v+1,v+2.8,3.3,5.1,[.5],.4);}
  // Black boxed balconies on the glazed side.
  for(const v of [2.8,length*.36,length*.64,length-4.6]){
   box(out,-1.1,v,2.6,2.2,.14,3.4,'#2b2f31');for(let h=.18;h<1.35;h+=.17)for(const [a,b] of [[[-2.2,v-1.7],[-2.2,v+1.7]],[[-2.2,v-1.7],[0,v-1.7]],[[-2.2,v+1.7],[0,v+1.7]]])rod(extra,[...a,2.6+h],[...b,2.6+h],.11,'#1f2224');
   for(const s of [-1,1]){quad(out,[[-2.17,v-1.65,2.72],[-2.17,v+1.65,2.72],[-2.17,v+1.65,3.9],[-2.17,v-1.65,3.9]],'#26292b',0,[-2.17-s,v,3]);rod(out,[-2.12,v+s*1.6,-.6],[-2.12,v+s*1.6,3.95],.1,'#3b4245');}
  }
  // Seamed steel roof with a light edge.
  const o=.12,edge=(u,v)=>[u,v,roofH(Math.min(B,Math.max(0,u)))+.1];
  const n=Math.max(1,Math.round(length/3.2));
  for(let i=0;i<n;i++){const a=-o+(length+2*o)*i/n,b=-o+(length+2*o)*(i+1)/n;
   quad(out,[[-o,a,LOW+.05],[-o,b,LOW+.05],[peak,b,TIP+.1],[peak,a,TIP+.1]],'#6f7577',CELL.seam,[5,(a+b)/2,0]);quad(out,[[B+o,a,HIGH+.05],[B+o,b,HIGH+.05],[peak,b,TIP+.1],[peak,a,TIP+.1]],'#6f7577',CELL.seam,[5,(a+b)/2,0]);}
  for(const v of [-o,length+o]){rod(out,[-o,v,LOW],[peak,v,TIP+.05],.17,SEAM);rod(out,[peak,v,TIP+.05],[B+o,v,HIGH],.17,SEAM);}
  rod(out,[-o,-o,LOW],[-o,length+o,LOW],.16,SEAM);rod(out,[B+o,-o,HIGH],[B+o,length+o,HIGH],.16,SEAM);
  for(let v=6;v<length-5;v+=7.5)quad(extra,[[peak+.9,v,edge(peak+.9,0)[2]+.07],[peak+.9,v+2.2,edge(peak+.9,0)[2]+.07],[peak+3,v+2.2,edge(peak+3,0)[2]+.07],[peak+3,v,edge(peak+3,0)[2]+.07]],'#3d4b55',0,[5,v,0]);
  // Access side: posts, trellis, balconies with board fronts, steel stairs.
  const F=full,DECK=2.65,top=6.95,posts=Math.max(4,Math.round(length/4.2));
  for(let i=0;i<=posts;i++){const v=.12+(length-.24)*i/posts;rod(out,[F,v,-.5],[F,v,top],.15,STEEL);rod(out,[B,v,HIGH-.05],[F,v,top],.12,STEEL);rod(extra,[B,v,DECK-.1],[F,v,DECK-.1],.16,STEEL);}
  for(let k=0;k<=8;k++){const t=k/8;rod(k%4?extra:out,[B+(F-B)*t,0,HIGH-.02+(top-HIGH)*t+.08],[B+(F-B)*t,length,HIGH-.02+(top-HIGH)*t+.08],.075,'#6a5a4e');}
  for(let k=0;k<6;k++)rod(k?extra:out,[F+.05,0,top-.06-k*.27],[F+.05,length,top-.06-k*.27],.07,'#6a5a4e');
  for(const v of [0,length])for(let k=1;k<6;k++)rod(extra,[B,v,HIGH-.1-k*.27],[F,v,top-k*.27],.06,'#6a5a4e');
  const flats=Math.max(2,Math.round(length/12));
  for(let i=0;i<flats;i++){
   const v0=length*i/flats+(i?1.1:0),w=5.2,v1=v0+w,mid=[B+1,v0+w/2,DECK-3];
   box(out,(B+F)/2,(v0+v1)/2,DECK-.12,F-B,.14,w,'#8a8378',CELL.deck);
   for(let k=0;k<7;k++){const h=DECK+.1+k*.17;for(const [a,b] of [[[F,v0],[F,v1]],[[B,v0],[F,v0]]])rod(extra,[...a,h],[...b,h],.13,k===6?'#a08f7c':WOOD);}
   for(const s of [-1,1]){quad(out,[[F-.03,v0,DECK],[F-.03,v1,DECK],[F-.03,v1,DECK+1.15],[F-.03,v0,DECK+1.15]],DARK,0,[F+s,v0+1,DECK]);quad(out,[[B,v0+.02,DECK],[F,v0+.02,DECK],[F,v0+.02,DECK+1.15],[B,v0+.02,DECK+1.15]],DARK,0,[B+1,v0+s,DECK]);}
   quad(out,[east(v0+.5,DECK+.05,.05),east(v0+3.3,DECK+.05,.05),east(v0+3.3,DECK+2.15,.05),east(v0+.5,DECK+2.15,.05)],'#8b9a9f',0,core);
   quad(out,[east(v0+.6,.08,.05),east(v0+3.6,.08,.05),east(v0+3.6,2.15,.05),east(v0+.6,2.15,.05)],'#6b7b82',0,core);
   // Stairs run from the balcony down along the house.
   const run=4.6,s0=[F-.65,v1,DECK],s1=[F-.65,v1+run,-.15];
   for(const d of [-.5,.5]){rod(out,[s0[0]+d,s0[1],s0[2]],[s1[0]+d,s1[1],s1[2]],.2,'#6d7679');for(const h of [.55,.98])rod(extra,[s0[0]+d,s0[1],s0[2]+h],[s1[0]+d,s1[1],s1[2]+h],.045,'#8d979a');for(let k=0;k<=4;k++){const q=lerp([s0[0]+d,...s0.slice(1)],[s1[0]+d,...s1.slice(1)],k/4);rod(extra,q,[q[0],q[1],q[2]+1],.045,'#8d979a');}}
   for(let k=1;k<15;k++){const q=lerp(s0,s1,k/15);box(extra,q[0],q[1],q[2]-.02,1,.045,.27,'#b9b7ae');}
  }
  quad(out,[[B,0,-.05],[F+1.6,0,-.05],[F+1.6,length,-.05],[B,length,-.05]],'#948b7c',CELL.deck,[B,5,-9]);
  for(const [a,b] of [[[F+1.6,0],[F+1.6,length]],[[B,0],[F+1.6,0]],[[B,length],[F+1.6,length]]])quad(out,[[...a,-1.2],[...b,-1.2],[...b,-.05],[...a,-.05]],'#5d554a',CELL.deck,[B+1,length/2,-1]);
  if(mirror)return;
  // The lawn south of the first house: clipped hedge, picnic table and the
  // bronze propeller between two granite posts.
  const z=(u,v)=>heightAt(x+u*SIDE[0]+v*T[0],y+u*SIDE[1]+v*T[1])-floor;
  // It stops where the canal begins.
  const dry=(u,v)=>z(u,v)+floor>.9;
  for(let k=0;k<13;k++){const u=-5.2+k*2.02;if(!dry(u-1.1,-2.9)||!dry(u+1.1,-2.9)||!dry(u,-3.5)||!dry(u,-2.3))continue;box(out,u,-2.9,z(u,-2.9)-.1,2.04,1.35+.05*hash(k),1.05,['#6f8a48','#76904d','#6a8444'][k%3],CELL.leaves);}
  const h=z(8,-6);box(extra,7.2,-6,h,.28,1.05,.28,'#9a958b',CELL.concrete);box(extra,8.3,-6.3,h,.28,.8,.28,'#9a958b',CELL.concrete);
  for(let k=0;k<4;k++){const a=k*Math.PI/2+.5;rod(extra,[7.9,-6.5,h+.98],[7.9+.62*Math.cos(a),-6.5+(k%2?.12:-.12),h+.98+.62*Math.sin(a)],.3,'#a58d63',1.15);}box(extra,7.9,-6.5,h+.86,.24,.24,.34,'#9a8259');
  box(extra,10.6,-5.4,h+.7,1.8,.06,.8,'#5c6750');for(const s of [-1,1]){box(extra,10.6,-5.4+s*.75,h+.42,1.8,.05,.28,'#5c6750');for(const a of [-.7,.7])rod(extra,[10.6+a,-5.4+s*.75,h],[10.6+a,-5.4+s*.2,h+.7],.08,'#5c6750');}
  for(const [u,v] of [[-4,-8.6],[0,-9],[4.2,-9.2]])box(extra,u,v,z(u,v),1,.42,.55,'#b9b6ae',CELL.concrete,hash(u)*.6);
 };}
 g.TackHousePlot=plot;
 g.TackLandmarks={1264103384:thatched,376425862:slatted(false),376425863:slatted(true)};
})(globalThis);
