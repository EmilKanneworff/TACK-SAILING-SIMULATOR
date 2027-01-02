/* Flying in the game: the craft of the "Luft" group in the boat picker.
 *
 * While a craft flies, the boat is put aside: she is neither stepped nor drawn,
 * and the boats' keys are not touched, because the flying keys are caught
 * before the boats' handlers see them and only while a craft is chosen. The
 * sea, its waves, the wind and the land are the boats' own (SailingPhysics,
 * SailingWorld), read through TackAir.world.
 *
 * A craft is a record in TackAirCraft: its physics (create, step, hud, CARD)
 * and its model (build, update). The picker, camera, instruments, keys and
 * sound are here, the same for all of them.
 */
(function(global){
'use strict';
const A=global.TackAir,D=Math.PI/180,KNOT=1.943844;
const CRAFT=global.TackAirCraft=global.TackAirCraft||{};

const mode={active:false,id:null,s:null,model:null,camera:0,keys:new Set(),toast:null,audio:null,lastHud:0};

// The world the craft fly in, from the game's own sea, wind and land.
// The world is made once; it reads the weather and the sea of the latest step.
function worldFor(env,boat){
 const now={env,boat};
 const P=global.TackSimulation.physics,W=global.TackSimulation.terrain??global.SailingWorld,T=global.SailingTown,bounds=W?.bounds;
 let seaOf=null,seaKey=null;const sea=()=>{const e=now.env,b=now.boat;if(seaKey!==e||seaOf?.waveCurrent!==b?.seaState){seaKey=e;seaOf={...e,noWash:true,waveCurrent:b?.seaState??e.waveCurrent,waveProfile:b?.waveProfile??e.waveProfile};}return seaOf;};
 // The land itself, and the town's quays and streets, without what stands on it.
 const terrain=(x,y)=>{const h=W?.shownHeight?W.shownHeight(x,y):W?.heightAt?.(x,y),town=T?.inside?.(x,y)?T.height(x,y):null;return Math.max(h??-99,town??-99);};
 const world=A.world({
  water:(x,y,t)=>P.waveHeightAt(x,y,t,sea()),
  sea:(x,y,t)=>{const w=P.waveAt(x,y,t,sea());return {height:w.height,slopeX:w.dx,slopeY:w.dy,vx:w.waterVx,vy:w.waterVy,vz:w.waterVz};},
  // Land, the town's quays and streets (its own ground, the one the pickup drives
  // on) and roofs. Below the water line nothing is ground: there it is water.
  // The land as it is drawn (shownHeight): away from the harbours the boats' own
  // terrain (heightAt) stands up to tens of metres higher, and she would land in the air.
  ground:(x,y)=>{const top=Math.max(terrain(x,y),T?.roof?.(x,y,true)??-99,houseTop(x,y,terrain));return top>.05?top:null;},
  obstacles:null,
  // The craft's own sea and wind leave out her own rotor's wash.
  wind:(x,y,t)=>{const w=P.windAt(x,y,t,sea(),10);return [w.vx,w.vy];},
  edge:bounds?(x,y)=>{const m=250,d=[[x-bounds.minX,1,0],[bounds.maxX-x,-1,0],[y-bounds.minY,0,1],[bounds.maxY-y,0,-1]].sort((a,b)=>a[0]-b[0])[0];return d[0]<m?{nx:d[1],ny:d[2],depth:m-d[0],zone:m}:null;}:null,
  ceiling:1200
 });
 world.obstacles=obstacles(world.ground,terrain);world.solid=solid(world.ground,terrain);world.now=now;
 return world;
}

// Houses of the islands and harbours as boxes in a grid of 50 m cells: each
// record has parts of [x, y, length, width] after its eaves in decimetres and its angle.
// A harbour's parts are measured from its middle (cx, cy), as the harbour model draws
// them; a village's are on the map.
let houseGrid=null;
function houses(){
 if(houseGrid)return houseGrid;houseGrid=new Map();
 const lists=[...(global.SeaChart?.ports||[]).flatMap(p=>[[p.buildings||[],p.cx||0,p.cy||0],[p.town||[],p.cx||0,p.cy||0]]),...(global.IslandTowns||[]).map(t=>[t.houses,0,0])];
 for(const [list,ox,oy] of lists)for(const h of list){if(!Array.isArray(h)||h.length<9)continue;const eaves=(+h[3]||30)/10,a=+h[4]||0,c=Math.cos(a),sn=Math.sin(a);
  for(let k=5;k+3<h.length;k+=4){const box={x:ox+h[k],y:oy+h[k+1],l:h[k+2]/2,w:h[k+3]/2,c,s:sn,top:eaves+Math.min(h[k+2],h[k+3])*.45,id:h[0]};
   const r=Math.hypot(box.l,box.w);for(let i=Math.floor((box.x-r)/50);i<=Math.floor((box.x+r)/50);i++)for(let j=Math.floor((box.y-r)/50);j<=Math.floor((box.y+r)/50);j++){const key=i+':'+j;(houseGrid.get(key)||houseGrid.set(key,[]).get(key)).push(box);}}}
 return houseGrid;
}
// The top of the house over (x,y), in metres over the sea, or -Infinity: as it
// is drawn (house-tops.js), and reckoned from its eaves only until it has been.
function houseTop(x,y,terrain){
 const H=global.TackHouseTops;let top=H?.at(x,y)??-Infinity;
 for(const b of houses().get(Math.floor(x/50)+':'+Math.floor(y/50))||[]){const u=x-b.x,v=y-b.y;
  if(Math.abs(u*b.c+v*b.s)<b.l&&Math.abs(v*b.c-u*b.s)<b.w&&!H?.drawn(b.id))top=Math.max(top,Math.max(0,terrain(b.x,b.y))+b.top);}
 return top;
}
// What the craft hits: houses, and quays, piles, bridges and beacons from the
// boats' own contact shapes. Tried at the middle and at the rotor tips or wing tips.
function obstacles(ground,terrain){
 const C=global.SailingContact;
 const ring=[[0,0]];for(let k=0;k<8;k++){const a=k*Math.PI/4;ring.push([Math.cos(a),Math.sin(a)],[Math.cos(a)*.5,Math.sin(a)*.5]);}
 return (x,y,z,r=0)=>{
  // Masts, lamp posts and beacons are thin: anything standing within the
  // rotor's reach between the skids and the hub.
  // A post low beside her touches only the body; one that stands as high as the
  // rotor or the wings touches anywhere within their reach.
  if(C?.shapesNear)for(const q of C.shapesNear(x,y))if(q.form===0&&q.low<z+1.6){const d=Math.hypot(q.x-x,q.y-y)-(q.r||.15);
   if((q.high>z+.4&&d<r)||(q.high>z-1.1&&d<1.3))return q.high-Math.max(0,q.low)>6?'ramte en mast':'ramte en pæl';}
  for(const [ux,uy] of ring){const px=x+ux*r,py=y+uy*r;
   if(z<houseTop(px,py,terrain))return 'ramte et hus';
   const hit=C?.solidAt?.(px,py,z);if(hit)return 'ramte '+(hit.id==='bridge'||hit.kind==='bridge'?'broen':'en kaj eller pæl');}
  return null;
 };
}

// Buoys and beacons ashore from the chart, in 50 m cells: [x, y, radius, top over
// the water or the ground, ashore]. A buoy floats, so its top is over the water.
let markGrid=null;
function marks(){
 if(markGrid)return markGrid;markGrid=new Map();const C=global.SeaChart;if(!C)return markGrid;
 const put=m=>{const key=Math.floor(m[0]/50)+':'+Math.floor(m[1]/50);(markGrid.get(key)||markGrid.set(key,[]).get(key)).push(m);};
 for(const [,x,y] of C.marks||[])put([x,y,.45,3.2,false]);
 for(const [,x,y,look] of C.shoreMarks||[]){const p=global.ArchipelagoData?.grown?.(x,y)||{x,y};put([p.x,p.y,.3,look==='lead-rear'?8:look?.startsWith?.('lead')?6.2:4.3,true]);}
 return markGrid;
}
function markAt(x,y,z,ground,spare=0){
 for(const [mx,my,r,top,ashore] of marks().get(Math.floor(x/50)+':'+Math.floor(y/50))||[]){
  if(Math.hypot(mx-x,my-y)>r+spare)continue;const base=ashore?(ground(mx,my)??0):0;if(z<base+top)return ashore?'en båke':'en bøje';}
 return null;
}
// What stands at one point, for a rotor's blade tips: a mast or a pile (also on
// the moored and sleeping boats), a house, a quay or a bridge, and trees and the
// rest of what is drawn, from the cameras' own map of heights (camera-clear.js),
// which is filled about the craft while she flies.
function solid(ground,terrain){
 const C=global.SailingContact;
 // spare: room to keep from thin things, when a place to stand her is sought.
 return (x,y,z,spare=0)=>{
  if(C?.shapesNear)for(const q of C.shapesNear(x,y))if(q.form===0&&z>q.low-.1&&z<q.high+.1&&Math.hypot(q.x-x,q.y-y)<(q.r||.15)+.12+spare)return q.high-Math.max(0,q.low)>6?'en mast':'en pæl';
  if(z<houseTop(x,y,terrain))return 'et hus';
  const mark=markAt(x,y,z,ground,spare);if(mark)return mark;
  const hit=C?.solidAt?.(x,y,z);if(hit)return hit.id==='bridge'||hit.kind==='bridge'?'broen':'en kaj';
  const top=mode.clear?.built(x,-y)??-Infinity;if(top>z&&top>(ground(x,y)??0)+1.5)return 'et træ eller et tag';
  return null;
 };
}

// A flat piece of dry land near (x,y) to stand a helicopter on, or null.
function padNear(world,x,y){
 for(let r=15;r<=600;r+=15)for(let k=0;k<Math.max(8,Math.round(r/6));k++){
  const a=k/Math.max(8,Math.round(r/6))*Math.PI*2,px=x+Math.cos(a)*r,py=y+Math.sin(a)*r,h=world.ground(px,py);
  if(h==null||h>40)continue;
  let flat=true;for(const [dx,dy] of [[4,0],[-4,0],[0,4],[0,-4],[3,3],[-3,-3]]){const g=world.ground(px+dx,py+dy);if(g==null||Math.abs(g-h)>.25){flat=false;break;}}
  if(!flat)continue;
  // Room for the rotor, and a heading with nothing between her and the camera behind.
  if(world.obstacles(px,py,h+1.2,6)||world.obstacles(px,py,h+2.6,6))continue;
  // Nothing standing under the disc or by the cabin: pumps, sheds, cars, trees.
  // Out past the tail rotor, with a metre to spare for posts and buoys.
  if(world.solid){let free=true;for(const r of [0,1.5,3,4.6,5.6])for(let k=0;k<16&&free;k++){const a=k*Math.PI/8;for(const z of [.4,1.6,2.8])if(world.solid(px+Math.cos(a)*r,py+Math.sin(a)*r,h+z,1)){free=false;break;}}if(!free)continue;}
  for(let q=0;q<8;q++){const th=q*Math.PI/4;let clear=true;
   for(const d of [5,9,13,17]){const cx=px-Math.cos(th)*d,cy=py-Math.sin(th)*d,g=world.ground(cx,cy)??-1;if(g>h+2.5||world.obstacles(cx,cy,h+2+d*.25,1)){clear=false;break;}}
   if(clear)return {x:px,y:py,h,theta:th};}
 }
 return null;
}

// The aircraft have their own difficulty, Easy until Hard is chosen with L
// (owner, 31 Dec: keep Hard as the real thing, and make Easy good).
function airDifficulty(){
 if(!mode.difficulty){try{mode.difficulty=localStorage.getItem('tack.airDifficulty')==='hard'?'hard':'easy';}catch{mode.difficulty='easy';}}
 return mode.difficulty;
}
function setDifficulty(d){mode.difficulty=d;try{localStorage.setItem('tack.airDifficulty',d);}catch{}
 message(d==='hard'?'Svær: som i virkeligheden. Håndtaget bliver, hvor du sætter det. L skifter til Let.':'Let: hun holder selv højden, svæver stille og retter op. L skifter til Svær.');}
// ---- Made ready before she is chosen ---------------------------------------
// Switching to a craft built her model, compiled its drawing programs, drew
// her cockpit and learnt what stands about her, all in the one picture: up to
// 400 ms on a slow processor. The map of what stands about her is now the one
// the boat's own camera keeps (camera-clear.js), and the models are built,
// compiled and drawn once ahead, a slice at a time while the boat sails.
// Nothing looks different: the model flown is the one that would have been built.
const SLICE=12,kept={},panels={};let warming=null;
// The map the boat's camera fills as she sails, or a new one.
function shared(scene){return scene?.cameraClear||new global.TackCameraClear();}
// Where she is put when chosen: a helicopter on a flat piece of land near by,
// else in the air over the boat; the others where the boat is (their own
// create() finds open water from there).
function startFor(craft,world,st){
 let at={x:st.x,y:st.y,theta:st.theta||0};
 if(craft.physics.CARD.type==='helicopter'){const pad=padNear(world,st.x,st.y);if(pad)at={...at,x:pad.x,y:pad.y,z:pad.h+1.06,theta:pad.theta};else at={...at,z:world.water(st.x,st.y,st.time||0)+30,flying:true};}
 return at;
}
// Her start found ahead, for the boat where she lies now: as she sails ahead,
// and again as the pointer comes over her in the boat list.
const starts={};
function findStart(id,scene){
 const craft=CRAFT[id],st=global.SAILING_GAME?.state;if(!craft||!scene||!st||mode.active)return null;
 const known=starts[id];if(known&&known.scene===scene&&Math.hypot(known.bx-st.x,known.by-st.y)<3)return known.s;
 if(global.TackCameraClear)mode.clear??=shared(scene);
 const world=worldFor(global.SAILING_GAME.env,st),at=startFor(craft,world,st),s=craft.physics.create(world,{...at});s.time=st.time||0;
 // Found once: the spot is already clear, and need not be sought again.
 starts[id]={scene,bx:st.x,by:st.y,at:{...at,x:s.x,y:s.y,theta:s.theta,place:false},s,world};return s;
}
// Only in a page: the tests that load this file alone have no timers.
function later(ms){if(!global.document||!global.setTimeout)return;global.clearTimeout(warming);warming=global.setTimeout(warm,ms);}
// A model made ready for this scene, once; never one that has flown.
function take(id,scene){const k=kept[id];if(!k?.model||k.scene!==scene)return null;delete kept[id];k.model.group.visible=true;return k.model;}
function airborne(id){return !!CRAFT[id]?.physics?.CARD&&!!CRAFT[id].build;}
function warm(){
 warming=null;
 const scene=global.SAILING_GAME?.scene,st=global.SAILING_GAME?.state;
 if(!scene?.renderer||!scene.scene||!st){later(2000);return;}
 // Not while she flies, nor while the game itself is loading.
 if(mode.active||global.TackLoader?.busy||document.hidden){later(1500);return;}
 const until=performance.now()+SLICE;
 // The panel's number formats, whose first making loads the language's data.
 for(const d of [0,1,2])FIGURES[d]??=new Intl.NumberFormat('da-DK',{minimumFractionDigits:d,maximumFractionDigits:d});
 for(const id of Object.keys(CRAFT).filter(airborne)){
  let k=kept[id];
  if(k&&k.scene!==scene){k.model?.group.parent?.remove(k.model.group);k=null;}
  k=kept[id]??={scene,step:0};
  if(k.step===3)continue;
  try{
   if(k.step===0){k.model=CRAFT[id].build(scene);k.job={root:k.model.group};k.step=1;}
   else if(k.step===1){
    // Her cockpit and panel as a camera close by would first draw them, at
    // her own place: the detail made on first sight is made now.
    const s=findStart(id,scene),world=starts[id].world,g=k.model.group;
    g.position.set(s.x,s.z,-s.y);g.updateMatrixWorld(true);
    const eye=g.position.clone();eye.y+=1.5;eye.x+=3;
    CRAFT[id].update(k.model,s,0,{scene,world,camPos:eye,camera:0,cockpit:false,keys:new Set()});
    g.updateMatrixWorld(true);k.job={root:g};k.step=2;
    // Her panel of gauges, laid out and painted once, kept off the page.
    if(global.TackAirPanel&&!panels[id]){const host=document.createElement('div'),panel=global.TackAirPanel.create(host,panelSpec(CRAFT[id]));
     panel.draw(extras(CRAFT[id].physics.hud(s,world),s,0),0,performance.now());panels[id]={panel,nodes:[...host.children]};}
   }
   else if(k.step===2&&global.TackShaderAhead?.ready(scene,k.job))k.step=3;
  }catch(e){global.TackCrashLog?.record('contained',e,{part:'fly forberedes'});k.step=3;}
  if(performance.now()>until)break;
 }
 // The sea with a rotor's or a propeller's wash in it, drawn only under a
 // craft: its programs asked for ahead, one in a slice, as the boat's sea is.
 const seas=(scene.seas||[]).filter((sea,i)=>i>=2&&sea);
 if(seas.length&&scene.water&&global.TackShaderAhead&&performance.now()<until){
  const done=kept.seas?.scene===scene?kept.seas.done:0;
  if(done<seas.length){try{const T=scene.T,stand=new T.Mesh(scene.water.geometry,seas[done]);stand.frustumCulled=false;stand.layers.mask=scene.water.layers.mask;global.TackShaderAhead.compile(scene,[stand]);}catch(e){global.TackCrashLog?.record('contained',e,{part:'fly forberedes'});}
   kept.seas={scene,done:done+1};}
 }
 if(Object.keys(CRAFT).filter(airborne).some(id=>kept[id]?.step!==3)||kept.seas?.scene!==scene||kept.seas.done<seas.length)later(40);
}
later(4000);
function enter(id,game,where=null){
 const craft=CRAFT[id];if(!craft)return false;
 // From one craft straight to another: the first is put away and the boat given back first.
 if(mode.active)exit();
 const st=game.state,world=worldFor(game.env(),st);
 // The map of what stands about her is filled first, so she is not put down in a pump or a shed.
 const scene=mode.scene||global.SAILING_GAME?.scene;
 if(scene&&global.TackCameraClear){try{mode.clear??=shared(scene);mode.clear.learn(scene,st.x,-st.y,0,true);for(let i=0;i<600&&mode.clear.queue.length;i++)mode.clear.learn(scene,st.x,-st.y,0);}catch{}}
 // Where she starts was found ahead if the boat has not moved since.
 const known=starts[id],at=where?{...where}:known&&known.scene===scene&&Math.hypot(known.bx-st.x,known.by-st.y)<3?known.at:startFor(craft,world,st);
 const s=craft.physics.create(world,{...at});s.time=st.time||0;
 const saved={};for(const k of ['x','y','theta','vx','vy','omega','heave','airborne'])saved[k]=st[k];
 Object.assign(mode,{active:true,id,s,prev:null,camera:0,world,game,saved,camPos:null});
 document.body.classList.add('air-on');
 hud(true);
 message(craft.physics.CARD.name+': '+(craft.help||'I starter motoren.')+(airDifficulty()==='hard'?' Svær er uden hjælp, som i virkeligheden. L skifter til Let.':' Let. L skifter til Svær.'));
 return true;
}
function exit(){
 if(!mode.active)return;
 global.TackRotorWash?.clear(mode.id);
 mode.active=false;document.body.classList.remove('air-on');
 const st=mode.game?.state;if(st&&mode.saved){Object.assign(st,mode.saved);if(mode.saved.airborne===undefined)delete st.airborne;}
 if(mode.scene){mode.scene.boatRoot.visible=true;if(mode.bounds)mode.scene.waterUniforms?.hullBounds?.value.copy(mode.bounds);}
 mode.bounds=null;
 if(mode.model){mode.model.group.parent?.remove(mode.model.group);mode.model=null;}
 mode.audio?.stop?.();mode.audio=null;hud(false);
 // The flown model may be bent or broken: a fresh one is made ready for next time.
 later(3000);
}

// Flying keys: caught only while a craft is chosen.
const KEYS={KeyL:1,KeyW:1,KeyS:1,KeyA:1,KeyD:1,ArrowUp:1,ArrowDown:1,ArrowLeft:1,ArrowRight:1,KeyI:1,KeyC:1,KeyF:1,KeyG:1,KeyR:1,KeyQ:1,KeyE:1,KeyH:1,KeyP:1};
addEventListener('keydown',e=>{
 if(!mode.active||!KEYS[e.code]||e.target?.closest?.('input,textarea,select'))return;
 e.stopImmediatePropagation();e.preventDefault();
 if(!e.repeat)tap(e.code);mode.keys.add(e.code);
},true);
addEventListener('keyup',e=>{if(!mode.active||!KEYS[e.code])return;e.stopImmediatePropagation();mode.keys.delete(e.code);},true);
addEventListener('blur',()=>mode.keys.clear());
function tap(code){
 const s=mode.s,craft=CRAFT[mode.id];
 if(code==='KeyL'){setDifficulty(airDifficulty()==='hard'?'easy':'hard');return;}
 if(code==='KeyI'){mode.pending={engine:s.engineOn?'stop':'start'};message(s.engineOn?'Motoren stopper.':'Motoren starter.');}
 if(code==='KeyC'){mode.camera=(mode.camera+1)%CAMERAS.length;message('Kamera: '+CAMERAS[mode.camera].name);}
 if(code==='KeyR'&&s.crashed){restart();}
 if(code==='KeyH')mode.help=!mode.help;
 if(code==='KeyP')hidePanel(!mode.panelHidden);
 craft.tap?.(code,s,mode);
}
// The mouse: drag on the picture is the stick (up is forward), the wheel moves
// the lever on Hard and climbs or sinks a little on Easy. Caught before the
// boats' camera drag, and only while a craft flies.
const onSea=e=>e.target?.id==='sea'||e.target?.id==='lensDrops';
addEventListener('pointerdown',e=>{
 if(!mode.active||e.button!==0||!onSea(e))return;
 e.stopImmediatePropagation();mode.stick={x:e.clientX,y:e.clientY,pitch:0,roll:0,id:e.pointerId};
},true);
addEventListener('pointermove',e=>{const k=mode.stick;if(!mode.active||!k||e.pointerId!==k.id)return;e.stopImmediatePropagation();
 const span=Math.min(innerWidth,innerHeight)*.18;k.pitch=Math.max(-1,Math.min(1,(k.y-e.clientY)/span));k.roll=Math.max(-1,Math.min(1,(e.clientX-k.x)/span));},true);
addEventListener('pointerup',e=>{if(mode.stick&&e.pointerId===mode.stick.id){if(mode.active)e.stopImmediatePropagation();mode.stick=null;}},true);
addEventListener('wheel',e=>{
 if(!mode.active||!onSea(e))return;e.stopImmediatePropagation();e.preventDefault();
 const step=-Math.sign(e.deltaY);mode.wheel=(mode.wheel||0)+step;
},{capture:true,passive:false});
function restart(){const id=mode.id,game=mode.game;exit();enter(id,game);}
// A crashed craft made whole near where she lies ("Reparér båd?").
function repair(){
 if(!mode.active||!mode.s.crashed)return false;
 const id=mode.id,game=mode.game,s=mode.s,world=mode.world,at=repairSpot(CRAFT[id].physics.CARD,world,s,global.TackDamage?.refloat);
 exit();return enter(id,game,at);
}
// A float plane goes to the nearest water. A helicopter stands up on the nearest
// level, clear ground; with none near she is started as anywhere else.
function repairSpot(card,world,s,refloat){
 const theta=A.angles(s.q).theta,time=s.time||0;
 const ground=(x,y)=>{const g=world.ground(x,y);return g!=null&&g>=world.water(x,y,time)-.05?g:null;};
 if(card.type!=='helicopter')return refloat?.({length:card.length||9,beam:card.span||11,draft:.6},{x:s.x,y:s.y,theta},{depth:(x,y)=>{const g=world.ground(x,y);return g==null?60:world.water(x,y,time)-g;},free:(x,y)=>!world.solid?.(x,y,world.water(x,y,time)+1)})||null;
 const reach=card.rotor?.radius||4;
 const level=(x,y)=>{const h=ground(x,y);if(h==null)return false;for(let j=0;j<8;j++){const u=x+reach*Math.cos(j*Math.PI/4),v=y+reach*Math.sin(j*Math.PI/4),g=ground(u,v);if(g==null||Math.abs(g-h)>.5||world.solid?.(u,v,h+1.5))return false;}return !world.solid?.(x,y,h+1.5);};
 for(let r=0;r<=200;r+=4)for(let j=0,n=Math.max(1,Math.round(r));j<n;j++){const x=s.x+r*Math.cos(2*Math.PI*j/n),y=s.y+r*Math.sin(2*Math.PI*j/n);if(level(x,y))return {x,y,theta};}
 return null;
}

// The sticks from the keys. Up arrow is the stick forward: nose down.
function inputFrom(keys,stick=null){
 const k=c=>keys.has(c)?1:0,pitch=k('ArrowUp')-k('ArrowDown'),roll=k('ArrowRight')-k('ArrowLeft');
 return {pitch:pitch||stick?.pitch||0,roll:roll||stick?.roll||0,yaw:k('KeyD')-k('KeyA'),
  climb:k('KeyW')-k('KeyS'),collectiveUp:k('KeyW')-k('KeyS'),throttleUp:k('KeyW')-k('KeyS')};
}
// A wheel notch: on Hard the lever moves 3 %, on Easy she climbs or sinks for a moment.
function wheelInput(input,s,dt,hard){
 const n=mode.wheel||0;
 if(hard){if(n){input.collective=Math.max(0,Math.min(1,(s.collective??0)+n*.03));if(s.throttle!=null)input.throttle=Math.max(0,Math.min(1,s.throttle+n*.05));}mode.wheel=0;return;}
 if(n){mode.wheelClimb=Math.max(-1,Math.min(1,(mode.wheelClimb||0)+n*.5));mode.wheel=0;}
 if(mode.wheelClimb){if(!input.climb)input.climb=mode.wheelClimb;mode.wheelClimb*=Math.exp(-dt*1.5);if(Math.abs(mode.wheelClimb)<.05)mode.wheelClimb=0;}
}

// One fixed step of the physics. The boat's state carries where the craft is,
// so that the sea, the sky and the shadows are drawn around her.
function fixed(state,env,dt,game){
 mode.game=game;mode.hard=airDifficulty()==='hard';
 const craft=CRAFT[mode.id],s=mode.s,world=mode.world;world.now.env=env;world.now.boat=state;
 const input={...inputFrom(mode.keys,mode.stick),...(mode.pending||{})};mode.pending=null;wheelInput(input,s,dt,mode.hard);
 mode.prev=poseOf(s);
 craft.physics.step(s,input,world,dt,{difficulty:airDifficulty(),waveHeight:env.waveHeight,wind:env.speed});
 const ang=A.angles(s.q);
 state.time=(state.time||0)+dt;s.time=state.time;
 wash(craft,s,world,ang);
 state.x=s.x;state.y=s.y;state.theta=ang.theta;state.vx=0;state.vy=0;state.omega=0;state.airborne=true;
 for(const e of new Set(s.events.splice(0))){const now=performance.now();if(mode.said?.[e]>now-4000)continue;(mode.said??={})[e]=now;
  if(e==='havari')message('Havari: '+s.crashed+'. Tryk R for at starte igen.');if(e==='loft')message('Højdegrænse: 1.200 m.');if(e==='kant')message('Kortets kant.');if(e==='vandvarsel')message('Vand under dig: Libel kan ikke lande på vandet. Hold S for at sætte mederne i alligevel.');}
}

// The pictures come at the screen's own pace, the physics sixty times a second.
// She is drawn between her last two steps, as the boats are (interpolate in
// index.html); drawn at the latest step she stood still in some pictures and
// jumped in others.
function poseOf(s){return {x:s.x,y:s.y,z:s.z,q:[...s.q],time:s.time,rotorAngle:s.rotorAngle,tailAngle:s.tailAngle,propAngle:s.propAngle,tilt:s.tilt&&[...s.tilt]};}
function between(s,was,time){
 if(!was||!Number.isFinite(time)||!(s.time>was.time)||Math.hypot(s.x-was.x,s.y-was.y,s.z-was.z)>20)return s;
 const a=Math.max(0,Math.min(1,1-(s.time-time)/(s.time-was.time)));if(a===1)return s;
 const mix=(p,n)=>p+(n-p)*a,turned=(p,n)=>p+Math.atan2(Math.sin(n-p),Math.cos(n-p))*a,v={...s,x:mix(was.x,s.x),y:mix(was.y,s.y),z:mix(was.z,s.z),time:mix(was.time,s.time)};
 const sign=was.q.reduce((sum,q,i)=>sum+q*s.q[i],0)<0?-1:1,q=s.q.map((n,i)=>mix(was.q[i]*sign,n)),len=Math.hypot(...q)||1;v.q=q.map(n=>n/len);
 for(const k of ['rotorAngle','tailAngle','propAngle'])if(s[k]!=null&&was[k]!=null)v[k]=turned(was[k],s[k]);
 if(s.tilt&&was.tilt)v.tilt=s.tilt.map((n,i)=>mix(was.tilt[i],n));
 return v;
}

// A rotor tells the shared water and wind where it blows (rotor-wash.js), so
// boats rock, sails and flags feel it and the water shows it.
function wash(craft,s,world,ang){
 const R=global.TackRotorWash,c=craft.physics.CARD;if(!R||!c.rotor)return;
 if(s.crashed||!s.engineOn||!(s.rotorSpeed>0)){R.clear(mode.id);return;}
 const hub=A.pointWorld(s,c.rotor.hub),g=world.ground?.(hub[0],hub[1]),w=world.water(hub[0],hub[1],s.time),water=g==null||g<w;
 R.set(mode.id,{x:hub[0],y:hub[1],agl:hub[2]-(water?w:g),thrust:s.thrust||0,collective:s.collective||0,mass:c.mass,speed:Math.hypot(s.vx,s.vy),
  heading:Math.atan2(s.vy,s.vx),radius:c.rotor.radius,time:s.time,water});
}

// Cameras: behind and above, from the cockpit, and from the side.
const CAMERAS=[{name:'Bagfra',back:14,up:4.5},{name:'Cockpit',cockpit:true},{name:'Fra siden',side:16,up:2},{name:'Langt bagfra',back:40,up:12}];
function draw(scene,env,dt,time){
 const s=mode.s,craft=CRAFT[mode.id],T=scene.T;mode.scene=scene;
 const v=between(s,mode.prev,time);
 if(!mode.model){mode.model=take(mode.id,scene)||craft.build(scene);scene.scene.add(mode.model.group);}
 scene.boatRoot.visible=false;
 // The hidden boat must not cut her hull's shape out of the water under the craft.
 const bounds=scene.waterUniforms?.hullBounds?.value;if(bounds){if(!mode.bounds)mode.bounds=bounds.clone();bounds.set(1e6,-1e6,0,-1e6);}
 const ang=A.angles(v.q),g=mode.model.group;
 // The map of what stands about her, for the blades (solid above).
 if(global.TackCameraClear&&mode.id==='libel'){mode.clear??=shared(scene);mode.clear.learn(scene,g.position.x,g.position.z,dt);}
 // World x east, y north, z up; three.js has y up and z south.
 g.position.set(v.x,v.z,-v.y);
 g.quaternion.set(v.q[1],v.q[3],-v.q[2],v.q[0]);
 craft.update(mode.model,v,dt,mode);
 // The camera.
 const cam=CAMERAS[mode.camera];mode.cockpit=!!cam.cockpit;const pos=g.position,f=new T.Vector3(Math.cos(ang.theta),0,-Math.sin(ang.theta)),c=scene.camera;
 if(cam.cockpit){const eye=craft.eye||[.6,0,.45],p=A.pointWorld(v,eye),ahead=A.pointWorld(v,[eye[0]+10,eye[1],eye[2]-(craft.look??.4)]);
  c.position.set(p[0],p[2],-p[1]);c.up.set(...(()=>{const u=ang.up;return [u[0],u[2],-u[1]];})());c.lookAt(ahead[0],ahead[2],-ahead[1]);c.fov=70;}
 else{
  let want;if(cam.side){const l=new T.Vector3(-f.z,0,f.x);want=pos.clone().addScaledVector(l,-cam.side).add(new T.Vector3(0,cam.up,0));}
  else want=pos.clone().addScaledVector(f,-cam.back).add(new T.Vector3(0,cam.up,0));
  // Never under the water or the land.
  const floor=Math.max(mode.world.water(want.x,-want.z,s.time),mode.world.ground(want.x,-want.z)??-99)+1.2;want.y=Math.max(want.y,floor);
  // Low over the water the camera rises and looks down a little, so the ring
  // the rotor or the propeller blows on the water is in sight (Primær's idea).
  const low=cam.cockpit?0:Math.min(1,Math.max(0,1-(pos.y-Math.max(mode.world.water(pos.x,-pos.z,s.time),mode.world.ground(pos.x,-pos.z)??-99))/14));
  want.y+=low*(cam.side?2:3.5);
  mode.camPos=mode.camPos?mode.camPos.lerp(want,1-Math.exp(-dt*4)):want.clone();
  // When the heading swings round, in a spin or a tumble, the camera goes round
  // her rather than through her.
  const d=new T.Vector3().subVectors(mode.camPos,pos).setY(0),least=.6*(cam.side||cam.back);
  if(d.length()<least){if(d.lengthSq()<1e-6)d.subVectors(want,pos).setY(0);d.setLength(least);mode.camPos.set(pos.x+d.x,mode.camPos.y,pos.z+d.z);}
  c.position.copy(mode.camPos);c.up.set(0,1,0);c.lookAt(pos.x,pos.y+1-2.2*low,pos.z);c.fov=55;
 }
 c.far=Math.max(c.far,8000);c.updateProjectionMatrix();c.updateMatrixWorld(true);
 effects(scene,s,env,dt);
 gauges(dt);
 if(performance.now()-mode.lastHud>90){mode.lastHud=performance.now();hud(true);}
 mode.audio=craft.sound?.(mode.audio,s,scene,mode)||mode.audio;
}

// Rotor downwash and floats throw spray on the water.
function effects(scene,s,env,dt){
 const craft=CRAFT[mode.id];if(scene.shedDrops&&mode.game?.state)craft.spray?.(scene,s,mode.world,env,dt,mode.game.state);
}

// The instruments: a panel of round gauges for the craft, warning lamps under
// it, and a line with the warnings in words and the keys. P hides the gauges
// and leaves the line, with speed, height and climb in figures.
let lastSeen=null;
function extras(h,s,dt){
 // Rate of turn and slip for the turn coordinator, from the heading's change
 // and how the air meets her from the side.
 const ang=A.angles(s.q),prev=lastSeen?.theta??ang.theta,d=Math.atan2(Math.sin(ang.theta-prev),Math.cos(ang.theta-prev));
 // Right is positive: her heading angle grows to the left.
 const rate=dt>0?-d/dt:0,was=lastSeen?.rate??0;h.turnRate=was+(rate-was)*.2;
 const l=ang.left,v=Math.max(3,Math.hypot(s.vx,s.vy,s.vz)),side=(s.vx*l[0]+s.vy*l[1]+s.vz*l[2])/v;
 // At a standstill on the water there is no slip to show.
 const moving=Math.min(1,Math.max(0,(v-4)/10));h.slip=Math.max(-1,Math.min(1,-side*3*moving));lastSeen={theta:ang.theta,rate:h.turnRate};
 return h;
}
function panelSpec(craft){
 if(craft.panel)return craft.panel;
 // A light aircraft's six: speed, horizon, height; turn, heading, climb; and the revolutions.
 return {size:76,gauges:[{kind:'asi',max:160,step:20},{kind:'attitude'},{kind:'altimeter'},{kind:'tach',row:1,max:35,arcs:[[21,27,'green']],red:27},{kind:'turn',row:1},{kind:'heading',row:1},{kind:'vsi',row:1,max:2}],covers:['Lufthast.','Omdr.']};
}
function hidePanel(hidden){
 mode.panelHidden=hidden;try{localStorage.setItem('tack.airPanel',hidden?'skjult':'vist');}catch{}
 const el=document.getElementById('airHud');if(el)el.classList.toggle('gauges-hidden',hidden);
 mode.lastHud=0;
}
function gauges(dt){
 const P=global.TackAirPanel,craft=CRAFT[mode.id];if(!P||!mode.panel||mode.panelHidden)return;
 mode.panel.draw(extras(craft.physics.hud(mode.s,mode.world),mode.s,dt),dt,performance.now());
}
const FIGURES={};
function hud(show){
 let el=document.getElementById('airHud');
 if(!show){global.TackAirDock?.hide();if(el)el.hidden=true;mode.panel=null;mode.panelFor=null;return;}
 if(!el){el=document.createElement('div');el.id='airHud';el.className='air-hud';document.body.appendChild(el);
  const css=document.createElement('style');css.textContent=`.air-hud{position:fixed;left:0;right:0;margin:0 auto;width:fit-content;bottom:10px;z-index:3;font:13px/1.35 -apple-system,system-ui,sans-serif;color:#fff;max-width:min(600px,calc(100vw - 16px));pointer-events:none}
.air-hud .line{display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;justify-content:center;background:rgba(10,14,16,.78);border-radius:0 0 14px 14px;padding:6px 12px 8px}
.air-hud.gauges-hidden .line{border-radius:14px}
/* In the cockpit the gauges move up into the corner, small, so the yoke and the view stay free (owner, 31 Dec). */
.air-hud.in-cockpit{left:8px;right:auto;top:64px;bottom:auto;margin:0;zoom:.62;opacity:.94}.air-hud.in-cockpit .keys{display:none}.air-hud.in-cockpit .line{font-size:17px}.air-hud.gauges-hidden .air-gauges,.air-hud.gauges-hidden .air-lamps{display:none}
.air-hud .fig{display:none}.air-hud.gauges-hidden .fig{display:inline}.air-hud .fig b{font-size:18px;font-weight:600}
.air-hud .warn{color:#ffcf6b}.air-hud .bad{color:#ff7a6b}.air-hud .say small{opacity:.75}.air-hud .keys{opacity:.8;font-size:12px}
.air-hud .hide{pointer-events:auto;cursor:pointer;border:0;border-radius:8px;background:rgba(255,255,255,.12);color:#fff;font:12px -apple-system,system-ui,sans-serif;padding:3px 8px}
${global.TackAirPanel?.CSS||''}
body.air-on #sailingDock,body.air-on #coach,body.air-on #recoverPanel,body.air-on .touch-controls{display:none!important}.air-group{grid-column:1/-1}`;document.head.appendChild(css);
  // The game lifts its messages above whatever stands at the bottom; the panel is one of them.
  mode.game?.bottom?.(el);}
 el.hidden=false;const craft=CRAFT[mode.id],h=craft.physics.hud(mode.s,mode.world);
 if(mode.panelHidden==null){try{mode.panelHidden=localStorage.getItem('tack.airPanel')==='skjult';}catch{mode.panelHidden=false;}}
 el.classList.toggle('gauges-hidden',!!mode.panelHidden||!global.TackAirPanel);el.classList.toggle('in-cockpit',!!mode.cockpit);
 // A new craft gets its own panel.
 if(mode.panelFor!==mode.id&&global.TackAirPanel){el.textContent='';const ready=panels[mode.id];
  if(ready){el.append(...ready.nodes);mode.panel=ready.panel;}else mode.panel=global.TackAirPanel.create(el,panelSpec(craft));mode.panelFor=mode.id;lastSeen=null;
  const line=document.createElement('div');line.className='line';el.appendChild(line);}
 if(!el.querySelector('.line')){const line=document.createElement('div');line.className='line';el.appendChild(line);}
 // One Danish number format for each count of decimals, made once: making it anew for each figure cost more than the rest of the panel.
 const n=(v,d=0)=>(FIGURES[d]??=new Intl.NumberFormat('da-DK',{minimumFractionDigits:d,maximumFractionDigits:d})).format(Math.round(v*10**d)/10**d);
 // In words only what the gauges do not show, and every warning.
 const covers=mode.panel&&!mode.panelHidden?panelSpec(craft).covers||[]:[];
 const said=(craft.readings?.(h,{hard:mode.hard})||[]).filter(([k,,cls])=>cls||!covers.includes(k));
 el.querySelector('.line').innerHTML=`<span class="fig"><small>Fart</small> <b>${n(h.speed*KNOT)}</b> kn</span><span class="fig"><small>Højde</small> <b>${n(Math.max(0,h.height))}</b> m</span><span class="fig"><small>Stig</small> <b>${n(h.climb,1)}</b> m/s</span>`
  +said.map(([k,v,cls])=>`<span class="say ${cls||''}"><small>${k}</small> ${v}</span>`).join('')
  +(h.crashed?`<span class="bad">Havari: ${h.crashed}. R starter igen.</span>`:'')
  +`<span class="keys">${mode.help!==false?(craft.keys||''):''} · C kamera · L ${airDifficulty()==='hard'?'Svær':'Let'} · H hjælp · P panel · B bådvalg</span>`
  +`<button class="hide" type="button">${mode.panelHidden?'Vis panel':'Skjul panel'}</button>`;
 el.querySelector('.line .hide').onclick=()=>hidePanel(!mode.panelHidden);
 global.TackAirDock?.update(mode,CRAFT[mode.id],h);
}

function message(text){const t=document.getElementById('toast');if(t){t.textContent=text;t.hidden=false;clearTimeout(mode.toast);mode.toast=setTimeout(()=>t.hidden=true,Math.max(3500,text.length*55));}}

// The "Luft" group in the boat picker, after the boats.
function picker(choose){
 const list=document.getElementById('boatPicker');if(!list||document.getElementById('airGroup'))return;
 const box=list.querySelector('.boat-list,.boat-options')||list.querySelector('.boat-option')?.parentElement||list;
 const head=document.createElement('div');head.id='airGroup';head.className='air-group';head.style.gridColumn='1/-1';head.innerHTML='<h3 style="margin:14px 0 6px;font-size:14px;letter-spacing:.04em;opacity:.8">LUFT</h3>';
 box.appendChild(head);
 for(const [id,craft] of Object.entries(CRAFT)){
  const b=document.createElement('button');b.className='boat-option air-option';b.dataset.air=id;b.type='button';
  b.innerHTML=`<img fetchpriority="low" src="assets/model-${id}.webp" alt=""><strong>${craft.physics.CARD.name}</strong><span>${craft.about||''}</span>`;
  b.onclick=()=>choose(id);b.onpointerenter=()=>{try{findStart(id,global.SAILING_GAME?.scene);}catch{}};box.appendChild(b);
 }
}

// ---- With other players ------------------------------------------------------
// The one who flies tells the others where: the craft, its place, the way it
// lies (a quaternion, w first) and how fast its engine or rotor turns. The host
// keeps the boat where she was left and passes this on (live-room.js); the
// others hide the boat and draw the craft there (fleet.js). Every craft in
// TackAirCraft goes the same way, the helicopter as the seaplane.
const r2=v=>Math.round(v*100)/100,r4=v=>Math.round(v*1e4)/1e4;
function pose(){
 if(!mode.active||!mode.s)return null;
 const s=mode.s,c=CRAFT[mode.id]?.physics?.CARD,spin=c?.rotor?s.rotorSpeed:s.rpm,p=[s.x,s.y,s.z,...(s.q||[]),spin||0];
 if(p.length!==8||!p.every(Number.isFinite))return null;
 return {id:mode.id,p:p.map((v,i)=>i>=3&&i<7?r4(v):r2(v))};
}
// What can be drawn: a craft by its name, eight finite numbers and a turn near unit length.
function readable(a){
 if(!a||typeof a!=='object'||typeof a.id!=='string'||!Array.isArray(a.p)||a.p.length!==8||!a.p.every(Number.isFinite))return false;
 const n=Math.hypot(a.p[3],a.p[4],a.p[5],a.p[6]);return n>.5&&n<1.5;
}
const flown=new Map();
// Another's rotor blows on the water and the boats as one's own does (rotor-wash.js).
function blow(key,c,s,speed){
 const R=global.TackRotorWash,time=global.SAILING_GAME?.state?.time;if(!R||!Number.isFinite(time))return;
 if(!(s.thrust>0)){R.clear(key);return;}
 const hub=A.pointWorld(s,c.rotor.hub),g=global.SailingWorld?.heightAt?.(hub[0],hub[1]),water=g==null||g<0;
 R.set(key,{x:hub[0],y:hub[1],agl:hub[2]-(water?0:g),thrust:s.thrust,collective:.5,mass:c.mass,speed,heading:A.angles(s.q).theta,radius:c.rotor.radius,time,water});
}
function forget(f){quiet(f);f.model.group.removeFromParent();if(f.plate){f.plate.removeFromParent();f.plate.material.map?.dispose();f.plate.material.dispose();}}
// A craft seen from outside, from no more than its place and its engine: the
// surfaces stand still and the blades turn at the speed told.
function seen(at){
 const s={x:at[0],y:at[1],z:at[2],q:at.slice(3,7),vx:0,vy:0,time:0,surfaces:{aileron:0,elevator:0,rudder:0},flaps:0,waterRudder:false,throttle:.6,
  rpm:0,propAngle:0,rotorSpeed:0,rotorAngle:0,tailAngle:0,tilt:[0,0],thrust:0,engineOn:false,broken:false,etl:0,vrs:0};
 return s;
}
// Another's craft is heard where it is, as another's boat is (others-audio.js):
// the craft's own voice from its own card, through a way of its own that is
// fainter and duller with the distance to the camera and turned to the side it
// lies on, a little higher coming and lower going. Only the nearest two. An
// engine and blades in the air are much louder than a boat's outboard (some 90
// against 75 dB close by), so they are heard in full within 50 m, not 14, and
// still from 600 m.
const HEARD=2,REACH=600,CLOSE=50;
const clamp01=x=>Math.max(0,Math.min(1,x)),ease=(a,b,x)=>{x=clamp01((x-a)/(b-a));return x*x*(3-2*x);};
function ear(c){
 const audio=global.SAILING_GAME?.audio,ctx=audio?.ctx,to=audio?.group?.motor||audio?.master;if(!ctx||!to)return null;
 const gain=ctx.createGain(),tone=ctx.createBiquadFilter(),pan=ctx.createStereoPanner?.();gain.gain.value=0;tone.type='lowpass';tone.frequency.value=8000;
 gain.connect(tone);if(pan){tone.connect(pan);pan.connect(to);}else tone.connect(to);
 const e=c.engine||{},voice=c.rotor?global.TackRotorVoice?.create({ctx,group:{motor:gain}},{blades:c.rotor.blades,rpm:c.rotor.rpm,tailBlades:2,tailRpm:c.tail?.rpm||c.rotor.rpm*6,engineRpm:e.rpm||2652,cylinders:e.cylinders||4})
  :global.TackPropVoice?.create(ctx,gain,{cylinders:e.cylinders||4,blades:e.prop?.blades||2,level:.9});
 if(!voice){gain.disconnect();return null;}
 return {ctx,gain,tone,pan,voice,level:0,side:0,closing:0};
}
function quiet(f){
 const e=f.ear;if(!e)return;f.ear=null;e.voice.stop?.();e.gain.gain.setTargetAtTime(0,e.ctx.currentTime,.05);
 setTimeout(()=>{try{e.gain.disconnect();e.tone.disconnect();e.pan?.disconnect();}catch{}},500);
}
function hear(scene,dt){
 const cam=scene?.camera,m=cam?.matrixWorld?.elements,eye=cam?.position;if(!m||!eye)return;
 const by=[...flown.values()].map(f=>({f,far:Math.max(1,Math.hypot(f.s.x-eye.x,f.s.z-eye.y,-f.s.y-eye.z))})).sort((a,b)=>a.far-b.far);
 by.forEach(({f,far},i)=>{
  if(i>=HEARD||far>REACH){quiet(f);return;}
  const c=CRAFT[f.craft]?.physics?.CARD||{};f.ear??=ear(c);const e=f.ear;if(!e)return;
  const t=e.ctx.currentTime,x=f.s.x-eye.x,z=-f.s.y-eye.z;
  e.level=clamp01((CLOSE/far)**.9)*ease(REACH,REACH*.7,far);e.side=.7*Math.max(-1,Math.min(1,(m[0]*x+m[2]*z)/far))*ease(2,10,far);
  e.gain.gain.setTargetAtTime(e.level,t,.12);e.tone.frequency.setTargetAtTime(Math.max(500,Math.min(e.ctx.sampleRate/2,20000*(24/far)**1.35)),t,.15);e.pan?.pan.setTargetAtTime(e.side,t,.12);
  const run=e.far!=null&&dt>0?(far-e.far)/dt:0;e.far=far;e.closing+=(Math.max(-60,Math.min(60,run))-e.closing)*.15;const shift=343/(343+e.closing);
  const s=f.s,on=!!s.engineOn,load=on?.6:0;
  if(c.rotor)e.voice.update({...s,rotorSpeed:s.rotorSpeed*shift,load,engineStart:on?1:0,collective:0,vz:0,vrs:0},1);
  else e.voice.set({rpm:s.rpm*shift,load,airspeed:f.speed||0,near:1,inside:false});
 });
}
function others(scene,fleet,dt){
 const near=new Set();
 for(const [id,b] of fleet?.inWorld?fleet.boats:[]){
  if(id===fleet.id||!readable(b.air)||!CRAFT[b.air.id])continue;
  const craft=CRAFT[b.air.id],c=craft.physics?.CARD||{},at=b.air.p;
  let f=flown.get(id);
  if(f&&(f.scene!==scene||f.craft!==b.air.id)){forget(f);flown.delete(id);f=null;}
  if(!f){const model=craft.build(scene);if(model.pit)model.pit.visible=false;scene.scene.add(model.group);f={scene,craft:b.air.id,model,s:seen(at)};flown.set(id,f);
   // The name above her, as above the boats, kept upright whichever way she lies.
   if(fleet.makeNameplate){try{f.plate=fleet.makeNameplate(scene,id,b.boatId);scene.scene.add(f.plate);}catch{f.plate=null;}}}
  // Twenty words a second arrive: the craft is let glide between them.
  const s=f.s,k=1-Math.exp(-dt*12),far=Math.hypot(at[0]-s.x,at[1]-s.y,at[2]-s.z)>60;
  for(const [i,key] of ['x','y','z'].entries())s[key]=far?at[i]:s[key]+(at[i]-s[key])*k;
  const sign=s.q[0]*at[3]+s.q[1]*at[4]+s.q[2]*at[5]+s.q[3]*at[6]<0?-1:1;
  for(let i=0;i<4;i++)s.q[i]=far?at[3+i]:s.q[i]+(sign*at[3+i]-s.q[i])*k;
  const n=Math.hypot(...s.q)||1;for(let i=0;i<4;i++)s.q[i]/=n;
  const spin=Math.max(0,at[7]);s.time+=dt;s.engineOn=spin>0;
  if(c.rotor){s.rotorSpeed=spin;s.rotorAngle=(s.rotorAngle+spin*dt)%(2*Math.PI);s.tailAngle=(s.tailAngle+spin*5.6*dt)%(2*Math.PI);
   const omega0=c.rotor.rpm*2*Math.PI/60;s.thrust=spin>.8*omega0?c.mass*9.81:0;}
  else{s.rpm=spin;s.propAngle=(s.propAngle+spin/60*2*Math.PI*dt)%(2*Math.PI);}
  const moved=Math.hypot(s.x-(f.was?.[0]??s.x),s.y-(f.was?.[1]??s.y));f.was=[s.x,s.y];f.speed=(f.speed||0)+(Math.min(90,moved/Math.max(dt,1e-3))-(f.speed||0))*Math.min(1,dt*4);if(far)f.speed=0;
  if(c.rotor)blow('mp:'+id,c,s,f.speed);
  const g=f.model.group;g.position.set(s.x,s.z,-s.y);g.quaternion.set(s.q[1],s.q[3],-s.q[2],s.q[0]);
  if(f.plate){f.plate.position.set(s.x,s.z+4,-s.y);const eye=scene.camera.position;fleet.updateNameplate?.(f.plate,Math.hypot(s.x-eye.x,s.y+eye.z));}
  try{craft.update(f.model,s,dt,{cockpit:false,camera:0});}catch(e){if(!f.failed){f.failed=true;global.TackCrashLog?.record('contained',e,{part:'luft, andres fly'});}}
  near.add(id);
 }
 for(const [id,f] of flown)if(!near.has(id)){forget(f);global.TackRotorWash?.clear('mp:'+id);flown.delete(id);}
 hear(scene,dt);
}
global.TackAirMode={get active(){return mode.active;},get id(){return mode.id;},get state(){return mode.s;},enter,exit,repair,repairSpot,fixed,draw,picker,worldFor,padNear,inputFrom,mode,pose,readable,others,
 // Whether every craft is made ready ahead, for tests and for looking into.
 get prepared(){return Object.keys(CRAFT).filter(airborne).every(id=>kept[id]?.step===3)&&!!kept.seas&&kept.seas.done>=(global.SAILING_GAME?.scene?.seas||[]).filter((sea,i)=>i>=2&&sea).length;},
 // Who of the others is heard now, for tests and for looking into.
 get heard(){return [...flown].filter(([,f])=>f.ear).map(([id,f])=>({id,craft:f.craft,level:f.ear.level,side:f.ear.side,distance:f.ear.far}));}};
})(globalThis);
