/* Client-side input prediction and rendering of the live server’s fleet. */
(() => {
'use strict';
const Sim=globalThis.TackSimulation,P=Sim.physics,Cloth=Sim.cloth;
const clamp=(value,min,max)=>Math.max(min,Math.min(max,value));
// With many others on the water, only the nearest are posed and wetted as often
// as alone. The rest wait some pictures and some time, keep their sailors shown
// only closer by and turn into their simple shape sooner. They move every picture.
const CROWD={others:3,full:2,near:15,pictures:3,water:100,stale:.25,detail:.6,crew:.6};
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
// What taking in one picture from the host may cost, and the fewest steps replayed.
const SLOW_MS=12,LEAST_STEPS=4;
class Fleet {
 constructor(bridge,send){
  this.bridge=bridge;this.send=send;this.players=[];this.boats=new Map();this.actors=new Map();
  this.silhouettes=new Map();this.lites=new Map();this.views=new Map();this.inputSeq=0;this.lastSnapshot=-1;this.pending=[];this.history=[];this.replayedAt=-Infinity;this.replayMs=0;this.sails=new SailMemory();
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
   this.dropLite(id);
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
  // A slow machine cannot take in every picture. It takes the newest one, once a
  // frame: the older ones say nothing that the newest does not.
  const frame=globalThis.requestAnimationFrame;
  if(!this.waiting&&!(this.replayMs>SLOW_MS&&frame)){this.receive(m.state);return;}
  const scheduled=!!this.waiting;
  this.waiting=m.state;
  if(!scheduled)frame(()=>{const state=this.waiting;this.waiting=null;if(state)this.receive(state);});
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
   ['steerDigital','trimKey','boomPush','crewPose','crew','spinnaker','downwindType','guests','ashore'].some(key=>old[key]!==control[key])||!old.air!==!control.air||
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
 // As many of the newest steps as a slow machine can replay in SLOW_MS. A fast one
 // replays them all.
 replayable(){
  return this.stepCost?this.pending.slice(-Math.max(LEAST_STEPS,Math.floor(SLOW_MS/this.stepCost))):this.pending;
 }
 keepPrediction(my,now){
  const local=this.bridge.state(),server=poseOf(my),step=this.pending[0]?.dt||1/60;
  if(my.recovering||local.recovering||!this.history.length)return false;
  if(Math.abs(local.time-(my.time+this.replayable().length*step))>step*4.5)return false;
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
   // Flying, the boat waits where she was left and the craft is the player's
   // own: the host's word on the boat is not laid over it (air-mode.js).
   const flying=!!globalThis.TackAirMode?.active&&!newStart;
   if(!flying&&(newStart||!this.keepPrediction(my,started))){
    this.history=[];
    if(newStart)this.sails.clear();else this.sails.dress(my);
    const steps=this.replayable();
    this.bridge.correct(my,steps,newStart,rejoined);
    this.replayedAt=performance.now();this.replayMs=this.replayedAt-started;
    // Too short a replay says little about the price of a step.
    if(steps.length>=LEAST_STEPS)this.stepCost=this.replayMs/steps.length;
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
 dropLite(id){
  const lite=this.lites.get(id);if(!lite)return;
  lite.root.removeFromParent();
  for(const mesh of lite.meshes)mesh.geometry.dispose();
  if(lite.nameplate){lite.nameplate.material.map.dispose();lite.nameplate.material.dispose();}
  this.lites.delete(id);
 }
 // The boat as she is drawn in full, baked into a few coloured meshes: hull and
 // gear, what turns with the boom, the sails, and the sailors, who change side
 // with the tack. It costs a few draw calls where the whole boat costs many,
 // needs no posing and leaves no water of its own. Any boat bakes the same way.
 bake(scene,actor){
  const T=scene.T,hull=actor.hull,pivot=actor.boomPivot,at=pivot?.position??new T.Vector3();
  const shown=hull.visible;hull.visible=true;hull.updateWorldMatrix(true,true);
  const fromHull=new T.Matrix4().copy(hull.matrixWorld).invert(),fromBoom=new T.Matrix4();
  if(pivot)fromBoom.makeTranslation(at).multiply(new T.Matrix4().copy(pivot.matrixWorld).invert());
  // Counted first and written straight into typed arrays: grown as plain arrays
  // and converted afterwards, one boat held a picture for tens of milliseconds.
  const parts={fixed:[],boom:[],sails:[],crew:[]},local=new T.Matrix4();
  const within=(object,group)=>{for(let o=object;o&&o!==hull;o=o.parent)if(o===group)return true;return false;};
  hull.traverseVisible(o=>{
   const material=Array.isArray(o.material)?o.material[0]:o.material;
   if(!o.isMesh||o.isInstancedMesh||o.name==='mirror-lid'||!material?.color||material.visible===false||material.colorWrite===false||material.transparent&&material.opacity<.5)return;
   if(!o.geometry.getAttribute('position'))return;
   parts[pivot&&within(o,pivot)?'boom':within(o,actor.sailor)?'crew':o.userData.grid?'sails':'fixed'].push(o);
  });
  // Position and colour of every corner, six numbers each. A corner shared by
  // several faces is turned into place once.
  const baked=(list,from)=>{
   let length=0;for(const o of list)length+=(o.geometry.index||o.geometry.getAttribute('position')).count*6;
   const values=new Float32Array(length);let n=0;
   for(const o of list){
    const material=Array.isArray(o.material)?o.material[0]:o.material;
    const position=o.geometry.getAttribute('position'),index=o.geometry.index;
    const painted=material.vertexColors&&o.geometry.getAttribute('color');
    const e=local.multiplyMatrices(from,o.matrixWorld).elements,flip=local.determinant()<0,{r,g,b}=material.color;
    const corners=new Float64Array(position.count*6);
    for(let v=0,k=0;v<position.count;v++,k+=6){
     const x=position.getX(v),y=position.getY(v),z=position.getZ(v);
     corners[k]=e[0]*x+e[4]*y+e[8]*z+e[12];corners[k+1]=e[1]*x+e[5]*y+e[9]*z+e[13];corners[k+2]=e[2]*x+e[6]*y+e[10]*z+e[14];
     corners[k+3]=painted?r*painted.getX(v):r;corners[k+4]=painted?g*painted.getY(v):g;corners[k+5]=painted?b*painted.getZ(v):b;
    }
    const count=index?index.count:position.count;
    for(let i=0;i<count;i++){
     const turned=flip&&i%3?i+(i%3===1?1:-1):i,k=(index?index.getX(turned):turned)*6;
     for(let j=0;j<6;j++)values[n++]=corners[k+j];
    }
   }
   return values;
  };
  // One normal to each face, as computeVertexNormals gives a geometry without
  // an index, at a fraction of its cost.
  const normals=values=>{
   const out=new Float32Array(values.length/2);
   for(let i=0,k=0;i+17<values.length;i+=18,k+=9){
    const cx=values[i+12]-values[i+6],cy=values[i+13]-values[i+7],cz=values[i+14]-values[i+8];
    const ax=values[i]-values[i+6],ay=values[i+1]-values[i+7],az=values[i+2]-values[i+8];
    out[k]=cy*az-cz*ay;out[k+1]=cz*ax-cx*az;out[k+2]=cx*ay-cy*ax;
    const x=out[k],y=out[k+1],z=out[k+2],s=1/(Math.sqrt(x*x+y*y+z*z)||1);
    for(let c=k;c<k+9;c+=3){out[c]=x*s;out[c+1]=y*s;out[c+2]=z*s;}
   }
   return out;
  };
  const values={};
  for(const name in parts)values[name]=baked(parts[name],name==='boom'?fromBoom:fromHull);
  hull.visible=shown;
  this.liteMaterial??=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  // Sailcloth lets the light through.
  this.liteCloth??=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:'#4a4a4a'});
  const root=new T.Group(),body=new T.Group(),boom=new T.Group(),sails=new T.Group(),crew=new T.Group(),meshes=[];
  const mesh=(values,parent,material)=>{
   if(!values.length)return null;
   const geometry=new T.BufferGeometry(),buffer=new T.InterleavedBuffer(values,6);
   geometry.setAttribute('position',new T.InterleavedBufferAttribute(buffer,3,0));
   geometry.setAttribute('color',new T.InterleavedBufferAttribute(buffer,3,3));
   geometry.setAttribute('normal',new T.BufferAttribute(normals(values),3));
   const made=scene.mesh(geometry,material,parent);meshes.push(made);return made;
  };
  mesh(values.fixed,body,this.liteMaterial);mesh(values.crew,crew,this.liteMaterial);
  mesh(values.boom,boom,this.liteMaterial)?.position.copy(at).negate();
  const cloth=mesh(values.sails,sails,this.liteCloth);cloth?.position.copy(at).negate();
  body.position.copy(hull.position);boom.position.copy(at);sails.position.copy(at);
  body.add(boom,sails,crew);root.add(body);scene.scene.add(root);
  const angle=pivot?.rotation.y||0;
  return {boatId:actor.boatId,look:actor.look,root,body,boom,sails,crew,meshes,angle};
 }
 // How many of the others are drawn in full. All of them, until the pictures
 // come too far apart; then fewer, the farthest first, down to none.
 pace(now,others){
  if(this.full==null||this.full>others)this.full=others;
  const gap=now-(this.paced??now);this.paced=now;
  if(gap<=0||gap>250){this.slowFrom=now;return this.full;}
  this.gap=this.gap==null?gap:this.gap+(gap-this.gap)*.06;
  const limit=this.bridge.limit?.(),aim=Math.max(19,limit>0?1150/limit:0);
  if(now-(this.judged??=now)>700){
   this.judged=now;
   if(this.gap>aim&&this.full>0){this.full=Math.max(0,this.full-(this.gap>aim*1.4?3:1));this.shed=now;}
   // Tried again only now and then, or she would go to and fro.
   else if(this.gap<aim-1.5&&this.full<others&&now-(this.shed??0)>15000)this.full++;
  }
  return this.full;
 }
 drawSilhouette(scene,id,s,view,bodyPose,fraction,distance,lite){
  let silhouette=lite||this.silhouettes.get(id);
  if(!silhouette){silhouette=scene.createBoatSilhouette(s.boatId);this.silhouettes.set(id,silhouette);}
  silhouette.root.visible=true;
  silhouette.root.position.set(bodyPose.x,bodyPose.heave,-bodyPose.y);
  silhouette.root.rotation.y=view?view.from.theta+P.wrap(view.to.theta-view.from.theta)*fraction:s.theta;
  silhouette.body.rotation.set(bodyPose.heel,0,bodyPose.pitch||0,'ZXY');
  silhouette.boom.rotation.y=bodyPose.boom||0;
  if(lite){
   // On the other tack the baked sails and sailors are mirrored.
   const angle=bodyPose.boom||0,same=(Math.sign(angle)||1)===(Math.sign(lite.angle)||1)?1:-1;
   lite.sails.scale.z=lite.crew.scale.z=same;
   lite.sails.rotation.y=angle-same*lite.angle;
  }
  if(distance<460&&!silhouette.nameplate){
   silhouette.nameplate=this.makeNameplate(scene,id,s.boatId);silhouette.body.add(silhouette.nameplate);
  }
  if(silhouette.nameplate)this.updateNameplate(silhouette.nameplate,distance);
 }
 render(dt){
  if(!this.inWorld||!this.session)return;
  const scene=this.bridge.scene(),env=this.bridge.env(),world=this.bridge.state(),now=performance.now();
  const {remoteDistance}=scene.graphicsProfile,eye=scene.camera.position;scene.others=this.boats;
  const View=globalThis.TackCharacterView,lookOf=id=>View.look(this.players.find(p=>p.id===id));
  scene.look=lookOf(this.id);
  const byDistance=[...this.boats].filter(([id])=>id!==this.id)
   .map(([id,s])=>[id,Math.hypot(s.x-eye.x,s.y+eye.z)]).sort((a,b)=>a[1]-b[1]);
  const crowded=byDistance.length>=CROWD.others;
  this.asked=this.built=false;
  const nearest=new Set(byDistance.filter(([,d],i)=>i<CROWD.full||d<CROWD.near).map(([id])=>id));
  // With a budget (the computer boats), only so many are drawn in full.
  const full=this.budget?new Set(byDistance.slice(0,this.pace(now,byDistance.length)).map(([id])=>id)):null;
  // Nearest first, so she is the one built and warmed when only one may be.
  for(const [id] of byDistance){
   const s=this.boats.get(id);
   let actor=this.actors.get(id),silhouette=this.silhouettes.get(id);
   // One who flies has left the boat: the craft is drawn instead, below.
   if(s.air){if(actor)actor.boatRoot.visible=actor.hull.visible=false;if(silhouette)silhouette.root.visible=false;continue;}
   if(actor&&(actor.boatId!==s.boatId||actor.look!==lookOf(id))){actor.disposeBoat();this.actors.delete(id);actor=null;}
   if(silhouette&&(silhouette.boatId!==s.boatId||silhouette.root.parent!==scene.scene)){
    this.dropSilhouette(id);silhouette=null;
   }
   const view=this.views.get(id);
   const fraction=view?clamp((now-view.at)/view.duration,0,1):1;
   const bodyPose=view?blendFields(view.from,view.to,fraction,['x','y','heave','heel','pitch','boom']):s;
   const distance=Math.hypot(bodyPose.x-eye.x,bodyPose.y+eye.z);
   const simple=crowded&&!nearest.has(id);
   const detailRange=scene.graphicsProfile.detailRanges[1]*(1-.14*scene.cpuDetail)*(simple?CROWD.detail:1);
   const showDetail=distance<detailRange+(actor?.boatRoot.visible?20:0);
   if(!showDetail&&actor){actor.boatRoot.visible=actor.hull.visible=false;}
   if(distance>=remoteDistance){
    if(silhouette)silhouette.root.visible=false;
    continue;
   }
   const stand=()=>this.drawSilhouette(scene,id,s,view,bodyPose,fraction,distance);
   let lite=this.lites.get(id);
   if(lite&&(lite.boatId!==s.boatId||lite.look!==lookOf(id)||lite.root.parent!==scene.scene)){this.dropLite(id);lite=null;}
   if(lite)lite.root.visible=false;
   if(!showDetail){stand();continue;}
   // Over the budget she is shown baked, once she has been drawn in full.
   if(full&&!full.has(id)&&actor?.lastDetailAt){
    if(!lite){lite=this.bake(scene,actor);this.lites.set(id,lite);}
    // Hidden, she need not be worked through either.
    actor.boatRoot.visible=actor.hull.visible=actor.boatRoot.matrixWorldAutoUpdate=false;
    const shown=this.silhouettes.get(id);if(shown)shown.root.visible=false;
    this.drawSilhouette(scene,id,s,view,bodyPose,fraction,distance,lite);
    continue;
   }
   if(!actor){
    // Building a boat is the heaviest thing a picture can hold: one in each,
    // nearest first, and her silhouette sails for the others meanwhile.
    if(this.built){stand();continue;}
    this.built=true;
    actor=scene.createBoatActor(s.boatId,lookOf(id));
    // Her wake is drawn from her timetable (ferry-traffic.js).
    actor.timetable=!!this.timetable;
    actor.nameplate=this.makeNameplate(scene,id,s.boatId);actor.hull.add(actor.nameplate);
    this.actors.set(id,actor);
   }
   const pose=view?visualPose(view,now):s;
   const draw={...pose,time:world.time,seaState:world.seaState,waveProfile:world.waveProfile};
   const others=Cloth.has(s)?{...env,lee:Cloth.lees([world,...[...this.boats].filter(boat=>boat[0]!==id).map(boat=>boat[1])])}:env;
   this.updateNameplate(actor.nameplate,distance);
   const crewRange=(scene.quality==='low'?34:96)*(1-.12*scene.cpuDetail)*(simple?CROWD.crew:1);
   actor.crewDetail=distance<crewRange+(actor.crewDetail?5:0);
   const baseInterval=scene.quality==='low'?(distance<37?65:140):distance<160?30:125;
   const detailInterval=baseInterval+(distance>50?scene.cpuDetail*30:0);
   // Counted in pictures too: a slow computer's pictures are further apart than
   // the intervals, and would otherwise pose every boat in every one.
   actor.posed=(actor.posed??0)+1;
   if(!actor.lastDetailAt||now-actor.lastDetailAt>=detailInterval&&(!simple||actor.posed>=CROWD.pictures)){
    actor.posed=0;
    const detailDt=actor.lastDetailAt?Math.min(.2,(now-actor.lastDetailAt)*.001):dt;
    actor.lastDetailAt=now;actor.updateBoat(draw,others,detailDt);
   }else{
    actor.boatRoot.position.set(draw.x,draw.heave,-draw.y);
    actor.heading.rotation.y=draw.theta;actor.hull.rotation.set(draw.heel,0,draw.pitch||0,'ZXY');
   }
   // A fast craft is soon far off, and her white track is seen from afar.
   const reach=actor.craft?3.6:1;
   actor.unwetted=(actor.unwetted??CROWD.pictures)+1;
   // Never so long apart that her waves drop out of the water (game seconds).
   if(!simple||actor.wettedAt==null||Math.abs(world.time-actor.wettedAt)>=CROWD.stale||
     actor.unwetted>=CROWD.pictures&&now-actor.wettedNow>=CROWD.water){
    actor.unwetted=0;actor.wettedAt=world.time;actor.wettedNow=now;
    scene.hullWater.remote(id,actor,draw,env,distance<(scene.quality==='low'?20:50)*reach);
   }
   // Her silhouette sails for her until the graphics card is ready for her. The
   // water has had its say first, for it changes her materials.
   if(!this.drawable(scene,actor)){actor.boatRoot.visible=actor.hull.visible=false;stand();continue;}
   actor.boatRoot.visible=actor.hull.visible=actor.boatRoot.matrixWorldAutoUpdate=true;
   const shown=this.silhouettes.get(id);if(shown)shown.root.visible=false;
  }
  // The others who fly, drawn where they say they are.
  globalThis.TackAirMode?.others?.(scene,this,dt);
 }
 // A boat that has just been built needs drawing programs that the graphics
 // card may spend seconds on. Say no until they are there. Only one boat in
 // each picture asks for hers.
 drawable(scene,actor){
  const Ahead=globalThis.TackShaderAhead;
  if(!Ahead?.able(scene)||actor.warmed===actor.boatRoot)return true;
  if(actor.job?.root!==actor.boatRoot)actor.job={root:actor.boatRoot};
  if(!actor.job.list||actor.job.list.length){
   if(this.asked)return false;
   this.asked=true;
  }
  try{if(!Ahead.ready(scene,actor.job))return false;}
  catch(error){globalThis.TackCrashLog?.record('contained',error,{part:'forvarmning'});}
  actor.warmed=actor.boatRoot;actor.job=null;return true;
 }
 resetWorld(){
  for(const actor of this.actors.values())actor.disposeBoat();
  // Ashore from the shared game she has her usual sailor again.
  const scene=this.inWorld&&this.bridge.scene();if(scene)scene.look=null;
  this.actors.clear();
  for(const id of this.silhouettes.keys())this.dropSilhouette(id);
  globalThis.TackAirMode?.others?.(null,null,0);
  for(const id of this.lites.keys())this.dropLite(id);
  this.full=this.gap=this.paced=this.judged=this.shed=null;
  this.boats.clear();this.views.clear();this.pending=[];this.history=[];this.replayedAt=-Infinity;this.lastControl=null;this.waiting=null;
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
