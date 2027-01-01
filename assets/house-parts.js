/* Husets dele: window, door, gate, arch, dormer, front gable, chimney, roof
 * window, plinth, half-timbering, annex and steps, set where one house's own
 * description says (assets/house-details.js). A new kind of detail is a new
 * part here and then works for every house. Nothing is written for one house.
 * Geometry only, written with the harbour's writer. x east, z south, y up.
 * Metres. Used when a harbour is built, for the houses close by. */
(function(g){
 'use strict';
 const PI=Math.PI,OUT=.04,FRAME='#efece2',GLASS='#34464f',SHINE='#64808c',SILL='#cfc9bb',SIGN='#24365c';
 const COMPASS='NESW';
 // Which way a wall faces, from its outward direction (x east, y north).
 const faces=(x,y)=>COMPASS[Math.round(((Math.atan2(x,y)*180/PI)+360)%360/90)%4];
 const shade=(hex,k)=>'#'+[1,3,5].map(i=>Math.max(0,Math.min(255,Math.round(parseInt(hex.slice(i,i+2),16)*k))).toString(16).padStart(2,'0')).join('');
 // The same in eight directions, for a wing with more than four walls.
 const EIGHT=['N','NE','E','SE','S','SW','W','NW'],faces8=(x,y)=>EIGHT[Math.round(((Math.atan2(x,y)*180/PI)+360)%360/45)%8];
 // A flat frame of reference along one wall: `t` runs 0..1 from left to right
 // seen from outside, `o` is metres out from the wall.
 function wall(at,u0,v0,u1,v1){
  const length=Math.hypot(u1-u0,v1-v0),du=(u1-u0)/length,dv=(v1-v0)/length,nu=dv,nv=-du;
  const p=(t,h,o=0)=>at(u0+du*length*t+nu*o,v0+dv*length*t+nv*o,h);
  return {p,length,u0,v0,du,dv,nu,nv};
 }
 function rect(out,w,t0,t1,h0,h1,color,o=OUT,cell=-1){
  out.face([w.p(t0,h0,o),w.p(t1,h0,o),w.p(t1,h1,o),w.p(t0,h1,o)],color,cell);
 }
 // A slab standing out from the wall: front, top and the two ends.
 function slab(out,w,t0,t1,h0,h1,deep,color,from=0){
  const q=(t,h,o)=>w.p(t,h,o);
  out.face([q(t0,h0,deep),q(t1,h0,deep),q(t1,h1,deep),q(t0,h1,deep)],color);
  out.face([q(t0,h1,deep),q(t1,h1,deep),q(t1,h1,from),q(t0,h1,from)],color);
  out.face([q(t0,h0,from),q(t0,h0,deep),q(t0,h1,deep),q(t0,h1,from)],color);
  out.face([q(t1,h0,deep),q(t1,h0,from),q(t1,h1,from),q(t1,h1,deep)],color);
 }
 // A wall tiled so that bricks and boards keep their size.
 function panel(out,w,t0,t1,h0,h1,color,cell,o=0){
  const nx=Math.max(1,Math.ceil((t1-t0)*w.length/3.2)),ny=Math.max(1,Math.ceil((h1-h0)/2.9));
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++)rect(out,w,t0+(t1-t0)*i/nx,t0+(t1-t0)*(i+1)/nx,h0+(h1-h0)*j/ny,h0+(h1-h0)*(j+1)/ny,color,o,cell);
 }
 // A roof plane from the eave line p-q up to the line q2-p2, in pieces so that
 // tiles and slates keep their size.
 function slope(out,p,q,q2,p2,color,cell){
  const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t),long=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  const nx=Math.max(1,Math.round(Math.max(long(p,q),long(p2,q2))/3)),ny=Math.max(1,Math.round(long(p,p2)/2.6));
  const at=(i,j)=>mix(mix(p,q,i/nx),mix(p2,q2,i/nx),j/ny);
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
   const f=[at(i,j),at(i+1,j),at(i+1,j+1),at(i,j+1)];
   // Where a plane ends in a point, its top pieces are triangles.
   // Corners that fall together would leave the face without a direction.
   const corners=f.filter((v,k)=>long(v,f[(k+1)%4])>.01);
   if(corners.length>2)out.face(corners,color,cell);
  }
 }
 // The half round over an arched opening, as a fan.
 function arch(out,w,t,half,h,rise,color,o){
  const n=8,at=i=>w.p(t-half*Math.cos(i*PI/n),h+rise*Math.sin(i*PI/n),o);
  for(let i=0;i<n;i++)out.face([w.p(t,h,o),at(i+1),at(i)],color,-1);
 }
 // The colour of the brick or stone over an arch: set off from the wall.
 const lintel=wallColour=>{const [r,g,b]=[1,3,5].map(i=>parseInt(wallColour.slice(i,i+2),16));return .3*r+.59*g+.11*b>140?shade(wallColour,.62):'#e2d6bc';};
 // Set while the house is drawn as it is seen from afar: the same walls, roof
 // and openings in the same places, without the small things.
 let plain=false,soldier=false;
 const parts={
  window(out,w,t,z,{b,h,bue,fag=1,ramme=FRAME,stik='#e2d6bc'},o0=0){
   const half=b/2/w.length,edge=.07/w.length,round=bue?b/2:0,top=z+h-round;
   if(bue){
    arch(out,w,t,half+.24/w.length,top,round+.24,stik,o0+OUT-.008);
    rect(out,w,t-half-.24/w.length,t+half+.24/w.length,top-.14,top,stik,o0+OUT-.008);
   }
   rect(out,w,t-half-edge,t+half+edge,z-.07,top+(bue?0:.07),ramme,o0+OUT);
   rect(out,w,t-half,t+half,z,top,GLASS,o0+OUT+.01);
   if(plain){if(bue){arch(out,w,t,half+edge,top,round+.07,ramme,o0+OUT+.012);arch(out,w,t,half,top,round,GLASS,o0+OUT+.022);}return;}
   rect(out,w,t-half,t+half,top-(top-z)*.28,top,SHINE,o0+OUT+.015);
   if(bue){arch(out,w,t,half+edge,top,round+.07,ramme,o0+OUT+.012);arch(out,w,t,half,top,round,SHINE,o0+OUT+.022);}
   if(fag>1){
    rect(out,w,t-.035/w.length,t+.035/w.length,z,top+round*.9,ramme,o0+OUT+.03);
    rect(out,w,t-half,t+half,top-(top-z)*.3,top-(top-z)*.3+.05,ramme,o0+OUT+.03);
   }
   // Two glazing bars across the casements of a tall window.
   if(fag>1&&h>=1.2)for(const k of [.24,.48])rect(out,w,t-half,t+half,z+(top-z)*k,z+(top-z)*k+.035,ramme,o0+OUT+.03);
   // A course of brick on edge over a square-headed window in a brick wall.
   if(!bue&&soldier)rect(out,w,t-half-edge*1.6,t+half+edge*1.6,top+.07,top+.27,stik,o0+OUT);
   slab(out,w,t-half-edge*1.6,t+half+edge*1.6,z-.14,z-.06,o0+.13,SILL,o0);
  },
  door(out,w,t,z,{b,h,bue,glas,skaerm,farve='#4a3a2c',stik='#e2d6bc'},o0=0){
   const half=b/2/w.length,edge=.09/w.length,round=bue?Math.min(b/2,h*.3):0,top=z+h-round;
   if(bue){
    arch(out,w,t,half+.28/w.length,top,round+.28,stik,o0+OUT-.008);
    rect(out,w,t-half-.28/w.length,t+half+.28/w.length,top-.16,top,stik,o0+OUT-.008);
   }
   rect(out,w,t-half-edge,t+half+edge,z,top+(bue?0:.09),SILL,o0+OUT);
   rect(out,w,t-half,t+half,z,top,farve,o0+OUT+.012);
   if(bue){arch(out,w,t,half+edge,top,round+.09,SILL,o0+OUT+.006);arch(out,w,t,half,top,round,farve,o0+OUT+.022);}
   if(glas)rect(out,w,t-half*.72,t+half*.72,z+h*.42,top-.12,GLASS,o0+OUT+.026);
   if(plain)return;
   if(b>1.4)rect(out,w,t-.02/w.length,t+.02/w.length,z,top,shade(farve,.6),o0+OUT+.03);
   slab(out,w,t+half*.55,t+half*.72,z+1,z+1.09,o0+.1,'#b9a46a',o0+OUT);
   slab(out,w,t-half-edge*2,t+half+edge*2,z-.08,z,o0+.3,SILL,o0);
   if(skaerm)slab(out,w,t-half-.3/w.length,t+half+.3/w.length,z+h+.15,z+h+.27,o0+.7,'#6c7074',o0);
  },
  gate(out,w,t,z,{b,h,farve='#cfd2d0'},o0=0){
   const half=b/2/w.length,edge=.12/w.length;
   rect(out,w,t-half-edge,t+half+edge,z,z+h+.12,SILL,o0+OUT);
   rect(out,w,t-half,t+half,z,z+h,farve,o0+OUT+.012);
   if(plain)return;
   for(let y=z+.5;y<z+h-.2;y+=.5)rect(out,w,t-half,t+half,y,y+.035,shade(farve,.7),o0+OUT+.018);
   rect(out,w,t-.02/w.length,t+.02/w.length,z,z+h,shade(farve,.6),o0+OUT+.022);
  },
  steps(out,w,t,floor,{b,z},o0=0){
   const n=plain?1:Math.round(z/.22),half=(b/2+.45)/w.length;
   for(let k=0;k<n;k++)slab(out,w,t-half,t+half,floor+z*(n-1-k)/n-.05,floor+z*(n-k)/n,o0+.35*(k+1),'#aaa59a',o0);
  },
  sign(out,w,t,z,{b,h},o0=0){
   const half=b/2/w.length;rect(out,w,t-half,t+half,z,z+h,SIGN,o0+OUT+.03);
   if(!plain)rect(out,w,t-half*.8,t+half*.8,z+h*.4,z+h*.62,'#e8e8e4',o0+OUT+.04);
  },
  band(out,w,h,color){if(plain)rect(out,w,0,1,h-.09,h+.09,color,.08);else slab(out,w,0,1,h-.09,h+.09,.08,color);},
  plinth(out,w,floor,base,{h,farve}){
   rect(out,w,0,1,base,floor,shade(farve,.85),.015,-1);
   if(h>.05){if(plain)rect(out,w,0,1,floor,floor+h,farve,.025);else slab(out,w,0,1,floor,floor+h,.025,farve);}
  },
  // Posts, sills, rails and braces; the panels between them are the wall.
  timber(out,w,{fra=0,til=1,farve='#2e2a29',fag=1.25},floor,top){
   const t=.14/w.length,n=Math.max(1,Math.round((til-fra)*w.length/fag)),h=top-floor,o=.05;
   for(let i=0;i<=n;i++){const x=Math.min(til-t,Math.max(fra,fra+(til-fra)*i/n-t/2));rect(out,w,x,x+t,floor,top,farve,o);}
   for(const y of [floor,floor+h*.5,top-.13])rect(out,w,fra,til,y,y+.13,farve,o+.005);
   for(const [x,d] of [[fra,1],[til,-1]]){
    const far=x+d*(til-fra)/n,q=[w.p(x,floor,o+.01),w.p(x+d*t,floor,o+.01),w.p(far,top,o+.01),w.p(far-d*t,top,o+.01)];
    out.face(d>0?q:[q[1],q[0],q[3],q[2]],farve,-1);
   }
  }
 };

 // Windows, doors, gates and signs on one wall.
 function openings(out,side,f,colour,material,floor,forward,counts){
  const stik=lintel(colour);soldier=/mursten/.test(material)&&!f.vaeg;
  for(const row of f.vinduer||[])for(const t of row.x){parts.window(out,side,t,floor+row.z,{stik,...row},forward(t));counts.vinduer++;}
  for(const q of f.doere||[]){
   const z=q.z||0;parts.door(out,side,q.x,floor+z,{stik,...q},forward(q.x));counts.doere++;
   if(z>.6)parts.steps(out,side,q.x,floor,q,forward(q.x));
  }
  for(const q of f.porte||[]){parts.gate(out,side,q.x,floor,q,forward(q.x));counts.porte++;}
  for(const q of f.skilte||[])parts.sign(out,side,q.x,floor+q.z,q,forward(q.x));
  soldier=false;
 }

 // A wing with more than four walls, such as an octagonal pavilion or a round
 // house: `kanter` walls within the box, one of them facing along it, under a
 // tent roof. Openings go on the wall that faces their way (N, NE, E...).
 function many(out,CELL,house,part,spec,counts){
  const {x,y,angle,w,d,base,floor,eaves,ridge}=spec,n=Math.max(5,Math.min(16,part.kanter)),roofOf=house.tag;
  const c=Math.cos(angle),s=Math.sin(angle),at=(u,v,h)=>[x+u*c-v*s,h,-(y+u*s+v*c)];
  const top=floor+eaves,wallColour=part.vaeg||house.vaeg.farve,tone=part.tagfarve||roofOf.farve,material=house.vaeg.materiale;
  const cell=/mursten/.test(material)?CELL.brick:/brædder|plade/.test(material)?CELL.boards:0;
  const skin=/eternit|plade/.test(roofOf.materiale)?CELL.seam:/skifer|pap/.test(roofOf.materiale)?CELL.slate:CELL.tiles;
  const rise=ridge?Math.max(.8,ridge-eaves):Math.min(w,d)*.3;
  const point=(k,grow=0)=>{const a=(k-.5)*2*PI/n;return [(w/2*1.04+grow)*Math.cos(a),(d/2*1.04+grow)*Math.sin(a)];};
  for(let k=0;k<n;k++){
   const [u0,v0]=point(k),[u1,v1]=point(k+1),side=wall(at,u0,v0,u1,v1),turn=angle+k*2*PI/n;
   const f=part.sider?.[faces8(Math.cos(turn),Math.sin(turn))]||{},colour=f.vaeg||wallColour;
   panel(out,side,0,1,floor,top,colour,cell);
   parts.plinth(out,side,floor,base,f.sokkel||house.sokkel);
   if(f.bindingsvaerk)parts.timber(out,side,f.bindingsvaerk,floor,top);
   openings(out,side,f,colour,material,floor,()=>0,counts);
   const tip=at(0,0,top+rise),low=point(k,.3),next=point(k+1,.3),p=at(...low,top-.05),q=at(...next,top-.05);
   out.face([p,q,tip],k%2?shade(tone,.92):tone,skin);
   if(!plain)out.spar(p,tip,.14,shade(tone,1.15));
  }
 }

 // One wing of a described house. `spec`: x, y, angle, w, d, base, floor,
 // eaves (above floor), ridge (above floor, may be missing), main.
 function wing(out,CELL,house,index,spec,counts){
  let {x,y,angle,w,d,base,floor,eaves,ridge,main}=spec;
  const part=house.floeje[index]||{},roofOf=house.tag;
  const form=part.tagform||roofOf.form;
  if(part.eaves)eaves=part.eaves;
  if(part.kanter){many(out,CELL,house,part,{x,y,angle,w,d,base,floor,eaves,ridge},counts);return;}
  // Ridges follow the long side.
  if(d>w){[w,d]=[d,w];angle+=PI/2;}
  // Unless the description says which walls carry the gables.
  if(part.gavle&&![[1,1],[-1,-1]].some(([k])=>faces(k*Math.cos(angle),k*Math.sin(angle))===part.gavle)){[w,d]=[d,w];angle+=PI/2;}
  const c=Math.cos(angle),s=Math.sin(angle),at=(u,v,h)=>[x+u*c-v*s,h,-(y+u*s+v*c)];
  const a=w/2,b=d/2,top=floor+eaves,wallColour=part.vaeg||house.vaeg.farve,tone=part.tagfarve||roofOf.farve;
  const thatch=/strå/.test(roofOf.materiale),material=house.vaeg.materiale;
  const cell=m=>/mursten/.test(m)?CELL.brick:/brædder/.test(m)?CELL.boards:/plade/.test(m)?CELL.boards:0;
  const skin=thatch?CELL.thatch:/eternit|plade/.test(roofOf.materiale)?CELL.seam:/skifer|pap/.test(roofOf.materiale)?CELL.slate:CELL.tiles;
  const flat=form==='fladt',mono=form==='ensidig';
  const hipped=form==='valm',half=form==='halvvalm';
  const rise=flat?0:mono?roofOf.stigning??Math.min(d*.15,1):ridge?Math.max(.8,(ridge-eaves)*Math.min(1,d/main)):Math.min(d*(thatch?.5:.36),5);
  const over=thatch?.45:flat?0:.3,drop=over*rise/b;
  const hip=hipped?Math.min(a*.95,b):half?Math.min(w*.18,b*.75):0,cut=hipped?b+over:b*.55,under=top+rise*(1-Math.min(cut,b)/b);
  // The four walls, keyed by the way they face.
  const walls={},order=[[-a,-b,a,-b],[a,-b,a,b],[a,b,-a,b],[-a,b,-a,-b]];
  order.forEach(([u0,v0,u1,v1],k)=>{
   const side=wall(at,u0,v0,u1,v1),out_=[[s,-c],[c,s],[-s,c],[-c,-s]][k],key=faces(...out_);
   side.k=k;side.key=key;side.f=part.sider?.[key]||{};walls[key]=side;
  });
  // A single slope that does not say which wall is high rises to the first.
  const high=mono?walls[roofOf.hoej]||Object.values(walls)[0]:null;
  // Height of the roof surface at a place in the wing.
  const surface=(u,v)=>{
   if(flat)return top;
   if(mono)return top+rise*Math.max(0,Math.min(1,.5+(u*high.nu+v*high.nv)/(2*b)));
   let h=top+rise*(1-Math.abs(v)/b);
   if(hip)h=Math.min(h,(hipped?top:under)+(a+over-Math.abs(u))/(hip+over)*(top+rise-(hipped?top:under)));
   return h;
  };
  const gableList=(house.gavlkviste||[]).filter(q=>q.floej===index);
  for(const side of Object.values(walls)){
   const f=side.f,L=side.length,colour=f.vaeg||wallColour,tile=cell(material);
   panel(out,side,0,1,floor,top,colour,tile);
   parts.plinth(out,side,floor,base,f.sokkel||house.sokkel);
   if(f.bindingsvaerk)parts.timber(out,side,f.bindingsvaerk,floor,top);
   for(const h of f.gesims||[])parts.band(out,side,floor+h,'#d8d3c6');
   if(mono){
    // The walls under a single slope rise to meet it.
    const h0=surface(side.u0,side.v0),h1=surface(side.u0+side.du*L,side.v0+side.dv*L);
    if(h0>top+.01||h1>top+.01){
     const q=[side.p(0,top),side.p(1,top),side.p(1,Math.max(top+.001,h1)),side.p(0,Math.max(top+.001,h0))];out.face(q,colour,tile);
    }
   }
   const gables=gableList.filter(q=>q.side===side.key);
   const forward=t=>{const q=gables.find(q=>Math.abs(t-q.x)*L<q.b/2);return q?q.frem:0;};
   // Front gables: the wall carries on up past the eaves under its own roof.
   for(const q of gables){
    const t0=q.x-q.b/2/L,t1=q.x+q.b/2/L,frem=q.frem,apex=top+q.rejs;
    if(frem>0){
     panel(out,side,t0,t1,floor,top,colour,tile,frem);
     parts.plinth(out,{...side,p:(t,h,o=0)=>side.p(t0+(t1-t0)*t,h,frem+o),length:q.b},floor,base,f.sokkel||house.sokkel);
     for(const [t,flip] of [[t0,0],[t1,1]]){
      const r=[side.p(t,floor,0),side.p(t,floor,frem),side.p(t,top,frem),side.p(t,top,0)];out.face(flip?[r[1],r[0],r[3],r[2]]:r,colour,tile);
     }
    }
    const flatTop=q.tag==='flad',crest=flatTop?top+q.rejs:apex;
    if(flatTop){
     panel(out,side,t0,t1,top,crest,colour,tile,frem);
    }else out.face([side.p(t0,top,frem),side.p(t1,top,frem),side.p(q.x,apex,frem)],colour,tile);
    // Back to where its roof meets the main roof.
    const reach=Math.min(b*.98,rise>0?b*q.rejs/rise+.2:1),lid=q.tagfarve||tone,back=-reach;
    const eave=(t,h,o)=>side.p(t,h,o),lip=.25/L;
    if(flatTop){
     out.face([eave(t0-lip,crest+.08,frem+.2),eave(t1+lip,crest+.08,frem+.2),eave(t1+lip,crest+.3,back),eave(t0-lip,crest+.3,back)],lid,CELL.seam);
    }else{
     out.face([eave(t0-lip,top,frem+.25),eave(q.x,apex+.08,frem+.25),eave(q.x,apex+.08,back),eave(t0-lip,top,back)],lid,skin);
     out.face([eave(q.x,apex+.08,frem+.25),eave(t1+lip,top,frem+.25),eave(t1+lip,top,back),eave(q.x,apex+.08,back)],lid,skin);
    }
    counts.gavlkviste++;
   }
   openings(out,side,f,colour,material,floor,gables.length?forward:()=>0,counts);
  }

  // ---- The roof ----
  if(flat){
   out.face([at(-a,-b,top),at(a,-b,top),at(a,b,top),at(-a,b,top)],tone,CELL.concrete);
   for(const side of Object.values(walls))if(plain)rect(out,side,0,1,top-.1,top+.25,'#d2d0c8',.08);else slab(out,side,0,1,top-.1,top+.25,.08,'#d2d0c8');
  }else if(mono){
   const q=[[-a-over,-b-over],[a+over,-b-over],[a+over,b+over],[-a-over,b+over]];
   const lift=([u,v])=>at(u,v,surface(Math.max(-a,Math.min(a,u)),Math.max(-b,Math.min(b,v)))+.06);
   out.face(q.map(lift),tone,CELL.seam);
   if(!plain)for(let k=0;k<4;k++){const p=lift(q[k]),r=lift(q[(k+1)%4]);out.spar(p,r,.16,'#d2d0c8');}
  }else{
   const gable=side=>side.f.gavl||side.f.vaeg||wallColour;
   for(const e of [-1,1]){
    const side=Object.values(walls).find(v=>v.k===(e>0?1:3));
    if(!hipped){
     if(!hip)out.face([at(e*a,-e*b,top),at(e*a,e*b,top),at(e*a,0,top+rise)],gable(side),cell(material));
     else out.face([at(e*a,-e*b,top),at(e*a,e*b,top),at(e*a,e*cut,under),at(e*a,-e*cut,under)],gable(side),cell(material));
    }
   }
   // Another colour on a length of the roof, measured from one end.
   const fields=(house.tagfelter||[]).filter(q=>q.floej===index).map(q=>{const end=walls[q.side].k===1?1:-1;return {end,from:end*(a-q.b*w),farve:q.farve};});
   const roofAt=(u,v,lift=0)=>at(u,v,top+rise*(1-Math.abs(v)/b)+lift);
   // The long slopes, piece by piece between the cuts along the ridge; on a
   // hipped end the ridge stops short and the corner is cut off.
   const r=hip?a-hip:a+over,end=a+over,cuts=[-end,end,-r,r,...fields.map(q=>q.from)].filter(u=>u>=-end&&u<=end).sort((p,q)=>p-q);
   for(let i=1;i<cuts.length;i++){
    const u=cuts[i-1],v=cuts[i],m=(u+v)/2,field=fields.find(q=>q.end>0?m>q.from:m<q.from),colour=field?field.farve:tone;
    if(v-u<.01)continue;
    for(const e of [-1,1]){
     // How far up the slope reaches at this place along the roof.
     const reach=t=>Math.abs(t)<=r+.001?0:hipped?(b+over)*(Math.abs(t)-r)/(end-r):cut*(Math.abs(t)-r)/(end-r);
     const low=t=>roofAt(t,e*(b+over)),upper=t=>roofAt(t,e*reach(t));
     if(e<0)slope(out,low(u),low(v),upper(v),upper(u),colour,skin);else slope(out,low(v),low(u),upper(u),upper(v),colour,skin);
    }
   }
   if(hip)for(const e of [-1,1]){
    const tip=roofAt(e*r,0),left=roofAt(e*end,-e*(hipped?b+over:cut)),right=roofAt(e*end,e*(hipped?b+over:cut));
    slope(out,left,right,tip,tip,shade(tone,.94),skin);
    if(!plain)for(const s_ of [-1,1])out.spar(roofAt(e*end,s_*e*(hipped?b+over:cut),.04),roofAt(e*r,0,.04),.16,shade(tone,1.15));
   }
   else if(!thatch&&!plain)for(const u of [-a-over,a+over])for(const v of [-1,1])out.spar(roofAt(u,v*(b+over),-.04),roofAt(u,0,-.04),.18,'#c9c6bd');
   if(thatch)out.box(x,top+rise-.2,-y,2*r+.4,.45,.8,angle,shade(tone,.85),CELL.thatch);
   else if(!plain)out.spar(at(-r,0,top+rise+.04),at(r,0,top+rise+.04),.2,shade(tone,1.15));
   // Gutters along the eaves.
   if(!thatch&&!plain)for(const v of [-1,1]){
    out.spar(roofAt(-a-over,v*(b+over),-.06),roofAt(a+over,v*(b+over),-.06),.12,'#737a7d');
    // A downpipe at one corner under each gutter.
    out.spar(at(v*(a-.12),v*(b+over-.05),top-drop-.06),at(v*(a-.12),v*(b+.08),top-drop-.45),.09,'#737a7d');
    out.spar(at(v*(a-.12),v*(b+.08),top-drop-.45),at(v*(a-.12),v*(b+.08),floor+.05),.09,'#737a7d');
   }
  }

  // A place on the roof above one wall: `t` along it, `ind` of the way from the
  // eaves to the middle of the wing.
  const onRoof=(key,t,ind,lift=0)=>{
   const side=walls[key],long=side.k%2===0,depth=long?b:hip||b,L=side.length;
   // On a hipped end the slope narrows towards the top.
   const along=long?t:.5+(t-.5)*(1-ind);
   const u=side.u0+side.du*L*along-side.nu*depth*ind,v=side.v0+side.dv*L*along-side.nv*depth*ind;
   return at(u,v,surface(u,v)+lift);
  };
  // Stepped gables: blocks climbing each gable above the roof, capped white.
  if(part.kam&&form==='sadel')for(const e of [-1,1]){
   const steps=6,wide=b/steps;
   for(const side of [-1,1])for(let k=0;k<steps;k++){
    const v=side*(b-(k+.5)*wide),h=top+rise*(k+1)/steps,p=at(e*(a-.1),v,0);
    out.box(p[0],top-.2,p[2],.4,h-top+.55,wide+.02,angle,wallColour,0);
    out.box(p[0],h+.35,p[2],.52,.14,wide+.12,angle,'#e8e6de');
   }
  }
  for(const q of (house.ovenlys||[]).filter(q=>q.floej===index))for(const t of q.x){
   const L=walls[q.side].length,half=q.b/2/L,depth=walls[q.side].k%2===0?b:hip||b,step=q.h/2/Math.hypot(depth,rise||1);
   const quad=(t0,t1,i0,i1,lift,colour)=>out.face([onRoof(q.side,t0,i0,lift),onRoof(q.side,t1,i0,lift),onRoof(q.side,t1,i1,lift),onRoof(q.side,t0,i1,lift)],colour,-1);
   quad(t-half-.06/L,t+half+.06/L,q.ind-step-.02,q.ind+step+.02,.05,q.moerk?'#55585a':'#e4e3dc');
   quad(t-half,t+half,q.ind-step,q.ind+step,.08,q.moerk?'#3a454b':'#a9bcc4');
   if(q.dobbelt)quad(t-.05/L,t+.05/L,q.ind-step,q.ind+step,.1,'#55585a');
   counts.ovenlys++;
  }
  for(const q of (house.skorstene||[]).filter(q=>q.floej===index)){
   const p=onRoof(q.side,q.x,q.ind),size=q.b,high=q.h;
   out.box(p[0],p[1]-.6,p[2],size,high+.6,size*.75,angle,q.farve,CELL.brick);
   if(!plain)out.box(p[0],p[1]+high,p[2],size+.14,.1,size*.75+.14,angle,shade(q.farve,.75));
   if(!plain)for(const e of [-.22,.22])out.box(p[0]+e*size*c,p[1]+high+.1,p[2]-e*size*s,.2,.22,.2,angle,'#8b5a45');
   counts.skorstene++;
  }
  for(const q of (house.altaner||[]).filter(q=>q.floej===index))parts.balcony(out,walls[q.side],floor,q,counts);
  for(const q of (house.kviste||[]).filter(q=>q.floej===index))parts.dormer(out,CELL,walls[q.side],q,{b,top,rise,surface,at,tone,skin,colour:wallColour,thatch},counts);
  for(const q of (house.tilbygninger||[]).filter(q=>q.floej===index))parts.annex(out,CELL,walls[q.side],q,{floor,base,cell:cell(material),tone,skin,plinth:house.sokkel},counts);
 }
 // A dormer standing on the slope over one wall: flat lid, small gable, or an
 // eyebrow lifted out of thatch.
 parts.dormer=(out,CELL,side,q,{b,top,rise,at,surface,tone,skin,colour},counts)=>{
  const L=side.length,half=q.b/2/L,front=-b*.22,low=top+rise*.22+.05,high=low+q.h;
  const back=-Math.min(b,b*(high-top)/(rise||1));
  const p=(t,h,o)=>side.p(t,h,o);
  if(q.type==='oeje'){
   const n=10,arc=(i,o,lift)=>p(q.x-half*Math.cos(i*PI/n),low+q.h*Math.sin(i*PI/n)+lift,o);
   const meet=i=>{const h=low+q.h*Math.sin(i*PI/n)+.25,o=-Math.min(b,b*(h+.5-top)/rise);return p(q.x-half*1.35*Math.cos(i*PI/n),Math.min(top+rise,h+.5),o);};
   for(let i=0;i<n;i++){
    out.face([p(q.x,low,front+.01),arc(i+1,front+.01,0),arc(i,front+.01,0)],'#d9d4c4',-1);
    out.face([arc(i,front+.3,.18),arc(i+1,front+.3,.18),meet(i+1),meet(i)],tone,skin);
    out.face([arc(i+1,front+.3,.18),arc(i,front+.3,.18),arc(i,front,0),arc(i+1,front,0)],shade(tone,.6),skin);
   }
   rect(out,side,q.x-.35/L,q.x+.35/L,low+.08,low+q.h*.7,GLASS,front+.04);
   rect(out,side,q.x-.03/L,q.x+.03/L,low+.08,low+q.h*.7,FRAME,front+.05);
  }else if(q.type==='toende'){
   // A barrel vault in zinc: upright cheeks, then half a round over them.
   const n=plain?6:10,spring=low+q.h*.45,zinc=q.farve||'#a3a9ad';
   const rim=i=>[q.x-half*Math.cos(i*PI/n),spring+q.h*.55*Math.sin(i*PI/n)];
   const meet=(t,h)=>p(t,h,-Math.max(0,Math.min(b,b*(h-top)/(rise||1))));
   rect(out,side,q.x-half,q.x+half,low,spring,'#e9e7df',front);
   for(let i=0;i<n;i++){
    const [t0,h0]=rim(i),[t1,h1]=rim(i+1);
    out.face([p(q.x,spring,front),p(t1,h1,front),p(t0,h0,front)],'#e9e7df',-1);
    out.face([p(t0,h0,front+.2),p(t1,h1,front+.2),meet(t1,h1),meet(t0,h0)],i%2?shade(zinc,.93):zinc,CELL.seam);
    out.face([p(t1,h1,front+.2),p(t0,h0,front+.2),p(t0,h0,front),p(t1,h1,front)],shade(zinc,.7),-1);
   }
   for(const [t,flip] of [[q.x-half,0],[q.x+half,1]]){
    const r=[meet(t,spring),p(t,low,front),p(t,spring,front)];out.face(flip?[r[1],r[0],r[2]]:r,shade(zinc,.8),-1);
   }
   parts.window(out,side,q.x,low+.2,{b:q.b*.62,h:q.h*.62,fag:2},front+.01);
  }else{
   const t0=q.x-half,t1=q.x+half;
   rect(out,side,t0,t1,low,high,'#e9e7df',front);
   for(const [t,flip] of [[t0,0],[t1,1]]){
    const r=[p(t,high,back),p(t,low,front),p(t,high,front)];out.face(flip?[r[1],r[0],r[2]]:r,'#8a8d8e',-1);
   }
   parts.window(out,side,q.x,low+.2,{b:q.b*.66,h:q.h-.35,fag:2},front);
   const lip=.12/L;
   if(q.type==='sadel'){
    const apex=high+q.b*.3;
    out.face([p(t0,high,front),p(t1,high,front),p(q.x,apex,front)],'#e9e7df',-1);
    out.face([p(t0-lip,high,front+.18),p(q.x,apex+.06,front+.18),p(q.x,apex+.06,back),p(t0-lip,high,back)],'#8d9195',CELL.seam);
    out.face([p(q.x,apex+.06,front+.18),p(t1+lip,high,front+.18),p(t1+lip,high,back),p(q.x,apex+.06,back)],'#8d9195',CELL.seam);
   }else out.face([p(t0-lip,high+.04,front+.18),p(t1+lip,high+.04,front+.18),p(t1+lip,high+.14,back),p(t0-lip,high+.14,back)],'#8d9195',CELL.seam);
  }
  counts.kviste++;counts.vinduer+=q.vinduer||0;
 };
 // A balcony: a slab at `z` above the floor with a rail on its three free
 // sides. With no depth to speak of it is the rail round a flat roof.
 parts.balcony=(out,side,floor,{x,b,z,dybde=1.2,farve='#4b5055'},counts)=>{
  const L=side.length,t0=x-b/2/L,t1=x+b/2/L,y=floor+z,deep=Math.max(.06,dybde);
  slab(out,side,t0,t1,y-.16,y,deep,'#c6c4bd');
  counts.altaner=(counts.altaner||0)+1;
  if(plain){rect(out,side,t0,t1,y+.55,y+1,farve,deep);return;}
  const rim=[side.p(t0,y+1,0),side.p(t0,y+1,deep),side.p(t1,y+1,deep),side.p(t1,y+1,0)];
  for(let i=0;i<3;i++)out.spar(rim[i],rim[i+1],.07,farve);
  const posts=Math.max(2,Math.round(b/.6));
  for(let i=0;i<=posts;i++){const t=t0+(t1-t0)*i/posts;out.spar(side.p(t,y,deep),side.p(t,y+1,deep),.05,farve);}
  for(const t of [t0,t1])out.spar(side.p(t,y,deep/2),side.p(t,y+1,deep/2),.05,farve);
 };

 // A lower building against one wall: porch, bay, stair tower or lean-to.
 parts.annex=(out,CELL,side,q,{floor,base,cell,tone,skin,plinth},counts)=>{
  const L=side.length,t0=q.x-q.b/2/L,t1=q.x+q.b/2/L,D=q.dybde,top=floor+q.h,colour=q.farve;
  const p=(t,h,o)=>side.p(t,h,o);
  panel(out,side,t0,t1,floor,top,colour,cell,D);
  rect(out,side,t0,t1,base,floor,plinth.farve,D);
  for(const [t,flip] of [[t0,0],[t1,1]]){
   const r=[p(t,base,0),p(t,base,D),p(t,top,D),p(t,top,0)];out.face(flip?[r[1],r[0],r[3],r[2]]:r,colour,cell);
  }
  const lip=.18/L,o=D+.18;
  if(q.tag==='flad')out.face([p(t0-lip,top+.06,o),p(t1+lip,top+.06,o),p(t1+lip,top+.1,0),p(t0-lip,top+.1,0)],tone,CELL.seam);
  else if(q.tag==='ensidig')out.face([p(t0-lip,top,o),p(t1+lip,top,o),p(t1+lip,top+D*.3,0),p(t0-lip,top+D*.3,0)],tone,skin);
  else if(q.tag==='valm'){
   const tip=p(q.x,top+q.b*.32,D*.45),c=[p(t0-lip,top,o),p(t1+lip,top,o),p(t1+lip,top,-.2),p(t0-lip,top,-.2)];
   for(let k=0;k<4;k++)out.face([c[k],c[(k+1)%4],tip],k%2?shade(tone,.9):tone,skin);
  }else{
   const apex=top+q.b*.3;
   out.face([p(t0,top,D),p(t1,top,D),p(q.x,apex,D)],colour,cell);
   out.face([p(t0-lip,top,o),p(q.x,apex+.05,o),p(q.x,apex+.05,0),p(t0-lip,top,0)],tone,skin);
   out.face([p(q.x,apex+.05,o),p(t1+lip,top,o),p(t1+lip,top,0),p(q.x,apex+.05,0)],tone,skin);
  }
  const front={...side,p:(t,h,o=0)=>side.p(t0+(t1-t0)*t,h,D+o),length:q.b};
  for(const row of q.vinduer||[])for(const t of row.x){parts.window(out,front,t,floor+row.z,row);counts.vinduer++;}
  for(const d of q.doere||[]){parts.door(out,front,d.x,floor+(d.z||0),d);counts.doere++;}
  if(q.sidedoer){
   // A door in the end of the annex that faces the given way.
   const d=q.sidedoer,end=sideOf(side,d.ende),u=end>0?t1:t0;
   const w={p:(t,h,o=0)=>side.p(u+end*o/L,h,D*(end>0?1-t:t)),length:D};
   parts.door(out,w,.5,floor,d);counts.doere++;
  }
  counts.tilbygninger++;
 };
 // Which end of a wall (-1 left, 1 right) faces the compass letter.
 function sideOf(side,letter){
  const p=side.p(1,0,0),q=side.p(0,0,0),dir={N:[0,1],E:[1,0],S:[0,-1],W:[-1,0]}[letter];
  return (p[0]-q[0])*dir[0]-(p[2]-q[2])*dir[1]>0?1:-1;
 }
 // A house read only roughly (data/husfabrik/grov) says what kind it is, its
 // colours, storeys and how many chimneys, dormers, roof windows and gates it
 // has. Where the openings sit is guessed from the kind and the real length of
 // each wall. `gap` is metres between windows along the long sides and the
 // ends (0: none); `w` is a window: width, height, sill (from the eaves if
 // negative); `every` is metres between doors.
 const KINDS={
  hus:{gap:[2.6,3.4],w:[1.1,1.2,.9]},sommer:{gap:[2.9,3.6],w:[1.6,1.4,.6]},
  blok:{gap:[2.3,4],w:[1.1,1.3,.9],every:11},laenge:{gap:[3.8,6],w:[.8,.7,1.1],every:16},
  butik:{gap:[3.2,5],w:[2.2,1.8,.5]},hal:{gap:[6,0],w:[1.6,.6,-1.1]},
  skur:{gap:[0,0],w:null},blind:{gap:[0,0],w:null}
 };
 // Sheds and the smallest houses: among the others from afar the cheap simple
 // house is enough for them; close to they are built in full like the rest.
 const SLIGHT=130;
 const slight=(r,parts)=>!!r.k&&(!KINDS[r.k].w||parts.reduce((sum,v,k)=>k%4===2?sum+v*parts[k+1]:sum,0)<SLIGHT);
 const along=(n,from=0,to=1)=>Array.from({length:n},(_,i)=>Math.round((from+(to-from)*(i+.5)/n)*1000)/1000);
 // The guessed openings, wing by wing, from the boxes the game builds.
 function rules(house,boxes,angle,eaves){
  const r=house.grov,kind=KINDS[r.k],out={...house,floeje:[],skorstene:[],kviste:[],ovenlys:[],...r.al&&{altaner:[]}};
  boxes.forEach(([,,w,d],index)=>{
   let turn=angle;if(d>w){[w,d]=[d,w];turn+=PI/2;}
   const c=Math.cos(turn),s=Math.sin(turn),sides={},keys=[[s,-c],[c,s],[-s,c],[-c,-s]].map(v=>faces(...v));
   // The long walls are the first and third.
   const front=[0,2].find(k=>keys[k]===r.do)??0;
   keys.forEach((key,k)=>{
    const long=k%2===0,L=long?w:d,side=sides[key]={},gap=kind.gap[long?0:1];
    const doors=index===0&&k===front&&r.k!=='blind'?Math.max(1,Math.round(L/(kind.every||99))):0;
    const gates=index===0?r.p?.[key]||0:0;
    if(gates){const h=Math.max(1.8,Math.min(3.2,eaves-.4)),b=Math.min(3,L/gates*.6);side.porte=along(gates).map(x=>({x,b,h}));}
    if(doors&&!gates&&L>2)side.doere=along(doors,.06,.94).map(x=>({x,b:1,h:Math.min(2.1,eaves-.2)}));
    if(!kind.w||!gap||L<2.4||gates)return;
    let [b,h,z]=kind.w;
    const floors=z<0?1:Math.max(1,Math.min(Math.floor(r.e),Math.round(eaves/2.2))),storey=eaves/floors;
    if(z<0)z+=eaves;else{z=Math.min(z,storey*.35);h=Math.min(h,storey-z-.25);}
    if(h<.4||z<0)return;
    const n=Math.max(1,Math.round(L/gap)),x=along(n);
    side.vinduer=Array.from({length:floors},(_,f)=>({x:f||!side.doere?x:x.filter(t=>side.doere.every(q=>Math.abs(t-q.x)*L>(b+q.b)/2+.2)),b,h,z:f*storey+z,fag:b>.9?2:1}));
   });
   // A gable window under the ridge of a house with a storey and a half.
   if(r.e%1&&(kind===KINDS.hus||kind===KINDS.sommer))for(const k of [1,3]){const side=sides[keys[k]];(side.vinduer||=[]).push({x:[.5],b:.9,h:.9,z:eaves+.2,fag:2});}
   out.floeje.push({sider:sides});
   // `al`: balconies along both long walls, on every floor but the ground.
   if(r.al&&kind.w)for(const k of [0,2]){
    const L=w,n=Math.round(L/6),floors=Math.max(1,Math.min(Math.floor(r.e),Math.round(eaves/2.2)));
    for(let f=1;f<floors;f++)for(const x of along(n,.04,.96))out.altaner.push({floej:index,side:keys[k],x,b:Math.min(3.4,L/n*.72),z:f*eaves/floors,dybde:1.2,farve:'#8f9ca3'});
   }
   if(index)return;
   const long=key=>[0,2].some(k=>keys[k]===key)?key:keys[front];
   for(const [n,x] of along(r.sk||0,.08,.92).entries())out.skorstene.push({floej:0,side:keys[front],x,ind:r.t[0]==='fladt'?.5:.97,b:.6,h:n?.8:.9,farve:'#96695a'});
   for(const [key,n] of Object.entries(r.kv||{}))for(const x of along(n,.08,.92))out.kviste.push({floej:0,side:long(key),x,b:Math.min(1.5,w/n*.7),h:1.1,type:'flad',vinduer:1});
   for(const [key,n] of Object.entries(r.ov||{}))out.ovenlys.push({floej:0,side:long(key),x:along(n,.1,.9),ind:.45,b:.8,h:1});
  });
  return out;
 }
 // The whole house. `boxes` are [x,y,w,d] in the writer's own metres.
 function house(out,CELL,description,boxes,angle,{eaves,ridge,level,far=false}){
  plain=far;
  const counts={vinduer:0,doere:0,porte:0,skorstene:0,kviste:0,gavlkviste:0,ovenlys:0,tilbygninger:0};
  // A description may split the house into wings of its own, as shares of the first box.
  if(description.floeje_rammer){
   const [x,y,w,d]=boxes[0],c=Math.cos(angle),s=Math.sin(angle);
   boxes=description.floeje_rammer.map(([u,v,p,q])=>[x+u*w*c-v*d*s,y+u*w*s+v*d*c,p*w,q*d]);
  }
  if(description.grov)description=rules(description,boxes,angle,eaves);
  const main=Math.max(...boxes.map(([,,w,d])=>Math.min(w,d)));
  boxes.forEach(([x,y,w,d],index)=>wing(out,CELL,description,index,{x,y,w,d,angle,main,eaves,ridge,...level(x,y,w,d)},counts));
  return counts;
 }
 // A described house is stored short (data/husfabrik/laesninger, and the same in
 // assets/house-details.js): rows as lists in a fixed order. This is the only
 // place that knows the order.
 const spread=x=>typeof x==='number'&&Number.isInteger(x)&&x>0?Array.from({length:x},(_,k)=>Math.round((k+.5)/x*1000)/1000):x;
 const rows=list=>list.map(([x,b,h,z,more])=>({x:spread(x),b,h,z,...more}));
 const doors=list=>list.map(([x,b,h,more])=>({x,b,h,...more}));
 function side({w,d,p,...rest}){
  const out={...rest};
  if(w)out.vinduer=rows(w);
  if(d)out.doere=doors(d);
  if(p)out.porte=p.map(([x,b,h,farve])=>({x,b,h,...farve&&{farve}}));
  return out;
 }
 function unpack(r){
  if(r.k)return {vaeg:{farve:r.v[0],materiale:r.v[1]},sokkel:{h:.3,farve:'#6f6a62'},etager:r.e,tag:{form:r.t[0],farve:r.t[1],materiale:r.t[2]},floeje:[],grov:r};
  const out={vaeg:{farve:r.v[0],materiale:r.v[1]},sokkel:{h:r.so[0],farve:r.so[1]},etager:r.e,tag:{form:r.t[0],farve:r.t[1],materiale:r.t[2],...r.th},
   floeje:r.f.map(wing=>{const {N,NE,E,SE,S,SW,W,NW,...rest}=wing,sider={};for(const [key,v] of Object.entries({N,NE,E,SE,S,SW,W,NW}))if(v)sider[key]=side(v);return {...rest,sider};})};
  out.skorstene=(r.sk||[]).map(([floej,side,x,ind,b,h,farve])=>({floej,side,x,ind,b,h,farve}));
  out.kviste=(r.kv||[]).map(([floej,side,x,b,h,type,vinduer])=>({floej,side,x,b,h,type,vinduer}));
  out.ovenlys=(r.ov||[]).map(([floej,side,x,ind,b,h,more])=>({floej,side,x:[].concat(spread(x)),ind,b,h,...more}));
  if(r.gk)out.gavlkviste=r.gk;
  if(r.al)out.altaner=r.al.map(([floej,side,x,b,z,dybde,farve])=>({floej,side,x,b,z,...dybde!==undefined&&{dybde},...farve&&{farve}}));
  if(r.tb)out.tilbygninger=r.tb.map(({w,d,...a})=>({...a,...w&&{vinduer:rows(w)},...d&&{doere:doors(d)}}));
  if(r.tf)out.tagfelter=r.tf;
  if(r.r)out.floeje_rammer=r.r;
  return out;
 }
 // Puts each house's close version in the place of its simple one when the
 // player is near, and back again behind him. The simple house is part of one
 // big mesh: its triangles are folded to nothing meanwhile. All the close
 // houses are one mesh, so that they cost one draw call however many they are.
 function near(list,simple,group,x,y,on){
  let changed=false;
  for(const house of list){
   const close=on&&Math.hypot(house.x-x,house.y-y)<g.TackHouseParts.REACH;
   if(close===!!house.shown)continue;
   const index=simple.geometry.index,array=index.array;
   house.shown=close;changed=true;
   if(close){
    if(!house.built)house.built=house.make();
    house.kept=array.slice(house.from,house.to);array.fill(array[house.from],house.from,house.to);
   }else array.set(house.kept,house.from);
   index.needsUpdate=true;
  }
  if(changed)join(list,simple,group);
  return changed;
 }
 function join(list,simple,group){
  const shown=list.filter(h=>h.shown).map(h=>h.built);
  let mesh=list.mesh;
  if(mesh){mesh.visible=false;if(!shown.length)return;group.remove(mesh);mesh.geometry.dispose();}
  if(!shown.length)return;
  const first=shown[0].geometry,geometry=new first.constructor();
  for(const [name,{itemSize,normalized,array}] of Object.entries(first.attributes)){
   const all=new array.constructor(shown.reduce((n,m)=>n+m.geometry.attributes[name].array.length,0));
   let at=0;for(const m of shown){const a=m.geometry.attributes[name].array;all.set(a,at);at+=a.length;}
   geometry.setAttribute(name,new first.attributes[name].constructor(all,itemSize,normalized));
  }
  if(first.index){
   const all=[];let base=0;
   for(const m of shown){for(const i of m.geometry.index.array)all.push(i+base);base+=m.geometry.attributes.position.count;}
   geometry.setIndex(all);
  }
  geometry.computeBoundingSphere();
  mesh=list.mesh=new shown[0].constructor(geometry,shown[0].material);
  mesh.name='Huse tæt på';mesh.castShadow=shown[0].castShadow;mesh.receiveShadow=shown[0].receiveShadow;
  mesh.layers.mask=simple.layers.mask;group.add(mesh);
 }
 g.TackHouseParts={house,parts,near,unpack,rules,slight,KINDS,REACH:110};
 if(typeof module!=='undefined'&&module.exports)module.exports=g.TackHouseParts;
})(typeof globalThis!=='undefined'?globalThis:this);
