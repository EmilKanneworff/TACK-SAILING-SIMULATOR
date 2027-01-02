/* TACK — everything solid a boat can meet: quays, jetties, piles, moles, moored
 * boats, the bed and the other boats. Metres, SI units, x east, y north, z up.
 *
 * What stands still is read from the same chart the harbours are drawn from, so
 * a boat touches what one sees: the slab of a jetty hangs over the water with
 * its piles under it, and there is room between them. A hull is its own sections
 * from transom to stem, cut where the other thing is high enough to meet it.
 * Keel, rudders, foils, mast, boom and sprit are round bars and thin blades.
 *
 * A step is walked in strides of a few centimetres wherever something is near,
 * and each push acts where it lands, on the weight and the three moments of
 * inertia of the boat. It can take speed away and turn her, never add energy.
 * In open water nothing here runs but one look at an empty list.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const PI=Math.PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const boats=()=>root.SailingBoats,phys=()=>root.SailPhysics,world=()=>root.SailingWorld;
const STEP=1/60,STRIDE=.08,SLOP=.006,STILL=.25,EDGE=1e-9;

// ---- What things are made of -----------------------------------------------
// Friction and how much of a blow comes back. `give`: metres it yields before it
// is hard, `press`: newtons a metre of squeeze, `damp`: how much of the bounce it
// eats. Estimates: rubber and air tubes give back about half, laminate and wood
// a tenth to a fifth, stone and concrete are what they are hit with.
const MATTER={
 concrete:{mu:.45,e:.16},stone:{mu:.6,e:.08},timber:{mu:.35,e:.14},steel:{mu:.25,e:.18},
 laminate:{mu:.30,e:.14},rubber:{mu:.65,e:.3,give:.10,press:4e5,damp:.35},plastic:{mu:.2,e:.25}
};
// The skin of each boat. The tubes of the RIB hold some 25 kPa.
const SKIN={...root.SailingBoatCards.table('skin'),other:{name:'laminate',mu:1,e:1}};
const skinOf=c=>SKIN[c.id]||SKIN.other;
// Ploughing into sand holds far better than sliding on it, and she comes out by
// the furrow she made on the way in.
const BED={
 sand:{slide:.42,plough:.92,back:.22,sink:.055},weed:{slide:.38,plough:.9,back:.2,sink:.08},
 mud:{slide:.28,plough:.95,back:.16,sink:.16},stone:{slide:.5,plough:1.05,back:.35,sink:0},concrete:{slide:.5,plough:.7,back:.4,sink:0}
};
// Each knows its name, so that what she ran onto can be told (damage.js).
for(const name in BED)BED[name].name=name;

// ---- The things that stand still ---------------------------------------------
// Three forms are enough. A post is a circle, a wall one side of a quay with the
// land behind it, and a block an upright prism on a convex outline.
const cells=new Map(),SIZE=32,FAR=32,cell=v=>Math.floor(v/SIZE),key=(i,j)=>i*65536+j,NONE=[];
let shapes=null;
function place(shape){
 shapes.push(shape);
 const {x,y}=shape,r=shape.reach+FAR+4;
 for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(y-r);j<=cell(y+r);j++){const k=key(i,j);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(shape);}
 return shape;
}
function post(id,what,matter,x,y,r,low,high){return place({form:0,id,what,matter:MATTER[matter],stuff:matter,x,y,r,reach:r,low,high});}
const block=(id,what,matter,ring,low,high,more)=>place(prism(id,what,matter,ring,low,high,more));
function prism(id,what,matter,ring,low,high,more){
 const n=ring.length,px=new Float64Array(n),py=new Float64Array(n),nx=new Float64Array(n),ny=new Float64Array(n);let x=0,y=0,area=0;
 for(let i=0;i<n;i++){const a=ring[i],b=ring[(i+1)%n];area+=a[0]*b[1]-b[0]*a[1];x+=a[0]/n;y+=a[1]/n;}
 const list=area<0?ring.slice().reverse():ring;let reach=0;
 for(let i=0;i<n;i++){
  const a=list[i],b=list[(i+1)%n],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy)||1;
  px[i]=a[0];py[i]=a[1];nx[i]=dy/len;ny[i]=-dx/len;reach=Math.max(reach,Math.hypot(a[0]-x,a[1]-y));
 }
 // `open`: ends that run on into the next piece and are no obstacle themselves.
 // `rests`: it has something under it, and `capped`: something on top of it, so
 // nothing can be squeezed in between.
 return {form:1,id,what,matter:MATTER[matter],stuff:matter,x,y,reach,low,high,n,px,py,nx,ny,open:null,...more};
}
// A straight bar with square ends: along, across, and its angle.
function bar(id,what,matter,a,b,u,v,half,low,high,{longer=0,openA=false,openB=false,...more}={}){
 const dx=u-a,dy=v-b,len=Math.hypot(dx,dy),c=dx/len,s=dy/len,e=longer/2,at=(l,w)=>[a+l*c-w*s,b+l*s+w*c];
 const shape=block(id,what,matter,[at(-e,-half),at(len+e,-half),at(len+e,half),at(-e,half)],low,high,more);
 // Sides 1 and 3 are the ends.
 if(openA||openB)shape.open=[false,openB,false,openA];
 return shape;
}
// `sheer`: a low body no hull rides up on, however she runs or drives at it.
// A heap of stones goes down in steps as high as the stones are. Its sides are
// upright pieces, so a bow is stopped by them and does not run up a smooth ramp.
function heap(top,lean,step){for(let high=top;high>-2.6;high-=.55)step(lean*(top-high+.275),high-.55<=-2.6?-20:high-.55,high);}
const straight=(p,q,r)=>{const a=Math.atan2(q[1]-p[1],q[0]-p[0]),b=Math.atan2(r[1]-q[1],r[0]-q[0]);return Math.abs(Math.atan2(Math.sin(b-a),Math.cos(b-a)))<.3;};
// The plans of the boats that lie in the harbours, as they are drawn.
const YACHT=[[-.5,.34],[-.3,.45],[-.05,.5],[.17,.46],[.35,.29],[.46,.11],[.5,.012]],WORK=[[-.5,.4],[-.3,.49],[0,.5],[.22,.46],[.38,.3],[.47,.12],[.5,.02]];
function lying(cx,cy,[x,y,bearing,L,kind,id]){
 const a=bearing*PI/180,c=Math.cos(a),s=Math.sin(a),at=(u,v)=>[cx+x+u*c-v*s,cy+y+u*s+v*c];
 const [plan,beam,deck]=kind===1?L<7.2?[YACHT,.36*L,.62]:[YACHT,.34*L,.95+.022*L]:kind===2?[WORK,6.4,1.75]:kind===3?[WORK,.33*L,.95+.02*L]:kind>4?[WORK,kind===5?5.2:5.6,1.5]:[YACHT,.335*L,.72+.032*L];
 // A boat asleep there (sleepers.js) is as wide as she is, not as her length says.
 const wide=id&&root.SailingBoats?.get(id).beam||beam;
 const ring=share=>[...plan.map(([u,v])=>at(u*L,-v*wide*share)),...plan.map(([u,v])=>at(u*L,v*wide*share)).reverse()];
 // She swims up to the deck line, and is fuller there than at the water.
 const matter=kind>4?'steel':'laminate',mid=.1+(deck-.1)*.5;
 block('moored','moored',matter,ring(.90),-.5,mid,{capped:true});block('moored','moored',matter,ring(1),mid,deck,{rests:true});
 const mast=(u,r,high)=>{const [p,q]=at(u*L,0);post('moored','moored','steel',p,q,r,deck,high);};
 if(!kind)mast(.1,.08,deck+1.14*L);
 if(kind===2){for(const [u,h] of [[-.3,20],[-.02,22],[.24,20.5]])mast(u,.2,deck+h);const [a,b]=at(.44*L,0),[u,v]=at(.68*L,0);bar('moored','moored','timber',a,b,u,v,.15,deck+1.1,deck+2.7);}
}
// A round post that stands for a square one: as much wood on every side.
const square=.56,BACK=[false,false,false,true];
function build(){
 shapes=[];
 const W=world(),chart=root.SeaChart,slip=root.SailingSlipway;if(!chart)return;
 const hash=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
 for(const port of chart.ports){
  const {cx=0,cy=0,deck=1}=port,whole=port.scale===1,town=port.radius>200;
  for(const [id,stone,path,width=stone?1.45:.85,closed,floating] of port.docks){
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b);if(len<(whole?.3:.1))continue;
    const c=(u-a)/len,s=(v-b)/len,open={openA:i>1&&straight(path[i-2],path[i-1],path[i]),openB:i+1<path.length&&straight(path[i-1],path[i],path[i+1])};
    if(!whole){
     bar(id,stone?'mole':'pier',stone?'stone':'timber',a,b,u,v,stone?.725:.44,stone?-2.4:.31,stone?.72:.75,{longer:.12,...open});
     if(stone||len<1.6)continue;
     const n=Math.ceil(len/4);
     for(let k=0;k<=n;k++)for(const side of [-.47,.47])post(id,'pier','timber',a+(u-a)*k/n-side*s,b+(v-b)*k/n+side*c,.15*square,-3,1.08);
     const x=(a+u)/2-s*1.4,y=(b+v)/2+c*1.4;
     if(len>5&&W.heightAt(x,y)<-1&&W.dockClear(x,y,.61)){bar('moored','moored','laminate',x-1.9*c,y-1.9*s,x+1.9*c,y+1.9*s,.62,-.1,.51);post('moored','moored','steel',x,y,.05,.5,6.4);}
     continue;
    }
    // A mound of stones: 1.8 m wider at two metres down than its waterline, and
    // .7 m to each side on top.
    if(stone){heap(1.35,(width/2+1.1)/3.35,(out,low,high)=>bar(id,'mole','stone',a,b,u,v,.7+out,low,high,{longer:1.2,rests:true,...open}));continue;}
    // A floating jetty is one low body in the water, without posts.
    if(floating){bar(id,'pier','timber',a,b,u,v,width/2,-.2,world().jettyDeck(true),{sheer:true,...open});continue;}
    // A deck that goes all the way round has a beam along its edge.
    if(closed)bar(id,'pier','timber',a,b,u,v,width/2,.72,1.08,{longer:width,...open});
    else bar(id,'pier','timber',a,b,u,v,width/2,.78,1.04,open);
    const n=Math.max(1,Math.round(len/4));
    for(let k=0;k<=n;k++)for(const side of closed?[0]:[-1,1]){const q=side*(width/2-.1);post(id,'pier','timber',a+(u-a)*k/n-q*s,b+(v-b)*k/n+q*c,.2*square,-8,1.3);}
   }
  }
  for(const boat of port.boats||[])lying(cx,cy,boat);
  // A bridge deck over a canal: a hull goes under it, a mast does not.
  for(const [a,b,u,v,half,low,high] of root.TackCanal?.bars[port.id]||[])bar('bridge','pier','timber',cx+a,cy+b,cx+u,cy+v,half,low,high);
  // The road and foot bridges of a map's data, as harbour-model.js draws them: a
  // deck with a rail that stops hull and mast, on piers that stop a hull. `air`:
  // the superstructure of a motorboat meets these too.
  for(const [wide,top,...line] of port.bridges||[]){
   const p=[];for(let i=0;i<line.length;i+=2)p.push([cx+line[i],cy+line[i+1]]);
   for(let i=1;i<p.length;i++){
    const [a,b]=p[i-1],[u,v]=p[i];
    bar('bridge','pier','concrete',a,b,u,v,wide/2,top-.35,top+1,{longer:.3,openA:i>1&&straight(p[i-2],p[i-1],p[i]),openB:i+1<p.length&&straight(p[i-1],p[i],p[i+1]),air:true});
   }
   for(const [x,y] of p)block('bridge','pier','concrete',[[x-.3,y-.3],[x+.3,y-.3],[x+.3,y+.3],[x-.3,y+.3]],-20,top-.35,{capped:true,air:true});
  }
  (port.piles||[]).forEach(([x,y],i)=>post('pile','pile','timber',cx+x,cy+y,.24*square,-8,1.4+hash(i)*.6));
  for(const [,x,y,color,height] of port.beacons||[])if(W.heightAt(x,y)<0){
   const half=!whole?.19:color==='leading'?.175:.35;post('beacon','beacon','steel',x,y,half*1.12,-20,whole?Math.max(1.2,height-1):Math.min(height,5.6));
  }
  // The small harbours have a low wall along the shore in the middle of them.
  const range={'lyo-havn':15,'korshavn-bro':10,'fjellebroen-havn':20}[port.id];
  if(range)for(const {points} of W.ISLANDS)for(let i=1;i<points.length;i++){
   const a=points[i-1],b=points[i],len=Math.hypot(b.x-a.x,b.y-a.y);
   if(len>=1&&len<=range&&[a,b].every(q=>Math.hypot(port.x-q.x,port.y-q.y)<=range)){
    // The land behind it is no way out.
    const x=(a.x+b.x)/2,y=(a.y+b.y)/2,u=1.2*(b.y-a.y)/len,v=1.2*(a.x-b.x)/len,shape=bar('quay','quay','stone',a.x,a.y,b.x,b.y,.575,-3,.99,{longer:.18}),right=W.heightAt(x+u,y+v)>.2,left=W.heightAt(x-u,y-v)>.2;
    if(right!==left)shape.open=[right,false,left,false];
   }
  }
 }
 const S=stones();
 // Stones are round enough that a post fits each of them.
 for(const q of [...S.dam,...S.coast])if(q.h<1.6)post('stone','stone','stone',q.x,q.y,.72*q.size,-20,q.h+q.size*(.19+.8*q.tall));
 for(const list of Object.values(S.harbour))for(const q of list)if(W.heightAt(q.x,q.y)<1.6)post('stone','stone','stone',q.x,q.y,.62*q.size,-20,W.heightAt(q.x,q.y)-.25+q.size);
 // Stone banks: in steps down into the water, as far out as the stones lie.
 for(const port of chart.ports)for(const q of banks(port)){
  const at=(x,y,out)=>[x+q.nx*out,y+q.ny*out];
  heap(1.3,.55,(out,low,high)=>block('mole','mole','stone',[at(q.ax,q.ay,out+.15),at(q.bx,q.by,out+.15),at(q.bx,q.by,-1),at(q.ax,q.ay,-1)],low,high,{rests:true}));
 }
 // Moles and groynes along the open shores, as assets/coast.js draws them.
 for(const [a,b] of root.SailingCoast?.moles()||[])heap(.8,.15,(out,low,high)=>bar('mole','mole','stone',a.x,a.y,b.x,b.y,1.1+out,low,high,{longer:.8,rests:true}));
 // Buoys lie on a chain and give way.
 for(const q of root.SailingGear?.buoys||[])place({form:3,key:q.id,kind:MOORING,x:q.x,y:q.y,reach:3});
 for(const [id,x,y] of chart.marks||[])place({form:3,key:'m'+id,kind:SEAMARK,x,y,reach:3});
 // The quays: one wall for each side, with the timber and the tyres that hang on
 // them. Where the ramp goes down through the edge there is none.
 const portAt=(a,b)=>chart.ports.find(q=>q.scale===1&&[a,b].some(p=>Math.hypot(p.x-q.cx,p.y-q.cy)<q.radius+12));
 for(const island of W.ISLANDS){
  const p=island.points,n=p.length;if(!island.quays)continue;
  let area=0;for(let i=0;i<n;i++){const q=p[(i+1)%n];area+=p[i].x*q.y-q.x*p[i].y;}
  for(const [from,to] of island.quays){
   const line=[];
   for(let i=from+1;i<=to;i++)for(const [a,b] of slip?.opening(p[i-1],p[i])||[[p[i-1],p[i]]])if(Math.hypot(b.x-a.x,b.y-a.y)>.02)line.push(area<0?[b,a]:[a,b]);
   if(area<0)line.reverse();
   for(const [k,[a,b]] of line.entries()){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),nx=dy/len,ny=-dx/len,x=(a.x+b.x)/2,y=(a.y+b.y)/2;
    const port=portAt(a,b),deck=port?.deck??1.3;
    // A corner that points out into the water is hard; in one that points in, the
    // two walls meet by themselves.
    const turn=(q,r)=>{if(!q||Math.hypot(q[1].x-r[0].x,q[1].y-r[0].y)>.05)return true;const ux=q[1].x-q[0].x,uy=q[1].y-q[0].y,vx=r[1].x-r[0].x,vy=r[1].y-r[0].y;return ux*vy-uy*vx>.02*Math.hypot(ux,uy)*Math.hypot(vx,vy);};
    const loose=port?.id==='faaborg-havn'&&onRevetment(x-port.cx,y-port.cy);
    if(loose){
     // Stones heaped against the wall, from 2.3 m out at 1.6 m down to the top.
     // None of the steps lies behind the face of that wall, which stands to the deck.
     const at=(q,out)=>[q.x+nx*out,q.y+ny*out];
     heap(deck+.1,2.8/3.2,(out,low,high)=>block('quay','quay','stone',[at(a,Math.max(0,out-.5)),at(b,Math.max(0,out-.5)),at(b,-4),at(a,-4)].reverse(),low,high,{rests:true}));continue;
    }
    place({form:2,id:'quay',what:'quay',matter:MATTER.concrete,stuff:'concrete',x,y,reach:len/2,low:-1e3,high:deck,ax:a.x,ay:a.y,tx:dx/len,ty:dy/len,len,nx,ny,face:port?.21:0,cornerA:turn(line[k-1],line[k]),cornerB:line[k+1]?turn(line[k],line[k+1]):true});
   }
   // The timber and the tyres are spaced along the whole edge, ramp or no ramp.
   for(let i=from+1;i<=to;i++){
    const [a,b]=area<0?[p[i],p[i-1]]:[p[i-1],p[i]],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<.02)continue;
    const nx=dy/len,ny=-dx/len,port=portAt(a,b);if(!port||port.id==='faaborg-havn'&&onRevetment((a.x+b.x)/2-port.cx,(a.y+b.y)/2-port.cy))continue;
    const town=port.radius>200,angle=[dx/len,dy/len],n=Math.max(1,Math.round(len/3.2)),free=(u,v)=>!slip||Math.abs(slip.local(u,v).v)>slip.wall.at+.9||Math.abs(slip.local(u,v).u)>4;
    // Their sides are taken slanting, so that a boat slides along the quay past
    // them and does not hook on each.
    // The side that sits in the wall lets nothing in and pushes nothing out.
    const stud=(run,out,along,across,low,high,matter)=>{
     const u=a.x+dx*run/len,v=a.y+dy*run/len,far=out+across/2,at=(t,o)=>[u+angle[0]*t+nx*o,v+angle[1]*t+ny*o];
     if(free(u+nx*out,v+ny*out))block('quay','quay',matter,[at(-along/2-far*.8,-.1),at(-along/2,far),at(along/2,far),at(along/2+far*.8,-.1)],low,high,{rests:true,open:BACK});
    };
    for(let k=0;k<=n;k++)if(!town||k%2===0)stud(len*k/n,.10,.24,.22,-3,port.deck-(town?.25:.1),'timber');
    if(port.id==='faaborg-havn')for(let run=5;run<len-1;run+=5.5)stud(run,.17,.75,.26,.25,1,'rubber');
   }
  }
 }
 // The ramp in Faaborg has a wall on each side, and a jetty with piles beside it.
 if(slip){
  const w=slip.wall,j=slip.jetty,line=(id,what,matter,u,v,p,q,half,low,high)=>{const a=slip.world(u,v),b=slip.world(p,q);bar(id,what,matter,a.x,a.y,b.x,b.y,half,low,high,{slip:true});};
  for(const side of [-1,1]){line('slip','mole','concrete',0,side*w.at,w.to,side*w.at,w.half,-20,w.top);line('slip','mole','concrete',w.to,side*w.at,slip.end,side*w.at,w.half,-20,w.kerb);}
  line('slip-jetty','pier','timber',j.from,j.at,j.to,j.at,j.half,j.deck-.26,j.deck);
 }
}
// Stone banks along a shore (stenskråning): lines in world metres, land on either
// side of them. A boat feels them here and shore parts (harbour-close.js) draw
// the same lines. A map's own port may carry `banks` of the same form.
// `grass`: dune grass on the ground behind.
const BANKS={'faaborg-havn':[
 {grass:true,line:[[-274.8,-36.7],[-271.6,-38.3],[-249.9,-46.4],[-230.2,-49.4],[-221.7,-46.5],[-213.2,-38.7],[-181.9,2.7],[-175.9,6.8]]},
 {line:[[146.2,-103.9],[152,-96.6],[160.4,-83.5],[177.2,-70],[183.9,-66.7],[192.2,-63.4],[197.6,-62.7]]}
]};
// Each straight piece of a port's banks, with the direction out to the water.
function banks(port){
 const W=world(),out=[];
 for(const {line,grass} of port.banks||BANKS[port.id]||[])for(let i=1;i<line.length;i++){
  const [ax,ay]=line[i-1],[bx,by]=line[i],len=Math.hypot(bx-ax,by-ay);if(len<.5)continue;
  let nx=(by-ay)/len,ny=-(bx-ax)/len;const x=(ax+bx)/2,y=(ay+by)/2;
  if(W.heightAt(x+nx*3,y+ny*3)>W.heightAt(x-nx*3,y-ny*3)){nx=-nx;ny=-ny;}
  out.push({ax,ay,bx,by,nx,ny,len,grass:!!grass});
 }
 return out;
}
// The stones along the shores, as they are drawn. The picture reads this list.
const ROCKS={'dyreborg-havn':[[-36,-15,-24,-18],[-24,-18,-14,-38],[66,2,58,-14]],'bjorno-havn':[[-14,-25,-9,-60]]};
let pebbles=null;
function stones(){
 if(pebbles)return pebbles;
 const W=world(),hash=x=>{const a=Math.sin(x*127.1+311.7)*43758.5453;return a-Math.floor(a);},dam=[],coast=[],harbour={},ports=root.ArchipelagoData?.harbours||[],road=W.ROADS.find(r=>r.id==='avernako-route');
 const add=(list,x,y,h,size,n)=>list.push({x,y,h,size,tall:.34+hash(n)*.31,deep:.59+hash(n*1.3)*.32,turn:hash(n*4)*2*PI});
 if(road)for(let i=1;i<road.points.length;i++){
  const a=road.points[i-1],b=road.points[i],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy),n=Math.max(1,Math.floor(L/5)),nx=-dy/L,ny=dx/L;
  for(let j=0;j<n;j++)for(const side of [-1,1]){const t=(j+.5)/n,x=a.x+dx*t+nx*side*3,y=a.y+dy*t+ny*side*3,h=W.heightAt(x,y);if(h>-.8)add(dam,x,y,h,.45+hash(i*127+j*13+side)*.65,i*23+j*7+side);}
 }
 // A land cut in two by a canal keeps the stones of its whole outline.
 for(const [index,island] of W.ISLANDS.entries())if(island.id!=='faaborg-havnekvarter')for(let i=0;i<130;i++){
  if(hash(i*13+index*193)>.30||Math.sin(i*.16+index)<.12)continue;
  const p=W.shorePoint(island.stones||island.whole||island,i/130*2*PI,-.45-hash(i*19)*4.8),h=W.heightAt(p.x,p.y);
  if(h>.13&&h<2&&!ports.some(q=>(p.x-q.x)**2+(p.y-q.y)**2<q.radius**2))add(coast,p.x,p.y,h,.28+hash(i*59+index)*1.28,i*23+index);
 }
 for(const port of root.SeaChart.ports)for(const [x,y,u,v] of ROCKS[port.id]||[]){
  const d=Math.hypot(u-x,v-y);
  for(let k=0;k<d;k+=.9)(harbour[port.id]??=[]).push({x:port.cx+x+(u-x)*k/d+hash(k)*1.6-.8,y:port.cy+y+(v-y)*k/d+hash(k+.5)*1.6-.8,size:.5+hash(k+x)*.7,k});
 }
 return pebbles={dam,coast,harbour};
}
// Radius, height above and below the water, weight, slack in the chain and how
// hard it pulls beyond that. The race marks are blown up and weigh next to nothing.
const MOORING={r:.42,low:-.24,high:.56,mass:45,slack:.9,hold:420},SEAMARK={r:.45,low:-.25,high:.50,mass:240,slack:1.1,hold:1400};
const raceMark=q=>q.role==='start-boat'?{r:1.3*(q.scale||1),low:-.2,high:1,mass:700,slack:.8,hold:2500}:{r:.54*(q.scale||1),low:-.16,high:1.05*(q.scale||1),mass:16*(q.scale||1)**2,slack:1.4,hold:160};
const onRevetment=(x,y)=>{const [a,b,u,v]=[-171,-26,-105,-80.5],d=Math.hypot(u-a,v-b),t=((x-a)*(u-a)+(y-b)*(v-b))/d;return t>-3&&t<d+3&&Math.abs((x-a)*(v-b)-(y-b)*(u-a))/d<3;};
// The upright sides of the quays, end to end. A heap of stones is none.
function walls(){if(!shapes)build();return shapes.filter(q=>q.form===2&&q.id==='quay');}
function shapesNear(x,y){if(!shapes)build();return cells.get(key(cell(x),cell(y)))||NONE;}
// After a moored boat has changed places everything is laid out afresh.
function rebuild(){shapes=null;cells.clear();}

// ---- The car by the ramp -----------------------------------------------------
// Her own pickup, as upright pieces that go with it: the tray, the cab and the
// bonnet, and the post with the winch on the trailer. From and to along it, half
// its width, and from what height to what height. Which ends run on into the next.
// Between the wheels there is no way in under it.
const PICKUP=[[-1.21,.55,.93,.20,1.05,[false,true,false,false]],[.55,2.35,.86,.20,1.80,null],[2.35,4.12,.93,.20,1.07,[false,false,false,true]]],POST=[-.10,.10,.07,-.75,.02];
function rig(rec,t){
 if(!rec.rig)rec.rig=[...PICKUP,[...POST,null]].map((q,i)=>prism(i<3?'car':'trailer',i<3?'car':'trailer','steel',[[0,0],[1,0],[1,1],[0,1]],0,1,{open:q[5],rests:true}));
 const w=root.SailingTow.TRAILERS[t.id].winch;
 rec.rig.forEach((q,i)=>{
  const p=i<3?t.car:t.trailer,[a,b,half,low,high]=PICKUP[i]||[POST[0]+w.x+.12,POST[1]+w.x+.12,POST[2],POST[3]+w.y,POST[4]+w.y];
  const c=Math.cos(p.theta),s=Math.sin(p.theta),cp=Math.cos(p.pitch),sp=Math.sin(p.pitch),mid=(a+b)/2,y=(low+high)/2,f=mid*cp-y*sp,long=(b-a)/2*cp;
  q.x=p.x+f*c;q.y=p.y+f*s;q.reach=Math.hypot(long,half);q.low=p.heave+mid*sp+low*cp;q.high=p.heave+mid*sp+high*cp;
  for(let k=0;k<4;k++){const u=k===1||k===2?long:-long,v=k>1?half:-half;q.px[k]=q.x+u*c-v*s;q.py[k]=q.y+u*s+v*c;}
  q.nx[0]=s;q.ny[0]=-c;q.nx[1]=c;q.ny[1]=s;q.nx[2]=-s;q.ny[2]=c;q.nx[3]=-c;q.ny[3]=-s;
 });
 return rec.rig;
}
// Where one who stands on the ground by the car has to step to, so that neither
// the car, the trailer nor the boat on it goes through her. Nothing if she stands
// free. `room` is from her middle to what comes.
function aside(s,x,y,room=.28){
 const t=s.tow;if(!t)return null;const T=root.SailingTow.TRAILERS[t.id],bar=T.hitch.x*.36,on=t.lashed||!t.off;let moved=false;
 const clear=(p,from,to,half)=>{
  const c=Math.cos(p.theta),d=Math.sin(p.theta),dx=x-p.x,dy=y-p.y,f=dx*c+dy*d,r=dx*d-dy*c,a=f-from+room,b=to+room-f,side=half+room-Math.abs(r);if(a<=0||b<=0||side<=0)return;
  const e=side<=Math.min(a,b)?0:a<b?-a:b,w=e?0:side*(r<0?-1:1);x+=e*c+w*d;y+=e*d-w*c;moved=true;
 };
 for(let i=0;i<3;i++){clear(t.car,PICKUP[0][0],PICKUP[2][1],.95);clear(t.trailer,T.tail,bar,T.width/2);clear(t.trailer,bar,T.hitch.x,.12);if(on)clear(s,-T.bow*.85,T.bow*.6,T.beam);if(on)clear(s,T.bow*.6,T.bow,T.beam*.3);}
 return moved?{x,y}:null;
}

// ---- The boats -------------------------------------------------------------
// A hull as sections: heights from keel to deck with the half breadth at each.
const forms=new Map();
function breadthAt(c,x,y){
 // The widest place on the bottom that is no higher than y.
 const B=boats(),wide=B.halfBeamAt(c,x);
 if(B.hullBottom(c,x,wide*.999)<=y)return wide;
 let low=0,high=wide;for(let i=0;i<16;i++){const m=(low+high)/2;if(B.hullBottom(c,x,m)<=y)low=m;else high=m;}
 return low;
}
function sectionsOf(c){
 const B=boats(),x0=c.hullSections[0][0],x1=c.hullSections[c.hullSections.length-1][0],L=x1-x0,w=c.wings,out=[];
 // A wing begins and ends square across: a section on either side of its ends.
 const at=[0,.012,.08,.18,.3,.42,.54,.65,.75,.83,.895,.945,.98,1,...w?[w.from-.004,w.from,w.to,w.to+.004].map(x=>(x-x0)/L):[]].sort((a,b)=>a-b);
 const lines=root.PowerboatLines?.LINES?.[c.id]||root.PowerboatLines?.lines?.[c.id];
 for(const t of at){
  const x=x0+L*clamp(t,1e-4,1-1e-4),wide=B.halfBeamAt(c,x);if(wide<=0)continue;
  const keel=B.hullBottom(c,x,0),deck=B.deckAt(c,x)??c.deckY,ys=[],zs=[],add=(y,z)=>{ys.push(y);zs.push(Math.max(.004,z));};
  add(keel,.004);
  if(lines?.tube&&x>=lines.tube.aft){
   // V-bottom, chine, and the round of the tube.
   const T=lines.tube,r=T.radius(x),y=T.y(x),z=T.z(x);
   if(x>=lines.transom&&x<=lines.stem)add(lines.chineY(x),lines.chineZ(x));
   for(const a of [-60,-25,0,25,60])add(y+r*Math.sin(a*PI/180),z+r*Math.cos(a*PI/180));
  }else if(lines?.side){add(lines.chineY(x),lines.chineZ(x));add(lines.side.y(x),lines.side.z(x));add(lines.sheer.y(x),lines.sheer.z(x));}
  else for(let k=1;k<=5;k++){const y=mix(keel,deck,k/5);add(y,k===5?wide:breadthAt(c,x,y));}
  // The ferry's rubbing strake is her widest line, on the height of her deck edge.
  if(c.strake){const w=B.sideBeamAt(c,x);add(c.deckY,Math.max(w,.02));}
  // Wings are whole panels, from the gunwale up and out to the rail the crew stand on.
  if(w&&!c.hullOffsets&&x>w.from-.002&&x<w.to+.002)add(Math.max(deck,w.low+w.rise),w.outer);
  out.push({x,n:ys.length,y:Float64Array.from(ys),z:Float64Array.from(zs)});
 }
 return out;
}
function formOf(c){
 let f=forms.get(c);if(f)return f;
 const sections=c.hullSections?sectionsOf(c):[-.5,-.35,0,.25,.42,.5].map(t=>{const w=c.beam/2*Math.max(.04,Math.sqrt(1-(2*t)**2));return {x:t*c.length,n:2,y:Float64Array.of(-.6*c.hullDepth,.4*c.hullDepth),z:Float64Array.of(w*.8,w)};});
 if(c.strake)for(const [x,w] of c.strake)if(x>sections[sections.length-1].x)sections.push({x,n:2,y:Float64Array.of(c.deckY-.35,c.deckY),z:Float64Array.of(w*.9,w)});
 let reach=0,wide=0,low=Infinity,high=-Infinity;
 const offsets=c.hullOffsets||[0];
 for(const q of sections)for(let i=0;i<q.n;i++){reach=Math.max(reach,Math.hypot(q.x,q.z[i]+Math.max(...offsets)));wide=Math.max(wide,q.z[i]+Math.max(...offsets));low=Math.min(low,q.y[i]);high=Math.max(high,q.y[i]);}
 f={sections,offsets,reach,wide,tall:Math.max(-low,high),low,high,bars:fixedBars(c)};forms.set(c,f);return f;
}
// Everything but the hull. A bar runs from a to b; a blade also has a chord.
const line=(part,ax,ay,az,bx,by,bz,r)=>({part,ax,ay,az,bx,by,bz,r,chord:0,boom:false,soft:null,key:null,joint:null});
const BODY={mu:.5,e:.05,give:.16,press:9e3,damp:.9};
function fixedBars(c){
 const out=[],deck=c.deckY;if(!c.hullSections)return out;
 if(c.kind!=='motor')out.push(line('mast',c.mastX,deck,0,c.mastX,c.drawnRig?.mastTop??c.mastTop,0,Math.max(.03,.0065*c.length)));
 // How high a motorboat reaches, for what hangs over the water: `tower` meets
 // nothing but that.
 if(c.kind==='motor'&&!c.sailboard&&c.mastTop>deck+.2)out.push(line('tower',c.mastX||0,deck,0,c.mastX||0,c.mastTop,0,.2));
 if(c.id==='rib'){
  // Console and screen, and the arch over the stern.
  out.push(line('console',-.05,.5,0,-.05,1.7,0,.42));
  for(const s of [-1,1])out.push(line('arch',-4.1,.62,s*.95,-3.78,1.92,s*.66,.04),line('arch',-2.36,.62,s*.92,-2.78,1.92,s*.66,.04));
  out.push(line('arch',-3.28,1.92,-.66,-3.28,1.92,.66,.3));
 }
 if(c.id==='mahogni')out.push(line('windscreen',.55,.7,-.75,.55,1.12,-.75,.08),line('windscreen',.55,.7,.75,.55,1.12,.75,.08),line('windscreen',.7,1.1,-.6,.7,1.1,.6,.08));
 // A wing deck over a tunnel between two hulls stops what comes in between
 // them: a beam near its fore end, one amidships and one at the transom.
 if(c.tunnelRoof&&c.hullOffsets){
  const y=(c.tunnelRoof+deck)/2,r=(deck-c.tunnelRoof)/2,w=c.hullOffsets[1],x0=c.hullSections[0][0],x1=c.hullSections[c.hullSections.length-1][0];
  for(const x of [x0+.5,(x0+x1)/2,x1-.3*(x1-x0)])out.push(line('beam',x,y,-w,x,y,w,r));
 }
 // A boat may name fixed parts above her deck in her config: [part, a, b, radius].
 for(const b of c.bars||[])out.push(line(...b));
 if(c.wings&&c.gennakerTackX){
  // The pole ahead of the bow.
  out.push(line('sprit',c.stemHead.x-.3,c.stemHead.y,0,c.gennakerTackX,c.gennakerTackY,0,.04));
 }
 if(c.id==='ac72'){
  const y=deck+.12,[fore,aft]=c.crossbeamX||[2.35,-7],w=c.hullOffsets[1];
  out.push(line('beam',fore,y,-w,fore,y,w,.16),line('beam',aft,y,-w,aft,y,w,.16),line('sprit',fore,y,0,c.hullSections[c.hullSections.length-1][0]+1.6,deck+.22,0,.10));
 }
 return out;
}
// The parts that move are laid out anew in each step near something, always in
// the same few objects.
let kit=null,laid=null;
// How far from her origin a bar reaches at most, however she lies.
const farthest=p=>Math.max(Math.hypot(p.ax,p.ay,p.az),Math.hypot(p.bx,p.by,p.bz))+(p.chord||0)/2+p.r;
function lay(part,ax,ay,az,bx,by,bz,r,chord=0,key=null,joint=null,soft=null){
 const k=laid.length;if(k===kit.length)kit.push({part:'',ax:0,ay:0,az:0,bx:0,by:0,bz:0,r:0,chord:0,boom:false,soft:null,key:null,joint:null,far:0});
 const p=kit[k];p.part=part;p.ax=ax;p.ay=ay;p.az=az;p.bx=bx;p.by=by;p.bz=bz;p.r=r;p.chord=chord;p.boom=false;p.key=key;p.joint=joint;p.soft=soft;p.far=farthest(p);laid.push(p);return p;
}
const blade=(part,b,z,r)=>lay(part,b.x,b.root,z,b.x,b.tip,z,r,b.chord);
// The windsurfer: fin or foil, the sailor on his feet, and a rig on a loose foot.
// What the rig runs into pulls at that foot and no higher up.
function board(s,c){
 const m=s.motor,W=root.SailingBoard,foil=c.foil;if(!m?.rig||!W)return;
 lay('daggerboard',c.fin.x,-.055,0,c.fin.x,-c.daggerDepth,0,.012,foil?.12:.14);
 if(foil){lay('foil',foil.x-.05,foil.y,-.42,foil.x-.05,foil.y,.42,.03,0,'board');lay('foil',c.fin.x+.1,foil.y,0,foil.x+.2,foil.y,0,.03,0,'board');}
 const f=W.frame(m.rig),{foot,luff,grip,boom}=c.sail,u=f.up,q=f.chord,on=(part,h,a,k,e,r)=>lay(part,foot.x+u.x*h+q.x*a,foot.y+u.y*h+q.y*a,u.z*h+q.z*a,foot.x+u.x*k+q.x*e,foot.y+u.y*k+q.y*e,u.z*k+q.z*e,r,0,null,foot);
 on('mast',.1,0,luff,0,.025);on('boom',grip,0,grip,boom,.03);
 if(m.act==='sail')body(s.crewJoints||W.body(s,c),.16);
}
const body=(b,r)=>{if(b.pelvis&&b.head)lay('rider',b.pelvis.x,b.pelvis.y,b.pelvis.z||0,b.head.x,b.head.y,b.head.z||0,r,0,null,null,BODY);};
// Rudders and boards as they are set, foils, boom, sprit, and whoever stands up
// on a craft without a deck.
function movingBars(s,c,rec){
 const gear=root.SailingGear,F=root.FoilingPhysics;kit=rec.kit||=[];laid=rec.bars;laid.length=0;
 if(c.sailboard){board(s,c);return laid;}
 if(c.kind==='foiler'){
  if(s.foils&&F)for(const k of F.foilKeys(s)){
   const p=F.foilPose(s,k),h=p.hinge,e=p.elbow,w=p.wingCentre,d=p.spanDirection,q=p.span*.5;
   lay('foil',h.x,h.y,h.z,e.x,e.y,e.z,.12,0,k);lay('foil',e.x,e.y,e.z,w.x,w.y,w.z,.10,0,k);lay('foil',w.x-d.x*q,w.y-d.y*q,w.z-d.z*q,w.x+d.x*q,w.y+d.y*q,w.z+d.z*q,.07,0,k);
  }
 }else{
  const b=(s.gear&&gear?.boardModel?gear.boardModel(s,c):c).waterBlades,r=(c.vee?root.SailingPowerboat.blades(s,c):s.gear&&gear?.rudderModel?gear.rudderModel(s,c):c).waterBlades;
  if(b)blade(c.kind==='keelboat'||c.kind==='motor'?'keel':'daggerboard',b.board,0,.03);
  if(r)for(const z of c.rudderOffsets||AMID)blade('rudder',r.rudder,z,c.id==='rib'||c.id==='gummi'?.12:.03);
 }
 if(c.kind!=='motor'&&!c.rigidWing&&!(s.rig?.mainDown>.5)){
  const b=s.boom||0,by=c.boomDrawnY??c.boomY;lay('boom',c.mastX,by,0,c.mastX-c.boomLength*Math.cos(b),by,c.boomLength*Math.sin(b),.05).boom=true;
 }
 if(c.racingYacht&&s.spinnaker?.hoist>.05)lay('sprit',c.hullSections[c.hullSections.length-1][0]-.6,c.deckY+.05,0,c.gennakerTackX,c.deckY+.05,0,.05);
 if(c.jet&&s.motor?.rider?.on!==false)body(s.crewJoints||root.SailingJet.body(s,c),.17);
 return laid;
}
const AMID=[0];

// ---- Bodies ----------------------------------------------------------------
// What the solver works on: weight, inertia turned to the world, speeds at the
// centre of mass, and where she was when the step began.
const memory=new WeakMap();
const blank=()=>({x:0,y:0,heave:0,theta:0,heel:0,pitch:0});
function recordOf(s){
 let r=memory.get(s);
 if(!r)memory.set(s,r={from:blank(),start:blank(),startTime:-1,fresh:true,blow:0,blowAt:0,near:NONE,nearX:Infinity,nearY:Infinity,nearFor:0,flat:false,floats:0,env:null,reach:0,jar:0,jarAt:-9,stood:0,stoodAt:-9,rig:null,car:false,dug:1,sat:0,satAt:0,wedged:0,wedgeAt:0,slack:1,overAt:-99,caught:0,caughtAt:0,haulTill:-1,way:0,outX:0,outY:0,on:[null,null,null,null],onAt:[-9,-9,-9,-9],bed:0,points:null,bars:[],kit:null});
 return r;
}
const keep=(p,s)=>{p.x=s.x;p.y=s.y;p.heave=s.heave||0;p.theta=s.theta;p.heel=s.heel||0;p.pitch=s.pitch||0;};
function makeBody(){
 return {s:null,c:null,form:null,rec:null,m:1,im:1,iz:1,cgx:0,cgy:0,cgz:0,bars:NONE,
  // Pose, and the free movement of the step that is still to be walked.
  x:0,y:0,z:0,th:0,he:0,pi:0,dx:0,dy:0,dz:0,dth:0,dhe:0,dpi:0,
  vx:0,vy:0,vz:0,wx:0,wy:0,wz:0,ux:0,uy:0,uz:0,qx:0,qy:0,qz:0,ox:0,oy:0,oz:0,px:0,py:0,pz:0,sx:0,sy:0,sz:0,
  // Inverse inertia about the centre of mass, in the world.
  ixx:0,iyy:0,izz:0,ixy:0,ixz:0,iyz:0,
  ct:1,st:0,ch:1,sh:0,cp:1,sp:0,gx:0,gy:0,gz:0,low:0,high:0,reach:0,boom:0,boomRate:0,boomWas:0,hit:false,free:false,slices:[],used:0};
}
function turnFrame(b){
 b.ct=Math.cos(b.th);b.st=Math.sin(b.th);b.ch=Math.cos(b.he);b.sh=Math.sin(b.he);b.cp=Math.cos(b.pi);b.sp=Math.sin(b.pi);
 // The centre of mass as seen from the origin of the hull, in the world.
 const uy=b.ch*b.cgy-b.sh*b.cgz,f=b.cp*b.cgx-b.sp*uy,r=b.sh*b.cgy+b.ch*b.cgz;
 b.gx=f*b.ct+r*b.st;b.gy=f*b.st-r*b.ct;b.gz=b.sp*b.cgx+b.cp*uy;b.used=0;
}
function invert(b,I){
 // Body axes: x forward, y up, z to starboard, as in physics.js.
 const {roll,yaw,pitch}=I,xy=I.xy||0,xz=I.xz||0,yz=I.yz||0;
 const xx=yaw*pitch-yz*yz,yy=roll*pitch-xz*xz,zz=roll*yaw-xy*xy,cxy=xz*yz-xy*pitch,cxz=xy*yz-xz*yaw,cyz=xy*xz-roll*yz,det=roll*xx+xy*cxy+xz*cxz;
 const a=xx/det,d=yy/det,f=zz/det,p=cxy/det,q=cxz/det,e=cyz/det;
 const X=[b.cp*b.ct,b.cp*b.st,b.sp],Y=[-b.ch*b.sp*b.ct+b.sh*b.st,-b.ch*b.sp*b.st-b.sh*b.ct,b.ch*b.cp],Z=[b.sh*b.sp*b.ct+b.ch*b.st,b.sh*b.sp*b.st-b.ch*b.ct,-b.sh*b.cp];
 const at=(i,j)=>a*X[i]*X[j]+d*Y[i]*Y[j]+f*Z[i]*Z[j]+p*(X[i]*Y[j]+Y[i]*X[j])+q*(X[i]*Z[j]+Z[i]*X[j])+e*(Y[i]*Z[j]+Z[i]*Y[j]);
 b.ixx=at(0,0);b.iyy=at(1,1);b.izz=at(2,2);b.ixy=at(0,1);b.ixz=at(0,2);b.iyz=at(1,2);
}
// A hull that is struck cannot heave, roll or pitch without the water under it:
// for a flat section half a cylinder of water as wide as she is. It weighs as
// much as a light boat does, and is gone when she is in the air. Along and
// sideways it is left out, so that what two boats give each other adds up.
const SEA={roll:0,pitch:0,yaw:0,xy:0,xz:0,yz:0},WATER={heave:0,roll:0,pitch:0};
function waterOf(s,c){
 const wet=clamp((s.hydro?.submergedVolume||0)*1025/c.mass,0,1),n=c.hullOffsets?.length||1,half=(c.hullBeam&&(n>1||c.wings)?c.hullBeam:c.beam)*.45,L=c.length*.75;
 WATER.heave=wet*n*.5*1025*PI*half*half*L*.8;WATER.pitch=WATER.heave*L*L*.07;WATER.roll=wet*n*.5*1025*PI/8*half**4*L+(n>1?WATER.heave*c.hullOffsets[1]**2:0);return WATER;
}
const afoot=s=>/sail|tack|gybe/.test(s.motor?.act);
const LEAN={after:.4,gone:.3};
function load(b,s,c,from){
 const rec=recordOf(s),mm=s.massMotion;
 b.s=s;b.c=c;b.rec=rec;b.form=formOf(c);b.m=c.mass*(s.massScale||1);b.im=1/b.m;b.hit=false;
 const cg=mm?.cg||s.hydro?.cg;b.cgx=cg?.x||0;b.cgy=cg?.y??c.hullCGY??0;b.cgz=cg?.z||0;
 // A sailor on his feet and a rider astride are not bolted to the craft. A blow
 // to it goes into the craft, and their weight above it does not tip it over.
 // Nor does the craft spin under them like a top: together they turn no easier
 // than a plank of their weight. That is for the blow. Once she has stood there a
 // while the windsurfer leans on her with all his weight, and she turns about the
 // same point here as in the step before: else the pull of the sail, which the
 // ground holds up against, would drive her sideways, and up over the land.
 if(c.sailboard){const lean=s.time-rec.stoodAt<LEAN.gone&&afoot(s)?clamp(rec.stood/LEAN.after,0,1):0;b.cgy*=lean;b.cgz*=lean;}
 else if(c.jet)b.cgy=Math.min(b.cgy,c.hullCGY??0);
 // Turning rates of the sailing angles to one spin, and the speed of the mass, as
 // she lies at the end of the step. Then back to where she was when it began.
 b.th=s.theta;b.he=s.heel||0;b.pi=s.pitch||0;turnFrame(b);
 const hr=s.heelRate||0,pr=s.pitchRate||0,om=s.omega||0;
 b.wx=hr*b.cp*b.ct+pr*b.st;b.wy=hr*b.cp*b.st-pr*b.ct;b.wz=om+hr*b.sp;
 b.vx=(s.vx||0)+b.wy*b.gz-b.wz*b.gy;b.vy=(s.vy||0)+b.wz*b.gx-b.wx*b.gz;b.vz=(s.heaveVelocity||0)+b.wx*b.gy-b.wy*b.gx;
 b.x=from.x;b.y=from.y;b.z=from.heave;b.th=from.theta;b.he=from.heel;b.pi=from.pitch;
 b.dx=s.x-from.x;b.dy=s.y-from.y;b.dz=(s.heave||0)-from.heave;b.dth=phys()?phys().wrap(s.theta-from.theta):s.theta-from.theta;b.dhe=(s.heel||0)-from.heel;b.dpi=(s.pitch||0)-from.pitch;
 if(b.dhe>PI)b.dhe-=2*PI;else if(b.dhe<-PI)b.dhe+=2*PI;
 turnFrame(b);
 const big=c.mass*c.length*c.length,I=mm?.inertia||{roll:c.rollInertia||.02*big,pitch:c.pitchInertia||.07*big,yaw:c.yawInertia||.07*big},sea=waterOf(s,c);
 b.iz=1/(b.m+sea.heave);SEA.roll=I.roll+sea.roll;SEA.pitch=I.pitch+sea.pitch;SEA.yaw=c.sailboard||c.jet?Math.max(I.yaw,b.m*c.length*c.length/12):I.yaw;SEA.xy=I.xy;SEA.xz=I.xz;SEA.yz=I.yz;invert(b,SEA);
 b.ux=b.vx;b.uy=b.vy;b.uz=b.vz;b.qx=b.wx;b.qy=b.wy;b.qz=b.wz;b.px=b.py=b.pz=b.sx=b.sy=b.sz=0;
 b.boom=s.boom||0;b.boomRate=b.boomWas=s.boomRate||0;b.reach=b.form.reach;
 return b;
}
const ON_END=.25;
// Puts pose and speeds back into the state, in her own angles.
function store(b){
 const s=b.s;
 s.x=b.x;s.y=b.y;if('heave' in s||b.z)s.heave=b.z;s.theta=phys()?phys().wrap(b.th):b.th;if('heel' in s||b.he)s.heel=b.he;if('pitch' in s||b.pi)s.pitch=b.pi;
 turnFrame(b);
 const vx=b.vx-b.wy*b.gz+b.wz*b.gy,vy=b.vy-b.wz*b.gx+b.wx*b.gz;
 s.vx=vx;s.vy=vy;
 if('heaveVelocity' in s)s.heaveVelocity=b.vz-b.wx*b.gy+b.wy*b.gx;
 if('omega' in s){
  const hr=(b.wx*b.ct+b.wy*b.st)/Math.max(ON_END,b.cp);
  s.heelRate=hr;s.pitchRate=b.wx*b.st-b.wy*b.ct;s.omega=b.wz-hr*b.sp;
 }
 if(b.boomRate!==b.boomWas){s.boomRate=b.boomRate;s.boom=b.boom;}
}
// The free movement plus what the pushes have changed, for one stride.
function walk(b,share,h){
 const ax=b.vx-b.ux+b.px,ay=b.vy-b.uy+b.py,az=b.vz-b.uz+b.pz,wx=b.wx-b.qx+b.sx,wy=b.wy-b.qy+b.sy,wz=b.wz-b.qz+b.sz;
 b.x+=b.dx*share;b.y+=b.dy*share;b.z+=b.dz*share;
 if(ax||ay||az||wx||wy||wz){
  // Turn about the centre of mass, so the origin moves with the turn.
  b.x+=(ax-wy*b.gz+wz*b.gy)*h;b.y+=(ay-wz*b.gx+wx*b.gz)*h;b.z+=(az-wx*b.gy+wy*b.gx)*h;
  const hr=(wx*b.ct+wy*b.st)/Math.max(ON_END,b.cp);
  b.he+=hr*h;b.pi+=(wx*b.st-wy*b.ct)*h;b.th+=(wz-hr*b.sp)*h;
 }
 b.th+=b.dth*share;b.he+=b.dhe*share;b.pi+=b.dpi*share;
 if(b.he>PI)b.he-=2*PI;else if(b.he<-PI)b.he+=2*PI;
 if(b.boomRate!==b.boomWas)b.boom+=(b.boomRate-b.boomWas)*h;
 turnFrame(b);
}

// ---- Slices ----------------------------------------------------------------
// The outline of a hull between two heights, seen from above: for each section
// the outermost point to port and to starboard that lies in the band. It holds
// for a boat on her side as well. Coordinates: ahead and to starboard of the
// origin, heading level.
const CUTS=64;
const newSlice=()=>({n:0,off:0,low:0,high:0,f:new Float64Array(CUTS),r:new Float64Array(CUTS),u:new Float64Array(CUTS)});
const F=new Float64Array(24),R=new Float64Array(24),U=new Float64Array(24);
const LF=new Float64Array(32),LR=new Float64Array(32),LU=new Float64Array(32),RF=new Float64Array(32),RR=new Float64Array(32),RU=new Float64Array(32);
function slice(b,off,low,high){
 for(let i=0;i<b.used;i++){const q=b.slices[i];if(q.off===off&&q.low===low&&q.high===high)return q;}
 if(b.used===b.slices.length)b.slices.push(newSlice());
 const out=b.slices[b.used++],sections=b.form.sections,{ch,sh,cp,sp}=b;out.off=off;out.low=low;out.high=high;
 const lo=low-b.z,hi=high-b.z;let m=0,met=false,mf=0,mr=0,mu=0,tf=0,tr=0,tu=0;
 // Between a section that lies in the band and one that is wholly over or under
 // it, she tapers to a point: a raked bow reaches on to where its keel goes out.
 const tip=(f,r,u,g,s,v,edge)=>{const t=(edge-u)/(v-u);LF[m]=RF[m]=f+(g-f)*t;LR[m]=RR[m]=r+(s-r)*t;LU[m]=RU[m]=edge;m++;};
 for(let k=0;k<sections.length;k++){
  const q=sections[k],n=q.n,x=q.x,all=2*n;
  for(let i=0;i<n;i++){
   const y=q.y[i],z=q.z[i];
   // Port side from the deck down, starboard from the keel up.
   let v=off-z,uy=ch*y-sh*v,j=n-1-i;F[j]=cp*x-sp*uy;R[j]=sh*y+ch*v;U[j]=sp*x+cp*uy;
   v=off+z;uy=ch*y-sh*v;j=n+i;F[j]=cp*x-sp*uy;R[j]=sh*y+ch*v;U[j]=sp*x+cp*uy;
  }
  let min=Infinity,max=-Infinity,lf=0,lu=0,rf=0,ru=0,down=0,top=0;
  for(let i=1;i<all;i++){if(U[i]<U[down])down=i;if(U[i]>U[top])top=i;}
  const inside=U[down]<=hi&&U[top]>=lo;
  if(k&&inside!==met){
   if(met?U[down]>hi:mu>hi)tip(mf,mr,mu,F[down],R[down],U[down],hi);else tip(tf,tr,tu,F[top],R[top],U[top],lo);
  }
  met=inside;mf=F[down];mr=R[down];mu=U[down];tf=F[top];tr=R[top];tu=U[top];
  if(!inside)continue;
  for(let i=0;i<all;i++){
   const u=U[i],j=i+1===all?0:i+1,w=U[j];
   if(u>=lo&&u<=hi){const r=R[i];if(r<min||r===min&&u>lu){min=r;lf=F[i];lu=u;}if(r>max||r===max&&u>ru){max=r;rf=F[i];ru=u;}}
   if((u<lo)!==(w<lo)){const t=(lo-u)/(w-u),r=R[i]+(R[j]-R[i])*t,f=F[i]+(F[j]-F[i])*t;if(r<min){min=r;lf=f;lu=lo;}if(r>max){max=r;rf=f;ru=lo;}}
   if((u<hi)!==(w<hi)){const t=(hi-u)/(w-u),r=R[i]+(R[j]-R[i])*t,f=F[i]+(F[j]-F[i])*t;if(r<min){min=r;lf=f;lu=hi;}if(r>max){max=r;rf=f;ru=hi;}}
  }
  if(min===Infinity)continue;
  LF[m]=lf;LR[m]=min;LU[m]=lu;RF[m]=rf;RR[m]=max;RU[m]=ru;m++;
 }
 // Counter-clockwise from above with starboard to the right: up the starboard
 // side and back along port.
 if(m<2){out.n=0;return out;}
 for(let i=0;i<m;i++){
  out.f[i]=RF[i];out.r[i]=RR[i];out.u[i]=RU[i];
  const j=2*m-1-i;out.f[j]=LF[i];out.r[j]=LR[i];out.u[j]=LU[i];
 }
 out.n=2*m;return out;
}
// Distance from a point to an outline, negative inside, the way out, and the
// nearest place on it.
let DIST=0,NF=0,NR=0,CF=0,CR=0,CU=0;
function toSlice(q,f,r){
 const n=q.n;let best=Infinity,inside=false,at=0,tt=0;
 for(let i=0;i<n;i++){
  const j=i+1===n?0:i+1,af=q.f[i],ar=q.r[i],ef=q.f[j]-af,er=q.r[j]-ar,pf=f-af,pr=r-ar,len=ef*ef+er*er;
  let t=len>EDGE?(pf*ef+pr*er)/len:0;t=t<0?0:t>1?1:t;
  const df=pf-t*ef,dr=pr-t*er,d=df*df+dr*dr;
  if(d<best){best=d;at=i;tt=t;}
  if((ar>r)!==(q.r[j]>r)&&f<ef*(r-ar)/er+af)inside=!inside;
 }
 const j=at+1===n?0:at+1,ef=q.f[j]-q.f[at],er=q.r[j]-q.r[at];
 CF=q.f[at]+tt*ef;CR=q.r[at]+tt*er;CU=q.u[at]+tt*(q.u[j]-q.u[at]);
 const d=Math.sqrt(best);
 if(d>1e-6){NF=(f-CF)/d;NR=(r-CR)/d;if(inside){NF=-NF;NR=-NR;}}
 // Right on the edge: the side of the outline tells the way out.
 else{const len=Math.hypot(ef,er)||1;NF=er/len;NR=-ef/len;let mf=0,mr=0;for(let i=0;i<n;i++){mf+=q.f[i]/n;mr+=q.r[i]/n;}if((CF-mf)*NF+(CR-mr)*NR<0){NF=-NF;NR=-NR;}}
 DIST=inside?-d:d;return DIST;
}

// ---- Contacts --------------------------------------------------------------
const pool=[],MOST=240;let count=0;
function contact(a,b,gap,x,y,z,nx,ny,nz,shape,part){
 if(count>=MOST)return null;
 let q=pool[count];
 if(!q)q=pool[count]={a:null,b:null,gap:0,x:0,y:0,z:0,nx:0,ny:0,nz:0,shape:null,part:'',bar:null,their:null,mu:0,e:0,give:0,press:0,damp:0,
  rax:0,ray:0,raz:0,rbx:0,rby:0,rbz:0,kn:0,flat:false,ex:0,ey:0,ez:0,gx:0,gy:0,gz:0,kuu:0,kuv:0,kvv:0,ju:0,jv:0,jn:0,jx:0,jy:0,jz:0,jp:0,want:0,soft:0,push:0,vn:0,bed:false,arm:0,patch:0,tx:0,ty:0};
 count++;
 q.their=null;q.a=a;q.b=b;q.gap=gap;q.x=x;q.y=y;q.z=z;q.nx=nx;q.ny=ny;q.nz=nz;q.shape=shape;q.part=part;q.bar=null;q.bed=false;q.arm=0;q.give=0;q.patch=0;
 return q;
}
// Pairs up what the two sides are made of.
function join(q,one,other){
 q.mu=one.mu*other.mu;q.e=Math.min(.6,one.e*other.e);
 const soft=one.give?other.give?null:one:other.give?other:undefined;
 if(soft===undefined){q.give=0;return q;}
 if(soft){q.give=soft.give;q.press=soft.press;q.damp=soft.damp;}
 else{q.give=one.give+other.give;q.press=one.press*other.press/(one.press+other.press);q.damp=Math.max(one.damp,other.damp);}
 return q;
}
// Candidates for one pair of things; only the few that matter are kept: the
// deepest, the one farthest along the same face, and one on another face.
const cand=[],PATCH=.22;let found=0;
function offer(gap,f,r,u,nf,nr,nu){
 let q=cand[found];if(!q)q=cand[found]={gap:0,f:0,r:0,u:0,nf:0,nr:0,nu:0};
 q.gap=gap;q.f=f;q.r=r;q.u=u;q.nf=nf;q.nr=nr;q.nu=nu;if(found<120)found++;
}
function choose(b,other,shape,part,margin,one,two,bar){
 if(!found)return;
 let first=null;for(let i=0;i<found;i++)if(!first||cand[i].gap<first.gap)first=cand[i];
 let second=null,far=.15,third=null;
 for(let i=0;i<found;i++){
  const q=cand[i];if(q===first)continue;
  if(q.nf*first.nf+q.nr*first.nr+q.nu*first.nu>.8){const d=Math.abs((q.f-first.f)*first.nr-(q.r-first.r)*first.nf)-4*Math.max(0,q.gap-first.gap);if(d>far){far=d;second=q;}}
  else if(!third||q.gap<third.gap)third=q;
 }
 found=0;
 for(let k=0;k<3;k++){
  const q=k===0?first:k===1?second:third;if(!q)continue;
  const p=contact(b,other,q.gap,b.x+q.f*b.ct+q.r*b.st,b.y+q.f*b.st-q.r*b.ct,b.z+q.u,q.nf*b.ct+q.nr*b.st,q.nf*b.st-q.nr*b.ct,q.nu,shape,part);
  if(!p)return;
  join(p,one,two);if(bar)p.bar=bar;else p.patch=PATCH;
 }
}
// A hull against a post. `margin` is how far ahead it looks.
function hullPost(b,shape,margin,one,df,dr,mate=null){
 for(const off of b.form.offsets){
  const q=slice(b,off,shape.low,shape.high);if(!q.n)continue;
  if(toSlice(q,df,dr)-shape.r<margin){offer(DIST-shape.r,CF,CR,CU,-NF,-NR,0);choose(b,mate,shape,'hull',margin,one,shape.matter);}
 }
}
// The corners of a block in her own frame.
const BF=new Float64Array(32),BR=new Float64Array(32),BNF=new Float64Array(32),BNR=new Float64Array(32);
function blockIn(b,shape){
 for(let i=0;i<shape.n;i++){
  const x=shape.px[i]-b.x,y=shape.py[i]-b.y;BF[i]=x*b.ct+y*b.st;BR[i]=x*b.st-y*b.ct;
  BNF[i]=shape.nx[i]*b.ct+shape.ny[i]*b.st;BNR[i]=shape.nx[i]*b.st-shape.ny[i]*b.ct;
 }
}
// Distance from a point to the block now in BF and BR. Behind an end that runs on
// into the next piece it answers nothing, for that piece does.
let PD=0,PF=0,PR=0;
function toBlock(shape,f,r){
 let most=-Infinity,at=0;const n=shape.n;
 for(let i=0;i<n;i++){
  const d=(f-BF[i])*BNF[i]+(r-BR[i])*BNR[i];
  if(shape.open&&shape.open[i]){if(d>0)return PD=Infinity;continue;}
  if(d>most){most=d;at=i;}
 }
 PF=BNF[at];PR=BNR[at];
 if(most<=0)return PD=most;
 // Outside: past the end of that side the corner is nearest.
 const j=at+1===n?0:at+1,ef=BF[j]-BF[at],er=BR[j]-BR[at],len=ef*ef+er*er,t=((f-BF[at])*ef+(r-BR[at])*er)/len;
 if(t>=0&&t<=1)return PD=most;
 const k=t<0?at:j,df=f-BF[k],dr=r-BR[k],d=Math.hypot(df,dr)||1e-9;PF=df/d;PR=dr/d;return PD=d;
}
// Whether she lay on this thing a moment ago, and from now on that she does.
function aboard(b,shape,now){
 const r=b.rec,t=b.s?.time;if(!r||t==null)return false;let old=0;
 for(let i=0;i<4;i++){if(r.on[i]===shape){if(now)r.onAt[i]=t;return Math.abs(t-r.onAt[i])<.5;}if(r.onAt[i]<r.onAt[old])old=i;}
 if(now){r.on[old]=shape;r.onAt[old]=t;}return false;
}
function hullBlock(b,shape,margin,one){
 blockIn(b,shape);
 // The whole of her on the outer side of one of its sides: they cannot meet.
 const f=b.form,wide=f.wide+Math.abs(b.sh)*f.tall,long=f.reach+Math.abs(b.sp)*f.tall;
 for(let i=0;i<shape.n;i++)if(-BF[i]*BNF[i]-BR[i]*BNR[i]-long*Math.abs(BNF[i])-wide*Math.abs(BNR[i])>margin)return;
 for(const off of b.form.offsets){
  const q=slice(b,off,shape.low,shape.high);if(!q.n)continue;
  let least=Infinity;
  for(let i=0;i<q.n;i++)if(toBlock(shape,q.f[i],q.r[i])<margin){offer(PD,q.f[i],q.r[i],q.u[i],PF,PR,0);if(PD<least)least=PD;}
  for(let i=0;i<shape.n;i++){
   if(shape.open&&(shape.open[i]||shape.open[i?i-1:shape.n-1]))continue;
   if(toSlice(q,BF[i],BR[i])<margin){offer(DIST,CF,CR,CU,-NF,-NR,0);if(DIST<least)least=DIST;}
  }
  // Low things and the underside of a jetty: over or under may be the short way.
  if(least<-.02&&shape.high<2&&found){
   let over=shape.high-b.z-keelOver(b,off,shape);const under=b.z+b.high-shape.low;
   // What she has come to lie on she goes on lying on, though a blow or her own
   // weight presses her further down into it. An edge that her stem runs at with
   // speed is no ramp: it stops her like the rest of the side.
   let up=!shape.capped&&!shape.sheer&&over>0&&(over<Math.min(.35,-least)||over<Math.min(.9,-3*least)&&aboard(b,shape,false));
   if(up&&KN)up=nearing(b)<CLIMB;
   // A wing that comes down on it as she rights herself lies on it like a mast.
   if(!up&&b.c.wings&&!shape.capped){
    const o=shape.high-b.z-wingOver(b,shape);
    if(o>0&&o<Math.min(aboard(b,shape,false)?.35:.12,-least)&&nearing(b)<CLIMB){over=o;KN=0;KU=1;up=true;}
   }
   // On her side with her topsides down through the deck of a jetty she is held from
   // both sides of it at once, and there is no way out along it. Those who haul at
   // her get her up on it, and from there her keel rights her.
   if(!up&&least<-.5&&!shape.capped&&b.rec&&b.s&&Math.abs(b.s.heel||0)>HANDS.over&&working(b.s,b.rec)){
    const o=shape.high-b.z-sideOver(b,off,shape);if(o>0){over=o;KN=0;KU=1;up=true;}
   }
   if(up)aboard(b,shape,true);
   if(up)for(let i=0;i<found;i++){const p=cand[i];p.gap=-over*KU*Math.min(1,p.gap/least);p.nf=KN;p.nr=0;p.nu=KU;}
   else if(shape.low>0&&!shape.rests&&under>0&&under<Math.min(.2,-least))for(let i=0;i<found;i++){const p=cand[i];p.gap=-under*Math.min(1,p.gap/least);p.nf=0;p.nr=0;p.nu=-1;}
  }
  choose(b,null,shape,'hull',margin,one,shape.matter);
 }
}
// How fast she runs at the side she is deepest in.
function nearing(b){
 let d=cand[0];for(let i=1;i<found;i++)if(cand[i].gap<d.gap)d=cand[i];
 return -(b.vx*(d.nf*b.ct+d.nr*b.st)+b.vy*(d.nf*b.st-d.nr*b.ct));
}
// How low the rails of her wings are over that block.
function wingOver(b,shape){
 const w=b.c.wings,y=w.low+w.rise,{ch,sh,cp,sp}=b;let least=Infinity;
 for(const z of [-w.outer,w.outer])for(let i=0;i<5;i++){
  const x=w.from+(w.to-w.from)*i/4,uy=ch*y-sh*z,u=sp*x+cp*uy;
  if(u<least&&toBlock(shape,cp*x-sp*uy,sh*y+ch*z)<=0)least=u;
 }
 return least;
}
// How low the hull is over the block now in BF and BR. A long bow that comes down
// on a low boat lies on it, though the rest of the hull is far deeper. Where the
// keel goes on down outside the edge the edge pushes square on it, up and back:
// a bow is held back as much as it is lifted, and she is not driven on into it.
let KN=0,KU=1;const CLIMB=2;
function keelOver(b,off,shape){
 const list=b.form.sections,{ch,sh,cp,sp}=b;let least=Infinity,p=null,q=null,wx=0,wy=0,was=Infinity;
 let low=0;const from=(x,y)=>{const uy=ch*y-sh*off,d=toBlock(shape,cp*x-sp*uy,sh*y+ch*off),u=sp*x+cp*uy;if(d<=0&&u<least){least=u;low=x;}return d;};
 // Where the keel goes in over the edge counts as well as the points between.
 const at=(x,y)=>{const d=from(x,y);if((d>0)!==(was>0)&&d<9&&was<9){let a=d>0?1:0,c=1-a;for(let i=0;i<4;i++){const t=(a+c)/2;if(from(wx+(x-wx)*t,wy+(y-wy)*t)>0)a=t;else c=t;}}wx=x;wy=y;was=d;};
 for(let k=0;k<list.length;k++){p=q;q=list[k];if(p)for(let i=0;i<4;i++)at(p.x+(q.x-p.x)*i/4,p.y[0]+(q.y[0]-p.y[0])*i/4);}
 at(q.x,q.y[0]);KN=0;KU=1;if(least===Infinity)return b.low;
 const aft=keelAt(list,low-.15),here=keelAt(list,low),fore=keelAt(list,low+.15),slope=y=>sp*(y===aft?-.15:.15)+cp*ch*(y-here);
 const behind=aft===null?1:slope(aft),ahead=fore===null?1:slope(fore);
 if(behind<-.004!==ahead<-.004){const rise=behind<-.004?-behind/.15:ahead/.15,len=Math.hypot(rise,1);KN=-rise/len;KU=1/len;}
 return least;
}
// How low her side is over that block, for one that lies on it.
function sideOver(b,off,shape){
 const {ch,sh,cp,sp}=b;let least=Infinity;
 for(const q of b.form.sections)for(let i=0;i<q.n;i++)for(let side=-1;side<2;side+=2){
  const y=q.y[i],z=off+side*q.z[i],uy=ch*y-sh*z,u=sp*q.x+cp*uy;
  if(u<least&&toBlock(shape,cp*q.x-sp*uy,sh*y+ch*z)<=0)least=u;
 }
 return least;
}
function keelAt(list,x){
 if(x<list[0].x||x>list[list.length-1].x)return null;let k=1;while(k<list.length-1&&list[k].x<x)k++;
 const p=list[k-1],q=list[k];return p.y[0]+(q.y[0]-p.y[0])*(x-p.x)/(q.x-p.x);
}
function hullWall(b,shape,margin,one){
 const x=shape.ax-b.x,y=shape.ay-b.y,af=x*b.ct+y*b.st,ar=x*b.st-y*b.ct,tf=shape.tx*b.ct+shape.ty*b.st,tr=shape.tx*b.st-shape.ty*b.ct,nf=shape.nx*b.ct+shape.ny*b.st,nr=shape.nx*b.st-shape.ny*b.ct;
 for(const off of b.form.offsets){
  const q=slice(b,off,shape.low,shape.high);if(!q.n)continue;
  for(let i=0;i<q.n;i++){
   const pf=q.f[i]-af,pr=q.r[i]-ar,d=pf*nf+pr*nr;if(d>=margin||d<-3)continue;
   const t=pf*tf+pr*tr;if(t<0||t>shape.len)continue;
   // Round an outer corner the other wall may be nearer.
   if(d<0&&(shape.cornerA&&t<-d||shape.cornerB&&shape.len-t<-d))continue;
   offer(d,q.f[i],q.r[i],q.u[i],nf,nr,0);
  }
  if(shape.cornerA)corner(q,af,ar,margin,nf,nr);
  if(shape.cornerB)corner(q,af+tf*shape.len,ar+tr*shape.len,margin,nf,nr);
  // The flare of a high bow can stand out over the edge of the deck and come down
  // on it as she settles. The way out is then up, not back through the wall.
  let least=0;for(let i=0;i<found;i++)least=Math.min(least,cand[i].gap);
  if(least<-.02&&shape.high<2){
   const over=shape.high-b.z-wallOver(b,off,shape,af,ar,tf,tr,nf,nr);
   if(over>0&&(over<Math.min(.35,-1.5*least)||over<Math.min(.9,-3*least)&&aboard(b,shape,false))&&nearing(b)<CLIMB&&aboard(b,shape,true)!==null)for(let i=0;i<found;i++){const p=cand[i];p.gap=-over*Math.min(1,p.gap/least);p.nf=0;p.nr=0;p.nu=1;}
  }
  choose(b,null,shape,'hull',margin,one,shape.matter);
 }
}
// How low the part of her is that lies in over that wall: the points of her
// sections behind its face, and where her skin goes in through it.
function wallOver(b,off,shape,af,ar,tf,tr,nf,nr){
 const {ch,sh,cp,sp}=b;let least=Infinity,pd=0,pu=0,pt=0;
 for(const q of b.form.sections)for(let side=-1;side<2;side+=2)for(let i=0;i<q.n;i++){
  const y=q.y[i],z=off+side*q.z[i],uy=ch*y-sh*z,f=cp*q.x-sp*uy-af,r=sh*y+ch*z-ar,d=f*nf+r*nr,u=sp*q.x+cp*uy,t=f*tf+r*tr;
  if(t>=0&&t<=shape.len&&d<=0&&u<least)least=u;
  if(i&&d<=0!==pd<=0){const k=pd/(pd-d),at=pu+(u-pu)*k,along=pt+(t-pt)*k;if(along>=0&&along<=shape.len&&at<least)least=at;}
  pd=d;pu=u;pt=t;
 }
 return least;
}
function corner(q,f,r,margin,nf,nr){if(toSlice(q,f,r)<margin&&-NF*nf-NR*nr>-.2)offer(DIST,CF,CR,CU,-NF,-NR,0);}
// The stretch of a bar that lies in a band of heights: two ends, seen from above.
let F1=0,R1=0,U1=0,F2=0,R2=0,U2=0;
// A blade is met by its breadth, halfway through the band. When she heels, its
// upper and lower ends there stand to either side, and they are met as well.
const LEANS=[[0,0,0],[0,0,0]];let leans=false;
function barIn(b,p,low,high){
 const {ch,sh,cp,sp}=b,lo=low-b.z-p.r,hi=high-b.z+p.r;
 let uy=ch*p.ay-sh*p.az;const af=cp*p.ax-sp*uy,ar=sh*p.ay+ch*p.az,au=sp*p.ax+cp*uy;uy=ch*p.by-sh*p.bz;const bf=cp*p.bx-sp*uy,br=sh*p.by+ch*p.bz,bu=sp*p.bx+cp*uy;
 let t0=0,t1=1;const du=bu-au;
 if(Math.abs(du)<1e-6){if(au<lo||au>hi)return false;}
 else{const p0=(lo-au)/du,p1=(hi-au)/du;t0=Math.max(0,Math.min(p0,p1));t1=Math.min(1,Math.max(p0,p1));if(t0>=t1)return false;}
 if(p.chord){
  const t=(t0+t1)/2,half=p.chord/2*(1-.1*t),f=af+(bf-af)*t,r=ar+(br-ar)*t,u=au+du*t;
  F1=f-half*cp;R1=r;U1=u-half*sp;F2=f+half*cp;R2=r;U2=u+half*sp;
  leans=Math.abs(br-ar)*(t1-t0)>.08;
  if(leans)for(let k=0;k<2;k++){const e=k?t1:t0,q=LEANS[k];q[0]=af+(bf-af)*e;q[1]=ar+(br-ar)*e;q[2]=au+du*e;}
  return true;
 }
 leans=false;
 F1=af+(bf-af)*t0;R1=ar+(br-ar)*t0;U1=au+du*t0;F2=af+(bf-af)*t1;R2=ar+(br-ar)*t1;U2=au+du*t1;return true;
}
// From the bar now in F1..U2 to a point: distance and the way from the point.
function toBar(f,r){
 const ef=F2-F1,er=R2-R1,len=ef*ef+er*er;let t=len>EDGE?((f-F1)*ef+(r-R1)*er)/len:.5;t=t<0?0:t>1?1:t;
 CF=F1+ef*t;CR=R1+er*t;CU=U1+(U2-U1)*t;
 const df=CF-f,dr=CR-r,d=Math.hypot(df,dr);
 if(d>1e-6){NF=df/d;NR=dr/d;}else{const l=Math.sqrt(len)||1;NF=len>EDGE?-er/l:0;NR=len>EDGE?ef/l:1;}
 return DIST=d;
}
// The stretch of that bar that is in over the block in BF and BR, from LO to HI.
let LO=0,HI=1;
function stretch(shape){
 LO=0;HI=1;
 for(let i=0;i<shape.n;i++){
  const one=(F1-BF[i])*BNF[i]+(R1-BR[i])*BNR[i],two=(F2-BF[i])*BNF[i]+(R2-BR[i])*BNR[i];
  if(one>=0&&two>=0)return false;
  if(one>0)LO=Math.max(LO,one/(one-two));else if(two>0)HI=Math.min(HI,one/(one-two));
 }
 return LO<HI;
}
function barShape(b,p,shape,margin,one,df,dr,mate=null){
 // The crew who haul her off lift the pole and the boom clear of what they hang in.
 if((p.part==='sprit'||p.part==='foil'||p.part==='boom')&&b.rec&&b.s&&working(b.s,b.rec))return;
 if(p.part==='tower'&&!shape.air)return;
 if(shape.form===2){if(!barIn(b,p,-60,shape.high))return;}
 else if(!barIn(b,p,shape.low,shape.high))return;
 if(shape.form===0){
  if(toBar(df,dr)-shape.r-p.r<margin)offer(DIST-shape.r-p.r,CF,CR,CU,NF,NR,0);
  if(leans)for(const q of LEANS){
   const f=q[0]-(F1+F2)/2,r=q[1]-R1,u=q[2]-(U1+U2)/2;F1+=f;F2+=f;R1+=r;R2+=r;U1+=u;U2+=u;
   if(toBar(df,dr)-shape.r-p.r<margin)offer(DIST-shape.r-p.r,CF,CR,CU,NF,NR,0);
  }
 }else if(shape.form===2){
  const x=shape.ax-b.x,y=shape.ay-b.y,af=x*b.ct+y*b.st,ar=x*b.st-y*b.ct,tf=shape.tx*b.ct+shape.ty*b.st,tr=shape.tx*b.st-shape.ty*b.ct,nf=shape.nx*b.ct+shape.ny*b.st,nr=shape.nx*b.st-shape.ny*b.ct;
  for(let k=0;k<(leans?4:2);k++){
   const e=k>1?LEANS[k-2]:null,f=e?e[0]:k?F2:F1,r=e?e[1]:k?R2:R1,d=(f-af)*nf+(r-ar)*nr-p.r,t=(f-af)*tf+(r-ar)*tr;
   if(d<margin&&d>-3&&t>=0&&t<=shape.len&&!(d<0&&(shape.cornerA&&t<-d||shape.cornerB&&shape.len-t<-d)))offer(d,f,r,e?e[2]:k?U2:U1,nf,nr,0);
  }
  // The rig of a boat on her side comes down across the edge and rests on it. The
  // lowest place on it that is in over the quay tells how far down it is.
  if(p.part==='mast'||p.part==='boom'||p.part==='sprit'){
   const one=(F1-af)*nf+(R1-ar)*nr,two=(F2-af)*nf+(R2-ar)*nr;
   if(Math.min(one,two)<-.02){
    const cut=one*two<0?one/(one-two):-1,k=cut>=0&&U1+(U2-U1)*cut<(one<two?U1:U2)?cut:one<two?0:1,f=F1+(F2-F1)*k,r=R1+(R2-R1)*k,u=U1+(U2-U1)*k,t=(f-af)*tf+(r-ar)*tr,over=shape.high-b.z-u+p.r;
    if(t>=0&&t<=shape.len&&over<Math.min(p.part==='sprit'||p.joint?.12:.35,p.r-Math.min(one,two))){found=0;offer(-over,f,r,u,0,0,1);}
   }
  }
  if(shape.cornerA&&toBar(af,ar)-p.r<margin&&NF*nf+NR*nr>-.2)offer(DIST-p.r,CF,CR,CU,NF,NR,0);
  if(shape.cornerB&&toBar(af+tf*shape.len,ar+tr*shape.len)-p.r<margin&&NF*nf+NR*nr>-.2)offer(DIST-p.r,CF,CR,CU,NF,NR,0);
 }else{
  blockIn(b,shape);
  for(let k=0;k<3;k++){
   const t=k*.5,f=F1+(F2-F1)*t,r=R1+(R2-R1)*t,u=U1+(U2-U1)*t;
   if(toBlock(shape,f,r)-p.r<margin)offer(PD-p.r,f,r,u,PF,PR,0);
  }
  if(leans)for(const q of LEANS)if(toBlock(shape,q[0],q[1])-p.r<margin)offer(PD-p.r,q[0],q[1],q[2],PF,PR,0);
  for(let i=0;i<shape.n;i++){
   if(shape.open&&(shape.open[i]||shape.open[i?i-1:shape.n-1]))continue;
   if(toBar(BF[i],BR[i])-p.r<margin&&(F1-F2)**2+(R1-R2)**2>.01)offer(DIST-p.r,CF,CR,CU,NF,NR,0);
  }
  // The mast or the boom of a boat that is heeled over comes down across a jetty or
  // a mole and rests on it, and so does the pole of one that has run in over it.
  // From below the pole meets the deck. The rig of the windsurfer stands on a loose
  // foot, and lifts no board.
  if((p.part==='mast'||p.part==='boom'||p.part==='sprit')&&found&&!shape.capped&&shape.high<2){
   let least=0;for(let i=0;i<found;i++)least=Math.min(least,cand[i].gap);
   // Only the stretch of it that is in over the block can lie on the block. One
   // that goes in at one side and out at another has no way out but up.
   const over=least<-.02&&stretch(shape)?shape.high-b.z-Math.min(U1+(U2-U1)*LO,U1+(U2-U1)*HI)+p.r:0,under=b.z+Math.max(U1,U2)+p.r-shape.low;
   if(over>0&&over<(p.part==='sprit'||p.joint?Math.min(.12,-least):LO>0&&HI<1?.6:Math.min(.35,-least))){
    found=0;for(const t of [LO,HI]){const u=U1+(U2-U1)*t,gap=b.z+u-p.r-shape.high;if(gap<margin)offer(gap,F1+(F2-F1)*t,R1+(R2-R1)*t,u,0,0,1);}
   }else if(p.part==='sprit'&&shape.low>0&&!shape.rests&&under>0&&under<Math.min(.12,-least))for(let i=0;i<found;i++){const q=cand[i];if(q.gap<-.02){q.gap=shape.low-b.z-q.u-p.r;q.nf=0;q.nr=0;q.nu=-1;}}
  }
  // A boom that is far inside goes out the way it came, to the side her mast is on.
  // The nearest side may be the far one, and would draw her in after it.
  if(p.part==='boom'&&found){
   let least=0;for(let i=0;i<found;i++)if(!cand[i].nu)least=Math.min(least,cand[i].gap);
   const uy=b.ch*p.ay-b.sh*p.az,f=b.cp*p.ax-b.sp*uy,r=b.sh*p.ay+b.ch*p.az;
   if(least<-.35&&toBlock(shape,f,r)>0&&PD<Infinity){
    const one=(F1-f)*PF+(R1-r)*PR,two=(F2-f)*PF+(R2-r)*PR,first=one<two;found=0;
    offer(PD+Math.min(one,two)-p.r,first?F1:F2,first?R1:R2,first?U1:U2,PF,PR,0);
   }
  }
 }
 if(found)choose(b,mate,shape,p.part,margin,p.soft||one,shape.matter,p);
}
function touchWorld(b,margin){
 const list=b.rec.near,one=skinOf(b.c),reach=b.reach+margin,f=b.form,wide=f.wide+Math.abs(b.sh)*f.tall,long=f.reach+Math.abs(b.sp)*f.tall;
 for(let i=0;i<list.length;i++){
  const shape=list[i];if(shape.form===3)continue;
  const x=shape.x-b.x,y=shape.y-b.y,far=reach+shape.reach;
  if(x*x+y*y>far*far)continue;
  const df=x*b.ct+y*b.st,dr=x*b.st-y*b.ct;
  // The hull is long and narrow: most of what is near her lies too far out abeam.
  const room=margin+shape.reach;
  if(Math.abs(dr)<wide+room&&Math.abs(df)<long+room&&shape.low<b.z+b.high+margin&&shape.high>b.z+b.low-margin){
   if(shape.form===0)hullPost(b,shape,margin,one,df,dr);
   else if(shape.form===2)hullWall(b,shape,margin,one);
   else hullBlock(b,shape,margin,one);
  }
  for(let k=0;k<b.bars.length;k++){
   // A mast stands over her as long as she is upright.
   const p=b.bars[k],own=p.part==='mast'?Math.abs(p.bx)+Math.abs(p.bz)+(Math.abs(b.sh)+Math.abs(b.sp))*Math.abs(p.by)+p.r:p.far??=farthest(p),most=own+margin+shape.reach;
   if(x*x+y*y<most*most)barShape(b,p,shape,margin,one,df,dr);
  }
 }
}
function touchFloat(b,f,margin){
 const shape=f.shape,x=f.x-b.x,y=f.y-b.y,far=b.reach+shape.r+margin;if(x*x+y*y>far*far)return;
 shape.low=f.z+f.kind.low;shape.high=f.z+f.kind.high;
 const one=skinOf(b.c),df=x*b.ct+y*b.st,dr=x*b.st-y*b.ct;
 if(shape.low<b.z+b.high&&shape.high>b.z+b.low)hullPost(b,shape,margin,one,df,dr,f);
 for(let k=0;k<b.bars.length;k++)barShape(b,b.bars[k],shape,margin,one,df,dr,f);
}
// The bed at the points that were sounded before the step.
function touchBed(b,margin){
 const rec=b.rec,{ch,sh,cp,sp}=b;
 for(let i=0;i<rec.bed;i++){
  const p=rec.points[i];if(!p.near)continue;
  const uy=ch*p.y-sh*p.z,f=cp*p.x-sp*uy,r=sh*p.y+ch*p.z,u=sp*p.x+cp*uy,x=b.x+f*b.ct+r*b.st,y=b.y+f*b.st-r*b.ct,z=b.z+u;
  const gap=(z-p.h-(x-p.wx)*p.sx-(y-p.wy)*p.sy)*p.nz;if(gap>=margin)continue;
  const q=contact(b,null,gap,x,y,z,-p.sx*p.nz,-p.sy*p.nz,p.nz,null,p.kind);if(!q)return;
  q.bed=true;q.mu=0;q.e=p.ground.sink?0:.06;q.bar=p;
  // Sand and mud let her sink in until they carry her.
  if(p.ground.sink){q.give=6*p.ground.sink;q.press=9.81*b.m/(p.ground.sink*3);q.damp=2.2;}
 }
}

// ---- Two boats -------------------------------------------------------------
const other=newSlice();
function shift(from,q,to){
 // The outline of one boat in the frame of the other.
 other.n=q.n;const c=Math.cos(from.th-to.th),s=Math.sin(from.th-to.th),x=from.x-to.x,y=from.y-to.y,f0=x*to.ct+y*to.st,r0=x*to.st-y*to.ct;
 for(let i=0;i<q.n;i++){other.f[i]=f0+q.f[i]*c+q.r[i]*s;other.r[i]=r0-q.f[i]*s+q.r[i]*c;other.u[i]=q.u[i]+from.z-to.z;}
 return other;
}
function touchBoats(a,b,margin){
 const dx=b.x-a.x,dy=b.y-a.y,far=a.reach+b.reach+margin;if(dx*dx+dy*dy>far*far)return;
 const low=Math.max(a.z+a.low,b.z+b.low),high=Math.min(a.z+a.high,b.z+b.high),one=skinOf(a.c),two=skinOf(b.c);
 if(low<high)for(const p of a.form.offsets)for(const q of b.form.offsets){
  const A=slice(a,p,low,high),Q=slice(b,q,low,high);if(!A.n||!Q.n)continue;
  const moved=shift(b,Q,a);
  for(let i=0;i<moved.n;i++)if(toSlice(A,moved.f[i],moved.r[i])<margin)offer(DIST,CF,CR,CU,-NF,-NR,0);
  // And her own corners against the other's side.
  for(let i=0;i<A.n;i++)if(toSlice(moved,A.f[i],A.r[i])<margin)offer(DIST,CF,CR,A.u[i],NF,NR,0);
  let least=0;for(let i=0;i<found;i++)least=Math.min(least,cand[i].gap);
  if(least<-Math.max(.12,.1*Math.min(a.c.beam,b.c.beam))){
   // Set down inside each other. The nearest side means nothing then; they part
   // the way they lie.
   const f=dx*a.ct+dy*a.st,r=dx*a.st-dy*a.ct,d=Math.hypot(f,r)||1;found=0;offer(least,f/2,r/2,(low+high)/2-a.z,d>1e-3?-f/d:-1,d>1e-3?-r/d:0,0);
  }
  chooseBoth(a,b,'hull','hull',one,two,null,null);
 }
 for(let i=0;i<a.bars.length;i++)barHull(a,a.bars[i],b,margin,one,two,false);
 for(let i=0;i<b.bars.length;i++)barHull(b,b.bars[i],a,margin,two,one,true);
 for(let i=0;i<a.bars.length;i++)for(let j=0;j<b.bars.length;j++)barBar(a,a.bars[i],b,b.bars[j],margin,one,two);
}
function chooseBoth(a,b,part,theirs,one,two,bar,their){
 const from=count;choose(a,b,null,part,0,one,two,bar);
 for(let i=from;i<count;i++){pool[i].shape=theirs;pool[i].their=their;}
}
function barHull(a,p,b,margin,one,two){
 if(p.part==='tower'||!barIn(a,p,b.z+b.low,b.z+b.high))return;
 const lo=Math.min(U1,U2)+a.z-p.r,hi=Math.max(U1,U2)+a.z+p.r;
 // Too far away to matter?
 const f=(F1+F2)/2,r=(R1+R2)/2,x=a.x+f*a.ct+r*a.st-b.x,y=a.y+f*a.st-r*a.ct-b.y,far=b.reach+margin+Math.hypot(F1-F2,R1-R2)/2+p.r;if(x*x+y*y>far*far)return;
 for(const off of b.form.offsets){
  const Q=slice(b,off,Math.max(lo,b.z+b.low),Math.min(hi,b.z+b.high));if(!Q.n)continue;
  const moved=shift(b,Q,a);
  for(let k=0;k<3;k++){const t=k*.5,pf=F1+(F2-F1)*t,pr=R1+(R2-R1)*t;if(toSlice(moved,pf,pr)-p.r<margin)offer(DIST-p.r,pf,pr,U1+(U2-U1)*t,NF,NR,0);}
  if((F1-F2)**2+(R1-R2)**2>.01)for(let i=0;i<moved.n;i++)if(toBar(moved.f[i],moved.r[i])-p.r<margin)offer(DIST-p.r,CF,CR,CU,NF,NR,0);
  chooseBoth(a,b,p.part,'hull',p.soft||one,two,p,null);
 }
}
const S1=[0,0,0],S2=[0,0,0],T1=[0,0,0],T2=[0,0,0];
function barEnds(b,p,A,B){
 const {ch,sh,cp,sp,ct,st}=b;let uy=ch*p.ay-sh*p.az,f=cp*p.ax-sp*uy,r=sh*p.ay+ch*p.az;A[0]=b.x+f*ct+r*st;A[1]=b.y+f*st-r*ct;A[2]=b.z+sp*p.ax+cp*uy;
 uy=ch*p.by-sh*p.bz;f=cp*p.bx-sp*uy;r=sh*p.by+ch*p.bz;B[0]=b.x+f*ct+r*st;B[1]=b.y+f*st-r*ct;B[2]=b.z+sp*p.bx+cp*uy;
}
const RIG={mast:1,boom:1,sprit:1,foil:1,keel:0,beam:1};
function barBar(a,p,b,q,margin,one,two){
 if(!RIG[p.part]||!RIG[q.part])return;
 barEnds(a,p,S1,S2);barEnds(b,q,T1,T2);
 // The nearest points of two straight lines in space.
 const ux=S2[0]-S1[0],uy=S2[1]-S1[1],uz=S2[2]-S1[2],vx=T2[0]-T1[0],vy=T2[1]-T1[1],vz=T2[2]-T1[2],wx=S1[0]-T1[0],wy=S1[1]-T1[1],wz=S1[2]-T1[2];
 const A=ux*ux+uy*uy+uz*uz,E=vx*vx+vy*vy+vz*vz,B=ux*vx+uy*vy+uz*vz,C=ux*wx+uy*wy+uz*wz,G=vx*wx+vy*wy+vz*wz,D=A*E-B*B;
 let s=D>1e-6?clamp((B*G-C*E)/D,0,1):0,t=(B*s+G)/E;if(t<0){t=0;s=clamp(-C/A,0,1);}else if(t>1){t=1;s=clamp((B-C)/A,0,1);}
 const x=wx+s*ux-t*vx,y=wy+s*uy-t*vy,z=wz+s*uz-t*vz,d=Math.hypot(x,y,z),gap=d-p.r-q.r;if(gap>=margin||d<1e-6)return;
 const k=contact(a,b,gap,S1[0]+s*ux,S1[1]+s*uy,S1[2]+s*uz,x/d,y/d,z/d,q.part,p.part);if(k){join(k,one,two);k.bar=p;k.their=q;}
}

// ---- The push ----------------------------------------------------------------
const spin=(b,x,y,z)=>{TX=b.ixx*x+b.ixy*y+b.ixz*z;TY=b.ixy*x+b.iyy*y+b.iyz*z;TZ=b.ixz*x+b.iyz*y+b.izz*z;};
let TX=0,TY=0,TZ=0;
// How easily a spot of a body gives way in a direction.
function ease(b,rx,ry,rz,nx,ny,nz){
 const x=ry*nz-rz*ny,y=rz*nx-rx*nz,z=rx*ny-ry*nx;spin(b,x,y,z);return b.im*(nx*nx+ny*ny)+b.iz*nz*nz+x*TX+y*TY+z*TZ;
}
function hitBody(b,rx,ry,rz,x,y,z){
 b.vx+=x*b.im;b.vy+=y*b.im;b.vz+=z*b.iz;spin(b,ry*z-rz*y,rz*x-rx*z,rx*y-ry*x);b.wx+=TX;b.wy+=TY;b.wz+=TZ;b.hit=true;
}
function nudge(b,rx,ry,rz,x,y,z){
 b.px+=x*b.im;b.py+=y*b.im;b.pz+=z*b.iz;spin(b,ry*z-rz*y,rz*x-rx*z,rx*y-ry*x);b.sx+=TX;b.sy+=TY;b.sz+=TZ;
}
let VX=0,VY=0,VZ=0;
function speedAt(q){
 const a=q.a,b=q.b;
 VX=a.vx+a.wy*q.raz-a.wz*q.ray;VY=a.vy+a.wz*q.rax-a.wx*q.raz;VZ=a.vz+a.wx*q.ray-a.wy*q.rax;
 if(q.arm){const w=(a.boomRate+a.wz)*q.arm;VX+=w*q.px;VY+=w*q.py;}
 if(b){VX-=b.vx+b.wy*q.rbz-b.wz*q.rby;VY-=b.vy+b.wz*q.rbx-b.wx*q.rbz;VZ-=b.vz+b.wx*q.rby-b.wy*q.rbx;}
}
function push(q,x,y,z){
 const a=q.a;
 if(q.arm){
  // A swinging boom gives way, and she gets the push where it hangs on the mast.
  const was=a.wz;hitBody(a,q.rax,q.ray,q.raz,x,y,z);a.boomRate+=(x*q.px+y*q.py)*q.arm/a.c.boomInertia-a.wz+was;
 }else hitBody(a,q.rax,q.ray,q.raz,x,y,z);
 if(q.b)hitBody(q.b,q.rbx,q.rby,q.rbz,-x,-y,-z);
}
const TURNS=12,CREEP=.35;
function solve(h){
 for(let i=0;i<count;i++){
  const q=pool[i],a=q.a,b=q.b;
  q.rax=q.x-a.x-a.gx;q.ray=q.y-a.y-a.gy;q.raz=q.z-a.z-a.gz;
  if(q.bar?.joint){const p=q.bar.joint,uy=a.ch*p.y,f=a.cp*p.x-a.sp*uy,r=a.sh*p.y;q.rax=f*a.ct+r*a.st-a.gx;q.ray=f*a.st-r*a.ct-a.gy;q.raz=a.sp*p.x+a.cp*uy-a.gz;}
  if(b){q.rbx=q.x-b.x-b.gx;q.rby=q.y-b.y-b.gy;q.rbz=q.z-b.z-b.gz;}
  if(q.bar?.boom)swing(q,a);
  let k=ease(a,q.rax,q.ray,q.raz,q.nx,q.ny,q.nz)+(q.arm?(q.arm*(q.nx*q.px+q.ny*q.py))**2/a.c.boomInertia:0);
  if(b)k+=ease(b,q.rbx,q.rby,q.rbz,q.nx,q.ny,q.nz);
  q.kn=1/k;q.flat=false;if(a.rec&&!q.bed)q.mu*=b?.rec?Math.min(a.rec.slack,b.rec.slack):a.rec.slack;q.ju=q.jv=0;q.jn=q.jx=q.jy=q.jz=q.jp=q.tx=q.ty=0;
  speedAt(q);const vn=VX*q.nx+VY*q.ny+VZ*q.nz;q.vn=vn;q.soft=0;q.want=0;q.push=0;
  if(q.bed)holdOf(q,vn);
  const deep=-q.gap;
  if(q.give&&deep>0&&deep<q.give){
   // A spring that is worked out at the end of the stride, so it never throws.
   const stiff=q.press*(1+3*(deep/q.give)**3),c=2*q.damp*Math.sqrt(stiff/k),s=h*(h*stiff+c);
   q.soft=1/s;q.want=stiff*deep/(h*stiff+c);
   // It gives back no more than the blow has brought. Things that lay inside each
   // other from the start have brought nothing, and are only led apart.
   const m=a.rec,t=a.s.time,left=m.blow*Math.exp((m.blowAt-t)*1.5);
   if(!(left>-vn)){m.blow=Math.max(0,-vn);m.blowAt=t;q.most=Math.max(CREEP,-vn);}else q.most=Math.max(CREEP,left);
  }else{
   // Hard. She may come right up to it, and a real blow gives a little back.
   const past=deep-q.give;
   if(vn<-STILL&&past>vn*h)q.want=-q.e*vn;
   else if(past<0)q.want=past/h;
   if(past>SLOP)q.push=Math.min(CREEP,(past-SLOP)*8);
  }
 }
 // Rub works along the surface. Worked out with the normal push of the turn before.
 for(let n=0;n<TURNS;n++)for(let i=0;i<count;i++){
  const q=pool[i];
  speedAt(q);
  let vn=VX*q.nx+VY*q.ny+VZ*q.nz,j=q.soft?(q.want-vn-q.soft*q.jn)/(1/q.kn+q.soft):(q.want-vn)*q.kn;
  if(q.soft)j=Math.min(j,(q.most-vn)*q.kn);
  const was=q.jn;q.jn=Math.max(0,was+j);j=q.jn-was;if(j)push(q,j*q.nx,j*q.ny,j*q.nz);
  if(q.mu&&q.jn){
   if(!q.flat)level(q);
   speedAt(q);
   const u=VX*q.ex+VY*q.ey+VZ*q.ez,v=VX*q.gx+VY*q.gy+VZ*q.gz;
   // Keep the sum of the rub inside the cone, and give only the difference.
   let x=q.ju-(q.kuu*u+q.kuv*v),y=q.jv-(q.kuv*u+q.kvv*v);const most=q.mu*q.jn,size=Math.hypot(x,y);
   if(size>most){const s=most/size;x*=s;y*=s;}
   const du=x-q.ju,dv=y-q.jv;q.ju=x;q.jv=y;
   if(du||dv){const jx=du*q.ex+dv*q.gx,jy=du*q.ey+dv*q.gy,jz=du*q.ez+dv*q.gz;push(q,jx,jy,jz);q.jx+=jx;q.jy+=jy;q.jz+=jz;}
   if(q.patch)lean(q);
  }
 }
 // Things that overlap are led apart at a walking pace. It moves them and leaves
 // their speeds alone, so nothing is thrown.
 let any=false;for(let i=0;i<count;i++)if(pool[i].push)any=true;
 if(any)for(let n=0;n<TURNS;n++)for(let i=0;i<count;i++){
  const q=pool[i],a=q.a,b=q.b;if(!q.push&&!q.jp||q.arm)continue;
  let v=(a.px+a.sy*q.raz-a.sz*q.ray)*q.nx+(a.py+a.sz*q.rax-a.sx*q.raz)*q.ny+(a.pz+a.sx*q.ray-a.sy*q.rax)*q.nz;
  if(b)v-=(b.px+b.sy*q.rbz-b.sz*q.rby)*q.nx+(b.py+b.sz*q.rbx-b.sx*q.rbz)*q.ny+(b.pz+b.sx*q.rby-b.sy*q.rbx)*q.nz;
  const was=q.jp;q.jp=Math.max(0,was+(q.push-v)*q.kn);const j=q.jp-was;if(!j)continue;
  nudge(a,q.rax,q.ray,q.raz,j*q.nx,j*q.ny,j*q.nz);if(b)nudge(b,q.rbx,q.rby,q.rbz,-j*q.nx,-j*q.ny,-j*q.nz);
  a.free=true;if(b)b.free=true;
 }
}
// Two ways along the surface, and how hard she is to move each of them. A bow is
// swung aside far more easily than it is lifted, so they are worked out together:
// one figure for both would push her on past standing still and feed her speed.
let WX=0,WY=0,WZ=0;
function given(b,rx,ry,rz,x,y,z){
 spin(b,ry*z-rz*y,rz*x-rx*z,rx*y-ry*x);WX+=x*b.im+TY*rz-TZ*ry;WY+=y*b.im+TZ*rx-TX*rz;WZ+=z*b.iz+TX*ry-TY*rx;
}
function level(q){
 const {nx,ny,nz}=q,l=Math.hypot(nx,ny);q.flat=true;
 if(l>.3){q.ex=-ny/l;q.ey=nx/l;q.ez=0;}else{const m=Math.hypot(nz,nx);q.ex=nz/m;q.ey=0;q.ez=-nx/m;}
 q.gx=ny*q.ez-nz*q.ey;q.gy=nz*q.ex-nx*q.ez;q.gz=nx*q.ey-ny*q.ex;
 let uu,uv=0,vv;
 if(q.arm)uu=vv=a2(q,q.ex,q.ey,q.ez)+a2(q,q.gx,q.gy,q.gz)+(q.b?ease(q.b,q.rbx,q.rby,q.rbz,q.ex,q.ey,q.ez)+ease(q.b,q.rbx,q.rby,q.rbz,q.gx,q.gy,q.gz):0);
 else{
  WX=WY=WZ=0;given(q.a,q.rax,q.ray,q.raz,q.ex,q.ey,q.ez);if(q.b)given(q.b,q.rbx,q.rby,q.rbz,q.ex,q.ey,q.ez);
  uu=WX*q.ex+WY*q.ey+WZ*q.ez;uv=WX*q.gx+WY*q.gy+WZ*q.gz;
  WX=WY=WZ=0;given(q.a,q.rax,q.ray,q.raz,q.gx,q.gy,q.gz);if(q.b)given(q.b,q.rbx,q.rby,q.rbz,q.gx,q.gy,q.gz);vv=WX*q.gx+WY*q.gy+WZ*q.gz;
 }
 const det=uu*vv-uv*uv;q.kuu=vv/det;q.kvv=uu/det;q.kuv=-uv/det;
}
// A hull meets a wall with a piece of her side and not with a point. The push
// moves about within that piece and holds back her rolling and pitching, with no
// more than its size gives leverage for. She stays free to turn.
function lean(q){
 const a=q.a,b=q.b,wx=a.wx-(b?b.wx:0),wy=a.wy-(b?b.wy:0),w=Math.hypot(wx,wy);if(w<1e-4)return;
 const x=wx/w,y=wy/w,k=x*(a.ixx*x+a.ixy*y)+y*(a.ixy*x+a.iyy*y)+(b?x*(b.ixx*x+b.ixy*y)+y*(b.ixy*x+b.iyy*y):0);if(!(k>0))return;
 let tx=q.tx-wx/k*.8,ty=q.ty-wy/k*.8;const most=q.patch*q.jn,size=Math.hypot(tx,ty);if(size>most){tx*=most/size;ty*=most/size;}
 const dx=tx-q.tx,dy=ty-q.ty;q.tx=tx;q.ty=ty;
 spin(a,dx,dy,0);a.wx+=TX;a.wy+=TY;a.wz+=TZ;if(b){spin(b,-dx,-dy,0);b.wx+=TX;b.wy+=TY;b.wz+=TZ;}
}
const a2=(q,x,y,z)=>(q.arm*(x*q.px+y*q.py))**2/q.a.c.boomInertia+ease(q.a,q.rax,q.ray,q.raz,x,y,z);
// The boom swings until it reaches the end of its sheet; then it is part of her.
function swing(q,a){
 const c=a.c,s=Math.sin(a.boom),k=Math.cos(a.boom),f=-k,r=s;
 const ax=f*a.ct+r*a.st,ay=f*a.st-r*a.ct,qf=s,qr=k,px=qf*a.ct+qr*a.st,py=qf*a.st-qr*a.ct;
 const gx=q.x-a.x-(c.mastX*a.ct),gy=q.y-a.y-(c.mastX*a.st),arm=clamp(gx*ax+gy*ay,0,c.boomLength),out=(q.nx*px+q.ny*py)*Math.sign(a.boom||1);
 const limit=phys()?.boomLimit?.(a.s.sheet??0,c)??c.boomMax;
 if(arm<.1||out>0&&Math.abs(a.boom)>limit-.02){q.arm=0;return;}
 q.arm=arm;q.px=px;q.py=py;q.rax=c.mastX*a.ct-a.gx;q.ray=c.mastX*a.st-a.gy;
}
// What the bed holds back with, by how she moves over it.
function holdOf(q,vn){
 const p=q.bar,g=p.ground,tx=VX-vn*q.nx,ty=VY-vn*q.ny,v=Math.hypot(VX-vn*q.nx,VY-vn*q.ny,VZ-vn*q.nz),down=(tx*q.nx+ty*q.ny);
 q.mu=mix(g.slide,g.plough,clamp((v-.8)/4,0,1));
 if(down>.02*v&&v>.01)q.mu=g.back;
 if(g.sink&&p.h<1.2&&(down>-.02*v||v<.1))q.mu=mix(q.mu,DUG.hold,q.a.rec.dug);
}

// ---- The step ----------------------------------------------------------------
const POINT=new Map();
function soundings(c){
 if(POINT.has(c))return POINT.get(c);
 const B=boats(),out=[];
 const add=(x,y,z,kind)=>out.push({x,y,z,ox:x,oy:y,oz:z,kind,near:false,h:0,sx:0,sy:0,nz:1,wx:0,wy:0,ground:BED.sand});
 for(const off of c.hullOffsets||[0])for(const x of [-.40*c.length,0,.40*c.length])for(const side of [-.62,0,.62]){
  const z=side*B.halfBeamAt(c,x);add(x,B.hullBottom(c,x,z),z+off,off<0?'port hull':off>0?'starboard hull':'hull');
 }
 if(c.kind!=='foiler'){
  add(c.daggerX,c.waterBlades?.board.tip??c.deckY-c.daggerDepth,0,c.kind==='keelboat'?'keel':'daggerboard');
  for(const z of c.rudderOffsets||[0])add(c.rudderX,c.waterBlades?.rudder.tip??c.deckY-c.rudderDepth,z,'rudder');
 }
 // Up on land she lies on her decks and her rig as well.
 add(.40*c.length,c.deckY,0,'hull');add(-.40*c.length,c.deckY,0,'hull');
 for(const side of [-1,1])add(0,c.deckY,side*B.halfBeamAt(c,0),'hull');
 if(c.kind!=='motor')add(c.mastX,c.drawnRig?.mastTop??c.mastTop,0,'mast');
 POINT.set(c,out);return out;
}
// How far a part of her is over the bed. A propeller or a pump that lies in a few
// centimetres of water on a beach has nothing to pull in.
function overBed(s,p){
 const P=phys(),axis=P.axes(s.theta),b=P.bodyOffset(s,p);
 return (s.heave||0)+b.up-world().floorAt(s.x+b.f*axis.fx+b.r*axis.rx,s.y+b.f*axis.fy+b.r*axis.ry);
}
const deepFor=(c,s)=>Math.max(c.hullDepth||0,c.daggerDepth||0,c.rudderDepth||0,c.foilDrop||0)+c.length*.12+2+Math.abs(s.heave||0);
// Before the step: where she is, what is near, how deep it is under her, and the
// push of her fenders. The pushes of everything hard come after it, in `move`.
function sense(s,c,env){
 const W=world(),mid=W.sample(s.x,s.y),rec=recordOf(s);rec.env=env;
 const out={fx:0,fy:0,fz:0,yaw:0,roll:0,pitch:0,contact:false,depth:-mid.height,distance:mid.distance,peak:0,part:null,point:null},was=s.ground;
 // What she lay against at the end of the last step she still lies against.
 if(was?.struck){out.contact=true;if(was.dockId!=null)out.dockId=was.dockId;}
 keep(rec.from,s);if(rec.fresh||!(s.time-rec.startTime<STEP-.002)||s.time<rec.startTime){keep(rec.start,s);rec.startTime=s.time;rec.fresh=false;}
 rec.bed=0;
 if(working(s,rec))pulled(s,c,rec,out);
 const moved=(s.x-rec.nearX)**2+(s.y-rec.nearY)**2,flat=Math.abs(Math.sin(s.heel||0))+Math.abs(Math.sin(s.pitch||0))>.5;
 if(!(moved<rec.nearFor**2)||flat!==rec.flat)look(rec,s,c,flat);
 if(rec.near.length&&!s.tow?.lashed&&phys())fenders(s,c,out,rec);
 if(s.tow){root.SailingTow.support(s,c,out);if(s.tow.lashed)return out;if(rec.car)rig(rec,s.tow);}
 if(mid.distance>Math.max(95,c.length*3))return out;
 const reach=c.length*.6+c.beam*.5;
 if(mid.distance>reach&&W.seabedDepth(mid.distance-reach)>deepFor(c,s)&&!root.SailingSlipway?.near(s.x,s.y,reach))return out;
 sound(s,c,out,rec);
 return out;
}
function look(rec,s,c,flat){
 // The list holds until she has gone so far that something new may be in reach:
 // about four times a second at speed, and seldom when she goes slowly.
 rec.nearX=s.x;rec.nearY=s.y;rec.flat=flat;rec.nearFor=clamp(.25*Math.hypot(s.vx||0,s.vy||0),3,9);
 const all=shapesNear(s.x,s.y),reach=formOf(c).reach+(flat?Math.min(c.drawnRig?.mastTop??c.mastTop??0,18):Math.max(c.boomLength||0,2))+2+rec.nearFor;
 rec.floats=0;const car=s.tow&&Math.hypot(s.tow.car.x-s.x,s.tow.car.y-s.y)<60;if(!all.length&&!car){rec.near=NONE;rec.car=false;return;}
 rec.near=all.filter(q=>Math.hypot(q.x-s.x,q.y-s.y)<q.reach+reach);if(rec.car=!!car)rec.near.push(...rig(rec,s.tow));
 for(const q of rec.near)if(q.form===3)rec.floats++;
}
function sound(s,c,out,rec){
 const P=phys(),W=world(),gear=root.SailingGear,F=root.FoilingPhysics,axis=P.axes(s.theta),ahead=.12+2.5*STEP*(Math.hypot(s.vx,s.vy,s.heaveVelocity||0)+c.length*.5*Math.hypot(s.omega||0,s.pitchRate||0,s.heelRate||0));
 const plain=soundings(c),{ch,sh,cp,sp}=P.attitudeOf(s);let n=0;
 const list=rec.points||=[];
 const test=(x,y,z,kind)=>{
  const q=ch*y-sh*z,f=cp*x-sp*q,r=sh*y+ch*z,wx=s.x+f*axis.fx+r*axis.rx,wy=s.y+f*axis.fy+r*axis.ry,wz=(s.heave||0)+sp*x+cp*q;
  const h=W.floorAt(wx,wy),over=wz-h;let p=list[n];if(!p)p=list[n]={x:0,y:0,z:0,kind:'',near:false,h:0,sx:0,sy:0,nz:1,wx:0,wy:0,ground:BED.sand};n++;
  p.x=x;p.y=y;p.z=z;p.kind=kind;p.near=over<ahead;if(!p.near)return;
  p.wx=wx;p.wy=wy;p.h=h;p.sx=W.floorAt(wx+.5,wy)-W.floorAt(wx-.5,wy);p.sy=W.floorAt(wx,wy+.5)-W.floorAt(wx,wy-.5);p.nz=1/Math.hypot(p.sx,p.sy,1);
  // Above the water a shore is sand: the patches of stone lie on the seabed.
  p.ground=root.SailingSlipway?.height(wx,wy)>=h?BED.concrete:h>-.1?BED.sand:BED[gear?.bottomAt(wx,wy,-h)]||BED.sand;
  if(over<0){out.contact=true;const deep=-over;if(!out.point||deep>out.point.penetration){out.part=kind;out.point={x:wx,y:wy,z:wz,bedHeight:h,penetration:deep,bottom:p.ground.name};}}
 };
 const upright=Math.abs(s.heel)<1&&Math.abs(s.pitch)<.8,last=plain.length-(c.kind!=='motor'?5:4);
 for(let i=0;i<plain.length;i++){
  if(upright&&i>=last)break;
  let p=plain[i];
  if(p.kind==='rudder'||p.kind==='daggerboard'){
   if(s.gear)p=gear.lifted(s,c,p);
   if(c.vee)p=root.SailingPowerboat.lifted(s,c,p);
   if(c.rudderRake&&p.kind==='rudder'&&!p.lifted)p={...p,...boats().rudderPoint({...c.waterBlades.rudder,z:p.z},1,s.rudder)};
  }
  test(p.x,p.y,p.z,p.kind);
 }
 if(c.kind==='foiler'&&s.foils&&F)for(const k of F.foilKeys(s))for(const p of F.groundingPoints(s,k))test(p.x,p.y,p.z,p.kind);
 rec.bed=n;
}
// ---- Fenders ---------------------------------------------------------------
const hitOf={nx:0,ny:0,penetration:0,id:null,what:null};
function nearestSolid(rec,at,reach,over=.25){
 let best=0,hit=null;
 for(const q of rec.near){
  if(q.form===3)continue;
  const dx=at.x-q.x,dy=at.y-q.y,far=q.reach+reach;
  if(dx*dx+dy*dy>far*far||at.z>q.high+over||at.z<q.low-over)continue;
  let d=Infinity,nx=0,ny=0;
  if(q.form===0){const l=Math.hypot(dx,dy)||1e-6;d=l-q.r;nx=dx/l;ny=dy/l;}
  else if(q.form===2){const px=at.x-q.ax,py=at.y-q.ay,t=px*q.tx+py*q.ty;if(t<0||t>q.len){const k=clamp(t,0,q.len),ex=px-k*q.tx,ey=py-k*q.ty,l=Math.hypot(ex,ey);d=l;nx=ex/l;ny=ey/l;}else{d=px*q.nx+py*q.ny;nx=q.nx;ny=q.ny;
   // Past an outer corner lies the water on the other side of it.
   if(d<0&&(q.cornerA&&t<-d||q.cornerB&&q.len-t<-d))continue;}}
  else{UNIT.x=at.x;UNIT.y=at.y;blockIn(UNIT,q);toBlock(q,0,0);d=PD;nx=PF;ny=-PR;}
  const deep=reach-d+(over&&q.face||0);if(deep<=best||q.form===2&&d<-3)continue;
  best=deep;hitOf.nx=nx;hitOf.ny=ny;hitOf.penetration=deep;hitOf.id=q.id;hitOf.what=q.what;hit=hitOf;
 }
 return hit;
}
const UNIT={x:0,y:0,ct:1,st:0};
function fenders(s,c,out,rec){
 const gear=root.SailingGear;if(!gear||!(s.gear?.fenders>.8))return;
 const P=phys(),axis=P.axes(s.theta),long=gear.FENDER[c.id]?.length*.5+.2,up=c.kind==='motor'&&!c.vee?.65-c.hullCGY:0;let most=null,total=0;
 // A fender is as long as it is, and the crew hang it where the edge of a jetty
 // is. The ferry's push at the height of her middle, though they hang above it.
 const found=gear.fend(s,c,(at,reach)=>{if(at.z>c.hullDepth*.55+1)return null;at.z+=up;const hit=nearestSolid(rec,at,reach,long);at.z-=up;return hit;},({p,at,place,hit,force,closing})=>{
  const fx=force*hit.nx,fy=force*hit.ny,moment=P.forceMoment(s,p,fx*axis.fx+fy*axis.fy,fx*axis.rx+fy*axis.ry);
  out.fx+=fx;out.fy+=fy;out.yaw+=moment.yaw;out.roll+=moment.roll;out.pitch+=moment.pitch;out.contact=true;out.dockId??=hit.id;total+=force;
  if(!out.point){out.peak=force;out.part='pier';out.point={...at,penetration:0};}
  if(force&&(!most||force>most.force)){const v=P.pointMotion(s,P.bodyOffset(s,p),axis),across=hit.nx*axis.rx+hit.ny*axis.ry;most={hull:false,force,closing,against:hit.what,x:place.x,z:0,nx:hit.nx,ny:hit.ny,across,side:across>0?-1:1,slide:v.x*axis.fx+v.y*axis.fy};}
 });
 if(found)out.fenders=found;
 if(most){most.force=total;most.work=0;gear.knock(s,c,most,P.CONFIG.fixedDt);}
}

// ---- After the step --------------------------------------------------------
const bodies=Array.from({length:12},makeBody);
function extents(b){
 if(!b.form)return;
 // How high and low the hull reaches now, from the ends of its sections.
 const f=b.form,q=f.sections;let low=Infinity,high=-Infinity;const {ch,sh,cp,sp}=b,most=f.offsets[f.offsets.length-1];
 for(let k=0;k<q.length;k+=k<q.length-2?2:1){const n=q[k].n;for(let i=0;i<n;i+=n>3?2:1)for(let side=-1;side<2;side+=2){
  const u=sp*q[k].x+cp*(ch*q[k].y[i]-sh*side*(most+q[k].z[i]));if(u<low)low=u;if(u>high)high=u;}
  const u=sp*q[k].x+cp*(ch*q[k].y[n-1]-sh*(most+q[k].z[n-1])),v=sp*q[k].x+cp*(ch*q[k].y[n-1]+sh*(most+q[k].z[n-1]));high=Math.max(high,u,v);low=Math.min(low,u,v);}
 b.low=low;b.high=high;
}
const travel=b=>{const r=Math.max(b.reach,2);return Math.hypot(b.dx,b.dy,b.dz)+r*Math.hypot(b.dth,.5*b.dhe,b.dpi);};
// Walks some bodies through a step together. `alone` leaves the ground out.
function walkAll(list,n,h,between){
 let far=0;for(let i=0;i<n;i++)far=Math.max(far,travel(list[i]));
 // One look over the whole way first. Mostly there is nothing on it.
 const gather=margin=>{
  count=0;
  for(let i=0;i<n;i++){const b=list[i];if(!b.form)continue;if(b.rec.near.length)touchWorld(b,margin);if(b.rec.bed)touchBed(b,margin);}
  if(between)for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){if(list[j].form)touchBoats(list[i],list[j],margin);else touchFloat(list[i],list[j],margin);}
  return count;
 };
 for(let i=0;i<n;i++)extents(list[i]);
 if(!gather(far*(between?2:1)+.02))return false;
 const strides=clamp(Math.ceil(far*(between?1.6:1)/STRIDE),1,24),dt=h/strides;let touched=false;
 for(let k=0;k<strides;k++){
  if(k){for(let i=0;i<n;i++){const b=list[i];extents(b);b.px=b.py=b.pz=b.sx=b.sy=b.sz=0;}}
  let quick=0;for(let i=0;i<n;i++){const b=list[i];quick=Math.max(quick,Math.hypot(b.vx,b.vy,b.vz)+b.reach*Math.hypot(b.wx,b.wy,b.wz)*.7);}
  if(gather(quick*dt*(between?2:1)+.012)){solve(dt);note(dt);for(let i=0;i<count;i++)if(pool[i].jn>0||pool[i].jp>0)touched=true;}
  for(let i=0;i<n;i++)walk(list[i],1/strides,dt);
 }
 return touched;
}
// Sums up the pushes of a stride for each boat: what the instruments, the crew,
// the scratches and the sound are told.
const tally=new Map(),meetings=[];let traced=null;
function note(dt){
 for(let i=0;i<count;i++){
  const q=pool[i];
  if(q.b&&(q.jn>0||q.jp>0)){
   const a=bodies.indexOf(q.a),b=bodies.indexOf(q.b),i=Math.min(a,b),j=Math.max(a,b);let m=meetings.find(m=>m.a===i&&m.b===j);
   if(!m)meetings.push(m={a:i,b:j,overlap:0,impulse:0});m.overlap=Math.max(m.overlap,-q.gap);m.impulse+=q.jn;
  }
  if(q.jn<=0)continue;
  for(let side=0;side<2;side++){
   const b=side?q.b:q.a;if(!b)continue;
   let t=tally.get(b);if(!t)tally.set(b,t={x:0,y:0,z:0,mx:0,my:0,mz:0,best:null,bed:null,hull:0,work:0,most:0,peak:0,nx:0,ny:0,nz:0,bx:0,by:0,ox:0,oy:0,ahead:1,astern:1});
   const k=side?-1:1,x=k*(q.jn*q.nx+q.jx),y=k*(q.jn*q.ny+q.jy),z=k*(q.jn*q.nz+q.jz),rx=q.x-b.x,ry=q.y-b.y,rz=q.z-b.z;
   t.x+=x;t.y+=y;t.z+=z;t.mx+=ry*z-rz*y;t.my+=rz*x-rx*z;t.mz+=rx*y-ry*x;
   strike(b,side?q.their:q.bar,q.part,q.jn);
   if(q.bed){t.bx+=x;t.by+=y;t.ox+=q.jn*q.nx;t.oy+=q.jn*q.ny;if(q.jn>t.peak){t.peak=q.jn;t.bed={part:q.part,x:q.x,y:q.y,z:q.z,gap:q.gap,closing:Math.max(0,-q.vn),ground:q.bar.ground,h:q.bar.h};}continue;}
   t.nx+=k*q.jn*q.nx;t.ny+=k*q.jn*q.ny;t.nz+=k*q.jn*q.nz;
   const along=k*(q.nx*b.ct+q.ny*b.st);if(along<t.ahead)t.ahead=along;if(-along<t.astern)t.astern=-along;
   speedAt(q);t.hull+=q.jn;t.work+=q.jn*Math.max(0,-(q.vn+VX*q.nx+VY*q.ny+VZ*q.nz)/2);
   if(q.jn>t.most){
    t.most=q.jn;const f=rx*b.ct+ry*b.st,r=rx*b.st-ry*b.ct,vx=b.vx,vy=b.vy;
    t.best={part:side?(typeof q.shape==='string'?q.shape:'hull'):q.part,shape:q.shape,x:q.x,y:q.y,z:q.z,f,r,nx:k*q.nx,ny:k*q.ny,closing:Math.max(0,-q.vn),slide:vx*b.ct+vy*b.st,soft:q.soft>0,other:side?q.a:q.b};
   }
  }
  if(traced)traced.push({what:q.shape?.what||null,stuff:q.shape?.stuff||null,x:q.x,y:q.y,z:q.z,nx:q.nx,ny:q.ny,nz:q.nz,gap:q.gap,force:q.jn/dt,part:q.part,rub:[q.jx/dt,q.jy/dt,q.jz/dt]});
 }
}
// A foil that hits something lets go of the water around it, and with that of its
// lift. She comes down, and it takes hold again when the flow has closed.
function strike(b,bar,part,impulse){
 const foils=b.s?.foils;if(bar?.key==='board'&&impulse>.02*b.m)b.s.motor.torn=1;
 if(!foils||impulse<.02*b.m)return;
 const k=bar?.key||(part?.includes(' ')&&foils[part.split(' ')[0]]?part.split(' ')[0]:null);if(k&&foils[k])foils[k].ventilation=1;
}
// Those who stand or sit loose on what they ride are thrown by a sudden stop:
// more than they can hold, in metres a second lost within a tenth of a second.
const HOLD={windsurfer:2,jetski:3.6,minijet:5};
function jar(b,t){
 const s=b.s,c=b.c,most=HOLD[c.id];if(!most||!s.motor)return;
 const r=b.rec,gone=s.time-r.jarAt;r.jar=(gone>=0&&gone<1?r.jar*Math.exp(-gone/.1):0)+Math.hypot(t.x,t.y)*b.im;r.jarAt=s.time;if(r.jar<most)return;
 r.jar=0;if(c.sailboard)root.SailingBoard.drop(s,s.motor,'over');else root.SailingJet.fall(s);
}
// Driven into a gap narrower than she is, or up on the stones of a mole, she
// hangs there by the rub, and it can be more than her engine or her sails pull.
// When she has hung so for a while the crew rock her loose: the rub lets go,
// until she has come clear.
const WEDGE={share:.15,still:.12,wait:3,loosen:2,left:.06,over:.5};
function rock(b,t,h){
 const r=b.rec,now=b.s.time,since=now-r.wedgeAt,hung=(t.hull-Math.hypot(t.nx,t.ny,t.nz)+Math.max(0,t.nz))/h,held=hung>WEDGE.share*b.m*9.81;r.wedgeAt=now;
 if(!(since>=0&&since<.5))r.wedged=0;
 else if(held&&(r.slack<1||Math.hypot(b.vx,b.vy)<WEDGE.still))r.wedged=Math.min(r.wedged+since,WEDGE.wait+WEDGE.loosen);
 else r.wedged=Math.max(0,r.wedged-(held?1:4)*since);
 // Hung up on her side she must not shoot off what she lies on when she comes loose.
 if(Math.abs(b.s.heel||0)>HANDS.over)r.overAt=now;const left=now-r.overAt<HANDS.work?WEDGE.over:WEDGE.left;
 r.slack=1-(1-left)*clamp((r.wedged-WEDGE.wait)/WEDGE.loosen,0,1);
}
// In sand and mud she sits in the hollow she has made, also where the shore is so
// steep that she would slide off it. An engine or a sail that pulls her out soon
// has her loose, and else the crew rock her off after a while.
const DUG={hold:2.2,wait:6,loosen:2,help:4,pull:.003};
function dig(b,t,h){
 const r=b.rec,now=b.s.time,since=now-r.satAt,out=Math.hypot(t.ox,t.oy);if(!out)return;r.satAt=now;
 const pulled=-(t.bx*t.ox+t.by*t.oy)/out/h>DUG.pull*b.m*9.81;
 if(!(since>=0&&since<.5))r.sat=0;
 else if(Math.hypot(b.vx,b.vy)<1)r.sat=Math.min(r.sat+since*(pulled?DUG.help:1),DUG.wait+DUG.loosen);
 else if(r.dug===1)r.sat=Math.max(0,r.sat-since);
 r.dug=1-clamp((r.sat-DUG.wait)/DUG.loosen,0,1);
}
// Caught between two things by her pole, a wing or a foil, a boat without an engine
// has no wind that takes her out. When she has lain so for a while with her sails
// up, the crew lift the pole clear, take hold of what she hangs on and walk her
// along it, ahead or astern, whichever way is open. A foiler is too heavy for
// that. Her chase boat takes her in tow. `share` is how much of the forces cancel
// out: none when she only lies against a quay. `each`: newtons from each of the
// crew. `tow`: the pull of the chase boat as a share of her weight.
// The wind can hold her on a shore too. Then a light boat is waded out by her stem,
// until the water inshore of her reaches their chests, and she has room to bear away. `aground`: the
// most she makes along the shore while she still counts as held by it. `away`: at that
// speed she looks after herself.
const HANDS={share:.12,still:.2,wait:5,work:10,each:400,tow:.35,pace:.7,light:350,over:.7,aground:.8,away:2,chest:1.25,grip:.5};
const working=(s,r)=>s.time<r.haulTill&&r.haulTill-s.time<=HANDS.work;
function handless(s,c){
 const g=s.gear,over=Math.abs(s.heel||0)>HANDS.over;return !over&&(c.kind==='motor'&&!c.sailboard||root.SailingGear?.has(c.id,'engine'))||s.capsized||s.recovering||s.crewOut||s.tow||g?.berth||g?.mooring||g?.anchor||c.sailboard&&!afoot(s)||!over&&s.sailSet&&Math.max(s.sailSet.main,s.sailSet.jib)<.5;
}
// She has been held fast so long that someone takes hold. Which way is out?
function haul(b,t){
 const s=b.s,c=b.c,r=b.rec,big=c.kind==='foiler',since=s.time-r.caughtAt;r.caughtAt=s.time;
 if(working(s,r)||handless(s,c)||!(since>=0&&since<2)){r.caught=0;return;}
 const out=Math.hypot(t.ox,t.oy),ashore=out>0&&(big||c.mass<HANDS.light),way=Math.hypot(b.vx,b.vy);
 const held=ashore?way<HANDS.aground&&b.vx*t.ox+b.vy*t.oy<HANDS.still*out:t.hull-Math.hypot(t.nx,t.ny,t.nz)>HANDS.share*t.hull&&way<HANDS.still;
 r.caught=Math.max(0,r.caught+(held?since:-since));if(r.caught<HANDS.wait)return;
 r.caught=0;r.haulTill=s.time+HANDS.work;
 // Off a shore the way out is straight away from it, else along her own length.
 r.way=ashore?0:t.astern>=t.ahead?-1:1;if(ashore){r.outX=t.ox/out;r.outY=t.oy/out;}
}
// The pull itself, among the other forces on her.
function pulled(s,c,r,out){
 const reach=.45*c.length;
 if(handless(s,c)||Math.hypot(s.vx,s.vy)>HANDS.away||!r.way&&c.kind!=='foiler'&&-world().floorAt(s.x-reach*r.outX,s.y-reach*r.outY)>HANDS.chest){r.haulTill=-1;return;}
 const ct=Math.cos(s.theta),st=Math.sin(s.theta),x=r.way?r.way*ct:r.outX,y=r.way?r.way*st:r.outY,made=x*s.vx+y*s.vy;
 // Hands take hold before they push: the pull builds over the first half second.
 const grip=clamp((s.time-(r.haulTill-HANDS.work))/HANDS.grip,0,1);
 const pull=(c.kind==='foiler'?HANDS.tow*c.mass*9.81:HANDS.each*c.crewMass/80)*clamp((HANDS.pace-made)/.2,0,1)*grip;
 out.fx+=pull*x;out.fy+=pull*y;out.hauled=true;if(!r.way)out.yaw+=pull*.4*c.length*(ct*y-st*x);
}
function tell(b,h){
 const t=tally.get(b);if(!t)return;tally.delete(b);if(!b.s)return;const r=b.rec,since=b.s.time-r.stoodAt;r.stood=since>=0&&since<LEAN.gone?Math.min(r.stood+since,LEAN.after):0;r.stoodAt=b.s.time;jar(b,t);rock(b,t,h);dig(b,t,h);haul(b,t);
 const s=b.s,c=b.c,g=s.ground||(s.ground={fx:0,fy:0,fz:0,yaw:0,roll:0,pitch:0,contact:false,depth:0,distance:0,peak:0,part:null,point:null}),fx=t.x/h,fy=t.y/h;
 // Moments about her origin, as the other forces are given.
 const mf=(t.mx*b.ct+t.my*b.st)/h,mr=(t.mx*b.st-t.my*b.ct)/h,mz=t.mz/h;
 g.fx+=fx;g.fy+=fy;g.fz+=t.z/h;g.roll+=mf*b.cp+mz*b.sp;g.pitch+=mr;g.yaw+=mz;g.contact=g.struck=true;
 if(t.bed&&t.peak/h>(g.peak||0)&&!t.best){g.peak=t.peak/h;g.part=t.bed.part;g.point={x:t.bed.x,y:t.bed.y,z:t.bed.z,bedHeight:t.bed.h,penetration:Math.max(0,-t.bed.gap),bottom:t.bed.ground?.name};}
 const q=t.best;
 if(q){
  const shape=q.shape,boat=!!q.other?.form;
  g.part=q.part==='hull'?'pier':q.part;g.peak=t.most/h;g.point={x:q.x,y:q.y,z:q.z,penetration:0};
  // Stones under the water in front of a quay are a shoal, and not the quay.
  if(!boat&&shape.what!=='buoy'&&shape.what!=='stone'&&!(shape.stuff==='stone'&&q.z<0))g.dockId=shape.id;else delete g.dockId;
  const across=q.nx*b.st-q.ny*b.ct,offsets=b.form.offsets,z=offsets.length>1?q.r>0?offsets[1]:offsets[0]:0,body=root.SailingGear;
  if(body?.knock){
   // A tyre that is not squeezed flat takes the blow like a fender: no paint is lost.
   const tyre=!boat&&shape.stuff==='rubber'&&q.soft,hit={hull:!tyre,part:q.part,material:boat?skinOf(q.other.c).name:shape.stuff,force:t.hull/h,work:tyre?0:t.work,closing:q.closing,against:boat?'boat':shape.what,thin:shape.form===0,x:clamp(q.f,-.49*c.length,.49*c.length),z,nx:q.nx,ny:q.ny,across,side:across>0?-1:1,slide:q.slide,at:{x:q.x,y:q.y,z:q.z}};
   body.knock(s,c,hit,h);
  }
 }
}
// ---- Buoys -----------------------------------------------------------------
// What a boat has pushed out of its place is kept with her until it lies still
// again: how far off it is, how fast it goes, and how deep it is pressed down.
function floatBody(b,at,shape,own,h,s,env){
 const k=shape.kind,q=own||NOTHING,P=phys();
 b.s=null;b.c=k;b.form=null;b.kind=k;b.key=shape.key;b.bars=NONE;b.m=k.mass;b.im=b.iz=1/k.mass;b.hit=b.free=false;b.cgx=b.cgy=b.cgz=0;
 b.ixx=b.iyy=b.izz=b.ixy=b.ixz=b.iyz=0;b.reach=k.r;b.low=k.low;b.high=k.high;
 // The chain, and the water that brakes it.
 const off=Math.hypot(q.x,q.y),pull=(off>k.slack?k.hold*(off-k.slack):0)+k.hold*.05*Math.min(off,1),way=Math.hypot(q.u,q.v),drag=1/(1+h*(1.1+1.4*way));
 b.vx=(q.u-(off?q.x/off*pull/k.mass*h:0))*drag;b.vy=(q.v-(off?q.y/off*pull/k.mass*h:0))*drag;b.vz=0;b.wx=b.wy=b.wz=0;
 b.ax=at.x;b.ay=at.y;b.dip=q.dip;b.x=at.x+q.x;b.y=at.y+q.y;b.water=P.waveHeightAt(b.x,b.y,s.time,env);b.z=b.water-b.dip;
 b.dx=b.vx*h;b.dy=b.vy*h;b.dz=b.dth=b.dhe=b.dpi=0;b.th=b.he=b.pi=0;turnFrame(b);b.gx=b.gy=b.gz=0;
 b.ux=b.vx;b.uy=b.vy;b.uz=0;b.qx=b.qy=b.qz=0;b.px=b.py=b.pz=b.sx=b.sy=b.sz=0;b.boom=b.boomRate=b.boomWas=0;
 b.shape??={form:0,id:'buoy',what:'buoy',matter:MATTER.plastic,stuff:'plastic',x:0,y:0,r:0,low:0,high:0};b.shape.r=k.r;return b;
}
const NOTHING={x:0,y:0,u:0,v:0,dip:0};
function floatRest(b,boat,h){
 const s=boat.s,x=b.x-b.ax,y=b.y-b.ay,off=Math.hypot(x,y),k=b.kind;
 // Held by its chain and pushed on, it goes under her and comes up behind. Once
 // the chain is taut it is drawn down from before her stem as well, and in under
 // whatever holds it: a keel, a propeller or a foil.
 const f=b.x-boat.x,g=b.y-boat.y,df=f*boat.ct+g*boat.st,dr=f*boat.st-g*boat.ct,taut=off>k.slack+1.5&&(b.hit||b.dip>0);let over=taut,low=boat.low;
 if(!over)for(const side of boat.form.offsets){const q=slice(boat,side,-1e3,1e3);if(q.n&&toSlice(q,df,dr)<k.r*.8)over=true;}
 if(taut)for(const p of boat.bars)low=Math.min(low,boat.sp*Math.min(p.ax,p.bx)+boat.cp*(boat.ch*Math.min(p.ay,p.by)-Math.abs(boat.sh)*Math.max(Math.abs(p.az),Math.abs(p.bz)))-p.r);
 const need=b.water+k.high-(boat.z+low)+.05;let dip=b.dip;
 if(over&&(taut||b.hit&&off>k.slack||dip>.02))dip=Math.min(Math.max(dip,need),dip+(1.2+Math.hypot(s.vx,s.vy))*h);
 else dip=Math.max(0,dip-1.1*h);
 const still=off<.02&&Math.hypot(b.vx,b.vy)<.02&&dip<.005;
 if(still){if(s.buoys?.[b.key])lose(s,b.key);return;}
 s.buoys={...s.buoys,[b.key]:{x,y,u:b.vx,v:b.vy,dip}};
}
// A new list each time, so that a copy of the state from before still holds.
function lose(s,key){const {[key]:gone,...rest}=s.buoys;if(Object.keys(rest).length)s.buoys=rest;else delete s.buoys;}
// Finds the buoys she can reach in this step, and those that are still astray.
const markShape=q=>{let shape=marks.get(q);if(!shape)marks.set(q,shape={form:3,key:'b'+q.id,x:q.x,y:q.y,kind:raceMark(q)});return shape;};
function floatsNear(s,rec,env,h,far){
 let n=1;const tied=s.gear?.mooring?.buoy,next=shape=>{if(shape.key===tied)return;const own=s.buoys?.[shape.key];if(own||(shape.x-s.x)**2+(shape.y-s.y)**2<far*far){if(n===bodies.length)bodies.push(makeBody());floatBody(bodies[n++],shape,shape,own,h,s,env);}};
 for(const q of rec.near)if(q.form===3)next(q);
 for(const q of env?.marks||NONE)next(markShape(q));
 return n;
}
const marks=new WeakMap();
// Out of her sight a buoy is back in its place.
function forget(s,rec){for(const k of Object.keys(s.buoys)){const q=rec.near.find(q=>q.key===k)||[...rec.env?.marks||NONE].find(q=>'b'+q.id===k);if(!q)lose(s,k);}}
// Where a buoy is drawn: moved by the boat that has pushed it farthest.
function adrift(key,s,others){
 let best=s?.buoys?.[key]||null;
 if(others)for(const o of others.values()){const q=o.buoys?.[key];if(q&&(!best||Math.hypot(q.x,q.y)+q.dip>Math.hypot(best.x,best.y)+best.dip))best=q;}
 return best;
}

// One boat and the things that stand still, right after she has moved. `h` is
// the length of the step.
function move(s,c,h){
 const rec=memory.get(s);if(!rec||s.tow?.lashed)return;
 const env=rec.env;if(s.buoys)forget(s,rec);
 if(!rec.near.length&&!rec.bed&&!env?.marks)return;
 const n=env?.marks||rec.floats?floatsNear(s,rec,env,h,formOf(c).reach+4+Math.hypot(s.vx,s.vy)*h):1;
 let some=n>1||rec.near.length>rec.floats;for(let i=0;!some&&i<rec.bed;i++)some=rec.points[i].near;
 if(!some)return;
 const b=load(bodies[0],s,c,rec.from);
 b.bars=barsOf(s,c,rec);if(b.bars.length)b.reach=Math.max(b.reach,rec.reach);
 const touched=walkAll(bodies,n,h,n>1);
 if(touched){
  if(b.hit||b.free)store(b);
  tell(b,h);
 }
 for(let i=1;i<n;i++){const f=bodies[i];if(!touched){f.x+=f.dx;f.y+=f.dy;}tally.delete(f);floatRest(f,b,h);f.kind=null;}
 b.free=false;meetings.length=0;
}
// The bars as they stand in this step, and how far out they reach.
function barsOf(s,c,rec){
 const list=movingBars(s,c,rec),fixed=formOf(c).bars;for(let i=0;i<fixed.length;i++)list.push(fixed[i]);
 let reach=0;for(const p of list){const up=p.part==='mast'?Math.abs(Math.sin(s.heel||0))+Math.abs(Math.sin(s.pitch||0)):1;reach=Math.max(reach,Math.hypot(p.ax,p.az),p.part==='mast'?Math.abs(p.bx)+up*p.by:Math.hypot(p.bx,p.bz)+(p.chord||0)/2);}
 rec.reach=reach;return list;
}

// ---- Boats against boats ---------------------------------------------------
// All boats have taken their step. Those that are close to each other are walked
// through it again together, with the quays and piles around them.
function meet(entries,models,gear){
 const touched=new Set(),pairs=[],n=entries.length;
 const at=[];let used=0;
 for(let i=0;i<n;i++){
  const s=entries[i].state,c=models.get(s.boatId);
  if(!c||!Number.isFinite(s.x)||!Number.isFinite(s.y)||s.recovering||s.tow?.lashed)continue;
  at.push({i,s,c,rec:recordOf(s),r:formOf(c).reach+2,group:at.length});
 }
 const find=k=>{while(at[k].group!==k)k=at[k].group;return k;};let close=false;
 for(let i=0;i<at.length;i++)for(let j=i+1;j<at.length;j++){
  const a=at[i],b=at[j],d=Math.hypot(a.s.x-b.s.x,a.s.y-b.s.y),swift=(Math.hypot(a.s.vx,a.s.vy)+Math.hypot(b.s.vx,b.s.vy))*STEP;
  if(gear&&(a.s.gear?.fenders||b.s.gear?.fenders)&&d<(a.c.length+b.c.length)/2+1)gear.fendOff(a.s,a.c,b.s,b.c,STEP);
  const rig=(a.c.drawnRig?.mastTop??a.c.mastTop??0)*Math.abs(Math.sin(a.s.heel||0))+(b.c.drawnRig?.mastTop??b.c.mastTop??0)*Math.abs(Math.sin(b.s.heel||0))+(a.c.kind==='foiler'?3:0)+(b.c.kind==='foiler'?3:0);
  if(d<a.r+b.r+swift+rig+.5){at[find(i)].group=find(j);close=true;}
 }
 if(close)for(let k=0;k<at.length;k++){
  if(find(k)!==k)continue;
  const list=at.filter((_,i)=>find(i)===k);if(list.length<2)continue;
  while(bodies.length<list.length)bodies.push(makeBody());
  list.forEach(({s,c,rec},i)=>{
   // From where she lay when the step began. A state from outside has no such
   // place; then the distance she covers in a step tells it.
   const from=rec.startTime>=0&&!rec.fresh&&Math.hypot(rec.start.x-s.x,rec.start.y-s.y)<3?rec.start:(keep(rec.start,s),rec.start);
   const b=load(bodies[i],s,c,from);b.bars=c.hullSections?barsOf(s,c,rec):NONE;if(b.bars.length)b.reach=Math.max(b.reach,rec.reach);
  });
  const who=list.map(q=>entries[q.i].id);meetings.length=0;
  if(walkAll(bodies,list.length,STEP,true)){
   list.forEach((_,i)=>{const b=bodies[i];if(b.hit||b.free){store(b);touched.add(who[i]);}b.free=false;tell(b,STEP);});
  }
  for(const m of meetings)pairs.push({a:who[m.a],b:who[m.b],overlap:m.overlap,impulse:m.impulse});
 }
 for(const {rec} of at)rec.fresh=true;
 return {touched,pairs};
}

// Whether a boat can lie here upright with `margin` metres of water around her.
function fits(c,x,y,theta,margin=.3){
 const s={boatId:c.id,x,y,heave:0,theta,heel:0,pitch:0,vx:0,vy:0,boom:0,foils:c.kind==='foiler'?{}:undefined,rig:{mainDown:1}},rec=recordOf(s);
 look(rec,s,c,false);if(!rec.near.length)return true;
 const b=load(bodies[0],s,c,s);b.bars=barsOf(s,c,rec);b.reach=Math.max(b.reach,rec.reach);extents(b);count=0;touchWorld(b,margin);
 let free=!count;for(const q of rec.near)if(free&&q.form===3){const dx=q.x-x,dy=q.y-y,df=dx*b.ct+dy*b.st,dr=dx*b.st-dy*b.ct;for(const off of b.form.offsets){const k=slice(b,off,-1e3,1e3);if(k.n&&toSlice(k,df,dr)<q.kind.r+margin)free=false;}}
 count=0;return free;
}
// One who swims keeps `room` from walls, piles and hulls. Gives the place she is
// moved to, or nothing if the water is free there.
function wade(x,y,room=.32){
 const near=shapesNear(x,y),rec=SWIMMER;if(!near.length)return null;let moved=false;rec.near=near;
 for(let i=0;i<4;i++){rec.at.x=x;rec.at.y=y;const hit=nearestSolid(rec,rec.at,room,0);if(!hit||hit.penetration<1e-3)break;x+=hit.nx*hit.penetration;y+=hit.ny*hit.penetration;moved=true;}
 return moved?{x,y}:null;
}
const SWIMMER={near:NONE,at:{x:0,y:0,z:.1}};
// The side one is thrown to: the one asked for, unless only the other has water.
// `spots` are places to starboard of her middle, forward and across.
function overSide(s,side,spots){
 const a=phys().axes(s.theta),blocked=k=>spots.some(([f,r])=>{const x=s.x+f*a.fx+k*r*a.rx,y=s.y+f*a.fy+k*r*a.ry;return wade(x,y)||root.SailingWorld.heightAt(x,y)>-.3;});
 return blocked(side)&&!blocked(-side)?-side:side;
}
// How far a place is inside something that stands still, or nothing.
const solidAt=(x,y,z)=>{const hit=nearestSolid({near:shapesNear(x,y)},{x,y,z},0,0);return hit&&{...hit};};
root.SailingContact={sense,aside,wade,overSide,overBed,fits,stones,banks,solidAt,adrift,marksOf:s=>[...memory.get(s)?.env?.marks||NONE].map(markShape),move,meet,shapesNear,rebuild,walls,recordOf,formOf,barsOf,MATTER,SKIN,BED,
 // For the picture of the shapes: everything the next steps push with.
 trace(on){traced=on?[]:null;return traced;},load:(s,c)=>{const b=load(makeBody(),s,c,{x:s.x,y:s.y,heave:s.heave||0,theta:s.theta,heel:s.heel||0,pitch:s.pitch||0});b.bars=barsOf(s,c,recordOf(s)).slice();extents(b);return b;},slice};
if(root.SailingWorld)root.SailingWorld.contact=sense;
});
