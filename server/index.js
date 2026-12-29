'use strict';

const http = require('node:http');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { WebSocketServer } = require('ws');
const { validCode,newCode } = require('./codes');
const protocol = require('../assets/live-protocol');
const { RoomSimulation,Sim,neutral,roomWeather,warm } = require('./room');

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';
const browserAuthority = process.env.TACK_LIVE_AUTHORITY === 'browser';
const MAX_PLAYERS = browserAuthority ? 4 : 6;
const MAX_MESSAGE = browserAuthority ? 128*1024 : 65536;
const MESSAGES_PER_SECOND = 100, MESSAGE_BURST = 400;
const origins = (process.env.TACK_WEB_ORIGINS || '').split(',').map(value=>value.trim()).filter(Boolean);
const id = () => crypto.randomBytes(16).toString('hex');
const build = process.env.RENDER_GIT_COMMIT || process.env.TACK_BUILD || (() => {
  try { return execFileSync('git',['rev-parse','--short','HEAD'],{ encoding:'utf8',stdio:['ignore','pipe','ignore'] }).trim(); }
  catch { return 'local'; }
})();
const identity = { protocol, build, world: Sim.map.version, authority:browserAuthority?'browser':'server',capacity:MAX_PLAYERS };
const log = (event, room, player, details = {}) => console.log(JSON.stringify({
  event, room: room?.id, player: player?.id, ...details
}));
const live = require('../assets/live-rooms')({ Sim,RoomSimulation,neutral,roomWeather,identity,validCode,newCode,id,randomInt:crypto.randomInt,log });
const { rooms,handle,disconnect,closeRoom,roster,snapshot,fail } = live;

const server=http.createServer((req,res)=>{
  if (req.url!=='/health') { res.writeHead(404).end(); return; }
  res.writeHead(200,{ 'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store' });
  res.end(JSON.stringify({ status:'ok',...identity, rooms:rooms.size }));
});
const wss=new WebSocketServer({ noServer:true,maxPayload:MAX_MESSAGE,
  perMessageDeflate:{ threshold:1024,concurrencyLimit:6,zlibDeflateOptions:{level:1} } });
server.on('upgrade',(req,socket,head)=>{
  const origin=req.headers.origin;
  if (origins.length && (!origin || !origins.includes(origin))) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req));
});
wss.on('connection',(ws,req)=>{
  // Only read the proxy's appended address when deployed behind that proxy.
  ws.ip=process.env.TACK_TRUST_PROXY==='1'&&req.headers['x-forwarded-for']
    ?req.headers['x-forwarded-for'].split(',').at(-1).trim():req.socket.remoteAddress;
  ws.alive=true;
  ws.allowance=MESSAGE_BURST;
  ws.allowanceAt=Date.now();
  ws.on('pong',()=>{ws.alive=true;});
  ws.on('message',(data,binary)=>{
    const now=Date.now();
    // A pong can wait behind queued helm input. That input proves the link too.
    ws.alive=true;
    // A stalled network delivers several seconds of ordinary helm input at
    // once. Permit that burst, but hold the sustained rate.
    ws.allowance=Math.min(MESSAGE_BURST,ws.allowance+Math.max(0,now-ws.allowanceAt)*MESSAGES_PER_SECOND/1000);
    ws.allowanceAt=now;
    if (--ws.allowance<0||binary) { ws.close(1008,'For mange eller ugyldige beskeder'); return; }
    try { handle(ws,JSON.parse(data.toString())); }
    catch (err) { log('message-error',ws.room,ws.player,{ error:err.name }); fail(ws,'Ugyldig besked.'); }
  });
  ws.on('close',()=>disconnect(ws));
  ws.on('error',err=>log('socket-error',ws.room,ws.player,{ code:err.code }));
});

setInterval(()=>{
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive=false;
    ws.ping();
  }
  live.sweep();
},10000).unref();

if(browserAuthority)setInterval(live.watchHosts,1000).unref();

// Fixed steps on one process. Collapse obsolete network frames independently
// of the physics tick. A compressed message takes several turns of the event
// loop to unpack, so a server that has fallen behind spends a few milliseconds on
// its mail after every step. Without them the players' helms arrived seconds late.
// Time it cannot make up is dropped: the sea slows down instead of racing on later.
const MAIL_MS=5,MOST_BEHIND_MS=250;
let lastUpdate=performance.now(),debt=0,lastSnapshot=lastUpdate,catchingUp=false;
function advance(){
  const now=performance.now(),dt=Sim.fixedDt*1000;
  debt=Math.min(debt+now-lastUpdate,MOST_BEHIND_MS);
  lastUpdate=now;
  if (debt>=dt) {
    debt-=dt;
    for (const room of rooms.values()) {
      const before=room.sim.phase,finished=room.sim.finished.size;
      try {
        room.sim.step(room.players,now);
        if (before!==room.sim.phase || finished!==room.sim.finished.size) roster(room);
      } catch (err) {
        log('room-error',room,null,{ error:err.name });
        closeRoom(room,'Sessionen er afsluttet efter en fejl i sejladsen.');
      }
    }
  }
  if (now-lastSnapshot>=50) {
    lastSnapshot=now;
    for (const room of rooms.values()) snapshot(room);
  }
  catchingUp=debt>=dt;
  if (catchingUp) {
    const until=performance.now()+MAIL_MS;
    const mail=()=>performance.now()<until?setImmediate(mail):advance();
    setImmediate(mail);
  }
}
if(!browserAuthority)setInterval(()=>{ if(!catchingUp)advance(); },8).unref();

function shutdown(){
  for(const ws of wss.clients)ws.close(1012,'Live-tjenesten genstarter');
  server.close(()=>process.exit(0));
  setTimeout(()=>process.exit(0),1000).unref();
}
process.on('SIGTERM',shutdown);
process.on('SIGINT',shutdown);

if(!browserAuthority)warm();
server.listen(PORT,HOST,()=>log('listening',null,null,{ ...identity,host:HOST,port:server.address().port }));
