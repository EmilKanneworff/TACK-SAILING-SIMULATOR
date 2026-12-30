/* Client-side input prediction and rendering of the live server’s fleet. */
(() => {
'use strict';
const Sim=globalThis.TackSimulation,P=Sim.physics,Cloth=Sim.cloth;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
// The name over another sailor, in one place. width and height are today's
// plate in metres. Within `full` metres the plate shrinks on the screen, evenly
// with the distance, to nearShare of its size there at `near`.
const NAMEPLATE={width:5,height:2.2,full:60,near:8,nearShare:.45};
function blendFields(from,to,fraction,keys){
 if(!to)return to;
 const result={...to};
 for(const key of keys)if(Number.isFinite(from?.[key])&&Number.isFinite(to[key]))result[key]=from[key]+(key==='heel'||key==='pitch'?P.wrap(to[key]-from[key]):to[key]-from[key])*fraction;
 return result;
}
function visualPose(view,now){
 const {from,to,at,duration}=view,t=clamp((now-at)/duration,0,1);
 if(from===to||t===1)return to;
 const draw=blendFields(from,to,t,[
  'x','y','vx','vy','omega','heave','heaveVelocity','heel','heelRate','pitch','pitchRate',
  'rudder','boom','boomRate','crewPoseBlend','crewSideBlend','crewPoseVelocity','crewSideVelocity','crewForeAft','crewDuck','crewSwim','crewRight','crewFloat'
 ]);
 if(Number.isFinite(from.theta)&&Number.isFinite(to.theta))draw.theta=from.theta+P.wrap(to.theta-from.theta)*t;
 draw.rig=blendFields(from.rig,to.rig,t,['sideBlend','camber','mainDraft','headDraft','jibDraft','twist','headEase','fill','reef','flutter','jibFlutter','jibFill','flutterPhase','gybeImpact']);
 draw.cruiserRig=blendFields(from.cruiserRig,to.cruiserRig,t,['reef','headsail','jibSheet','extraSheet']);
 if(to.gear){
  draw.gear=blendFields(from.gear,to.gear,t,['board','rudderDown','vang','traveller','furl','fenders']);
  draw.gear.anchor=blendFields(from.gear?.anchor,to.gear.anchor,t,['x','y','bed','fall','rode']);
 }
 if(to.motor?.rig)draw.motor=globalThis.SailingBoard.between(from.motor,to.motor,t);
 draw.wing=blendFields(from.wing,to.wing,t,['angle','flap','twist','jibAngle','load']);
 draw.spinnaker=from.spinnaker?.type===to.spinnaker?.type
  ?blendFields(from.spinnaker,to.spinnaker,t,['hoist','fill','luff','sideBlend','flutter','swing','sheet','curl','snatch']):to.spinnaker;
 if(to.foils)draw.foils=Object.fromEntries(Object.entries(to.foils).map(([key,foil])=>[key,
  blendFields(from.foils?.[key],foil,t,['arm','armRate','flap','flapInner','flapOuter','deployment'])]));
 if(to.sail){
  draw.sail=blendFields(from.sail,to.sail,t,['load','luff','stall','twist','camber','fill']);
  for(const key of ['main','jib']){
   const part=to.sail[key],old=from.sail?.[key];
   if(!part)continue;
   draw.sail[key]=blendFields(old,part,t,['area','luffScale','chordScale','angle','alpha','load','luff','stall','twist','camber','fill']);
   if(old?.sections&&part.sections)draw.sail[key].sections=part.sections.map((section,i)=>
    blendFields(old.sections[i],section,t,['alpha','luff','stall','airForward','airRight','localAirSpeed']));
  }
 }
 draw.crewJoints=undefined;
 return draw;
}
// The parts of a boat a sailor would see or feel if the prediction was wrong.
const poseOf=s=>({time:s.time,x:s.x,y:s.y,theta:s.theta,vx:s.vx,vy:s.vy,omega:s.omega,heel:s.heel,pitch:s.pitch||0,
 heave:s.heave||0,rudder:s.rudder,sheet:s.sheet,boom:s.boom,
 flags:[s.boatId,!!s.capsized,!!s.recovering,!!s.ground?.contact,s.spinnaker?.type,!!s.spinnaker?.requested,s.lastRecovery?.id].join()});
const turn=a=>Math.abs(Math.atan2(Math.sin(a),Math.cos(a)));
const samePose=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)<.05&&turn(a.theta-b.theta)<.01&&Math.hypot(a.vx-b.vx,a.vy-b.vy)<.08&&
 Math.abs(a.omega-b.omega)<.03&&Math.abs(a.heel-b.heel)<.02&&Math.abs(a.pitch-b.pitch)<.02&&Math.abs(a.heave-b.heave)<.05&&
 Math.abs(a.rudder-b.rudder)<.03&&Math.abs(a.sheet-b.sheet)<.02&&turn(a.boom-b.boom)<.05;
// The cloth of the own sail is never sent. When the authority's boat replaces the
// prediction, she keeps the cloth the prediction had at that same moment.
class SailMemory {
 constructor(){this.kept=[];}
 // One place for each step of the shared clock, so a replayed step takes over.
 slot(time){const n=Math.round(time/Sim.fixedDt)%64;return this.kept[n]||={time:-Infinity,net:null};}
 keep(state){
  const net=Cloth.of(state);if(!net)return;
  const slot=this.slot(state.time);slot.time=state.time;
  slot.net=slot.net?.config===net.config?Cloth.copy(net,slot.net):Cloth.copy(net);
 }
 dress(state){
  if(!Cloth.has(state))return;
  const slot=this.slot(state.time);
  if(slot.net&&Math.abs(slot.time-state.time)<Sim.fixedDt*.6)Cloth.give(state,Cloth.copy(slot.net));
 }
 clear(){this.kept.length=0;}
}
// The longest a new boat may wait for her drawing programs.
const WARM_MS=6000;
// Compile what the next picture will need of a new boat, and give back the
// programs that are new. Only the main picture: asking for her mirror image too
// made many programs that are never used.
function warm(scene,boat){
 const {renderer,camera,film}=scene,programs=renderer.info?.programs;
 if(!programs)return [];
 const had=new Set(programs),target=renderer.getRenderTarget();
 try{
  if(film){film.fit();renderer.setRenderTarget(film.picture);}
  renderer.compile(boat,camera,scene.scene);
 }catch(e){
  globalThis.TackCrashLog?.record('contained',e,{part:'forvarmning'});
 }finally{
  renderer.setRenderTarget(target);
 }
 return programs.filter(p=>!had.has(p));
}
class Fleet {
 constructor(bridge,send){
  this.bridge=bridge;this.send=send;this.players=[];this.boats=new Map();this.actors=new Map();
  this.silhouettes=new Map();this.views=new Map();this.inputSeq=0;this.lastSnapshot=-1;this.pending=[];this.history=[];this.replayedAt=-Infinity;this.replayMs=0;this.sails=new SailMemory();
 }
 joined(room,players){
  if(this.session!==room.session)this.clear();
  Object.assign(this,{session:room.session,id:room.id,host:room.host});
  this.inputSeq=Math.max(this.inputSeq,room.nextSeq);
  this.pending=[];this.synced=false;
  this.roster(players,room.phase);
 }
 roster(players,phase){
  this.players=players;this.phase=phase;
  this.host=!!players.find(p=>p.id===this.id)?.host;
  for(const id of this.boats.keys()){
   if(players.some(p=>p.id===id))continue;
   this.boats.delete(id);this.views.delete(id);this.actors.get(id)?.disposeBoat();this.actors.delete(id);
   if(this.silhouettes.has(id))this.dropSilhouette(id);
  }
  if(phase==='lobby'&&this.inWorld){
   this.resetWorld();
   this.bridge.lobby();
  }
  if(phase!=='lobby'&&!this.inWorld){
   this.inWorld=true;
   this.bridge.enter();
  }
 }
 onMessage(m){
  if(m.session!==this.session||m.type!=='snapshot'||m.seq<=this.lastSnapshot||!m.state?.boats)return;
  this.lastSnapshot=m.seq;
  this.receive(m.state);
 }
 step(control,now,dt){
  if(!this.inWorld||!this.synced)return;
  const seq=this.inputSeq++;
  const predict=this.bridge.state().time+dt<=this.serverTime+.30;
  if(predict)this.pending.push({seq,control:{...control},dt});
  const old=this.lastControl;
  // Send small analogue changes on the network cadence, and key changes
  // immediately so a quick tap can reach an authority tick. A held key moves
  // the tiller a little in every step. Sixty messages a second of that queue up
  // at a busy server, and the helm then arrives there seconds late.
  const changed=!old||old.crewInput?.order!==control.crewInput?.order||old.crewInput?.epoch!==control.crewInput?.epoch||
   ['steerDigital','trimKey','crewPose','crew','spinnaker','downwindType','guests'].some(key=>old[key]!==control[key])||
   ['steer','sheetTarget'].some(key=>old[key]!==control[key]&&!(Math.abs(old[key]-control[key])<.2&&old[key]*control[key]>0));
  if(changed||now-this.lastInput>=50){
   this.lastInput=now;
   this.lastControl=control;
   this.send({type:'input',seq,...control});
  }
  return predict;
 }
 release(){
  if(!this.inWorld||!this.lastControl)return;
  const control=this.lastControl;
  this.lastControl=null;
  // Focus loss cancels any unacknowledged crew requests in prediction.
  for(const p of this.pending)p.control.crewInput=null;
  this.send({...control,type:'input',seq:this.inputSeq++,steer:0,trim:0,sheetTarget:undefined,crew:0,crewInput:null});
 }
 startFree(){
  if(this.host)this.send({type:'start',settings:{mode:'free',courseType:'gates',courseVariant:'short'}});
 }
 startRace(course,draft){
  if(!this.host)return;
  this.send({type:'start',settings:{mode:'course',courseType:course.model.type,courseVariant:course.model.variant},draft});
 }
 flushWeather(){
  if(!this.host)return;
  clearTimeout(this.weatherCommit);
  this.weatherCommit=setTimeout(()=>{
   this.weatherCommit=null;
   this.send({type:'settings',env:this.bridge.sharedWeather()});
  },100);
 }
 remember(state){
  this.history.push(poseOf(state));this.sails.keep(state);
  if(this.history.length>120)this.history.splice(0,60);
 }
 // Replaying every unacknowledged step is the dearest work a client does.
 // Leave the prediction alone while the authority agrees with it, and cap
 // the share of a slow processor that small corrections may take.
 keepPrediction(my,now){
  const local=this.bridge.state(),server=poseOf(my),step=this.pending[0]?.dt||1/60;
  if(my.recovering||local.recovering||!this.history.length)return false;
  if(Math.abs(local.time-(my.time+this.pending.length*step))>step*4.5)return false;
  let own=null;
  for(let i=this.history.length-1;i>=0&&!own;i--)if(Math.abs(this.history[i].time-my.time)<=step*.51)own=this.history[i];
  if(!own||own.flags!==server.flags)return false;
  const age=now-this.replayedAt;
  if(samePose(own,server))return age<500;
  return Math.hypot(own.x-server.x,own.y-server.y)<1&&age<Math.min(400,this.replayMs*5);
 }
 receive(packet){
  if(!this.inWorld)return;
  this.serverTime=packet.time;
  if(!this.host)this.bridge.weather(packet.env);
  this.bridge.results(packet.results||[]);
  this.races=packet.races||null;
  const ownRace=packet.races?.[this.id],my=packet.boats[this.id];
  this.bridge.lee?.(Cloth.lees(Object.keys(packet.boats).filter(id=>id!==this.id).map(id=>packet.boats[id])));
  if(packet.mode==='free')this.bridge.free();
  else if(ownRace&&packet.model)this.bridge.race({...ownRace,model:packet.model});
  if(my){
   const ack=packet.acks?.[this.id]??-1;
   const newStart=this.serial!==packet.serial||!this.synced||this.boatId!==my.boatId;
   // After a lost connection the same boat sails on with the same sail plan.
   const rejoined=newStart&&this.serial===packet.serial&&this.boatId===my.boatId;
   this.serial=packet.serial;this.boatId=my.boatId;
   this.pending=newStart?[]:this.pending.filter(p=>p.seq>ack);
   const started=performance.now();
   if(newStart||!this.keepPrediction(my,started)){
    this.history=[];
    if(newStart)this.sails.clear();else this.sails.dress(my);
    this.bridge.correct(my,this.pending,newStart,rejoined);
    this.replayedAt=performance.now();this.replayMs=this.replayedAt-started;
   }
   this.synced=true;
   this.bridge.wait(false);
  }
  const now=performance.now();
  for(const [id,s] of Object.entries(packet.boats)){
   if(id===this.id||!this.players.some(player=>player.id===id))continue;
   const view=this.views.get(id), old=view?.to;
   const interval=view?clamp(now-view.at,40,150):60;
   const duration=view?view.duration*.7+interval*.3:60;
   const jump=old&&(old.boatId!==s.boatId||Math.hypot(s.x-old.x,s.y-old.y)>Math.max(9,(s.speed||0)*interval*.004));
   this.views.set(id,{from:view&&!jump?visualPose(view,now):s,to:s,at:now,duration});
   this.boats.set(id,s);
  }
 }
 largestBoat(){
  const B=SailingBoats,profiles=this.players.map(p=>B.get(p.boat));
  return profiles.reduce((a,b)=>b.length>a.length?b:a,B.get(this.bridge.state())).id;
 }
 ready(){return !this.inWorld||this.synced;}
 mapBoats(){return [...this.boats].map(([id,s])=>({...s,player:this.players.find(p=>p.id===id)}));}
 makeNameplate(scene,id,boatId){
  const info=this.players.find(p=>p.id===id);
  const label=new THREE.Sprite(new THREE.SpriteMaterial({
   map:scene.makeLabel(info?.name||'Sejler',false,info?.color||'#ffffff'),transparent:true,depthWrite:false
  }));
  label.position.set(0,scene.modelFor(boatId).mastHeight*.5+2,0);
  label.scale.set(NAMEPLATE.width,NAMEPLATE.height,1);
  return label;
 }
 // The plate is as large as before far off, so the others can be found. Inside
 // NAMEPLATE.full it shrinks on the screen in step with the distance, down to
 // nearShare at NAMEPLATE.near, so it never covers her sails.
 updateNameplate(label,distance){
  const look=NAMEPLATE,d=Math.max(distance,1),near=clamp((look.full-d)/(look.full-look.near),0,1);
  // size is the plate's world size as a part of the old one.
  const size=d>=look.full?1:d/look.full*(1-(1-look.nearShare)*near);
  label.visible=distance<460;label.material.opacity=clamp((460-distance)/150,0,1);
  label.scale.set(look.width*size,look.height*size,1);
 }
 dropSilhouette(id){
  const silhouette=this.silhouettes.get(id);
  silhouette.root.removeFromParent();
  if(silhouette.nameplate){
   silhouette.nameplate.material.map.dispose();silhouette.nameplate.material.dispose();
  }
  this.silhouettes.delete(id);
 }
 drawSilhouette(scene,id,s,view,bodyPose,fraction,distance){
  let silhouette=this.silhouettes.get(id);
  if(!silhouette){silhouette=scene.createBoatSilhouette(s.boatId);this.silhouettes.set(id,silhouette);}
  silhouette.root.visible=true;
  silhouette.root.position.set(bodyPose.x,bodyPose.heave,-bodyPose.y);
  silhouette.root.rotation.y=view?view.from.theta+P.wrap(view.to.theta-view.from.theta)*fraction:s.theta;
  silhouette.body.rotation.set(bodyPose.heel,0,bodyPose.pitch||0,'ZXY');
  silhouette.boom.rotation.y=bodyPose.boom||0;
  if(distance<460&&!silhouette.nameplate){
   silhouette.nameplate=this.makeNameplate(scene,id,s.boatId);silhouette.body.add(silhouette.nameplate);
  }
  if(silhouette.nameplate)this.updateNameplate(silhouette.nameplate,distance);
 }
 // A boat that has just been built needs drawing programs that the graphics
 // card may spend seconds on. Ask for them ahead, without waiting, and say no
 // until they are there. Without the browser's help this says yes at once.
 drawable(scene,actor,now){
  if(actor.warmed!==actor.boatRoot){actor.warmed=actor.boatRoot;actor.warming={until:now+WARM_MS,programs:warm(scene,actor.boatRoot)};}
  const warming=actor.warming;
  if(!warming)return true;
  const live=scene.renderer.info.programs;
  if(now<warming.until&&warming.programs.some(p=>live.includes(p)&&!p.isReady()))return false;
  actor.warming=null;return true;
 }
 render(dt){
  if(!this.inWorld||!this.session)return;
  const scene=this.bridge.scene(),env=this.bridge.env(),world=this.bridge.state(),now=performance.now();
  const {remoteDistance}=scene.graphicsProfile,eye=scene.camera.position;scene.others=this.boats;
  const View=globalThis.TackCharacterView,lookOf=id=>View.look(this.players.find(p=>p.id===id));
  scene.look=lookOf(this.id);
  for(const [id,s] of this.boats){
   if(id===this.id)continue;
   let actor=this.actors.get(id),silhouette=this.silhouettes.get(id);
   if(actor&&(actor.boatId!==s.boatId||actor.look!==lookOf(id))){actor.disposeBoat();this.actors.delete(id);actor=null;}
   if(silhouette&&(silhouette.boatId!==s.boatId||silhouette.root.parent!==scene.scene)){
    this.dropSilhouette(id);silhouette=null;
   }
   const view=this.views.get(id);
   const fraction=view?clamp((now-view.at)/view.duration,0,1):1;
   const bodyPose=view?blendFields(view.from,view.to,fraction,['x','y','heave','heel','pitch','boom']):s;
   const distance=Math.hypot(bodyPose.x-eye.x,bodyPose.y+eye.z);
   const detailRange=scene.graphicsProfile.detailRanges[1]*(1-.14*scene.cpuDetail);
   const showDetail=distance<detailRange+(actor?.boatRoot.visible?20:0);
   if(!showDetail&&actor){actor.boatRoot.visible=actor.hull.visible=false;}
   if(distance>=remoteDistance){
    if(silhouette)silhouette.root.visible=false;
    continue;
   }
   const stand=()=>this.drawSilhouette(scene,id,s,view,bodyPose,fraction,distance);
   if(!showDetail){stand();continue;}
   if(!actor){
    actor=scene.createBoatActor(s.boatId,lookOf(id));
    actor.nameplate=this.makeNameplate(scene,id,s.boatId);actor.hull.add(actor.nameplate);
    this.actors.set(id,actor);
   }
   const pose=view?visualPose(view,now):s;
   const draw={...pose,time:world.time,seaState:world.seaState,waveProfile:world.waveProfile};
   const others=Cloth.has(s)?{...env,lee:Cloth.lees([world,...[...this.boats].filter(boat=>boat[0]!==id).map(boat=>boat[1])])}:env;
   this.updateNameplate(actor.nameplate,distance);
   const crewRange=(scene.quality==='low'?34:96)*(1-.12*scene.cpuDetail);
   actor.crewDetail=distance<crewRange+(actor.crewDetail?5:0);
   const baseInterval=scene.quality==='low'?(distance<37?65:140):distance<160?30:125;
   const detailInterval=baseInterval+(distance>50?scene.cpuDetail*30:0);
   if(!actor.lastDetailAt||now-actor.lastDetailAt>=detailInterval){
    const detailDt=actor.lastDetailAt?Math.min(.2,(now-actor.lastDetailAt)*.001):dt;
    actor.lastDetailAt=now;actor.updateBoat(draw,others,detailDt);
   }else{
    actor.boatRoot.position.set(draw.x,draw.heave,-draw.y);
    actor.heading.rotation.y=draw.theta;actor.hull.rotation.set(draw.heel,0,draw.pitch||0,'ZXY');
   }
   // A fast craft is soon far off, and her white track is seen from afar.
   const reach=actor.craft?3.6:1;
   scene.hullWater.remote(id,actor,draw,env,distance<(scene.quality==='low'?20:50)*reach);
   // Her silhouette sails for her until the graphics card is ready for her. The
   // water has had its say first, for it changes her materials.
   if(!this.drawable(scene,actor,now)){actor.boatRoot.visible=actor.hull.visible=false;stand();continue;}
   actor.boatRoot.visible=actor.hull.visible=true;
   const shown=this.silhouettes.get(id);if(shown)shown.root.visible=false;
  }
 }
 resetWorld(){
  for(const actor of this.actors.values())actor.disposeBoat();
  // Ashore from the shared game she has her usual sailor again.
  const scene=this.inWorld&&this.bridge.scene();if(scene)scene.look=null;
  this.actors.clear();
  for(const id of this.silhouettes.keys())this.dropSilhouette(id);
  this.boats.clear();this.views.clear();this.pending=[];this.history=[];this.replayedAt=-Infinity;this.lastControl=null;
  this.inWorld=false;this.synced=false;this.lastInput=-Infinity;this.serial=null;this.serverTime=0;this.sails.clear();this.bridge.lee?.(null);
 }
 clear(){
  clearTimeout(this.weatherCommit);this.weatherCommit=null;
  this.resetWorld();
  this.session=null;this.host=false;this.players=[];this.lastSnapshot=-1;this.inputSeq=0;
 }
}
globalThis.FriVindFleet=Fleet;
})();
