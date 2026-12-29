/* What the key sounds like beside the engine's own voice: the starter, the
 * compression strokes, the catch, and at the end the last cough. The logic is
 * the same for every boat, and every stroke is cut from the loop her own engine
 * idles with (engine-voice.js), so the crank runs straight into her own idle.
 * Only the starter motor itself is one recording for all, pitched to the size of
 * the engine. Worked out from the same timeline (simulation/ignition.js) as the
 * revs and the shaking, so they cannot drift apart.
 */
(function(global){
'use strict';
const RATE=22050,TAU=Math.PI*2;
// starter: how fast the starter recording is played. thud: the weight of a
// stroke, Hz, where her own voice is not here. peak: the loudest it gets, below
// full scale so that it never clips on top of the engine.
const HEARD={
 outboard:{starter:1.12,thud:78,peak:.46},v8:{starter:.8,thud:52,peak:.45},jet:{starter:1.3,thud:105,peak:.42},
 ferry:{starter:.66,thud:40,peak:.5},aux:{starter:.95,thud:66,peak:.42}
};
// The engine voice of each boat, as outboard-audio.js, ferry-audio.js and the
// small diesel of the sailing boats use them.
const VOICE={rib:'rib',jetski:'jet',minijet:'jet',mahogni:'riva',gummi:'twin',speedboat:'v8'};
const voiceOf=s=>VOICE[s.boatId]||(global.SailingFerry?.isFerry(s.boatId)?s.motor?.voice||'six':'four');
// Plays a loop from `from` seconds on, at `pitch` times its own speed.
const reader=(own,pitch,rate,from=0)=>{const n=own.samples.length;let at=from*own.rate%n;return ()=>{const i=Math.floor(at),f=at-i,v=own.samples[i]*(1-f)+own.samples[(i+1)%n]*f;at=(at+pitch*own.rate/rate)%n;return v;};};
// Where her loudest firings lie in the loop, seconds, the strongest first.
function strokes(own){
 const win=Math.round(own.rate*.012),all=[];
 for(let i=0;i+win<=own.samples.length;i+=win){let p=0;for(let j=i;j<i+win;j++)p+=own.samples[j]**2;all.push([p,i/own.rate]);}
 const found=[];
 for(const [,at] of all.sort((a,b)=>b[0]-a[0])){if(found.every(x=>Math.abs(x-at)>.08))found.push(at);if(found.length>5)break;}
 let top=0;for(const v of own.samples)top=Math.max(top,Math.abs(v));
 return {at:found,scale:1/(top||1)};
}
// voice: {own:{samples,rate}, starter:{samples,rate}}, either may be missing.
function render(kind,off,engines=1,rate=RATE,voice={}){
 const I=global.TackIgnition,k=I.KINDS[kind],h=HEARD[kind],{own,starter}=voice,out=new Float32Array(Math.ceil(I.length(kind,off,engines)*rate));
 let seed=4099;const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};
 const hits=own&&strokes(own);
 for(let e=0;e<engines;e++){
  const from=Math.round(e*k.gap*(off?.25:1)*rate),level=e?.85:1;
  const add=(at,seconds,wave)=>{const a=from+Math.round(at*rate),n=Math.round(seconds*rate);for(let i=0;i<n&&a+i<out.length;i++)if(a+i>=0)out[a+i]+=level*wave(i/rate);};
  // One stroke: a short cut of her own idle round a firing, or else a low tone
  // that sags, with a little dirt on top.
  let turn=0;
  const thud=(at,force,pitch=1,decay=.07)=>{
   let low=0;const read=hits&&reader(own,pitch,rate,Math.max(0,hits.at[turn++%hits.at.length]-.008));
   add(at,decay*5,t=>{low+=.12*(noise()-low);const env=force*Math.min(1,t*600)*Math.exp(-t/decay),tone=Math.sin(TAU*h.thud*pitch*t*(1-t*.8));
    return env*(read?1.6*hits.scale*read()+.45*tone:tone+1.4*low);});
  };
  const click=(at,force)=>{let was=0;add(at,.03,t=>{const n=noise(),high=n-was;was=n;return force*high*Math.exp(-t/.005);});};
  if(off){
   click(0,.12);
   thud(k.cough,.5,.85,.09);
   thud(k.stop*.92,.34,.6,.12);
   // Something loose rattles as she rocks to rest.
   for(let i=1;i<4;i++)click(k.stop*.92+i*.055,.10/i);
   continue;
  }
  // The solenoid, then the starter, straining over each compression, with her
  // own engine being dragged round under it.
  click(0,.3);
  const motor=starter&&reader(starter,h.starter,rate),dragged=own&&reader(own,.55,rate);let hiss=0;
  add(0,k.crank+.06,t=>{
   const push=.35+1.3*Math.max(0,Math.sin(TAU*k.beat*t))**2,spin=Math.min(1,t/.02)*Math.min(1,(k.crank+.06-t)/.06);
   hiss+=.12*(noise()-hiss);
   return spin*push*((motor?.45*motor():.2*hiss)+(dragged?.22*hits.scale*dragged():0));
  });
  for(let n=0;(n+.25)/k.beat<k.crank-.08;n++)thud((n+.25)/k.beat,.34,.8,.055);
  for(const f of k.fires)thud(f,.5,1,.06);
  // She catches: the big blow, and her own note racing up into the flare.
  thud(k.crank,.9,.7,.15);click(k.crank+.07,.12);
  if(own){let phase=Math.floor((hits.at[0]||0)*own.rate);
   add(k.crank,.8,t=>{const v=own.samples[Math.floor(phase)%own.samples.length];phase+=(.8+.9*Math.min(1,t/.25))*own.rate/rate;return .5*hits.scale*v*Math.min(1,t/.03)*Math.exp(-Math.max(0,t-.2)/.2);});}
 }
 let top=0;
 for(let i=0;i<out.length;i++){out[i]=Math.tanh(out[i]*1.3);top=Math.max(top,Math.abs(out[i]));}
 const scale=top?h.peak/top:0;
 for(let i=0;i<out.length;i++)out[i]*=scale;
 return out;
}
// How many engines of this boat answer the key.
const enginesOf=s=>s.motor?.diesels?.length||(s.boatId==='ferry'?2:s.motor?.engines?.length||1);
const BASE=global.document?.currentScript?.src?.replace(/engine-start-audio\.js.*$/,'sound/');
function create(ctx,destination){
 const made=new Map(),gain=ctx.createGain();gain.gain.value=0;gain.connect(destination);
 let starter=null;
 if(BASE)fetch(BASE+'key-krank.mp3').then(r=>r.arrayBuffer()).then(a=>ctx.decodeAudioData(a)).then(b=>starter={samples:b.getChannelData(0),rate:b.sampleRate}).catch(()=>{});
 // The loop her engine idles with: the recording where there is one.
 function ownVoice(kind){
  const Bank=global.TackSoundBank,real=global.TackEngineVoice?.HEARD[kind]?.real?.[0];
  if(real){const c=Bank.get(real.name);if(!c){Bank.load(ctx,real.name);return null;}
   const a=Math.round(Bank.START*c.buffer.sampleRate);return {samples:c.buffer.getChannelData(0).subarray(a,a+Math.round(c.loop*c.buffer.sampleRate)),rate:c.buffer.sampleRate};}
  const l=global.TackEngineVoice?.loopsOf(ctx,kind).layers?.[0];if(!l)return null;
  const rate=l.buffer.sampleRate,a=Math.round(l.start*rate);return {samples:l.buffer.getChannelData(0).subarray(a,a+Math.round(l.loop*rate)),rate};
 }
 let playing=null;
 function stop(){if(playing?.source){try{playing.source.stop();}catch{}playing.source.disconnect();}playing=null;}
 function update(state,volume){
  const key=state?.motor?.key||state?.gear?.engine?.key;
  gain.gain.setTargetAtTime(Math.max(0,Math.min(1,Number(volume)||0)),ctx.currentTime,.02);
  // A start that has run out is left to ring; another boat cuts it off.
  if(playing&&playing.boat!==state?.boatId)stop();
  // Her own loop is asked for before the key is turned.
  const own=state?.motor||state?.gear?ownVoice(voiceOf(state)):null;
  if(!key)return;
  if(playing&&playing.off===key.off&&key.t>=playing.t-.2){playing.t=key.t;return;}
  stop();
  const kind=global.TackIgnition.kindOf(state.boatId),engines=enginesOf(state),name=[state.boatId,key.off,engines,!!own,!!starter].join();
  let buffer=made.get(name);
  if(!buffer){const samples=render(kind,key.off,engines,RATE,{own,starter});buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);made.set(name,buffer);}
  playing={boat:state.boatId,off:key.off,t:key.t,source:null};
  if(key.t>=buffer.duration)return;
  playing.source=ctx.createBufferSource();playing.source.buffer=buffer;playing.source.connect(gain);playing.source.start(0,key.t);
 }
 return {update,stop};
}
global.TackStartAudio={create,render,voiceOf,HEARD};
})(globalThis);
