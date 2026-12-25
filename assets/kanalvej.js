/* Kanalvej 17, Faaborg: the low white workshop on the harbour square with
 * blue windows and grey felt roofs. Four parts under one address: a corner
 * building with a cut corner and a louvred gablet, a gabled brick wing, a
 * lean-to beside it and a link behind. Outline measured from an aerial
 * photograph and laid over the footprint © OpenStreetMap contributors, ODbL
 * 1.0. Heights and openings are read by eye from photographs.
 * u runs south-east, v north-east, h up from the pavement. */
(function(g){
 'use strict';
 const S=Math.SQRT1_2,ORIGIN=[64.7,-10.96];
 const WHITE='#f4f3ee',RENDER='#f6f5f1',PLINTH='#23272a',BLUE='#2c66b4',DEEP='#1f4b93',GLASS='#4d5d68',SKY='#8fa3ae',SILL='#25304a',FELT='#8f908d',EDGE='#46606b',ZINC='#8d989c';
 function workshop({out,extra,heightAt,cx,cy,CELL}){
  const x=cx+ORIGIN[0],y=cy+ORIGIN[1],U=[S,-S],V=[S,S],floor=heightAt(x+20*S,y-20*S);
  const {quad,box,rod}=g.TackHousePlot(x,y,U,V,floor);
  // A wall as a grid of texture cells. `top` may change along the wall.
  const wall=(p,length,top,inside,{cell=CELL.painted,color=WHITE,from=0,low=.12,w=2.1,h=1.5}={})=>{
   const n=Math.max(1,Math.round((length-from)/w)),high=typeof top==='function'?top:()=>top;
   for(let i=0;i<n;i++){
    const a=from+(length-from)*i/n,b=from+(length-from)*(i+1)/n,rows=Math.max(1,Math.round((Math.max(high(a),high(b))-low)/h));
    for(let r=0;r<rows;r++){const k=(t,s)=>low+(high(t)-low)*s/rows;quad(out,[p(a,k(a,r)),p(b,k(b,r)),p(b,k(b,r+1)),p(a,k(a,r+1))],color,cell,inside);}
   }
   if(low<.2)quad(out,[p(from,-1.2,-.03),p(length,-1.2,-.03),p(length,low,-.03),p(from,low,-.03)],PLINTH,CELL.concrete,inside);
  };
  // Blue casements. `arch` lifts the middle of the head as brick arches do.
  const window=(p,a,b,h0,h1,inside,{wings=2,rows=3,arch=0,cross=0,color=BLUE}={})=>{
   const sheet=(o,t0,t1,k0,k1,d,c)=>quad(o,[p(t0,k0,d),p(t1,k0,d),p(t1,k1,d),p(t0,k1,d)],c,0,inside),m=(a+b)/2;
   sheet(out,a,b,h0,h1,.012,color);
   if(arch)for(const s of [-1,1]){const e=s<0?a:b,q=(e+m)/2;quad(out,[p(e,h1,.012),p(m,h1,.012),p(m,h1+arch,.012),p(q,h1+arch*.76,.012)],color,0,inside);quad(extra,[p(e,h1,.016),p(q,h1+arch*.76,.016),p(q,h1+arch*.76+.05,.016),p(e,h1+.05,.016)],'#d6d4cc',0,inside);quad(extra,[p(q,h1+arch*.76,.016),p(m,h1+arch,.016),p(m,h1+arch+.05,.016),p(q,h1+arch*.76+.05,.016)],'#d6d4cc',0,inside);}
   const span=(b-a)/wings,parts=cross?[[h0+.07,h0+(h1-h0)*cross-.04],[h0+(h1-h0)*cross+.05,h1-.03+arch*.4]]:[[h0+.07,h1-.06+arch*.4]];
   for(let w=0;w<wings;w++)for(const [k0,k1] of parts){
    const l=a+w*span+.075,r=a+(w+1)*span-.075;sheet(out,l,r,k0,k1,.02,GLASS);sheet(extra,l,r,k1-(k1-k0)*.3,k1,.024,SKY);
    if(!cross)for(let i=1;i<rows;i++){const h=k0+(k1-k0)*i/rows;sheet(extra,l,r,h-.018,h+.018,.03,color);}
   }
   for(let w=1;w<wings;w++)sheet(extra,a+w*span-.012,a+w*span+.012,h0+.04,h1,.03,DEEP);
   quad(out,[p(a-.06,h0-.09,.07),p(b+.06,h0-.09,.07),p(b+.06,h0,.07),p(a-.06,h0,.07)],SILL,0,inside);quad(extra,[p(a-.06,h0,.07),p(b+.06,h0,.07),p(b+.06,h0+.03,0),p(a-.06,h0+.03,0)],'#3b4860',0,[m,m,-9]);
  };
  // Felt lies in strips a metre wide; long slopes are cut so it keeps scale.
  const felt=(a,b,c,d,inside,tone=1,step=2.4)=>{
   const L=(p,q,t)=>p.map((v,i)=>v+(q[i]-v)*t),n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/step)),m=Math.max(1,Math.round(Math.hypot(d[0]-a[0],d[1]-a[1])/step));
   for(let i=0;i<n;i++)for(let j=0;j<m;j++){const at=(s,t)=>L(L(a,b,s/n),L(d,c,s/n),t/m);quad(out,[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)],FELT,CELL.concrete,inside,tone*(.97+.06*((i*7+j*3)%5)/4));}
  };
  const eave=(a,b,size=.17)=>{rod(out,a,b,size,EDGE);rod(extra,[a[0],a[1],a[2]-.13],[b[0],b[1],b[2]-.13],.1,'#e9e8e2');};
  const pipe=(u,v,top)=>{rod(out,[u,v,.06],[u,v,top],.085,ZINC);rod(extra,[u,v,0],[u,v,.3],.11,'#6f787b');};

  // --- The corner building -------------------------------------------------
  const C=[29,8,1.5],E=3.24,PITCH=.366,TOP=E+PITCH*5.85,R=29.3,FACE=10.8,k=E+PITCH*(14.45-FACE),half=(TOP-k)/PITCH;
  const roofC=u=>TOP-PITCH*Math.abs(u-R),smooth={cell:CELL.plain,color:RENDER,w:3.2,h:3};
  const se=(t,h,d=0)=>[34.85+d,12.65-t,h],ne=(t,h,d=0)=>[33.35-t,14.15+d,h],cut=(t,h,d=0)=>[33.35+t*S+d*S,14.15-t*S+d*S,h],nw=(t,h,d=0)=>[23.75-d,14.15-t,h],sw=(t,h,d=0)=>[34.85-t,3.3-d,h],CUT=1.5/S;
  wall(se,9.35,E,C,smooth);wall(ne,9.6,E,C,smooth);wall(cut,CUT,E,C,smooth);wall(nw,6.7,E,C,smooth);
  wall(sw,11.1,t=>Math.min(roofC(34.85-t),TOP),C,{w:1.85});
  // Bands under the windows and under the eaves run round the corner.
  for(const [p,n] of [[se,9.35],[ne,9.6],[cut,CUT],[nw,6.7]])for(const [h0,h1,d] of [[1.05,1.13,.05],[2.92,2.96,.03],[3.04,E,.09]]){
   quad(out,[p(0,h0,d),p(n,h0,d),p(n,h1,d),p(0,h1,d)],'#fbfaf7',0,C);quad(extra,[p(0,h0-.035,d-.02),p(n,h0-.035,d-.02),p(n,h0,d),p(0,h0,d)],'#c3c4c1',0,C);
  }
  for(const [a,b] of [[.55,1.7],[3.1,4.2],[5.55,6.62],[7.65,8.68]])window(se,a,b,1.18,2.8,C);
  for(const [a,b] of [[.8,1.95],[3.12,4.25],[5.4,6.5],[7.6,8.7]])window(ne,a,b,1.18,2.8,C);
  window(cut,CUT/2-.6,CUT/2+.6,1.18,2.86,C,{rows:1});
  for(const a of [1,3.4])window(nw,a,a+1.1,1.18,2.8,C);
  const c=[29.3,8,1];
  felt([35.15,3,E],[35.15,FACE,E],[R,FACE,TOP],[R,3,TOP],c,1.1);felt([23.45,3,E],[23.45,FACE,E],[R,FACE,TOP],[R,3,TOP],c,.98);
  quad(out,[[35.15,FACE,E],[35.15,12.85,E],[R+half,FACE,k]],FELT,CELL.concrete,c,1.08);quad(out,[[23.45,FACE,E],[23.45,14.45,E],[R-half,FACE,k]],FELT,CELL.concrete,c,.97);
  quad(out,[[35.15,12.85,E],[33.55,14.45,E],[R+half,FACE,k]],FELT,CELL.concrete,c,1.04);felt([23.45,14.45,E],[33.55,14.45,E],[R+half,FACE,k],[R-half,FACE,k],c,1);
  // Gablet with two louvred openings under a small roof of its own.
  quad(out,[[R-half,FACE,k],[R+half,FACE,k],[R,FACE,TOP]],'#aab1b3',0,c);
  for(const s of [-1,1]){
   const at=(q,h)=>[R+s*q,FACE+.03,h],lid=q=>TOP-PITCH*q-.14;
   quad(out,[at(.09,k+.1),at(1.75,k+.1),at(1.75,Math.max(k+.12,lid(1.75))),at(.09,lid(.09))],'#5d686d',0,c);
   for(let h=k+.15;h<TOP-.2;h+=.085){const q=Math.min(1.72,(TOP-.17-h)/PITCH);if(q>.16)rod(extra,at(.1,h),at(q,h),.045,'#d3d8d8');}
   quad(out,[[R,FACE-.2,TOP+.04],[R,FACE+.42,TOP+.04],[R+s*(half+.12),FACE+.42,k],[R+s*(half+.12),FACE-.2,k]],FELT,CELL.concrete,c,1.02);
   rod(out,[R,FACE+.42,TOP-.02],[R+s*(half+.15),FACE+.42,k-.06],.17,EDGE);
   // The south-west verge stands above the felt.
   rod(out,[R,3.02,TOP+.05],[R+s*5.85,3.02,E+.04],.2,EDGE);
  }
  rod(extra,[R,3,TOP+.03],[R,FACE+.4,TOP+.05],.14,'#7f8180');
  eave([35.17,3,E],[35.17,12.85,E]);eave([35.17,12.85,E],[33.55,14.47,E]);eave([33.55,14.47,E],[23.45,14.47,E]);eave([23.43,14.45,E],[23.43,7.7,E]);
  pipe(34.92,3.42,E);pipe(34.98,12.72,E);
  rod(extra,[27.2,8.4,TOP-.9],[27.2,8.4,TOP+3.3],.05,'#9aa0a2',.5);box(extra,28.2,8.7,TOP-.5,.42,.55,.42,'#dfe2e2');
  // A brown hand rail along the wall towards the ferry quay, and a bench.
  rod(extra,[34,13.95,.8],[33.4,14.4,.8],.05,'#5c4238');rod(extra,[33.4,14.4,.8],[23.9,14.4,.8],.05,'#5c4238');for(const t of [.3,2.7,5.1,7.5,9.2])rod(extra,ne(t,.66,0),ne(t,.8,.25),.03,'#4a3a33');
  {const bench=(p,a,b)=>{const d=.62;for(let i=0;i<3;i++)rod(extra,p(a,.45,d-.05-i*.13),p(b,.45,d-.05-i*.13),.085,'#51463f');for(let i=0;i<3;i++)rod(extra,p(a,.58+i*.13,d-.38-i*.03),p(b,.58+i*.13,d-.38-i*.03),.08,'#51463f');for(const t of [a+.15,b-.15]){rod(extra,p(t,0,d),p(t,.45,d-.03),.05,'#8b9396');rod(extra,p(t,0,d-.42),p(t,.86,d-.45),.05,'#8b9396');}};bench(ne,1.9,3.7);}
  // No-parking signs on their poles.
  for(const [u,v,h] of [[35.1,12.1,2.95],[23.7,14.75,2.5]]){rod(extra,[u,v,0],[u,v,h],.06,ZINC);for(const [r,color,d] of [[.3,'#b3262b',.05],[.225,'#1d3f8f',.065]]){const ring=[];for(let i=0;i<12;i++){const a=i*Math.PI/6;ring.push([u+S*d+r*S*Math.cos(a),v+S*d-r*S*Math.cos(a),h-.28+r*Math.sin(a)]);}for(let i=1;i<11;i++)quad(extra,[ring[0],ring[i],ring[i+1]],color,0,[u-1,v-1,h-.28]);}rod(extra,[u+S*.075-.15,v+S*.075+.15,h-.13],[u+S*.075+.15,v+S*.075-.15,h-.43],.05,'#b3262b');}

  // --- The gabled wing -----------------------------------------------------
  const B=[24,-.7,1.5],EB=2.78,RB=-.7,TB=4.18,rise=(TB-EB)/3.7,roofB=v=>TB-rise*Math.abs(v-RB);
  const bw=(t,h,d=0)=>[25.1+t,-4.2-d,h],bs=(t,h,d=0)=>[31.8+d,-4.2+t,h],bn=(t,h,d=0)=>[16.3-d,2.8-t,h],be=(t,h,d=0)=>[16.3+t,2.8+d,h];
  wall(bw,6.7,EB,B);wall(bs,7.5,t=>roofB(-4.2+t),B,{w:1.88});wall(bn,7,t=>roofB(2.8-t),B,{w:1.75});wall(be,7.4,EB,B);
  for(const [a,b] of [[1.62,2.68],[3.25,4.4]])window(bw,a,b,.88,2.12,B,{arch:.17,cross:.55});
  for(const a of [1.2,4])window(bn,a,a+1.1,.95,2.1,B,{arch:.15,cross:.55});
  felt([16.1,-4.45,EB-.02],[32.05,-4.45,EB-.02],[32.05,RB,TB],[16.1,RB,TB],B,1.12);felt([16.1,3.28,EB-.1],[32.05,3.28,EB-.1],[32.05,RB,TB],[16.1,RB,TB],B,.98);
  for(const u of [16.1,32.05]){rod(out,[u,-4.45,EB],[u,RB,TB+.03],.17,EDGE);rod(out,[u,RB,TB+.03],[u,3.24,EB-.06],.17,EDGE);}
  eave([25.1,-4.47,EB-.03],[32.05,-4.47,EB-.03],.15);eave([16.1,3.3,EB-.12],[20.5,3.3,EB-.12],.15);
  for(let i=0;i<2;i++)quad(extra,[bw(.2,2.5+i*.1,.03+i*.03),bw(6.7,2.5+i*.1,.03+i*.03),bw(6.7,2.58+i*.1,.03+i*.03),bw(.2,2.58+i*.1,.03+i*.03)],'#fbfaf6',0,B);
  for(const u of [19.9,22.35]){box(out,u,-1.6,roofB(-1.6)-.2,1.15,.62,.95,'#d9dcda',CELL.plain);box(extra,u,-1.6,roofB(-1.6)+.42,1.25,.07,1.05,'#b9bfbf');}
  for(const [u,v] of [[26.4,-1.5],[29.6,-.2],[27.6,1.4],[18.2,.9],[30.6,-2.1]]){rod(extra,[u,v,roofB(v)-.1],[u,v,roofB(v)+.34],.2,ZINC);box(extra,u,v,roofB(v)+.34,.36,.16,.36,'#a5adaf');}
  // Lamp beside the door, a park bench, a folding table and two chairs.
  rod(extra,bw(.75,2.02),bw(.75,2.08,.2),.03,'#c9cdcc');box(extra,...bw(.75,1.9,.22),.26,.14,.26,'#e7e9e7');
  {const green='#49604e',d=.62;for(let i=0;i<4;i++)rod(extra,bw(1.7,.44,d-i*.12),bw(3.6,.44,d-i*.12),.09,green);for(let i=0;i<3;i++)rod(extra,bw(1.7,.6+i*.13,d-.42),bw(3.6,.6+i*.13,d-.42),.085,green);for(const t of [1.85,3.45]){rod(extra,bw(t,0,d),bw(t,.44,d),.06,'#2c332e');rod(extra,bw(t,0,d-.36),bw(t,.88,d-.42),.06,'#2c332e');}
   const wood='#5a4438',iron='#2f4038';for(let i=0;i<5;i++)rod(extra,bw(4.9,.73,.75+i*.12),bw(5.75,.73,.75+i*.12),.1,wood);for(const q of [.8,1.2]){rod(extra,bw(4.95,0,q),bw(5.7,.72,q),.03,iron);rod(extra,bw(5.7,0,q),bw(4.95,.72,q),.03,iron);}
   for(const t of [4.4,6.15]){for(let i=0;i<4;i++)rod(extra,bw(t-.2,.46,.8+i*.11),bw(t+.2,.46,.8+i*.11),.08,wood);const s=t<5?-1:1;for(const q of [.8,1.13]){rod(extra,bw(t-s*.22,0,q),bw(t+s*.2,.88,q),.03,iron);rod(extra,bw(t+s*.22,0,q),bw(t-s*.18,.46,q),.03,iron);}for(const h of [.7,.82])rod(extra,bw(t+s*.17,h,.78),bw(t+s*.17,h,1.15),.07,wood);}}

  // --- The lean-to and the door in the corner ------------------------------
  const A=[19,-6.2,1.3],EA=2.72,HA=3.42,roofA=v=>EA+(HA-EA)*(v+8.4)/3.95;
  const aw=(t,h,d=0)=>[25.1-t,-8.2-d,h],as=(t,h,d=0)=>[25.1+d,-8.2+t,h],an=(t,h,d=0)=>[13-d,-4.2-t,h],ae=(t,h,d=0)=>[13+t,-4.45+d,h],link=(t,h,d=0)=>[24.75+d,-5.3+t,h];
  wall(aw,12.1,EA-.02,A);wall(as,2.9,t=>roofA(-8.2+t),A,{w:1.45});wall(an,4,EA,A,{w:2});wall(ae,12.1,HA,A,{low:0});wall(link,1.1,2.55,A,{w:1.1});
  quad(out,[[24.75,-5.3,0],[25.1,-5.3,0],[25.1,-5.3,HA-.1],[24.75,-5.3,HA-.1]],WHITE,CELL.painted,[24.9,-7,1]);quad(out,[[24.75,-4.2,0],[25.1,-4.2,0],[25.1,-4.2,EB],[24.75,-4.2,EB]],WHITE,CELL.painted,[24.9,-2,1]);
  for(const s of [1.55,4.5,7.25,10.1])window(aw,s-.58,s+.58,.62,2.08,A,{arch:.17,cross:.6});
  window(as,.62,2.72,1.42,2.14,A,{wings:4,rows:1});
  // The door stands open on a dark hall; blue frame, blue leaf inside.
  {const sheet=(t0,t1,h0,h1,d,color)=>quad(out,[link(t0,h0,d),link(t1,h0,d),link(t1,h1,d),link(t0,h1,d)],color,0,A);sheet(.1,1,.05,2.12,.012,BLUE);sheet(.2,.9,.08,2.03,.02,'#22282c');sheet(.2,.34,.08,2.03,.03,'#3a74bf');rod(extra,link(.36,1.02,.05),link(.36,1.14,.05),.03,'#d5d9da');box(out,24.98,-4.75,0,.5,.1,1,'#8d8c87',CELL.concrete);}
  felt([14.7,-8.42,EA],[25.35,-8.42,EA],[25.35,-4.45,HA],[14.7,-4.45,HA],A,1.08);
  quad(out,[[14.7,-8.42,EA],[12.8,-8.42,EA],[14.7,-4.45,HA]],FELT,CELL.concrete,A,1);quad(out,[[12.8,-8.42,EA],[12.8,-4.3,EA],[14.7,-4.45,HA]],FELT,CELL.concrete,A,.93);
  quad(out,[[24.6,-5.35,2.62],[25.3,-5.35,2.62],[25.3,-4.2,2.68],[24.6,-4.2,2.68]],FELT,CELL.concrete,[25,-5,0]);rod(out,[25.32,-5.35,2.6],[25.32,-4.25,2.66],.16,EDGE);
  rod(out,[25.35,-8.42,EA],[25.35,-4.4,HA+.02],.18,EDGE);rod(out,[25.35,-4.42,HA],[14.7,-4.42,HA],.14,EDGE);eave([12.8,-8.44,EA-.03],[25.35,-8.44,EA-.03],.15);eave([12.78,-8.42,EA-.03],[12.78,-4.3,EA-.03],.15);
  pipe(25.18,-8.12,EA);pipe(25.55,-4.32,EB);
  // Black planters of pallet wood, a milk can, and sandwich boards.
  {const LEAF=['#6d8f45','#4f7a3a','#86a24f','#5c8440'],n=q=>{const a=Math.sin(q*127.1)*43758.5453;return a-Math.floor(a);};
   for(const [a,b] of [[.18,.95],[.98,1.72]]){for(const t of [a,b])quad(out,[as(t,.05,.03),as(t,.05,.36),as(t,1.16,.36),as(t,1.16,.03)],'#1d1c1d',0,[25.2,t<a+.1?99:-99,0]);quad(out,[as(a,.05,.05),as(b,.05,.05),as(b,1.16,.05),as(a,1.16,.05)],'#262426',0,A);
    for(let r=0;r<4;r++){const h=.12+r*.3;for(const e of [0,.1])rod(extra,as(a,h+e,.36),as(b,h+e,.36),.075,'#2a2829');for(let i=0;i<5;i++)box(extra,...as(a+.09+i*.145,h+.1,.24),.17,.1+.13*n(r*9+i+a),.17,LEAF[(r*3+i)%4],CELL.leaves,n(i+r)*3);}
    for(let i=0;i<4;i++)box(extra,...as(a+.12+i*.17,1.16,.2),.24,.18+.22*n(i*5+a),.22,LEAF[i%4],CELL.leaves,n(i)*3);}
   for(let i=0;i<5;i++)box(extra,...as(.35+n(i)*.5,1.45+n(i+3)*.1,.22),.09,.07,.09,['#c8464e','#d9a441'][i%2]);
   rod(out,as(2.05,0,.3),as(2.05,.56,.3),.38,'#a9b1b3');rod(extra,as(2.05,.56,.3),as(2.05,.6,.3),.42,'#8b9497');}
  for(const [u,v,turn,color] of [[36.6,12.6,-S,'#5b2b2c'],[27.8,-8.6,S,'#6b2a2b']]){
   const side=[S,turn],over=[-turn,S];for(const s of [-1,1]){const at=(a,h)=>[u+side[0]*a+over[0]*s*(.34-.34*h/1.15),v+side[1]*a+over[1]*s*(.34-.34*h/1.15),h];
    quad(out,[at(-.36,.22),at(.36,.22),at(.36,1.15),at(-.36,1.15)],'#6fb6c4',0,[u,v,.3]);const inset=(a,h)=>{const p=at(a,h);return [p[0]+over[0]*s*.012,p[1]+over[1]*s*.012,p[2]+.006];};quad(out,[inset(-.29,.3),inset(.29,.3),inset(.29,1.08),inset(-.29,1.08)],color,0,[u,v,.3]);
    for(const a of [-.33,.33])rod(extra,at(a,0),at(a,1.15),.05,'#ece9e0');}}

  // --- The link behind -----------------------------------------------------
  const D=[24,5,1.5],roofD=v=>E+PITCH*(7.7-v),dn=(t,h,d=0)=>[20.75-d,7.45-t,h],de=(t,h,d=0)=>[20.75+t,7.45+d,h];
  wall(dn,3.85,t=>roofD(7.45-t)-.05,D,{w:1.9});wall(de,3,E,D,{w:1.5});window(dn,.9,2,1.1,2.4,D,{arch:.12,cross:.55});
  quad(out,[[20.75,3.6,0],[23.8,3.6,0],[23.8,3.6,roofD(3.6)],[20.75,3.6,roofD(3.6)]],WHITE,CELL.painted,D);
  felt([20.5,7.7,E],[23.45,7.7,E],[23.45,3.5,roofD(3.5)],[20.5,3.5,roofD(3.5)],D,.99);quad(out,[[23.45,7.7,E],[23.45,3.5,roofD(3.5)],[23.45+4.2,3.5,roofD(3.5)]],FELT,CELL.concrete,D,.99);
  rod(out,[20.48,7.72,E],[20.48,3.48,roofD(3.5)+.03],.17,EDGE);eave([20.5,7.72,E-.02],[23.45,7.72,E-.02],.15);
 }
 g.TackLandmarks[376425858]=workshop;
})(globalThis);
