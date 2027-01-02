/* The rooms of the live game: who is in them, what they may do, and what goes
 * to whom. It knows nothing of the line the messages come by, so the same rules
 * hold on a server and in the browser of a host. */
'use strict';
(function (create) {
  if (typeof module !== 'undefined' && module.exports) module.exports = create;
  else globalThis.TackLiveRooms = create;
})(function ({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode,newCode,id,randomInt,log,hostLeaves=false,maxBuffer=256*1024 }) {
const protocol = identity.protocol, browserAuthority = identity.authority==='browser', MAX_PLAYERS = identity.capacity;
const GRACE_MS = 30000, LOBBY_TTL = 60*60*1000, MAX_BUFFER = maxBuffer, MAX_WAITING_PICTURES = 24*1024;
const playerPalette = ['#fbbf4c','#63cbd7','#ee785c','#bd9cf5','#8dcc6b','#ef89ba','#7d9bff','#f2f0e6'];
const rooms = new Map(), attempts = new Map();
const send = (ws,message,replaceable=false) => {
  if (ws?.readyState !== 1) return;
  // A newer picture follows, so on a full line this one is skipped, not queued.
  if (replaceable && ws.bufferedAmount > MAX_WAITING_PICTURES) return;
  if (ws.bufferedAmount > MAX_BUFFER) {
    if (!replaceable) ws.terminate();
    return;
  }
  ws.send(ws.local||typeof message==='string'?message:JSON.stringify(message));
};
const emit = (room,message,replaceable=false) => {
  const whole = { ...message,session:room.id };
  let serialized;
  for (const player of room.players.values()) if (player.ws)
    send(player.ws,player.ws.local?whole:serialized??=JSON.stringify(whole),replaceable);
};
const validName = value => typeof value==='string' && value.trim().length>0 && value.trim().length<=32 && !/[\u0000-\u001f]/.test(value);
const validBoat = value => typeof value==='string' && Object.hasOwn(Sim.profiles.CONFIGS,value);
const members = room => [...room.players.values()].map(p=>({
  id:p.id,name:p.name,boat:p.boat,color:p.color,who:p.who,tint:p.tint,ready:p.ready,connected:!!p.ws,host:p.id===room.hostId
}));
// `harbour`: the boats taken over in the harbours so far, in turn (sleepers.js).
// An older page leaves it be, and then its harbours keep their old boats.
const roomInfo = room => ({ phase:room.sim.phase, settings:room.sim.settings, env:room.sim.env, players:members(room), hostId:room.hostId, harbour:room.harbour||[] });
function roster(room) {
  emit(room,{type:'roster',...roomInfo(room)});
  if(room.run&&room.sim.phase!=='lobby')authority(room,'players',{players:authorityPlayers(room)});
}
function authorityPlayers(room) {
  return members(room).map(player=>({...player,slot:room.players.get(player.id).slot}));
}
function authority(room,action,fields={}) {
  send(room.players.get(room.hostId)?.ws,{type:'authority',session:room.id,run:room.run,action,...fields});
}
function waitForHost(room,waiting) {
  if (room.waitingForHost===waiting) return;
  room.waitingForHost=waiting;
  emit(room,{type:'authority-status',waiting});
}
function resetLobby(room) {
  room.sim.lobby();
  room.relayState=null;
  room.waitingForHost=false;
  for(const player of room.players.values())player.ready=false;
}
const snapshot = (room,ws) => {
  const state = browserAuthority ? room.relayState : room.sim.boats.size ? room.sim.packet() : null;
  if (!state) return;
  const message = {type:'snapshot',session:room.id,seq:++room.seq,sentAt:performance.now(),state};
  if (ws) send(ws,message);
  else emit(room,message,true);
};
const fail = (ws,message,code='invalid') => {
  log('request-error',ws.room,ws.player,{ code });
  send(ws,{ type:'error',message,code });
};

function joined(ws,room,p) {
  ws.room=room;
  ws.player=p;
  p.ws=ws;
  send(ws,{ type:'joined',...identity,world:room.world,code:room.code,session:room.id,id:p.id,token:p.token,
    nextSeq:p.lastSeq+1,host:p.id===room.hostId,...roomInfo(room) });
  roster(room);
  snapshot(room,ws);
  if(browserAuthority&&room.sim.phase!=='lobby'){
    if(p.id===room.hostId)authority(room,'resume');
    if(room.waitingForHost)send(ws,{type:'authority-status',session:room.id,waiting:true});
  }
}

// The figure and colour she chose. Left out by an older page, and then nobody sees one.
const figure = m => ['mand','dame','pige','dreng'].includes(m.who)&&[0,1,2,3,4].includes(m.tint) ? {who:m.who,tint:m.tint} : {};

function add(ws,room,{name,boat,...m}) {
  const used = new Set([...room.players.values()].map(p=>p.slot));
  const slot = playerPalette.findIndex((_,index)=>!used.has(index));
  const p = { id:id(),token:id()+id(),name:name.trim(),boat,ws,ready:false,slot,color:playerPalette[slot],...figure(m),
    lastSeq:-1,inputAt:0,control:neutral(),timer:null };
  // Membership and code reservation run synchronously on one process.
  room.players.set(p.id,p);
  if (!room.hostId) room.hostId=p.id;
  room.sim.add(p);
  joined(ws,room,p);
  log(room.players.size===1?'create':'join',room,p);
}

function closeRoom(room,message){
  rooms.delete(room.code);
  for(const player of room.players.values()){
    clearTimeout(player.timer);
    const ws=player.ws;
    if(!ws)continue;
    ws.room=null;ws.player=null;
    send(ws,{type:'closed',session:room.id,message});
  }
  room.players.clear();
}

function remove(room,p) {
  clearTimeout(p.timer);
  room.players.delete(p.id);
  room.sim.remove(p);
  if (!room.players.size) {
    rooms.delete(room.code);
    return;
  }
  if (room.hostId===p.id) {
    if(browserAuthority&&room.sim.phase!=='lobby')resetLobby(room);
    const players = [...room.players.values()];
    room.hostId = (players.find(player=>player.ws) || players[0]).id;
    log('host-transfer',room,room.players.get(room.hostId));
  }
  emit(room,{ type:'left',id:p.id });
  roster(room);
}

function disconnect(ws,explicit=false) {
  const room=ws.room,p=ws.player;
  if (!room || !p || p.ws!==ws) return;
  ws.room=null;
  ws.player=null;
  p.ws=null;
  p.control=neutral(p.control);
  log(explicit?'leave':'disconnect',room,p);
  if (hostLeaves&&explicit&&p.id===room.hostId) return closeRoom(room,'Værten har lukket spillet.');
  if (explicit) return remove(room,p);
  if(browserAuthority&&room.sim.phase!=='lobby'&&p.id===room.hostId)waitForHost(room,true);
  p.timer=setTimeout(()=>{ if (!p.ws) remove(room,p); },GRACE_MS);
  p.timer.unref?.();
  roster(room);
}

function limited(ip) {
  const now=Date.now(),times=(attempts.get(ip)||[]).filter(time=>now-time<60000);
  if (times.length>=35) return true;
  times.push(now);
  attempts.set(ip,times);
  return false;
}

// The host's browser sails the public games, and this relay only passes them on.
// It has no part in the map, so a new map must not wait for a new relay: the
// sailors need the same map as their host. A server that sails needs its own.
const validWorld = value => browserAuthority ? typeof value==='string' && /^[\w-]{1,64}$/.test(value) : value===identity.world;
const sameWorld = (ws,room,m) => m.world===room.world || fail(ws,'Du og værten har ikke samme version af spillet. Genindlæs siden hos jer begge.','version');

function connect(ws,m) {
  if (m.protocol!==protocol || !validWorld(m.world)) {
    return fail(ws,'Spilversionen passer ikke til live-tjenesten. Genindlæs siden for at få den nyeste version.','version');
  }
  if (ws.room) return fail(ws,'Forlad først den nuværende lobby.');
  if (m.type==='resume') {
    const room=rooms.get(m.code);
    const player=room?.id===m.session && [...room.players.values()].find(p=>p.token===m.token);
    if (!player) {
      if (limited(ws.ip)) return fail(ws,'For mange forsøg. Prøv igen senere.','rate');
      return fail(ws,'Sessionen er afsluttet. Opret et nyt spil eller brug en aktuel lobbykode.','expired');
    }
    if (!sameWorld(ws,room,m)) return;
    const old = player.ws;
    if (old) {
      old.room=null;
      old.player=null;
      send(old,{type:'closed',session:room.id,message:'Du er forbundet fra et andet vindue.'});
      old.close(1000);
    }
    clearTimeout(player.timer);
    player.control=neutral(player.control);
    joined(ws,room,player);
    log('resume',room,player);
    return;
  }
  if (limited(ws.ip)) return fail(ws,'For mange forsøg. Prøv igen senere.','rate');
  if (!validName(m.name)||!validBoat(m.boat)) return fail(ws,'Skriv et navn på højst 32 tegn og vælg en båd.');
  if (m.type==='create') {
    const env=roomWeather(m.env,{ windSeed:randomInt(1,2147483647) });
    const room={ code:newCode(rooms),id:id(),hostId:null,world:m.world,players:new Map(),sim:new RoomSimulation(env),seq:0,updated:Date.now() };
    rooms.set(room.code,room);
    add(ws,room,m);
    return;
  }
  if (!validCode(m.code)) return fail(ws,'Koden skal have seks cifre.');
  const room=rooms.get(m.code);
  if (!room) return fail(ws,'Lobbyen findes ikke.','not-found');
  if (!sameWorld(ws,room,m)) return;
  if (room.players.size>=MAX_PLAYERS) return fail(ws,'Lobbyen er fuld.','full');
  if (!['free','lobby'].includes(room.sim.phase)) return fail(ws,'Kapsejladsen er i gang. Deltag, når værten åbner lobbyen igen.','race');
  add(ws,room,m);
}

function readControl(m,boat) {
  const validUnit=value=>value===undefined||Number.isFinite(value)&&Math.abs(value)<=1;
  const validSwitch=value=>value===undefined||typeof value==='boolean';
  const inRange=(value,min,max)=>value===undefined||Number.isFinite(value)&&value>=min&&value<=max;
  if (!Number.isSafeInteger(m.seq)||m.seq<0||!Number.isFinite(m.steer)||!validUnit(m.steer)||
      !Number.isFinite(m.trim)||!validUnit(m.trim)||!inRange(m.sheetTarget,0,1)||![1,2,3].includes(m.crewPose)||
      (m.difficulty!==undefined&&!['easy','hard'].includes(m.difficulty))||!validUnit(m.crew)||!validUnit(m.foreAft)||
      ![m.trimFast,m.steerDigital,m.spinnaker,m.ironsHelp,m.helmHold].every(validSwitch)||
      ![undefined,-1,0,1].includes(m.trimKey)||![undefined,-1,0,1].includes(m.boomPush)||!inRange(m.controlRate,.6,1.6)||!inRange(m.controlSensitivity,.5,1.5)||!inRange(m.motionDamping,.6,1.6)||
      (m.downwindType!==undefined&&!['spinnaker','gennaker','code0'].includes(m.downwindType))) return null;
  const control={ steer:m.steer,trim:m.trim,sheetTarget:m.sheetTarget,crew:m.crew??0,foreAft:m.foreAft??0,crewPose:m.crewPose,
    difficulty:m.difficulty??'hard',ironsHelp:m.ironsHelp??false,helmHold:m.helmHold??true,spinnaker:m.spinnaker??false,
    downwindType:m.downwindType??'spinnaker',trimFast:m.trimFast??true,trimKey:m.trimKey??0,steerDigital:m.steerDigital??true,
    controlRate:m.controlRate??1,controlSensitivity:m.controlSensitivity??1,motionDamping:m.motionDamping??1,boomPush:m.boomPush??0 };
  // Who has come aboard beyond the crew: one number for each kind. An older
  // relay leaves the field out, and then they are simply not shown to others.
  if(typeof m.guests==='string'&&/^\d\d?(,\d\d?){0,4}$/.test(m.guests))control.guests=m.guests;
  // The helm has gone ashore. Left out by an older page, and ignored by an older relay.
  if(m.ashore===true){
    control.ashore=true;
    // Where he stands: x, y, height, heading, speed and stride. Others draw him there.
    if(Array.isArray(m.foot)&&m.foot.length===6&&m.foot.every(Number.isFinite))control.foot=m.foot.slice();
  }
  // The helm flies one of the aircraft: which, where (x, y, height), the way it
  // lies (a quaternion, w first) and how fast its engine or rotor turns. The
  // boat waits where she was. Anything else is left out, and the input stands.
  const air=m.air;
  if(air&&typeof air==='object'&&typeof air.id==='string'&&/^[a-z][a-z0-9]{1,15}$/.test(air.id)&&Array.isArray(air.p)&&air.p.length===8&&
    air.p.every(Number.isFinite)&&air.p.slice(0,3).every(v=>Math.abs(v)<1e6)&&Math.abs(Math.hypot(air.p[3],air.p[4],air.p[5],air.p[6])-1)<.5&&air.p[7]>=0&&air.p[7]<1e4)
    control.air={id:air.id,p:air.p.slice()};
  if(m.crewInput!==undefined){
    const input=m.crewInput;
    if(input!==null&&(!input||typeof input!=='object'||Array.isArray(input)||
      !Number.isSafeInteger(input.order)||input.order<0||!Number.isSafeInteger(input.epoch)||input.epoch<0||
      ![-1,1].includes(input.side)||![1,2,3].includes(input.pose)||!Number.isFinite(input.foreAft)||!validUnit(input.foreAft)))return null;
    control.crewInput=input&&{order:input.order,epoch:input.epoch,side:input.side,pose:input.pose,foreAft:input.foreAft};
  }
  const motorboat=Sim.profiles.get(boat).kind==='motor';
  if (m.motor!==undefined&&!motorboat) return null;
  if (motorboat) {
    const motor=m.motor===undefined?{}:m.motor;
    if (!motor||typeof motor!=='object'||Array.isArray(motor)||!validUnit(motor.throttle)||!validUnit(motor.bow)||!validUnit(motor.trim)||
        ![motor.ramp,motor.moor,motor.lights,motor.searchlight,motor.horn,motor.trimAuto,motor.foil,motor.lean,motor.off].every(validSwitch)||![undefined,4,5,6,7,8,9].includes(motor.sail)||![undefined,-1,0,1].includes(motor.stance)) return null;
    // Kept even when empty, so that neutral() can stop the engine later.
    control.motor={throttle:motor.throttle,bow:motor.bow,ramp:motor.ramp,moor:motor.moor,lights:motor.lights,searchlight:motor.searchlight,horn:motor.horn,trim:motor.trim,trimAuto:motor.trimAuto,off:motor.off,...motor.stance?{stance:motor.stance}:{},...(boat==='windsurfer'?{sail:motor.sail,foil:motor.foil}:{}),...(boat==='gummi'?{lean:motor.lean}:{})};
  }
  if (m.gear!==undefined) {
    const gear=Sim.gear.sanitize(m.gear);
    if (!gear) return null;
    control.gear=gear;
  }
  if (m.rig===undefined) return control;
  const rig=m.rig;
  const sheet=value=>value===undefined||Number.isFinite(value)&&value>=0&&value<=1;
  if (!rig||typeof rig!=='object'||Array.isArray(rig)||
      (rig.reef!==undefined&&![0,1,2].includes(rig.reef))||(rig.headsail!==undefined&&![0,1].includes(rig.headsail))||
      !sheet(rig.jibSheet)||!sheet(rig.extraSheet)||!validSwitch(rig.mainDown)||!validSwitch(rig.jibDown)||
      (boat!=='yacht'&&rig.headsail!==undefined)||
      // Only a boat whose card lists an extra sail has a sheet for it.
      (!Sim.profiles.get(boat)?.extraSails?.length&&rig.extraSheet!==undefined)||
      (boat==='laser'&&rig.jibSheet!==undefined)) return null;
  control.rig={reef:rig.reef,headsail:rig.headsail,jibSheet:rig.jibSheet,extraSheet:rig.extraSheet,mainDown:rig.mainDown,jibDown:rig.jibDown};
  return control;
}

// One who walked ashore steps into a boat asleep in a harbour (walk.js). `at`
// says which: the harbour, her place in its list, how many times that place was
// taken before as the asker saw it, and where she lies. The first to ask has
// her; one who counted wrong was too late, so two can never take the same boat.
// An older relay does not read `at`, and then only the boat kind changes.
function takeSleeper(ws,room,p,m) {
  const at=m.at,sim=room.sim;
  const own=browserAuthority?room.relayState?.boats?.[p.id]:sim.boats.get(p.id);
  if (sim.phase!=='free'||!own||own.boatId!==p.boat) return fail(ws,'En anden båd kan kun tages under fri sejlads.');
  if (!at||typeof at!=='object'||Array.isArray(at)||typeof at.port!=='string'||!/^[a-z0-9-]{1,48}$/.test(at.port)||
      !Number.isSafeInteger(at.i)||at.i<0||at.i>9999||!Number.isSafeInteger(at.n)||at.n<0||
      ![at.x,at.y,at.theta].every(Number.isFinite)||Math.abs(at.x)>1e6||Math.abs(at.y)>1e6) return fail(ws,'Ugyldig båd.');
  const harbour=room.harbour??=[],before=harbour.filter(t=>t.port===at.port&&t.i===at.i),last=before.at(-1);
  if (at.n!==before.length||last&&last.left.id!==m.boat) return fail(ws,'En anden nåede at tage båden.','taken');
  // A place taken before holds the boat left there, where she was left.
  const lies=last?last.left:at,foot=own.foot||p.foot;
  // He must have walked there: his last step ashore lies by her side.
  if (!(own.ashore||p.control.ashore)||!Array.isArray(foot)||!(Math.hypot(foot[0]-lies.x,foot[1]-lies.y)<Sim.profiles.get(m.boat).length/2+12))
    return fail(ws,'Gå hen til båden først.');
  const take={ port:at.port,i:at.i,id:m.boat,x:lies.x,y:lies.y,theta:lies.theta,by:p.id,
    left:{ id:p.boat,x:own.x,y:own.y,theta:own.theta } };
  harbour.push(take);
  delete p.foot;
  p.boat=m.boat;
  p.control=neutral({ difficulty:p.control.difficulty });
  if (browserAuthority) authority(room,'take',{ id:p.id,take });
  else sim.take(p,harbour);
  roster(room);
  return snapshot(room);
}

function receiveAuthorityFrame(ws,room,m) {
  const state=m.state,phase=room.sim.phase;
  if (m.run!==room.run||phase==='lobby') return;
  if(!state||state.serial!==room.run||!Number.isFinite(state.time)||state.time<0||
    !state.boats||typeof state.boats!=='object'||Array.isArray(state.boats)||
    state.mode!==room.sim.settings.mode||
    (state.mode==='course'&&(!state.model||state.model.type!==room.sim.settings.courseType||
      state.model.variant!==room.sim.settings.courseVariant||!Array.isArray(state.model.route)))||
    !state.boats[room.hostId]||Object.keys(state.boats).length>MAX_PLAYERS)
    return fail(ws,'Værtens sejlads kunne ikke synkroniseres.','authority');
  if (room.relayState && state.time<=room.relayState.time) return;
  const now=performance.now();
  if(room.relayState&&now-room.relayAt<35)return;
  const keep=(entries)=>Object.fromEntries([...room.players.keys()].filter(id=>Object.hasOwn(entries??{},id)).map(id=>[id,entries[id]]));
  const boats = keep(state.boats);
  if(Object.values(boats).some(boat=>!boat||!validBoat(boat.boatId)||
    ![boat.time,boat.x,boat.y,boat.theta,boat.heave,boat.heel,boat.pitch,boat.vx,boat.vy].every(Number.isFinite)))
    return fail(ws,'Værten sendte en ugyldig bådtilstand.','authority');
  const races=keep(state.races);
  room.relayAt=now;
  const results=[...room.players.values()].filter(p=>races[p.id]?.finished&&
    Number.isFinite(races[p.id].time)&&races[p.id].time>=0)
    .map(p=>({id:p.id,name:p.name,boat:p.boat,time:races[p.id].time})).sort((a,b)=>a.time-b.time);
  room.relayState={serial:room.run,time:state.time,mode:state.mode,env:room.sim.env,boats,races,results,
    model:state.mode==='course'?state.model:undefined,acks:keep(state.acks)};
  if (phase==='countdown'&&['race','results'].includes(m.phase)) room.sim.phase='race';
  if (room.sim.phase==='race'&&m.phase==='results'&&Object.keys(races).length===room.players.size&&
      Object.values(races).every(race=>race?.finished)) room.sim.phase='results';
  if(room.sim.phase!==phase)roster(room);
  waitForHost(room,false);
  snapshot(room);
}

function handle(ws,m) {
  if (!m || typeof m!=='object' || Array.isArray(m) || typeof m.type!=='string') return fail(ws,'Ugyldig besked.');
  if (['create','join','resume'].includes(m.type)) return connect(ws,m);
  const room=ws.room,p=ws.player;
  if (!room || !p || m.session!==room.id) return fail(ws,'Forbindelsen er udløbet.','expired');
  room.updated=Date.now();
  const sim=room.sim, isHost=p.id===room.hostId;
  switch (m.type) {
    case 'leave': return disconnect(ws,true);
    case 'sync': return snapshot(room,ws);
    case 'ready':
      if (typeof m.ready!=='boolean') return fail(ws,'Ugyldig klarstatus.');
      p.ready=m.ready;
      return roster(room);
    case 'boat':
      if (!['lobby','free'].includes(sim.phase)) return fail(ws,'Bådvalg er låst under løbet.');
      if (!validBoat(m.boat)) return fail(ws,'Ukendt båd.');
      if (m.at!==undefined) return takeSleeper(ws,room,p,m);
      if (p.boat===m.boat) return;
      p.boat=m.boat;
      p.control=neutral({ difficulty:p.control.difficulty });
      if (sim.boats.has(p.id)) sim.spawn(p);
      roster(room);
      return snapshot(room);
    case 'authority-frame':
      if(!browserAuthority||!isHost) return fail(ws,'Kun værten kan sende sejladsens tilstand.','host');
      return receiveAuthorityFrame(ws,room,m);
    case 'authority-failed':
      if(!browserAuthority||!isHost) return fail(ws,'Kun værten kan afslutte værtens simulation.','host');
      if(m.run!==room.run||sim.phase==='lobby')return;
      resetLobby(room);
      roster(room);
      return emit(room,{type:'authority-status',waiting:false,
        message:typeof m.message==='string'?m.message.trim().slice(0,160):'Værtens sejlads blev lukket. Start igen fra lobbyen.'});
    case 'input': {
      if (browserAuthority?sim.phase==='lobby':!sim.boats.has(p.id)) return;
      const control=readControl(m,p.boat);
      if (!control || m.seq<=p.lastSeq) return fail(ws,'Ugyldigt eller forældet input.');
      p.lastSeq=m.seq;
      p.inputAt=performance.now();
      p.control=control;
      // His last step ashore, kept while he climbs into a boat (takeSleeper).
      if(control.foot)p.foot=control.foot;else if(!control.ashore)delete p.foot;
      if(browserAuthority)authority(room,'input',{id:p.id,seq:p.lastSeq,control});
      return;
    }
    case 'settings':
    case 'start':
    case 'lobby':
      if (!isHost) return fail(ws,'Kun værten kan ændre det fælles spil.','host');
      break;
    default: return fail(ws,'Ukendt besked.');
  }
  if (m.type==='settings') {
    if (m.settings && !sim.configure(m.settings)) return fail(ws,'Ugyldig spiltype eller bane.');
    if (m.env){
      sim.changeWeather(m.env);
      if(browserAuthority&&sim.phase!=='lobby')authority(room,'weather',{env:sim.env});
    }
    return roster(room);
  }
  if (m.type==='start') {
    if (['countdown','race'].includes(sim.phase) && (m.settings?.mode??sim.settings.mode)==='course') return fail(ws,'Løbet er allerede i gang.');
    const previous=sim.settings;
    if (m.settings && !sim.configure(m.settings)) return fail(ws,'Ugyldig spiltype eller bane.');
    if(browserAuthority){
      room.run=(room.run??0)+1;
      room.relayState=null;
      room.relayAt=performance.now();
      room.waitingForHost=false;
      sim.phase=sim.settings.mode==='course'?'countdown':'free';
      roster(room);
      authority(room,'start',{settings:sim.settings,env:sim.env,players:authorityPlayers(room),draft:m.draft,harbour:room.harbour||[]});
      log('start',room,p,{phase:sim.phase,authority:'browser'});
      return;
    }
    try { sim.start(room.players,m.draft); }
    catch (err) { sim.settings=previous; return fail(ws,err.message,'course'); }
    log('start',room,p,{ phase:sim.phase });
  } else {
    resetLobby(room);
  }
  roster(room);
  snapshot(room);
}

// Rooms and addresses nobody has used for a while.
function sweep() {
  const now=Date.now();
  for (const [ip,times] of attempts) if (now-times.at(-1)>60000) attempts.delete(ip);
  for (const room of rooms.values()) {
    if (room.sim.phase!=='lobby' || now-room.updated<LOBBY_TTL) continue;
    closeRoom(room,'Lobbyen er udløbet.');
  }
}

// A host that loses its transport retains its seat for the reconnect window.
function watchHosts() {
  const now=performance.now();
  for(const room of rooms.values()){
    if(room.sim.phase==='lobby')continue;
    if(room.relayState&&now-room.relayAt>2500)waitForHost(room,true);
    if(now-room.relayAt<45000)continue;
    resetLobby(room);
    roster(room);
    emit(room,{type:'authority-status',waiting:false,message:'Værtens sejlads er stoppet. Start igen fra lobbyen.'});
  }
}

return { rooms,handle,disconnect,closeRoom,roster,snapshot,fail,sweep,watchHosts,readControl };
});
