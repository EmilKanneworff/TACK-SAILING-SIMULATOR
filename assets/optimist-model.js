/* Optimist: what she has that the plain dinghy hull does not. A white pram
 * with a mast thwart across the bow, three buoyancy bags, a daggerboard case,
 * two hiking straps and a bailer on a cord. The sprit runs from low on the mast
 * to the peak of the sail and follows the cloth. Her sailor is a child: the
 * whole body is drawn at 82 % about the hips, so hands and feet stay near
 * where the pose puts them. Read from photographs of class boats; sizes from
 * the class rules (IODA 2024). */
(function(global){
'use strict';
const HULL='#f6f5ef',THWART='#cfd5d3',BAG='#d9dddc',BOARD='#e8632b',STRAP='#e9ecea',HIKE='#24405c',CASE='#e7ebe8',BAILER='#f0b429';
const ALU='#c7cdce',ROPE='#d9d3c2',DARK='#25292b',LIP='#8e9a9e',BELT='#2a5f9c';
const CHILD=.82,PEAK=()=>global.SailingCloth.ROWS*global.SailingCloth.WIDE-1;

function fittings(kit,metal,scene){
 const m=scene.model,deck=m.deckY,c=scene.cockpitFor(),floor=c.floorY??m.cockpitFloorY??-.02,half=x=>scene.halfBeamAt(x);
 // Plain white gelcoat all over, without the stripe that other dinghies have painted on.
 if(scene.hullMesh){const paint=scene.hullMesh.material;paint.map=null;paint.color.set(HULL);paint.needsUpdate=true;}
 // Rudder and daggerboard are the same bright plastic, as on most club boats.
 const blade=scene.mat(BOARD,{roughness:.45});
 scene.rudder?.children.forEach(part=>{if(part.geometry?.type==='ExtrudeGeometry')part.material=blade;});
 if(scene.daggerboard)scene.daggerboard.material=blade;
 // One plain aluminium tube for a mast, not the Laser's two.
 const silver=scene.mat('#b9c0c3',{metalness:.55,roughness:.35});for(const part of scene.mast||[])part.material=silver;
 // The mast goes through a thwart across the bow, and stands on a step on the floor.
 const mast=m.mastX,wide=half(mast)-.03;
 const {soft,plank,pipe,loft,cap,valve,cleat,block}=global.TackCraftKit,{eye}=global.TackRigParts;
 plank(kit,mast,deck-.035,0,.14,.026,2*wide,THWART,{p:10,e:.011,sides:24});
 // The mast's collar in the thwart, and a cleat each side of it for the sail's lines.
 kit.place(new scene.T.TorusGeometry(.032,.010,6,14),DARK,mast,deck-.019,0,Math.PI/2);
 for(const side of [-1,1])cleat(kit,mast,deck-.022,side*.16,DARK,{size:.85});
 // The bottom climbs towards the bow, so what stands forward stands on it where it is.
 const on=x=>Math.max(floor,scene.bottomAt(x,0)+.01);
 kit.box(mast,on(mast)+.02,0,.10,.04,.10,THWART);
 // Buoyancy: one bag under the thwart against the bow, one along each side aft.
 for(let k=0;k<3;k++){const x=mast-.10+.06*k;kit.ball(x,on(x)+.12,0,.11,.11,wide-.12-.04*k,BAG,14);}
 for(const side of [-1,1]){
  for(let k=0;k<4;k++){const x=-.80+.20*k,w=half(x);kit.ball(x,floor+.12,side*(w-.17),.15,.11,.075,BAG,12);}
  for(const x of [-.75,-.20])kit.box(x,floor+.12,side*(half(x)-.17),.045,.235,.165,BELT);
 }
 // Its straps stop at the bottom, which climbs towards the bow.
 for(const x of [mast-.06,mast+.08]){const from=on(x+.02),to=floor+.248;if(to>from)kit.box(x,(from+to)/2,0,.04,to-from,2*wide-.24,BELT);}
 // A valve in every bag.
 valve(kit,[mast-.04,on(mast-.04)+.228,.14],[0,1,0],THWART,DARK);
 for(const side of [-1,1])valve(kit,[-.60,floor+.228,side*(half(-.6)-.17)],[0,1,0],THWART,DARK);
 // Daggerboard case on the centreline, and the straps the sailor hooks their feet under.
 soft(kit,m.daggerX,floor+.12,0,.36,.24,.064,CASE,{r:.022,seg:3});
 plank(kit,m.daggerX,floor+.243,0,.40,.016,.092,THWART,{p:8,sides:20});
 // The shock cord that holds the board where it is put.
 pipe(kit,[[m.daggerX+.17,floor+.253,.035],[m.daggerX+.07,floor+.262,0],[m.daggerX+.17,floor+.253,-.035]],.006,DARK,{steps:0,sides:4,caps:false});
 // The daggerboard is one plank from its handle above the case to its tip, and slides up in it.
 const T=scene.T;scene.boardHead=floor+.32;
 if(scene.daggerboard){const d=m.daggerDepth,head=scene.boardHead,g=new T.BoxGeometry(m.daggerChord,head+d,.022);g.translate(0,(head-d)/2,0);
  scene.daggerboard.geometry.dispose();scene.daggerboard.geometry=g;scene.daggerboard.position.y=0;}
 // Padded straps, lifted off the floor between their fittings.
 for(const side of [-1,1]){const z=side*.10;
  pipe(kit,[[-.775,floor+.012,z],[-.68,floor+.052,z],[-.30,floor+.040,z],[.08,floor+.052,z],[.175,floor+.012,z]],.019,HIKE,{round:.08,sides:6,steps:3});
  for(const x of [-.79,.19])kit.box(x,floor+.014,z,.045,.014,.07,DARK);}
 // A bailer with a handle, on its cord from the thwart.
 loft(kit,[[0,.045],[.012,.058],[.095,.074],[.102,.072],[.02,.050],[.019,.004]].map(([v,r])=>({x:.35,y:floor+v,z:.22,a:r,b:r})),BAILER,{sides:14,cap:false});
 pipe(kit,[[.29,floor+.09,.22],[.24,floor+.10,.22],[.24,floor+.04,.22],[.30,floor+.03,.22]],.010,BAILER,{round:.03,sides:5,steps:2});
 pipe(kit,[[.24,floor+.10,.22],[.40,floor+.015,.30],[mast-.10,on(mast-.1)+.02,.24],[mast-.06,deck-.04,.20]],.004,ROPE,{round:.08,sides:4,caps:false,steps:3});
 // A paddle lashed low along the port side.
 const low=floor+.035,far=x=>-(half(x)-.29);
 pipe(kit,[[-.66,low,far(-.66)],[.12,low,far(.12)]],.014,ALU,{sides:6});
 kit.rod([-.70,low,far(-.66)-.035],[-.70,low,far(-.66)+.035],.013,DARK,6);
 plank(kit,.25,low,far(.12),.27,.016,.12,DARK,{p:3,sides:16});
 for(const x of [-.45,-.02])kit.box(x,low,far(x),.028,.05,.07,DARK);
 // The mainsheet hangs from two blocks near the middle of the boom and runs down to a ratchet
 // block on the floor just aft of the daggerboard case, and from there to the sailor's hand.
 // Its standing end is made fast to an eye beside the block. Nothing runs to the transom.
 const foot=scene.rig.foot,pin=m.daggerX-.26,lead=m.daggerX-.20;
 if(scene.sheetBlocks){scene.sheetBlocks[0].position.x=-foot*.535;scene.sheetBlocks[1].position.x=-foot*.50;}
 scene.travelerX=pin;scene.travelerHalfWidth=.015;scene.travelerY=floor+.07;
 scene.travelerBlock?.position.set(pin,floor+.055,0);for(const rope of scene.travelerRope||[])rope.visible=false;
 scene.sheetFoot=scene.V(lead,floor+.11,0);scene.sheetLead?.position.copy(scene.sheetFoot);
 kit.box(lead,floor+.018,0,.09,.022,.07,'#25292b');
 block(kit,lead,floor+.028,0,DARK,'#b9392d',{r:.036});block(kit,pin,floor+.012,0,DARK,ALU,{r:.022});
 // Corner knees under the gunwale, the inner edge of the rail, and what sits on the two transoms.
 const T_=scene.T,ends=m.hullSections.map(q=>q[0]),aft=ends[0],fore=ends.at(-1),sheer=x=>global.SailingBoats.deckAt(m,x)-m.gunwale;
 for(const [x,to] of [[aft,1],[fore,-1]])for(const side of [-1,1]){
  const at=d=>[x+to*d,side*(half(x+to*d)-.008)],plan=[[x+to*.008,at(0)[1]],at(.17),[x+to*.008,side*(half(x)-.17)]];
  cap(kit,plan,plan,sheer(x)-.026,sheer(x)-.004,LIP,{r:.007,corner:.035,steps:2});
 }
 const inner=Array.from({length:17},(_,i)=>aft+(fore-aft)*i/16);
 for(const side of [-1,1])pipe(kit,inner.map(x=>[x,sheer(x)-.028,side*(half(x)-.012)]),.011,LIP,{steps:0,sides:5,caps:false});
 // Pintle plates and drain plug aft; the towing eye and painter forward.
 for(const y of [.55,.88])metal.box(aft-.008,sheer(aft)*y,0,.012,.028,.11,ALU);
 kit.place(new T_.CylinderGeometry(.022,.022,.016,10),DARK,aft-.006,sheer(aft)-.10,.28,0,0,Math.PI/2);
 eye(metal,fore-.05,sheer(fore)-.004,0,ALU,{size:.03,wire:.007});
 kit.coil(mast+.22,sheer(fore)-.16,0,.075,ROPE,2);
 pipe(kit,[[mast+.28,sheer(fore)-.14,0],[fore-.10,sheer(fore)-.06,0],[fore-.05,sheer(fore)+.02,0]],.008,ROPE,{sides:4,steps:3});metal.rod([lead,floor+.03,0],[lead,floor+.075,0],.008,'#c7cdce');
 metal.rod([pin,floor+.012,0],[pin,floor+.04,0],.006,'#c7cdce');
 // The sprit is a black tube, drawn anew every frame.
 scene.sprit=scene.mesh(new T.CylinderGeometry(.020,.020,1,8),scene.mat('#1d2226',{metalness:.3,roughness:.5}),scene.hull);scene.sprit.name='sprit';
 return {vane:false};
}
// The hull: an open pram, one skin from the gunwale down round the flat bottom and up
// to the other gunwale, square across a low transom aft and a higher bow transom
// forward. The sheer rises towards the bow as the class drawings show. There is no
// deck, only a rounded gunwale rail along the top edge, and the inside is the skin.
function hull(scene,under){
 const T=scene.T,m=scene.model,B=global.SailingBoats,ends=m.hullSections.map(q=>q[0]),xs=[];
 for(let i=0;i<ends.length-1;i++){const n=Math.max(1,Math.ceil((ends[i+1]-ends[i])/.08));for(let j=0;j<n;j++)xs.push(ends[i]+(ends[i+1]-ends[i])*j/n);}xs.push(ends.at(-1));
 const N=40,ring=N+1,vs=[],idx=[],sheer=x=>B.deckAt(m,x)-m.gunwale;
 for(const x of xs){const w=scene.halfBeamAt(x);for(let j=0;j<=N;j++){const z=(-1+2*j/N)*w;vs.push(x,j===0||j===N?sheer(x):scene.bottomAt(x,z),z);}}
 for(let i=0;i<xs.length-1;i++)for(let j=0;j<N;j++){const a=i*ring+j,b=a+ring;idx.push(a,b,a+1,a+1,b,b+1);}
 // Each transom closes the skin up to a straight top edge between the two gunwales.
 for(const end of [0,xs.length-1]){const start=end*ring,base=vs.length/3;vs.push(xs[end],sheer(xs[end]),0);
  for(let j=0;j<N;j++){if(end===0)idx.push(base,start+j+1,start+j);else idx.push(base,start+j,start+j+1);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vs,3));g.setIndex(idx);g.computeVertexNormals();
 scene.finishTopsides(g,under);
 const skin=under.clone();skin.side=T.DoubleSide;
 scene.hullMesh=scene.mesh(g,skin,scene.hull);scene.hullMesh.name='optimist-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;
 // The gunwale rail, round the whole top edge.
 const edge=[...xs.map(x=>scene.V(x,sheer(x)+.008,scene.halfBeamAt(x))),...xs.slice().reverse().map(x=>scene.V(x,sheer(x)+.008,-scene.halfBeamAt(x)))];
 const rail=scene.mesh(new T.TubeGeometry(new T.CatmullRomCurve3(edge,true,'centripetal'),160,.018,6,true),skin,scene.hull);rail.castShadow=true;rail.name='optimist-gunwale';
 scene.deckMaterial=skin;
}
/* A child in a pram sits with the knees up and together and the feet in the
 * middle, under the toe strap, not astride. Only the picture: the physics keeps
 * its own joints, and hands stay on the tiller and the sheet. */
function sit(person,body){
 if(body.overboard)return body;
 const side=Math.sign(body.side)||-1,size=person.build.size,{pelvis}=body;
 const feet=body.feet.map((foot,i)=>({x:pelvis.x+(body.hips[i].x-pelvis.x)*.75,y:foot.y,z:Math.max(-.40,Math.min(.40,pelvis.z-side*.52*size))}));
 const knees=body.hips.map((hip,i)=>global.SailingBoats.jointBetween(hip,feet[i],.42*size,.42*size,{x:0,y:1,z:-side*.3}));
 return {...body,feet,knees};
}
function update(scene,s){
 const view=scene.sailView,m=scene.model;
 if(scene.sprit&&view?.net){
  const k=PEAK(),heel=view.mastAt(m.boomY+m.sprit.snotter),peak=scene.V(view.x[k],view.y[k],view.z[k]);
  // The end of the sprit sits in a loop at the peak and stands a little past it.
  scene.rod(scene.sprit,heel,peak.clone().addScaledVector(peak.clone().sub(heel).normalize(),.05));
 }
 const sailor=scene.sailor,hip=scene.person?.belt?.position;
 const person=scene.person;
 if(person){person.build??={size:1,head:1,wide:1,hips:1};person.sit=sit;}
 // The usual sailor is drawn child-sized. A chosen figure has its own size.
 const scale=person?.chosen?1:CHILD;
 if(sailor&&hip){sailor.scale.setScalar(scale);sailor.position.copy(hip).multiplyScalar(1-scale);}
}
global.TackOptimist={fittings,update,hull,sit,CHILD};
Object.assign(global.TackBoatViews??={},{optimist:global.TackOptimist});
})(globalThis);
