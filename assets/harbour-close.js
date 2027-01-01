/* Close-up detail of the true-size harbours on High and Ultra: sills, lintels
 * and door steps, gutters and downpipes, coping, wales and tyres along the
 * quays, round bollards, rails, fenders and lines on the moored boats, and
 * the small parts of the parked cars.
 * Geometry only, in squares of ground that are built when the player first
 * comes near and hidden again behind him. x east, z south, y up. Metres. */
(function(g){
 'use strict';
 const PI=Math.PI,hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
 // Side of a square, and how far from the player a square is still drawn,
 // measured to its middle.
 const SIDE=32,REACH=62;
 // Openings painted on each texture cell, in its 128 pixels:
 // left, top, width, height.
 const WINDOWS={1:[[39,27,50,68]],21:[[37,31,54,62]],9:[[36,21,56,78]],11:[[73,13,42,46]],12:[[37,29,54,54]],22:[[21,19,38,90],[71,19,38,90]]};
 const DOORS={2:[38,26,52,102],24:[36,24,56,104],13:[22,24,84,104],3:[38,24,52,84]};
 const STONE='#cfc9bb',FRAME='#efece2',ZINC='#737a7d',TIMBER='#6e5c45',IRON='#26292b',TYRE='#1b1c1e',ROPE='#d6ccb0',STEEL='#c3c8ca';

 // A slab standing proud of a wall. `p(t,h,out)` is a point on the wall.
 function slab(out,p,t0,t1,h0,h1,deep,color){
  const q=(t,h,o)=>p(t,h,o);
  out.face([q(t0,h0,deep),q(t1,h0,deep),q(t1,h1,deep),q(t0,h1,deep)],color);
  out.face([q(t0,h1,deep),q(t1,h1,deep),q(t1,h1,0),q(t0,h1,0)],color);
  out.face([q(t0,h0,0),q(t1,h0,0),q(t1,h0,deep),q(t0,h0,deep)],color);
  out.face([q(t0,h0,0),q(t0,h0,deep),q(t0,h1,deep),q(t0,h1,0)],color);
  out.face([q(t1,h0,deep),q(t1,h0,0),q(t1,h1,0),q(t1,h1,deep)],color);
 }
 function opening(out,{from,to,top,cell},seed){
  const dx=to[0]-from[0],dz=to[2]-from[2],width=Math.hypot(dx,dz)||1,floor=from[1],storey=top-floor;
  const nx=-dz/width,nz=dx/width,p=(t,h,o)=>[from[0]+dx*t+nx*o,h,from[2]+dz*t+nz*o];
  const t=x=>x/128,h=y=>top-storey*Math.max(0,Math.min(1,(y/128-.02)/.96));
  for(const [x,y,w,hh] of WINDOWS[cell]||[]){
   const l=t(x),r=t(x+w),high=h(y),low=h(y+hh),lip=.05/width;
   slab(out,p,l-lip*2,r+lip*2,low-.08,low,.11,STONE);
   slab(out,p,l-lip,r+lip,high,high+.09,.07,cell===9||cell===22?STONE:FRAME);
   slab(out,p,l-lip,l,low,high,.05,FRAME);slab(out,p,r,r+lip,low,high,.05,FRAME);
   // A few windows stand with flowers on the sill.
   if(hash(seed+x)<.12&&low-floor<1.6){
    slab(out,p,l,r,low,low+.13,.14,'#7b4a38');
    for(let k=0;k<4;k++)slab(out,p,l+(r-l)*(k+.1)/4,l+(r-l)*(k+.85)/4,low+.13,low+.2+.07*hash(seed+k),.12,k%2?'#4f7a3c':hash(seed)<.5?'#b8403a':'#d9b9c4');
   }
  }
  const door=DOORS[cell];
  if(door){
   const [x,y,w]=door,l=t(x),r=t(x+w),high=h(y),lip=.07/width;
   slab(out,p,l-lip*3,r+lip*3,high+.02,high+.13,.3,cell===3?TIMBER:'#8d9093');
   slab(out,p,l-lip,l,floor,high,.07,FRAME);slab(out,p,r,r+lip,floor,high,.07,FRAME);
   if(cell!==3){
    slab(out,p,l-lip*2,r+lip*2,floor-.14,floor+.03,.42,'#9b968b');
    slab(out,p,l+(r-l)*.72,l+(r-l)*.8,floor+.98,floor+1.06,.09,'#c8a85a');
   }
  }
 }
 function roof(out,r,seed){
  const {x,y,at,w,d,angle,top,base,rise,over,drop,tone}=r,a=w/2,b=d/2,eave=top-drop;
  if(r.roof===4)return;
  for(const v of [-1,1]){
   out.spar(at(-a-over,v*(b+over+.06),eave-.02),at(a+over,v*(b+over+.06),eave-.02),.13,ZINC);
   out.spar(at(-a-over,v*(b+over-.03),eave-.14),at(a+over,v*(b+over-.03),eave-.14),.11,FRAME);
   // A downpipe at one end of each gutter, bent in under the eaves.
   const u=(hash(seed+v)<.5?-1:1)*(a-.16);
   out.spar(at(u,v*(b+over),eave-.08),at(u,v*(b+.07),eave-.45),.07,ZINC);
   out.spar(at(u,v*(b+.07),eave-.45),at(u,v*(b+.07),base+.35),.08,ZINC);
  }
  // Ridge tiles, along the shorter ridge of a half-hipped roof.
  const ridge=w-2*(r.hip||0),n=Math.max(1,Math.round(ridge/1.1));
  for(let i=0;i<n;i++){
   const u=-ridge/2+ridge*i/n,s=u+ridge/n-.04;
   out.spar(at(u,0,top+rise+.02+.015*(i%2)),at(s,0,top+rise+.02+.015*(i%2)),.19,tone);
  }
 }
 // Eight sides round an upright.
 function post(out,x,z,low,high,r,color,lid=r){
  const ring=(q,h)=>Array.from({length:8},(_,i)=>[x+q*Math.cos(-i*PI/4),h,z+q*Math.sin(-i*PI/4)]);
  const a=ring(r,low),b=ring(lid,high);
  for(let i=0;i<8;i++){const j=(i+1)%8;out.face([a[j],a[i],b[i],b[j]],color);out.face([b[j],b[i],[x,high,z]],color);}
 }
 // A tyre hung against a wall: `p(u,h,o)` is along the wall, up and out.
 function tyre(out,p,h,seed){
  const ring=(r,o)=>Array.from({length:10},(_,i)=>p(r*Math.cos(i*PI/5),h+r*Math.sin(i*PI/5),o));
  const rim=ring(.5,.3),face=ring(.44,.43),bore=ring(.2,.41),back=ring(.18,.31);
  for(let i=0;i<10;i++){
   const j=(i+1)%10;
   out.face([rim[i],rim[j],face[j],face[i]],'#2b2e31');out.face([face[i],face[j],bore[j],bore[i]],'#43474a');out.face([bore[i],bore[j],back[j],back[i]],'#101112');
  }
  for(const u of [-.22,.22])out.spar(p(u,h+.36,.4),p(u*1.15,1.55,.2),.035,IRON);
 }
 // One stretch of quay between `run` and `end` metres along a face.
 function quay(out,q,run,end,info){
  const {at,len,angle}=q,{deck,tyres,landing}=info;
  // The face of the quay is wound to show to the water; `o` is out from it.
  const p=(s,h,o)=>at(s/len,h,o);
  // The parts of a stretch from a to b that the ferry's ramp leaves standing.
  const ground=s=>{const c=p(s,0,0);return {x:c[0],y:-c[2]};};
  const beside=(a,b)=>landing?landing.open(ground(a),ground(b)).map(part=>part.map(c=>a+Math.hypot(c.x-ground(a).x,c.y-ground(a).y))):[[a,b]];
  // Coping stones with joints between them, over the plain kerb.
  for(let s=run;s<end-.3;s+=1.5){
   const e=Math.min(end,s+1.5)-.05,shade=['#c4bdac','#b9b2a1','#cbc4b3'][Math.floor(hash(s+len)*3)];
   for(const [a,b] of beside(s,e)){
    const c=p((a+b)/2,deck+.2,-.1);
    if(!g.SailingSlipway?.over(c[0],-c[2]))out.box(c[0],c[1],c[2],b-a,.07,.46,angle,shade);
   }
  }
  // A wale of heavy timber with the bolts that hold it.
  const wet=(s)=>{const c=p(s,0,.2);return !g.SailingSlipway?.over(c[0],-c[2])&&!g.TackFerryLanding?.within(c[0],-c[2]);};
  if(wet(run)&&wet(end)){
   for(const [a,b] of beside(run,end-.04))out.spar(p(a,deck-.38,.09),p(b,deck-.38,.09),.2,TIMBER);
   for(let s=run+.5;s<end;s+=2){const c=p(s,0,.2);if(!g.TackFerryLanding?.within(c[0],-c[2]))out.box(...p(s,deck-.43,.21),.09,.09,.04,angle,IRON);}
  }
  // Round tyres over the flat fenders, where Faaborg has them.
  if(tyres)for(let s=5;s<len-1;s+=5.5)if(s>=run&&s<end){
   const c=p(s,.6,.2);if(!g.TackFerryLanding?.within(c[0],-c[2]))tyre(out,(u,h,o)=>p(s+u,h,o),.625,s);
  }
 }
 // The nearest point of a quay edge to (x,z), if one is within `most` metres.
 function nearest(quays,x,z,most){
  let best=null,far=most;
  for(const q of quays){
   if(q.gone||q.skip)continue;
   const a=q.at(0,0),b=q.at(1,0),dx=b[0]-a[0],dz=b[2]-a[2],t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[2])*dz)/(dx*dx+dz*dz||1)));
   const px=a[0]+dx*t,pz=a[2]+dz*t,d=Math.hypot(x-px,z-pz);
   if(d<far){far=d;best=[px,pz];}
  }
  return best;
 }
 function moored(out,hull,info){
  const {at,plan,length:L,B,deck,sheer,kind,seed}=hull,line=info.rim(plan,9);
  // The edge of the deck at a share of the length from amidships.
  const edge=(u,side,up=0,inset=1)=>{
   let i=1;while(i<line.length-1&&line[i][0]<u)i++;
   const [a,v,r]=line[i-1],[b,w,s]=line[i],f=Math.max(0,Math.min(1,(u-a)/(b-a||1)));
   return at(u*L,side*(v+(w-v)*f)*B*inset,deck+(r+(s-r)*f)*sheer+up);
  };
  const h=n=>hash(seed*5.3+n),wood=h(1)<.5?'#8a6238':'#5c6266';
  out.moor(hull.moored);
  for(const side of [-1,1]){
   // Rubbing strake and toe rail round the sheer.
   for(let k=0;k<10;k++){const u=-.5+k*.098,v=u+.104;out.spar(edge(u,side,.02,1.01),edge(v,side,.02,1.01),L>9?.11:.07,wood);}
   for(const u of [-.45,.33])out.spar(edge(u-.025,side,.1,.86),edge(u+.025,side,.1,.86),.055,STEEL);
  }
  // Fenders hung over the side.
  for(const side of [-1,1])for(const u of L<7.2?[-.1]:[-.24,.02,.24])if(h(u+side)<.75){
   const [x,y,z]=edge(u,side,0,1.07);
   post(out,x,z,y-.58,y-.14,.11,h(3)<.6?'#eceae4':'#27406b',.11);
   out.spar([x,y-.14,z],edge(u,side,.05,.97),.025,ROPE);
  }
  // Lines from bow and stern to the quay, where one lies close enough.
  for(const u of [.45,-.47]){
   const cleat=edge(u,1,.06,0),ashore=nearest(info.quays,cleat[0],cleat[2],4.5);
   if(!ashore)continue;
   const side=(ashore[0]-cleat[0])*(at(0,1,0)[0]-at(0,0,0)[0])+(ashore[1]-cleat[2])*(at(0,1,0)[2]-at(0,0,0)[2])<0?-1:1,from=edge(u,side,.06,.6);
   const to=[ashore[0],info.deck+.24,ashore[1]],sag=[(from[0]+to[0])/2,(from[1]+to[1])/2-.16,(from[2]+to[2])/2];
   out.spar(from,sag,.03,ROPE);out.spar(sag,to,.03,ROPE);
  }
  // A jetty berth: lines from one end to the piles she lies between, and from
  // the other to the jetty's edge.
  const middle=at(0,0,0);
  for(const u of [.45,-.47])for(const side of [-1,1]){
   const cleat=edge(u,side,.06,0),out1=edge(u,side,0,1);let best=null,far=8;
   const across=(px,pz)=>(px-cleat[0])*(out1[0]-at(u*L,0,0)[0])+(pz-cleat[2])*(out1[2]-at(u*L,0,0)[2])>0;
   const fore=(px,pz)=>Math.hypot(px-cleat[0],pz-cleat[2])<Math.hypot(px-middle[0],pz-middle[2]);
   for(const [px,pz] of info.piles||[]){const d=Math.hypot(px-cleat[0],pz-cleat[2]);if(d<far&&across(px,pz)&&fore(px,pz)){far=d;best=[px,1.05,pz];}}
   if(!best)for(const [ax,az,bx,bz,half] of info.jetties||[]){
    const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((cleat[0]-ax)*dx+(cleat[2]-az)*dz)/(dx*dx+dz*dz||1))),px=ax+dx*t,pz=az+dz*t,d=Math.hypot(cleat[0]-px,cleat[2]-pz);
    if(d-half<3&&d>half&&fore(px,pz)){const k=(half-.15)/d;best=[px+(cleat[0]-px)*k,1.06,pz+(cleat[2]-pz)*k];break;}
   }
   if(!best)continue;
   const sag=[(cleat[0]+best[0])/2,(cleat[1]+best[1])/2-.2,(cleat[2]+best[2])/2];
   out.spar(cleat,sag,.03,ROPE);out.spar(sag,best,.03,ROPE);
  }
  if(kind===1&&L<7.2){
   // The head of the outboard. These hulls are decked or covered over, so
   // they get no thwarts or loose oars.
   out.spar(at(-.5*L-.14,0,.4),at(-.5*L-.14,0,.82),.3,'#1f2224',.75);out.spar(at(-.5*L-.1,0,.75),at(-.38*L,.04,deck+.2),.05,IRON);
   return;
  }
  // Pulpit, pushpit and the stanchions between them, on the larger boats.
  if(kind<2||kind===4){
   const stations=[-.47,-.3,-.1,.1,.28,.4];
   for(const side of [-1,1]){
    for(const u of stations)out.spar(edge(u,side,0,.93),edge(u,side,.56,.93),.035,STEEL);
    for(let k=1;k<stations.length;k++)out.spar(edge(stations[k-1],side,.56,.93),edge(stations[k],side,.56,.93),.022,STEEL);
    out.spar(edge(.4,side,.56,.93),edge(.485,side,.62,.5),.035,STEEL);
   }
   out.spar(edge(.485,-1,.62,.5),edge(.485,1,.62,.5),.035,STEEL);out.spar(edge(-.47,-1,.56,.93),edge(-.47,1,.56,.93),.035,STEEL);
  }else{
   // A working boat has a solid rail on posts.
   for(const side of [-1,1])for(let k=0;k<8;k++){
    const u=-.46+k*.11;out.spar(edge(u,side,0,.95),edge(u,side,.75,.95),.09,wood);out.spar(edge(u,side,.75,.95),edge(u+.11,side,.75,.95),.09,wood);
   }
  }
  // Anchor on the bow and a hatch on the foredeck.
  const [x,y,z]=edge(.36,1,0,0),bearing=Math.atan2(at(0,0,0)[2]-at(1,0,0)[2],at(1,0,0)[0]-at(0,0,0)[0]);
  out.box(x,y,z,.55,.08,.55,bearing,'#4a5459');
  out.spar(edge(.44,1,.08,0),edge(.515,1,.06,0),.07,ZINC);
 }

 // A parked car: mirrors, window posts, door gaps and handles, wheel arches and
 // spokes, number plates, grille and wipers. `u` forward, `v` to the side.
 function parked(out,{x,h,y,a,colour,seed}){
  const c=Math.cos(a),s=Math.sin(a),at=(u,v,z)=>[x+u*c-v*s,h+z,-(y+u*s+v*c)],DARK='#15171a',TRIM='#2a2d30';
  for(const v of [-1,1]){
   out.spar(at(.86,v*.82,.92),at(.84,v*.94,.98),.05,TRIM);
   out.box(...at(.82,v*.99,.93),.13,.13,.2,a,colour);
   for(const [u0,w0,u1,w1,size] of [[1.02,.765,.3,.625,.08],[-.45,.775,-.45,.648,.09],[-1.85,.782,-1.43,.672,.13]])out.spar(at(u0,v*w0,.9),at(u1,v*w1,1.425),size,colour);
   out.spar(at(1.02,v*.765,.905),at(-1.85,v*.782,.905),.035,TRIM);
   for(const u of [.94,-.45,-1.5])out.spar(at(u,v*.87,.5),at(u,v*.812,.92),.018,DARK);
   for(const u of [-.22,-1.27])out.box(...at(u,v*.84,.76),.17,.035,.045,a,TRIM);
   out.spar(at(.9,v*.875,.42),at(-.9,v*.875,.42),.09,TRIM);
   for(const u of [-1.32,1.32]){
    const arch=k=>at(u+.4*Math.cos(k*PI/6),v*.885,.32+.4*Math.sin(k*PI/6));
    for(let k=0;k<6;k++)out.spar(arch(k),arch(k+1),.07,TRIM);
    for(let k=0;k<5;k++){const t=k*PI*.4+seed;out.spar(at(u,v*.9,.32),at(u+.17*Math.cos(t),v*.9,.32+.17*Math.sin(t)),.032,TRIM);}
    out.box(...at(u,v*.895,.29),.07,.03,.06,a,'#cfd2d4');
   }
  }
  // Yellow-white plates front and back, a grille under the bonnet, wipers.
  for(const [u,z,k] of [[2.135,.3,1],[-2.15,.58,-1]]){
   out.face([[-k,0],[k,0],[k,.12],[-k,.12]].map(([v,w])=>at(u,v*.27,z+w)),'#e8e8e2');
   out.face([[-k,.03],[k,.03],[k,.09],[-k,.09]].map(([v,w])=>at(u+.006*k,v*.2,z+w)),'#3a3d40');
  }
  for(const z of [.47,.52,.57])out.spar(at(2.12-(z-.46)*.8+.015,-.3,z),at(2.12-(z-.46)*.8+.015,.3,z),.022,DARK);
  for(const v of [-.12,.42])out.spar(at(.99,v,.93),at(.78,v-.42,1.085),.018,DARK);
  out.spar(at(-1.2,0,1.47),at(-1.42,0,1.62),.025,DARK);
 }
 // Everything sorted into squares of ground, each built on first need.
 function plan(data){
  const squares=new Map();
  const put=(x,z,make)=>{
   const i=Math.floor(x/SIDE),j=Math.floor(z/SIDE),key=i+','+j;
   let square=squares.get(key);
   if(!square)squares.set(key,square={x:(i+.5)*SIDE,y:-(j+.5)*SIDE,jobs:[],mesh:null});
   square.jobs.push(make);
  };
  data.openings.forEach((o,i)=>put(o.from[0],o.from[2],out=>opening(out,o,i)));
  data.roofs.forEach((r,i)=>put(r.x,-r.y,out=>roof(out,r,i)));
  for(const q of data.quays){
   if(q.skip||q.bank&&q.len<.5)continue;
   for(let run=0;run<q.len;run+=12){
    const end=Math.min(q.len,run+12),c=q.at((run+end)/2/q.len,0);
    put(c[0],c[2],out=>quay(out,q,run,end,data));
   }
  }
  for(const m of data.bollards)put(m.x,-m.y,out=>{
   post(out,m.x,-m.y,m.height-.34,m.height+.1,.25,IRON,.21);post(out,m.x,-m.y,m.height+.1,m.height+.2,.33,IRON,.28);
  });
  for(const b of data.boats)put(b.moored[0],b.moored[1],out=>moored(out,b,data));
  for(const c of data.cars||[])put(c.x,-c.y,out=>parked(out,c));
  return {
   // Shows the squares within reach of (x,y) and builds those still missing.
   show(group,x,y,on){
    for(const square of squares.values()){
     const near=on&&Math.hypot(square.x-x,square.y-y)<REACH;
     if(near&&!square.mesh){
      const out=data.writer();for(const job of square.jobs)job(out);
      square.mesh=out.mesh(data.material,'Nærdetaljer');group.add(square.mesh);
     }
     if(square.mesh)square.mesh.visible=near;
    }
   },
   squares
  };
 }
 g.TackHarbourClose={plan,SIDE,REACH};
})(typeof globalThis!=='undefined'?globalThis:this);
/* What makes a shore and a harbour look used, placed from the data of any
 * true-size port: stones on the stone banks (contact.js banks) and on the mole
 * heaps, weed at the water's edge and foam, dune grass behind a bank, gulls,
 * and on every jetty a ladder and a lifebuoy at the end, cleats along the
 * sides and a board where it leaves the shore. Five meshes at the most, only
 * what is near the player, and nothing at all on Low. Stones and ladders lie
 * within what contact.js already stops a boat at. x east, z south, y up. */
