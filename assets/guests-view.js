/* The extra people and the dog, drawn, and the menu that brings them aboard.
 * They sit still, so all of them are one mesh that is built when the choice or
 * the boat changes and costs nothing per frame after that. */
(function(global){
'use strict';
const G=()=>global.TackGuests,STORE='tack.guests.v1';
const SKIN='#d7a27e',DARK='#26303a',VEST='#e8642c',STRAP='#22282c';
// size: of a grown man's 1.80 m. A child has a larger head for its body.
const LOOKS={
  mand:{size:1,head:1,shoulder:.20,waist:.135,hip:.145,top:'#3d5873',legs:'#2e343b',hair:'#4a3423'},
  dame:{size:.94,head:1,shoulder:.165,waist:.105,hip:.16,top:'#c8685a',legs:'#31465a',hair:'#a9672f',long:true},
  pige:{size:.66,head:1.28,shoulder:.165,waist:.12,hip:.15,top:'#e0b43c',legs:'#70507a',hair:'#d2a35a',tails:true,vest:true},
  dreng:{size:.69,head:1.25,shoulder:.175,waist:.135,hip:.14,top:'#4f8a63',legs:'#3a4046',hair:'#33261c',cap:'#b23b32',vest:true}
};
// Built at the seat, looking along +x.
function person(kit,L,at,drop){
  const s=L.size,v=(x,y,z)=>[x*s,y*s,z*s],ball=(x,y,z,a,b,c,color,sides=8)=>kit.ball(x*s,y*s,z*s,a*s,b*s,c*s,color,sides),rod=(a,b,r,color,end=r)=>kit.rod(v(...a),v(...b),r*s,color,7,end*s);
  ball(0,.09,0,.12,.10,L.hip,L.legs);ball(.005,.24,0,.10,.15,L.waist,L.top);ball(.01,.43,0,.115,.17,L.shoulder*.92,L.top);
  rod([.01,.55,0],[.02,.65,0],.045,SKIN);
  // Legs: along the deck, down to the floor, or with the knees up.
  const d=drop/s,low=d<.25;
  for(const side of [-1,1]){
    const z=side*.095,knee=at.long?[.42,.08,z]:low?[.27,.40,z*1.2]:[.40,.10,z*(at.wide?2.4:1)],foot=at.long?[.82,.06,z]:low?[.46,.06-d,z*1.2]:[.44,Math.max(.10-d,-.40),(at.wide?side*at.wide/s:z)];
    rod([0,.08,z],knee,.075,L.legs,.056);ball(...knee,.057,.057,.057,L.legs,7);rod(knee,foot,.054,L.legs,.040);ball(foot[0]+.05,foot[1]-.015,foot[2],.11,.045,.052,DARK,7);
    const shoulder=[.01,.52,side*L.shoulder],elbow=[.06,.28,side*(L.shoulder+.045)],hand=at.long||low?[.28,.20,z]:[.29,.16,side*.11];
    ball(...shoulder,.062,.062,.055,L.top,7);rod(shoulder,elbow,.050,L.top,.043);ball(...elbow,.043,.043,.043,L.top,6);rod(elbow,hand,.041,L.top,.031);ball(...hand,.038,.035,.030,SKIN,6);
  }
  const h=L.head,y=.65+.105*h,head=(x,dy,z,a,b,c,color,sides=8)=>ball(.02+x*h,y+dy*h,z*h,a*h,b*h,c*h,color,sides);
  head(0,0,0,.090,.115,.080,SKIN,12);head(.090,-.008,0,.018,.022,.014,SKIN,6);
  for(const side of [-1,1])head(.082,.018,side*.030,.008,.010,.010,DARK,5);
  head(-.022,.040,0,.095,.094,.090,L.hair,12);
  if(L.long){head(-.070,-.055,0,.050,.135,.088,L.hair);head(-.105,-.135,0,.040,.085,.045,L.hair);}
  if(L.tails)for(const side of [-1,1]){head(-.035,-.015,side*.100,.042,.070,.035,L.hair);head(-.02,.045,side*.090,.022,.022,.022,'#d9466f',6);}
  if(L.cap){head(-.006,.068,0,.098,.062,.091,L.cap,12);head(.090,.055,0,.060,.010,.055,L.cap,8);}
  if(L.vest){
    ball(.045,.40,0,.11,.165,L.shoulder*.82,VEST,10);ball(-.04,.42,0,.09,.16,L.shoulder*.80,VEST,10);
    for(const side of [-1,1])ball(.02,.53,side*.085,.075,.075,.045,VEST,8);ball(-.075,.60,0,.040,.070,.085,VEST,8);
    rod([.15,.33,-L.shoulder*.55],[.15,.33,L.shoulder*.55],.014,STRAP);
  }
}
// A small dog sitting, its haunches at the seat.
function dog(kit,drop){
  const COAT='#b9854f',PALE='#ead9bb',EAR='#6f4a2c',ball=(x,y,z,a,b,c,color,sides=9)=>kit.ball(x,y,z,a,b,c,color,sides),rod=(a,b,r,color,end=r)=>kit.rod(a,b,r,color,7,end);
  ball(-.05,.14,0,.16,.135,.13,COAT);ball(.07,.24,0,.12,.17,.11,COAT);ball(.13,.23,0,.075,.12,.085,PALE);
  for(const side of [-1,1]){
    ball(-.03,.09,side*.105,.11,.09,.055,COAT,7);ball(.09,.025,side*.11,.075,.028,.038,PALE,6);
    rod([.13,.22,side*.065],[.17,.02,side*.072],.038,COAT,.030);ball(.195,.02,side*.072,.048,.022,.034,PALE,6);
    ball(.11,.50,side*.082,.030,.085,.040,EAR,7);ball(.215,.475,side*.037,.011,.013,.013,DARK,5);
  }
  ball(.14,.45,0,.105,.098,.090,COAT,12);ball(.235,.43,0,.075,.045,.050,PALE);ball(.305,.445,0,.022,.020,.026,DARK,6);
  rod([-.17,.10,0],[-.30,.24,0],.036,COAT,.014);
  rod([.06,.37,-.06],[.14,.35,0],.016,VEST);rod([.14,.35,0],[.06,.37,.06],.016,VEST);
}
// Grown-ups and children of one kind do not all dress alike.
const TOPS={mand:['#3d5873','#5b6b4a','#7d4a3c','#4a4f57'],dame:['#c8685a','#4f8f8c','#8a6aa0','#c99a4a'],pige:['#e0b43c','#d9688c'],dreng:['#4f8a63','#4a78b0']};
const TURN=face=>face===2?Math.PI:-face*Math.PI/2;
// In the water beside her, on the side away from the rig: head and shoulders up.
function swimmers(list,boat,side){
  const half=global.SailingBoats.get(boat).beam/2;
  return list.map(({kind,seat},i)=>{const size=LOOKS[kind.id]?.size,y=size?-.47*size:-.34;
    return {kind,seat:{x:seat.x,y,z:side*(half+.45+.5*(i%2)),face:side<0?1:-1,floor:y-.6}};});
}
// One merged figure for everybody, or, where they can be moved by hand, one
// each in a group, built round its own seat so that it can lean and be picked.
function build(T,boat,key,side){
  let list=G().places(boat,key);if(!list.length)return null;
  if(side)list=swimmers(list,boat,side);
  const each=!side&&!!G().BOATS[boat].spots,Kit=global.SailingBoatDetails.Kit,paint=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.85,envMapIntensity:.2});
  let kit=new Kit(T);
  const seen={},group=each?new T.Group():null;
  for(const [index,{kind,seat,spot}] of list.entries()){
    if(each)kit=new Kit(T);
    const from=kit.position.length,drop=seat.y-seat.floor;
    if(kind.id==='hund')dog(kit,drop);else{const n=seen[kind.id]=(seen[kind.id]??-1)+1,tops=TOPS[kind.id];person(kit,{...LOOKS[kind.id],top:tops[n%tops.length]},seat,drop);}
    const a=TURN(seat.face),c=Math.cos(a),s=Math.sin(a),p=kit.position,n=kit.normal,ox=each?0:seat.x,oy=each?0:seat.y,oz=each?0:seat.z;
    for(let i=from;i<p.length;i+=3){
      const x=p[i],z=p[i+2],nx=n[i],nz=n[i+2];
      p[i]=ox+x*c+z*s;p[i+1]+=oy;p[i+2]=oz-x*s+z*c;n[i]=nx*c+nz*s;n[i+2]=nz*c-nx*s;
    }
    if(each){
      const mesh=kit.build(paint());mesh.position.set(seat.x,seat.y,seat.z);mesh.castShadow=mesh.receiveShadow=true;
      mesh.userData={index,spot,kind,x:seat.x};group.add(mesh);
    }
  }
  return group??kit.build(paint());
}
const drop=object=>{object.removeFromParent();object.traverse(node=>{node.geometry?.dispose();node.material?.dispose();});};
// Forward and over the knees as far as they lean. Those right in the bow have
// little room left ahead of them.
function lean(group,amount){
  for(const mesh of group.children){
    const u=mesh.userData;if(u.index===undefined)continue;
    mesh.position.x=u.x+amount*(u.x<.7?.25:.08);mesh.rotation.z=-.30*amount;
  }
}
// Keep the drawn boat in step with what her state says is aboard. When she goes
// over they are in the water, level with the sea and not rolled with the hull,
// and back in their places once she is up.
function update(scene,s){
  const hull=scene.hull,wet=!!(s.capsized||s.recovering),key=s.guests?s.seats?s.guests+'@'+s.seats:s.guests:'',had=hull.userData.guests;
  let now=had;
  if((had?.key??'')!==key||(had?.wet??false)!==wet&&key){
    if(had?.mesh)drop(had.mesh);
    const mesh=key?build(scene.T,scene.boatId,key,wet?-Math.sign(Math.sin(s.heel||0))||1:0):null;
    if(mesh){mesh.name='guests';mesh.castShadow=mesh.receiveShadow=true;(wet?hull.parent:hull).add(mesh);}
    if(picked?.hull===hull)choose(null);
    now=hull.userData.guests={key,wet,mesh};
  }
  if(now?.mesh?.isGroup)lean(now.mesh,s.motor?.lean||0);
  if(now?.wet&&now.mesh)now.mesh.position.y=Number.isFinite(s.crewFloat)&&s.crewSwim>0?s.crewFloat:-(s.heave||0);
}
// ---- What was chosen, per boat ------------------------------------------
let store,chosen={},placed={},picked=null;
try{store=global.localStorage;chosen=JSON.parse(store?.getItem(STORE)||'{}')||{};placed=JSON.parse(store?.getItem(STORE+'.places')||'{}')||{};}catch{}
const keyFor=boat=>G().keyOf(G().counts(boat,chosen[boat]));
const seatsFor=boat=>placed[boat]?.split('@')[0]===keyFor(boat)?placed[boat].split('@')[1]:undefined;
function set(boat,kind,step){
  const list=[...G().counts(boat,chosen[boat])],i=G().KINDS.findIndex(k=>k.id===kind);
  if(i<0||step>0&&G().total(list)>=G().max(boat))return;
  list[i]=Math.max(0,list[i]+step);chosen[boat]=G().keyOf(list);
  delete placed[boat];
  try{store?.setItem(STORE,JSON.stringify(chosen));store?.setItem(STORE+'.places',JSON.stringify(placed));}catch{}
}
// ---- Moving them by hand ---------------------------------------------------
// A click on one of them picks him out, and a click on a ring moves him there.
function choose(next){
  if(picked){picked.mesh.material.emissive.setHex(0);if(picked.rings)drop(picked.rings);}
  picked=next;
}
function rings(T,boat,key){
  const G0=G(),taken=new Set(G0.places(boat,key).map(p=>p.spot)),group=new T.Group();group.name='guest-spots';
  const paint=new T.MeshBasicMaterial({color:'#ffd23a',toneMapped:false,fog:false,depthTest:false,transparent:true,opacity:.9}),ring=new T.TorusGeometry(.13,.022,6,24),room=new T.SphereGeometry(.18,8,6);
  G0.spots(boat).forEach((seat,spot)=>{
    if(taken.has(spot))return;
    const mark=new T.Mesh(ring,paint);mark.rotation.x=Math.PI/2;mark.position.set(seat.x,seat.y+.05,seat.z);mark.renderOrder=20;mark.userData.spot=spot;
    const reach=new T.Mesh(room,paint);reach.visible=false;reach.userData.spot=spot;reach.position.copy(mark.position);group.add(mark,reach);
  });
  return group;
}
// Returns what to tell the player when the click was about them, else nothing.
function click(scene,x,y){
  const hull=scene?.hull,now=hull?.userData.guests,boat=scene?.boatId;
  if(!now?.mesh?.isGroup||now.wet){choose(null);return null;}
  const T=scene.T,box=scene.canvas.getBoundingClientRect(),ray=new T.Raycaster();
  ray.setFromCamera(new T.Vector2((x-box.left)/box.width*2-1,1-(y-box.top)/box.height*2),scene.camera);
  hull.updateWorldMatrix(true,true);
  if(picked?.rings){
    const hit=ray.intersectObjects(picked.rings.children,false)[0];
    if(hit){
      const key=G().move(boat,now.key,picked.mesh.userData.index,hit.object.userData.spot);
      placed[boat]=key;try{store?.setItem(STORE+'.places',JSON.stringify(placed));}catch{}
      const name=picked.mesh.userData.kind.name;choose(null);return name+' har skiftet plads';
    }
  }
  const person=ray.intersectObjects(now.mesh.children,false).find(h=>h.object.userData.index!==undefined)?.object;
  if(!person){const had=!!picked;choose(null);return had?'':null;}
  if(picked?.mesh===person){choose(null);return '';}
  choose({hull,mesh:person});person.material.emissive.setHex(0x7a5c00);
  picked.rings=rings(T,boat,now.key);hull.add(picked.rings);
  return person.userData.kind.name+' er valgt · klik på en gul ring';
}
// ---- The list in the menu -------------------------------------------------
function panel(root,boat,name,changed){
  global.TackTubePlace?.crew(root,boat);
  const list=G().counts(boat,chosen[boat]),max=G().max(boat),sum=G().total(list);
  root.querySelector('.guest-count').textContent=max?sum+' af '+max+' om bord':'';
  root.querySelector('.guest-note').textContent=(max?'Ud over den faste besætning. De vejer med i båden.':boat==='ferry'?'Færgen har sine egne passagerer.':'På '+name+' er der ikke plads til flere.');
  const rows=root.querySelector('.guest-rows');rows.hidden=!max;
  if(!rows.childElementCount)for(const kind of G().KINDS){
    const row=document.createElement('div');row.className='guest-row';row.dataset.kind=kind.id;
    const label=document.createElement('span'),number=document.createElement('b');label.textContent=kind.name;number.setAttribute('aria-live','polite');
    const button=(text,word,step)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.step=step;b.setAttribute('aria-label',word+' '+kind.name.toLowerCase());return b;};
    row.append(label,button('−','Færre:',-1),number,button('+','Flere:',1));rows.append(row);
  }
  for(const [i,row] of [...rows.children].entries()){
    row.querySelector('b').textContent=list[i];
    for(const b of row.querySelectorAll('button')){
      const step=+b.dataset.step,off=step<0?!list[i]:sum>=max;
      b.setAttribute('aria-disabled',String(off));
      b.onclick=()=>{if(b.getAttribute('aria-disabled')==='true')return;set(boat,row.dataset.kind,step);panel(root,boat,name,changed);changed();};
    }
  }
}
global.TackGuestsView={update,keyFor,seatsFor,set,panel,build,click};
})(globalThis);
