/* What the key sounds like beside the engine's own voice: the starter whining
 * and chugging over the compressions, the thud of each stroke that lights, the
 * catch, and at the end the last cough and rock. Worked out from the same
 * timeline (simulation/ignition.js) as the revs and the shaking, so they cannot
 * drift apart. The running engine itself is engine-voice.js.
 */
(function(global){
'use strict';
const RATE=22050,TAU=Math.PI*2;
// whine: the starter's pinion, Hz. thud: the weight of a stroke, Hz.
const HEARD={
 outboard:{whine:620,thud:78,level:.8},v8:{whine:430,thud:52,level:1},jet:{whine:760,thud:105,level:.7},
 ferry:{whine:290,thud:40,level:1.1},aux:{whine:520,thud:66,level:.75}
};
function render(kind,off,engines=1,rate=RATE){
 const I=global.TackIgnition,k=I.KINDS[kind],h=HEARD[kind],out=new Float32Array(Math.ceil(I.length(kind,off,engines)*rate));
 let seed=4099;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};
 for(let e=0;e<engines;e++){
  const from=Math.round(e*k.gap*(off?.25:1)*rate),level=h.level*(e?.85:1);
  const add=(at,seconds,wave)=>{const a=from+Math.round(at*rate),n=Math.round(seconds*rate);for(let i=0;i<n&&a+i<out.length;i++)if(a+i>=0)out[a+i]+=level*wave(i/rate);};
  // A dull blow: a low tone that sags, with a little dirt on top.
  const thud=(at,force,hz=h.thud,decay=.07)=>{let low=0;add(at,decay*5,t=>{low+=.12*(noise()-low);return force*Math.min(1,t*600)*Math.exp(-t/decay)*(Math.sin(TAU*hz*t*(1-t*.8))+1.4*low);});};
  const click=(at,force)=>{let was=0;add(at,.03,t=>{const n=noise(),high=n-was;was=n;return force*high*Math.exp(-t/.005);});};
  if(off){
   click(0,.12);
   thud(k.cough,.42,h.thud*1.1,.09);
   thud(k.stop*.92,.30,h.thud*.7,.11);
   // Something loose rattles as she rocks to rest.
   for(let i=1;i<4;i++)click(k.stop*.92+i*.055,.10/i);
   continue;
  }
  // The solenoid, then the starter: it slows over each compression.
  click(0,.3);
  let phase=0,hiss=0;
  add(0,k.crank+.09,t=>{
   const push=Math.sin(TAU*k.beat*t),gone=Math.max(0,(t-k.crank)/.09),spin=Math.min(1,t/.1);
   phase=(phase+h.whine*spin*(1-.16*push+1.2*gone)/rate)%1;hiss+=.35*(noise()-hiss);
   const tone=Math.sin(TAU*phase)+.55*Math.sin(TAU*2*phase)+.3*Math.sin(TAU*3.01*phase);
   return .11*spin*(1-gone)*(tone*(.75+.25*push)+.7*hiss);
  });
  for(let n=0;(n+.25)/k.beat<k.crank;n++)thud((n+.25)/k.beat,.16,h.thud*1.25,.04);
  for(const f of k.fires)thud(f,.45);
  // She catches: the big blow, and the pinion thrown out of the flywheel.
  thud(k.crank,.6,h.thud*.9,.13);click(k.crank+.07,.16);
 }
 for(let i=0;i<out.length;i++)out[i]=Math.tanh(out[i]);
 return out;
}
// How many engines of this boat answer the key.
const enginesOf=s=>s.motor?.diesels?.length||(s.boatId==='ferry'?2:s.motor?.engines?.length||1);
// Three starters to choose between, cut from real recordings (docs/LYDKILDER.md)
// and tried with ?starter=c1, c2 or c3, on the Mahogni's V8 and the small diesel.
// Without it she plays the one worked out above.
const PICK=new URLSearchParams(global.location?.search||'').get('starter'),CRANK={c1:1.1,c2:1.1,c3:1.4},TRIED=['v8','aux'];
const BASE=global.document?.currentScript?.src?.replace(/engine-start-audio\.js.*$/,'sound/');
if(CRANK[PICK])for(const kind of TRIED){
 // The longer crank moves the catch, so shaking and smoke move with the sound.
 const k=global.TackIgnition.KINDS[kind],more=CRANK[PICK]-k.crank;k.crank+=more;k.fires=k.fires.map(f=>f+more);
}
function create(ctx,destination){
 const made=new Map(),gain=ctx.createGain();gain.gain.value=0;gain.connect(destination);
 // The chosen starter is fetched at once; until it is here the other is heard.
 const real=new Map();
 if(CRANK[PICK]&&BASE)for(const kind of TRIED)for(const way of ['start','stop'])
  fetch(BASE+'key-'+PICK+'-'+kind+'-'+way+'.mp3').then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>real.set(kind+way,b)).catch(()=>{});
 // One recording for each engine, each at its own moment.
 function each(one,kind,off,engines){
  const gap=global.TackIgnition.KINDS[kind].gap*(off?.25:1),late=Math.round(gap*one.sampleRate),all=ctx.createBuffer(1,one.length+late*(engines-1),one.sampleRate),x=all.getChannelData(0),from=one.getChannelData(0);
  for(let e=0;e<engines;e++)for(let i=0;i<from.length;i++)x[e*late+i]+=from[i]*(e?.85:1);
  return all;
 }
 let playing=null;
 function stop(){if(playing?.source){try{playing.source.stop();}catch{}playing.source.disconnect();}playing=null;}
 function update(state,volume){
  const key=state?.motor?.key||state?.gear?.engine?.key;
  gain.gain.setTargetAtTime(Math.max(0,Math.min(1,Number(volume)||0)),ctx.currentTime,.02);
  // A start that has run out is left to ring; another boat cuts it off.
  if(playing&&playing.boat!==state?.boatId)stop();
  if(!key)return;
  if(playing&&playing.off===key.off&&key.t>=playing.t-.2){playing.t=key.t;return;}
  stop();
  const kind=global.TackIgnition.kindOf(state.boatId),engines=enginesOf(state),name=kind+key.off+engines;
  const found=real.get(kind+(key.off?'stop':'start'));
  let buffer=made.get(name+!!found);
  if(!buffer&&found){buffer=each(found,kind,key.off,engines);made.set(name+true,buffer);}
  if(!buffer){const samples=render(kind,key.off,engines,RATE);buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);made.set(name+false,buffer);}
  playing={boat:state.boatId,off:key.off,t:key.t,source:null};
  if(key.t>=buffer.duration)return;
  playing.source=ctx.createBufferSource();playing.source.buffer=buffer;playing.source.connect(gain);playing.source.start(0,key.t);
 }
 return {update,stop};
}
global.TackStartAudio={create,render,HEARD};
})(globalThis);