(function(g){
 'use strict';
 const hash=(n,k=0)=>{const a=Math.sin(n*127.1+k*311.7+74.7)*43758.5453;return a-Math.floor(a);};
 // How far from the player each kind is drawn, and the most of it at once.
 const RANGE={stone:130,round:130,tuft:70,gull:90,part:80,ring:45,boat:110},MOST={stone:1800,round:1400,tuft:900,gull:60,part:2200,ring:140,boat:24};
 // What only one port has, read from its aerial photographs, in world metres.
 // boats: x, y, way the bow points, colour, keel up. lots: bare sand with its
 // outline, loose timber [x, y, bearing]. A port may carry its own `shore`.
 const SHORE={'faaborg-havn':{
  // The boats are dressing: where Faaborg's lie has not been seen.
  boats:[[-259.4,-38.6,-1.95,'#d8dcd6'],[-257,-39.4,-1.7,'#2f5f8a'],[-239.4,-43.9,-1.72,'#b4412f',1],[-219.9,-39.4,-.85,'#e8e2cc'],
   [153.2,-87.8,-.6,'#3d6b52'],[165.6,-73.2,-.9,'#d8dcd6',1],[168.4,-70.9,-.8,'#a8322b']],
  lots:[{line:[[-205.7,21.6],[-189.3,20.1],[-178.8,11.7],[-185.3,5.2],[-193.3,-6.7],[-201.2,-16.7],[-214.2,-6.7],[-214.7,-.8],[-210.7,10.2],[-207.7,18.1]],
   logs:[[-202.7,18.6,1.4]]}]
 },
 // The pebble beach north of Raa: boats on land, huts and the Scanian flag,
 // after photographs on Wikimedia Commons. Their exact places are not known.
 'raa':{beaches:[{from:[7030,3935],to:[7290,3680],boats:14,huts:46,flags:[.3,.75]}]},
 // Kajpromenaden: grey lamp posts along the water and yellow bollards.
 'helsingborg-norra':{promenades:[{from:[4256,9142],to:[4198,9308],every:4.2}]}
 };
 // The water's edge along a stretch: steps along from->to, and at each the
 // first dry ground looking in from the water. n points out to the water.
 function edge(from,to,step){
  const W=g.SailingWorld,len=Math.hypot(to[0]-from[0],to[1]-from[1]),ux=(to[0]-from[0])/len,uy=(to[1]-from[1])/len,out=[];
  const at=k=>[from[0]+(to[0]-from[0])*k,from[1]+(to[1]-from[1])*k];
  const wet=side=>[.25,.5,.75].reduce((sum,k)=>{const [x,y]=at(k);return sum+W.heightAt(x-uy*side*30,y+ux*side*30);},0);
  const side=wet(1)<wet(-1)?1:-1,nx=-uy*side,ny=ux*side;
  for(let i=0;i*step<=len;i++){
   const [x,y]=at(i*step/len);
   for(let d=45;d>-45;d-=.5)if(W.heightAt(x+nx*d,y+ny*d)>.02){if(d<45)out.push({x:x+nx*d,y:y+ny*d,nx,ny,i});break;}
  }
  return out;
 }
 // Is the boat by a stretch of this port's shore that reaches beyond the port?
 function near(port,x,y){
  const own=port.shore||SHORE[port.id]||{};
  return [...own.beaches||[],...own.promenades||[]].some(({from:[a,b],to:[u,v]})=>{
   const t=Math.max(0,Math.min(1,((x-a)*(u-a)+(y-b)*(v-b))/((u-a)**2+(v-b)**2||1)));
   return Math.hypot(x-a-(u-a)*t,y-b-(v-b)*t)<150;
  });
 }
 // Letters and figures three dots wide and five high, a row to a number.
 const FONT={0:'75557',1:'26227',2:'71747',3:'71717',4:'55711',5:'74717',6:'74757',7:'71111',8:'75757',9:'75717',
  A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',G:'34553',H:'55755'};
 // Everything a port has, worked out once. No drawing here: tests read it.
 function layout(port){
  const W=g.SailingWorld,out={stone:[],round:[],tuft:[],gull:[],part:[],ring:[],boat:[],foam:[],patch:[]};let n=0;
  if(port.shoreParts===false)return out;
  const own=port.shore||SHORE[port.id]||{};
  // Stones are of two makes, broken and water-worn, and mostly small.
  const strew=(x,y,h,r,k,more)=>out[hash(k,11)<.45?'round':'stone'].push({x,y,h,r,k,...more});
  // How far (x,y) is from the middle of the nearest dock of a kind, less its half width.
  const clear=(x,y,stone,not)=>{
   let best=Infinity;
   for(const dock of port.docks||[]){
    const [,s,path,width=s?1.45:.85]=dock;if(!!s!==stone||dock===not)continue;
    for(let i=1;i<path.length;i++){
     const [a,b]=path[i-1],dx=path[i][0]-a,dy=path[i][1]-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
     best=Math.min(best,Math.hypot(x-a-dx*t,y-b-dy*t)-width/2);
    }
   }
   return best;
  };
  // Within a mole or quay that is drawn as one closed deck.
  const decked=(x,y)=>(port.docks||[]).some(([,,path,,closed])=>{
   if(!closed)return false;
   let inside=false;
   for(let i=0,j=path.length-1;i<path.length;j=i++){const [a,b]=path[i],[u,v]=path[j];if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)inside=!inside;}
   return inside;
  });
  // Stones strewn over a slope along a line. `face(h)` is how far out from the
  // line the slope is at the height h; `land`: how far in over the ground.
  // `mole`: a heap in the water, whose stones stay off the quays and jetties.
  const slope=(ax,ay,bx,by,nx,ny,face,top,land,mole)=>{
   const len=Math.hypot(bx-ax,by-ay),steps=Math.ceil(len/.62);
   for(let i=0;i<steps;i++){
    for(let h=-.3;h<=top;h+=.34){
     const k=++n,t=(i+hash(k))/steps,d=face(h)+(hash(k,1)-.6)*.35,x=ax+(bx-ax)*t+nx*d,y=ay+(by-ay)*t+ny*d,r=.15+.47*hash(k,2)**2.4;
     if(mole&&(W.shownHeight(x,y)>.5||decked(x,y)||h>.4&&clear(x,y,false)<r))continue;
     strew(x,y,h+(hash(k,3)-.5)*.18,r,k);
     if(h>top-.34&&hash(k,4)<.02)out.gull.push({x,y,h:h+r*.7,turn:hash(k,5)*6.28});
    }
    for(let back=.6;back<land;back+=.6){
     const k=++n,t=(i+hash(k))/steps,d=face(top)-back+(hash(k,1)-.5)*.3,x=ax+(bx-ax)*t+nx*d,y=ay+(by-ay)*t+ny*d,h=W.shownHeight(x,y);
     if(h>-.1&&h<1.9)strew(x,y,h-.04,.1+.34*hash(k,2)**2,k);
    }
   }
   const a=face(0);
   if(mole&&W.shownHeight(ax+nx*a,ay+ny*a)>-.1&&W.shownHeight(bx+nx*a,by+ny*a)>-.1)return;
   out.foam.push([[ax+nx*(a+.05),ay+ny*(a+.05)],[bx+nx*(a+.05),by+ny*(a+.05)],[bx+nx*(a+.7),by+ny*(a+.7)],[ax+nx*(a+.7),ay+ny*(a+.7)]]);
  };
  for(const q of g.SailingContact.banks(port)){
   slope(q.ax,q.ay,q.bx,q.by,q.nx,q.ny,h=>2.3-(h+1.6)*.875,1.3,3.2);
   if(!q.grass)continue;
   for(let i=0;i<q.len*2.6;i++){
    const k=++n,t=hash(k),back=2.6+7*hash(k,1)**1.4,x=q.ax+(q.bx-q.ax)*t-q.nx*back,y=q.ay+(q.by-q.ay)*t-q.ny*back,h=W.shownHeight(x,y);
    if(h>.1&&h<2.2&&hash(Math.round(x/5),Math.round(y/5))<.7)out.tuft.push({x,y,h:h-.03,size:.6+.7*hash(k,2),turn:hash(k,3)*6.28});
   }
  }
  const box=(x,y,h,w,hh,d,turn,color,reach)=>out.part.push({x,y,h,w,hh,d,turn,color,reach});
  // A word painted or lettered on an upright face: (x,y) the middle of it,
  // (nx,ny) the way it faces, `dot` the size of one of its squares.
  const write=(word,x,y,h,nx,ny,dot,color,reach)=>{
   const tx=-ny,ty=nx,turn=Math.atan2(ty,tx),wide=word.length*4-1;
   [...word].forEach((letter,c)=>[...FONT[letter]].forEach((row,j)=>{
    for(let i=0;i<3;i++){
     if(!(row&4>>i))continue;
     let end=i;while(end<2&&row&4>>(end+1))end++;
     const u=(c*4+(i+end+1)/2-wide/2)*dot;
     out.part.push({x:x+tx*u,y:y+ty*u,h:h+(4-j)*dot,w:(end-i+1)*dot,hh:dot,d:.02,turn,color,reach});i=end;
    }
   }));
  };
  let lettered=0;
  for(const dock of port.docks||[]){
   const [,stone,path,width=stone?1.45:.85,closed,floating]=dock;
   if(closed)continue;
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b);if(len<1)continue;
    const c=(u-a)/len,s=(v-b)/len,turn=Math.atan2(v-b,u-a);
    if(stone){
     // The drawn heap: .7 m out at 1.35 m up, width/2+1.8 m at 2 m down.
     for(const side of [-1,1])slope(a,b,u,v,-s*side,c*side,h=>.7+(width/2+1.1)*(1.35-h)/3.35,1,0,true);
     continue;
    }
   }
   if(stone||path.length<2)continue;
   const total=path.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-path[i-1][0],p[1]-path[i-1][1]):0,0);
   if(total<15||floating&&total<25)continue;
   // Ladder and buoy at an end that stands free in the water: not one that
   // runs ashore, onto a mole or into another jetty. The deeper one is chosen.
   const ends=[[path[0],path[1]],[path[path.length-1],path[path.length-2]]].sort((p,q)=>W.heightAt(...p[0])-W.heightAt(...q[0]));
   const free=([[x,y],[u,v]])=>{const d=Math.hypot(x-u,y-v)||1,px=x+(x-u)/d*.5,py=y+(y-v)/d*.5;
    return W.heightAt(px,py)<-.3&&clear(px,py,false,dock)>.3&&clear(px,py,true)>1;};
   // A floating deck is too low for a ladder, a buoy stand and a board.
   const outer=floating?null:ends.find(free);
   if(outer){
    const [[ex,ey],[fx,fy]]=outer,back=Math.hypot(ex-fx,ey-fy),ox=(ex-fx)/back,oy=(ey-fy)/back,turn=Math.atan2(oy,ox);
    // p metres out from the end of the jetty, q metres to the side of its middle.
    const end=(p,q,h,w,hh,d,color)=>box(ex+ox*p-oy*q,ey+oy*p+ox*q,h,w,hh,d,turn,color);
    for(const q of [-.24,.24])end(.07,q,-.5,.06,2,.06,'#c3c8ca');
    for(let h=-.3;h<1.1;h+=.3)end(.07,0,h,.05,.04,.5,'#c3c8ca');
    end(-.35,width/2-.3,1.03,.09,1.15,.09,'#e4e6dc');
    for(const [h,q,w,hh] of [[1.98,0,.44,.11],[1.55,0,.44,.11],[1.55,-.17,.11,.54],[1.55,.17,.11,.54]])end(-.29,width/2-.3+q,h,.08,hh,w,'#d8461f');
   }
   // The board stands where the other end leaves the shore, if it does.
   const root=floating?null:ends.find(e=>e!==outer&&!free(e));
   if(root){
    const [[rx,ry],[sx,sy]]=root,near=Math.hypot(sx-rx,sy-ry),ix=(sx-rx)/near,iy=(sy-ry)/near,x=rx+ix*1.2,y=ry+iy*1.2,turn=Math.atan2(iy,ix);
    if(W.shownHeight(x,y)<1&&clear(x,y,true)>0){
     for(const q of [-.34,.34])box(x-iy*q,y+ix*q,1.04,.07,1.5,.07,turn,'#6b7274');
     box(x,y,2.2,.06,.5,.85,turn,'#1f4f86');
     // The jetties are lettered in order; the real letters are not checked.
     const letter='ABCDEFGH'[lettered++%8];for(const k of [-1,1])write(letter,x+ix*.045*k,y+iy*.045*k,2.27,ix*k,iy*k,.072,'#f2f1ea');
    }
   }
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),c=(u-a)/len,s=(v-b)/len;
    for(let m=2.5;m<len-1;m+=5)for(const side of [-1,1]){
     const q=side*(width/2-.16),x=a+c*m-s*q,y=b+s*m+c*q;
     // None where the planks run ashore, over a mole or across another jetty.
     if(W.shownHeight(x,y)>.9||clear(x,y,true)<0||clear(x,y,false,dock)<0)continue;
     const top=W.jettyDeck(floating);
     box(x,y,top,.12,.08,.09,Math.atan2(v-b,u-a),'#2c3032');box(x,y,top+.07,.34,.05,.07,Math.atan2(v-b,u-a),'#2c3032');
    }
   }
  }
  // On the quays, from the same list the boats moor to: an iron ring hanging
  // on the face by each ring, and a number painted under each bollard. Quays
  // only: none on a mole (a stone dock) and none buried in the ground.
  const moles=(port.docks||[]).filter(d=>d[1]);
  const mole=(x,y)=>moles.some(([,,path,width=1.45,closed])=>{
   let inside=false;
   if(closed)for(let i=0,j=path.length-1;i<path.length;j=i++){const [a,b]=path[i],[u,v]=path[j];if((b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a)inside=!inside;}
   return inside||path.some(([u,v],i)=>{
    if(!i)return false;
    const [a,b]=path[i-1],dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));
    return Math.hypot(x-a-dx*t,y-b-dy*t)<width/2+.8;
   });
  });
  let number=0;
  for(const m of W.mooringsOf?.(port.id)||[]){
   if(m.what!=='ring'&&m.what!=='bollard'||m.ferry||m.carFerry)continue;
   const nx=Math.sin(m.angle),ny=-Math.cos(m.angle),edge=m.what==='ring'?.16:.75;
   if(W.heightAt(m.x+nx*(edge+.7),m.y+ny*(edge+.7))>-.3)continue;
   const ring=m.what==='ring',off=edge+(ring?.06:.2),along=ring?0:1.15,h=m.height-(ring?.42:1.1);
   const x=m.x+nx*off-ny*along,y=m.y+ny*off+nx*along;
   // Both ends of the ring or the number.
   if([-.45,0,.45].some(u=>mole(x-ny*u,y+nx*u)||W.shownHeight(x-ny*u,y+nx*u)>h))continue;
   if(ring)out.ring.push({x,y,h,turn:Math.atan2(nx,-ny)});
   else write(String(++number),x,y,h,nx,ny,.07,'#f2efe4',45);
  }
  for(const [x,y,a,color,over] of own.boats||[]){
   const h=W.shownHeight(x,y);
   out.boat.push({x,y,h:h+(over?.5:0),turn:a,color,over});
  }
  for(const lot of own.lots||[]){
   const xs=lot.line.map(p=>p[0]),ys=lot.line.map(p=>p[1]);
   const inside=(x,y)=>lot.line.reduce((yes,[a,b],i)=>{const [u,v]=lot.line.at(i-1);return (b>y)!==(v>y)&&x<(u-a)*(y-b)/(v-b)+a?!yes:yes;},false);
   const mid=lot.line.reduce((s,p)=>[s[0]+p[0]/lot.line.length,s[1]+p[1]/lot.line.length],[0,0]);
   out.patch.push({colour:'#cdbd97',rim:'#b0a17e',rows:[...lot.line,lot.line[0]].map(([x,y])=>[0,1,2,3,4,5,6].map(j=>[mid[0]+(x-mid[0])*j/6,mid[1]+(y-mid[1])*j/6]))});
   for(let x=Math.min(...xs);x<Math.max(...xs);x+=1.15)for(let y=Math.min(...ys);y<Math.max(...ys);y+=1.15){
    const k=++n,px=x+hash(k)*1.1,py=y+hash(k,1)*1.1;if(!inside(px,py))continue;
    const h=W.shownHeight(px,py),clump=hash(Math.round(px/4),Math.round(py/4));
    // Flat drifts and trodden patches, pebbles, and weeds in clumps.
    if(hash(k,2)<.13)out.round.push({x:px,y:py,h:h+.1,r:.6+1.1*hash(k,3),k,flat:hash(k,4)<.5?'#d5c6a0':'#b7a882'});
    else if(hash(k,2)<.5)strew(px,py,h+.1,.04+.11*hash(k,3)**2,k);
    if(clump<.34&&hash(k,5)<.55)out.tuft.push({x:px,y:py,h:h+.08,size:.4+.55*hash(k,6),turn:hash(k,7)*6.28});
   }
   for(const [x,y,a] of lot.logs||[]){
    const h=W.shownHeight(x,y),c=Math.cos(a),s=Math.sin(a);
    for(let layer=0;layer<3;layer++)for(let i=0;i<7-layer*2;i++){
     const q=(i-(6-layer*2)/2)*.46,slide=(hash(i,layer)-.5)*.8;
     out.part.push({x:x-s*q+c*slide,y:y+c*q+s*slide,h:h+layer*.3,w:4.6+hash(i,layer+3),hh:.3,d:.36,turn:a,color:['#8d8272','#7a6a55','#a19580'][(i+layer)%3]});
    }
   }
  }
  for(const b of own.beaches||[]){
   const line=edge(b.from,b.to,1);
   if(line.length>3)out.patch.push({colour:'#aaa59b',rim:'#8f9270',
    rows:line.filter((p,i)=>!(i%3)).map(p=>[.3,2,4,6,8,10,12].map(back=>[p.x-p.nx*back,p.y-p.ny*back]))});
   for(const p of line){
    const turn=Math.atan2(-p.nx,p.ny),put=(back,u)=>{const x=p.x-p.nx*back-p.ny*u,y=p.y-p.ny*back+p.nx*u;return {x,y,h:W.shownHeight(x,y)};};
    // Pebbles from the edge and up, a ragged line of weed, grass behind.
    for(let j=0;j<9;j++){const k=++n,q=put(-.3+12*hash(k)**1.3,hash(k,1)-.5);
     strew(q.x,q.y,q.h+.09,.05+.13*hash(k,2)**2,k,{pale:['#a9a6a0','#bdb8ad','#8f8c87','#b39a8c','#d2ccbd'][k%5]});}
    for(let j=0;j<2;j++){const k=++n,q=put(1.1+j*1.6+1.4*hash(k),hash(k,1)-.5);
     if(hash(k,2)<.7)out.round.push({x:q.x,y:q.y,h:q.h+.11,r:.35+.45*hash(k,3),k,flat:j?'#55472f':'#3a3421'});}
    for(let j=0;j<2;j++){const k=++n,q=put(11+9*hash(k),hash(k,1)-.5);
     if(hash(Math.round(q.x/6),Math.round(q.y/6))<.55)out.tuft.push({...q,h:q.h-.03,size:.6+.8*hash(k,2),turn:hash(k,3)*6.28});}
   }
   if(!line.length)continue;
   const seat=(k,back)=>{const p=line[Math.floor(k*(line.length-1))],x=p.x-p.nx*back,y=p.y-p.ny*back;return {x,y,h:W.shownHeight(x,y),p,sea:Math.atan2(p.ny,p.nx)};};
   for(let i=0;i<(b.boats||0);i++){
    const k=++n,q=seat((i+.5+.6*(hash(k)-.5))/b.boats,7+4*hash(k,1)),over=hash(k,2)<.3;
    out.boat.push({x:q.x,y:q.y,h:q.h+(over?.5:.18),turn:q.sea+(hash(k,3)-.5)*.5,color:['#e6e3da','#2f5f8a','#b4412f','#d8dcd6','#3d6b52'][k%5],over});
    // The launching trolley under an upright one.
    if(!over)for(const side of [-.7,.7])box(q.x-Math.sin(q.sea)*side,q.y+Math.cos(q.sea)*side,q.h,.5,.42,.16,q.sea,'#222426');
   }
   for(let i=0;i<Math.floor(line.length/(b.huts||Infinity));i++){
    const k=++n,q=seat((i+.3+.4*hash(k))*b.huts/line.length,14+3*hash(k,1)),turn=q.sea+(hash(k,2)-.5)*.3,
     wall=['#7e2d24','#2b2624','#4a3628'][k%3],c=Math.cos(turn),s=Math.sin(turn);
    box(q.x,q.y,q.h-.1,3.2,2.4,2.6,turn,wall,220);
    for(const [w,d,h,t] of [[3.5,2.9,2.3,.2],[3.5,1.9,2.5,.2],[3.5,.9,2.7,.2]])box(q.x,q.y,q.h+h,w,t,d,turn,'#3a3d40',220);
    box(q.x+c*1.62,q.y+s*1.62,q.h,.05,1.8,.9,turn,'#e4e1d6',220);
   }
   for(const k of b.flags||[]){
    const q=seat(k,9),turn=q.sea+Math.PI/2,c=Math.cos(turn),s=Math.sin(turn);
    box(q.x,q.y,q.h,.1,7,.1,0,'#e8e6e0',220);
    box(q.x+c*.8,q.y+s*.8,q.h+5.8,1.5,1,.04,turn,'#c8102e',220);
    box(q.x+c*.8,q.y+s*.8,q.h+6.2,1.5,.2,.06,turn,'#f4c300',220);box(q.x+c*.55,q.y+s*.55,q.h+5.8,.22,1,.06,turn,'#f4c300',220);
   }
  }
  for(const walk of own.promenades||[]){
   for(const p of edge(walk.from,walk.to,walk.every||4)){
    const x=p.x-p.nx*1.1,y=p.y-p.ny*1.1,h=Math.max(W.shownHeight(x,y),port.deck||1.4)-.05,turn=Math.atan2(p.ny,p.nx),post=(w,hh,up,color)=>box(x,y,h+up,w,hh,w,turn,color);
    post(.22,.9,0,'#8b9195');post(.34,.16,.9,'#d9d8cc');post(.3,.08,1.06,'#8b9195');
    if(p.i%3===1){const bx=p.x-p.nx*.5-p.ny*1.8,by=p.y-p.ny*.5+p.nx*1.8;box(bx,by,h,.34,.45,.34,turn,'#e0b21c');box(bx+p.nx*.08,by+p.ny*.08,h+.45,.56,.2,.42,turn,'#e0b21c');}
   }
  }
  return out;
 }
 // A broken or a worn stone: corners pushed in and out, the same for every
 // face that shares one.
 function rock(T,worn){
  const geometry=worn?new T.DodecahedronGeometry(1,0):new T.IcosahedronGeometry(1,0),p=geometry.getAttribute('position');
  for(let i=0;i<p.count;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),s=1+(hash(Math.round(x*9)+31*Math.round(y*9),Math.round(z*9))-.5)*(worn?.2:.6);
   p.setXYZ(i,x*s,y*s,z*s);
  }
  geometry.computeVertexNormals();return geometry;
 }
 // An open boat drawn up: 3.4 m, bow along +x, keel on the ground. Its own
 // colour comes from the instance; inside and thwarts are shaded from it.
 function dinghy(T){
  const position=[],color=[];
  const face=(points,shade)=>{for(const i of [0,1,2,0,2,3]){position.push(...points[i]);color.push(shade,shade,shade);}};
  // x, half beam at the gunwale, at the bilge, height of the gunwale.
  const rib=[[-1.6,.62,.42,.52],[-.7,.72,.5,.48],[.4,.66,.44,.5],[1.2,.4,.22,.56],[1.8,.02,.01,.66]];
  for(let i=1;i<rib.length;i++){
   const [a,aw,al,ah]=rib[i-1],[b,bw,bl,bh]=rib[i];
   for(const k of [-1,1]){
    face([[a,0,0],[b,0,0],[b,.18,k*bl],[a,.18,k*al]],.72);
    face([[a,.18,k*al],[b,.18,k*bl],[b,bh,k*bw],[a,ah,k*aw]],1);
    face([[a,ah-.05,k*aw*.9],[b,bh-.05,k*bw*.9],[b,.16,k*bl*.8],[a,.16,k*al*.8]],.55);
    face([[a,ah,k*aw],[b,bh,k*bw],[b,bh-.05,k*bw*.9],[a,ah-.05,k*aw*.9]],.4);
   }
   face([[a,.16,al*.8],[b,.16,bl*.8],[b,.16,-bl*.8],[a,.16,-al*.8]],.45);
  }
  face([[-1.6,0,0],[-1.6,.18,.42],[-1.6,.52,.62],[-1.6,.18,-.42]],.9);face([[-1.6,.52,.62],[-1.6,.52,-.62],[-1.6,.18,-.42],[-1.6,.18,-.42]],.9);
  for(const [x,w] of [[-1.1,.62],[0,.64],[.95,.45]])face([[x,.38,w],[x+.24,.38,w],[x+.24,.38,-w],[x,.38,-w]],.8);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.computeVertexNormals();return geometry;
 }
 // A gull at rest: white, grey on the back, a yellow bill and dark tail.
 function gull(T){
  const position=[],color=[],tint=new T.Color();
  const tri=(a,b,c,k)=>{tint.set(k);for(const p of [a,b,c]){position.push(...p);color.push(tint.r,tint.g,tint.b);}};
  const body=[[.17,.16,0],[-.2,.17,0],[0,.27,0],[0,.08,0],[0,.17,.09],[0,.17,-.09]];
  for(const [a,b,c,k] of [[0,2,4,'#a9b0b5'],[0,5,2,'#a9b0b5'],[1,4,2,'#8d959b'],[1,2,5,'#8d959b'],[0,4,3,'#eeeeea'],[0,3,5,'#eeeeea'],[1,3,4,'#eeeeea'],[1,5,3,'#eeeeea']])tri(body[a],body[b],body[c],k);
  const head=[.19,.3,0];
  for(const [a,b] of [[[.11,.2,.045],[.22,.19,0]],[[.22,.19,0],[.11,.2,-.045]],[[.11,.2,-.045],[.11,.2,.045]]])tri(a,b,head,'#f4f4f0');
  tri([.2,.29,.018],[.29,.27,0],[.2,.29,-.018],'#e0a52c');tri([-.16,.17,.04],[-.34,.2,0],[-.16,.17,-.04],'#33373a');
  for(const z of [-.035,.035])tri([0,.1,z],[.02,0,z],[-.02,0,z],'#c9962f');
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  geometry.computeVertexNormals();return geometry;
 }
 // A tuft of dune grass: nine thin blades leaning apart.
 function tuft(T){
  const position=[],color=[],low=new T.Color('#7d7a45'),high=new T.Color('#c2b476');
  for(let i=0;i<14;i++){
   const a=hash(i,7)*6.28,r=.16*hash(i,8),x=r*Math.cos(a),z=r*Math.sin(a),h=.28+.3*hash(i,9),w=.018;
   for(const [p,k] of [[[x-w*Math.sin(a),0,z+w*Math.cos(a)],low],[[x+w*Math.sin(a),0,z-w*Math.cos(a)],low],[[x*2.6,h,z*2.6],high]]){position.push(...p);color.push(k.r,k.g,k.b);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
  const up=new Float32Array(position.length);for(let i=1;i<up.length;i+=3)up[i]=1;
  geometry.setAttribute('normal',new T.BufferAttribute(up,3));return geometry;
 }
 function plan(T,port){
  let made=null,group=null,at0=NaN,at1=NaN;const meshes={};
  function build(parent){
   made=layout(port);group=new T.Group();group.name='Kystdele i '+port.id;parent.add(group);
   const instanced=(kind,geometry,material,name)=>{
    if(!made[kind].length)return;
    const mesh=meshes[kind]=new T.InstancedMesh(geometry,material,Math.min(MOST[kind],made[kind].length));
    mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.setColorAt(0,new T.Color(1,1,1));group.add(mesh);
   };
   const stony=new T.MeshLambertMaterial({flatShading:true});
   instanced('stone',rock(T,false),stony,'Sten og tang');
   instanced('round',rock(T,true),stony,'Runde sten');
   instanced('ring',new T.TorusGeometry(.17,.028,4,10).translate(0,-.17,0),new T.MeshLambertMaterial(),'Kajringe');
   instanced('boat',dinghy(T),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'Joller på land');
   instanced('tuft',tuft(T),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'Strandgræs');
   instanced('gull',gull(T),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),'Måger');
   instanced('part',new T.BoxGeometry(1,1,1).translate(0,.5,0),new T.MeshLambertMaterial(),'Stiger, klamper, skrift og tømmer');
   if(made.patch.length){
    // Sand and shingle laid just over the ground, another tone at the rim.
    const position=[],color=[],index=[],W=g.SailingWorld;
    for(const {rows,colour,rim} of made.patch){
     const inner=new T.Color(colour),outer=new T.Color(rim),from=position.length/3,wide=rows[0].length;
     for(const row of rows)for(const [j,[u,v]] of row.entries()){
      const tint=j===wide-1?outer:inner,grain=.9+.17*hash(position.length,3);
      position.push(u,W.shownHeight(u,v)+.09,-v);color.push(tint.r*grain,tint.g*grain,tint.b*grain);
     }
     // Faces up whichever way round the rows were drawn: one side only, or
     // the sun's map lays stripes of its own shadow on it.
     const [a0,b0,c0]=[rows[0][wide-2],rows[0][wide-1],rows[1][wide-2]],flip=(b0[0]-a0[0])*(c0[1]-a0[1])-(b0[1]-a0[1])*(c0[0]-a0[0])<0;
     for(let i=0;i<rows.length-1;i++)for(let j=0;j<wide-1;j++){
      const a=from+i*wide+j,b=a+wide,c=a+1,d=b+1;
      if(flip)index.push(a,b,c,b,d,c);else index.push(a,c,b,b,c,d);
     }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
    geometry.setIndex(index);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,new T.MeshLambertMaterial({vertexColors:true,polygonOffset:true,polygonOffsetFactor:-2}));
    mesh.name='Sand og ral';group.add(mesh);
   }
   if(made.foam.length){
    // Ragged white along the water's edge: thin in patches, breathing slowly.
    const position=[],color=[],index=[];
    for(const [k,[a,b,c,d]] of made.foam.entries()){
     const len=Math.hypot(b[0]-a[0],b[1]-a[1]),parts=Math.ceil(len/.8),mix=(p,q,t)=>[p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t];
     for(let i=0;i<parts;i++){
      const from=position.length/3,strength=hash(k*97+i)**2;if(strength<.06)continue;
      for(const [p,alpha] of [[mix(a,b,i/parts),.35+.65*strength],[mix(a,b,(i+1)/parts),.25+.6*hash(i,k)],[mix(d,c,(i+1)/parts),0],[mix(d,c,i/parts),0]]){position.push(p[0],.09,-p[1]);color.push(.92,.95,.95,alpha);}
      index.push(from,from+1,from+2,from,from+2,from+3);
     }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(position,3));geometry.setAttribute('color',new T.Float32BufferAttribute(color,4));geometry.setIndex(index);
    const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide});
    meshes.foam=new T.Mesh(geometry,material);meshes.foam.name='Skum ved sten';meshes.foam.renderOrder=2;
    meshes.foam.onBeforeRender=()=>{material.opacity=.6+.25*Math.sin(performance.now()*.0017);};
    group.add(meshes.foam);
   }
  }
  const matrix=new T.Matrix4(),at=new T.Vector3(),turn=new T.Quaternion(),roll=new T.Quaternion(),size=new T.Vector3(),axis=new T.Vector3(),tone=new T.Color();
  function fill(x,y){
   for(const kind of Object.keys(RANGE)){
    const mesh=meshes[kind];if(!mesh)continue;
    const most=mesh.instanceMatrix.count;
    let near=made[kind].filter(p=>(p.x-x)**2+(p.y-y)**2<(p.reach||RANGE[kind])**2);
    if(near.length>most)near=near.sort((p,q)=>(p.x-x)**2+(p.y-y)**2-(q.x-x)**2-(q.y-y)**2).slice(0,most);
    mesh.count=near.length;
    for(const [i,p] of near.entries()){
     at.set(p.x,p.h,-p.y);
     if(p.pale){turn.setFromAxisAngle(axis.set(0,1,0),hash(p.k,7)*6.28);size.set(p.r*1.25,p.r*.6,p.r);tone.set(p.pale);}
     else if(p.flat){turn.setFromAxisAngle(axis.set(0,1,0),hash(p.k,7)*6.28);size.set(p.r*1.3,.02,p.r*.8);tone.set(p.flat);}
     else if(kind==='stone'||kind==='round'){
      axis.set(hash(p.k,5)-.5,1,hash(p.k,6)-.5).normalize();turn.setFromAxisAngle(axis,hash(p.k,7)*6.28);size.set(p.r*(.95+.5*hash(p.k,12)),p.r*(.55+.5*hash(p.k,8)),p.r*(.8+.35*hash(p.k,13)));
      // Weed on what the water reaches, pale granite above, a few reddish.
      // Grey, pale and red granite, dark basalt, buff flint; each its own shade.
      const kindOf=hash(p.k,9);
      tone.set(p.h<.06?(kindOf<.6?'#28361f':'#3b3c2a'):p.h<.3?(kindOf<.5?'#5b5a4a':'#6b6656'):
       kindOf<.14?'#9c7a6c':kindOf<.36?'#989489':kindOf<.56?'#aca79a':kindOf<.68?'#c4beae':kindOf<.8?'#6f7071':kindOf<.9?'#a89572':'#85827a').multiplyScalar(.86+.28*hash(p.k,14));
     }else{
      axis.set(0,1,0);turn.setFromAxisAngle(axis,p.turn||0);
      // Keel up: rolled over about its own length.
      if(p.over)turn.multiply(roll.setFromAxisAngle(axis.set(1,0,0),Math.PI));
      if(kind==='part')size.set(p.w,p.hh,p.d);else size.setScalar(kind==='tuft'?p.size:kind==='gull'?1.15:1);
      tone.set(kind==='part'||kind==='boat'?p.color:kind==='ring'?'#33302d':'#ffffff');
     }
     mesh.setMatrixAt(i,matrix.compose(at,turn,size));mesh.setColorAt(i,tone);
    }
    mesh.visible=near.length>0;mesh.instanceMatrix.needsUpdate=mesh.instanceColor.needsUpdate=true;
   }
  }
  return {
   // `on`: false on Low and far off, and then nothing is made or drawn.
   show(parent,x,y,on){
    if(on&&!group)build(parent);
    if(!group)return;
    group.visible=on;
    // Picked again only when the boat has moved: it is thousands of pieces.
    if(on&&!(Math.hypot(x-at0,y-at1)<4)){at0=x;at1=y;fill(x,y);}
   }
  };
 }
 g.TackShoreParts={plan,layout,near,edge,RANGE,MOST};
})(typeof globalThis!=='undefined'?globalThis:this);
