/* Recorded layers of the pickup: the engine starting, idling, pulling and
 * stopping, the alarm when she backs, and the clicks of the winch and the
 * lashings. `sound(name)` gives a decoded recording, or nothing while it is on
 * its way; until then the synthesised pickup is heard alone.
 */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// Engine speed in each loop, and when the engine has caught in the start.
const LOOPS={idle:900,pull:1845},CAUGHT=1.05,TOOTH=2*Math.PI/16,CLICKS=12,CLICK=.12;
// How much of each loop is heard. No loop is played far from its own speed:
// the faster she turns beyond it, the more the synthesised engine carries.
function blend(rpm,load){
 const up=smooth(1080,1500,rpm+250*load),far=.55*smooth(2700,3700,rpm);
 return {idle:Math.cos(up*Math.PI/2),pull:Math.sin(up*Math.PI/2)*(1-far),synth:.34+.66*far*up,rate:{idle:clamp(rpm/LOOPS.idle,.8,1.45),pull:clamp(rpm/LOOPS.pull,.62,1.8)}};
}
function engine(ctx,out,sound){
 let g=null,on=false,since=0,first=true,alarm=null;
 const to=(p,v,s)=>p.setTargetAtTime(v,ctx.currentTime,s);
 const once=(name,level=1)=>{const b=sound('pickup-'+name);if(!b)return 0;const n=ctx.createBufferSource(),e=ctx.createGain();n.buffer=b;e.gain.value=level;n.connect(e).connect(g.tone);n.start();g.once?.gain.gain.setTargetAtTime(0,ctx.currentTime,.05);g.once={gain:e,n};n.onended=()=>e.disconnect();return b.duration;};
 function build(){
  const tone=ctx.createBiquadFilter(),all=ctx.createGain();tone.type='lowpass';tone.frequency.value=9000;tone.Q.value=.5;all.gain.value=1;tone.connect(all).connect(out);
  const run=name=>{const n=ctx.createBufferSource(),e=ctx.createGain();n.buffer=sound('pickup-'+name);n.loop=true;e.gain.value=0;n.connect(e).connect(tone);n.start();return {n,e};};
  return {tone,all,idle:run('idle'),pull:run('pull'),once:null};
 }
 return {
  // Gives the share of the synthesised engine that is still to be heard.
  update(h,rpm,running,astern){
   if(!sound('pickup-idle')||!sound('pickup-pull'))return 1;
   g??=build();const now=ctx.currentTime;
   // She is heard to start when the player comes to her, and when she has stood still.
   if(running!==on){on=running;since=now;if(on)once('start',1.05);else if(!first)once('stop',1.6);}first=false;
   const b=blend(rpm,h.load),caught=on?smooth(CAUGHT,CAUGHT+.75,now-since):0,dry=1-h.pipe,level=.62+.20*h.share+.42*h.load;
   to(g.idle.e.gain,2*caught*b.idle*level,.05);to(g.pull.e.gain,2*caught*b.pull*level,.05);
   to(g.idle.n.playbackRate,b.rate.idle,.05);to(g.pull.n.playbackRate,b.rate.pull,.05);
   // Load opens the engine up; under water it is dull.
   to(g.tone.frequency,(2600+2600*h.share+3800*h.load)*(.10+.90*dry**2),.06);to(g.all.gain,.55+.45*dry,.05);
   // The alarm begins with its beep each time she is put astern.
   if(astern&&on&&!alarm&&sound('back-alarm')){const n=ctx.createBufferSource(),e=ctx.createGain();n.buffer=sound('back-alarm');n.loop=true;e.gain.value=.13;n.connect(e).connect(out);n.start(0,.25);alarm={n,e};}
   else if(alarm&&!(astern&&on)){to(alarm.e.gain,0,.012);alarm.n.stop(now+.08);alarm=null;}
   return on?b.synth*caught:0;
  },
  stop(){alarm?.n.stop();alarm=null;if(g){for(const x of [g.idle.n,g.pull.n,g.once?.n])try{x?.stop();}catch{}g.all.disconnect();}g=null;on=false;first=true;}
 };
}
// Clicks follow the teeth that pass the pawl as the handle turns.
function clicks(sound){
 let last=0,seed=4021;const next=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967296;};
 const play=(ctx,out,at,level,rate=1)=>{const b=sound('winch-clicks');if(!b)return false;last=(last+1+Math.floor(next()*(CLICKS-2)))%CLICKS;const n=ctx.createBufferSource(),e=ctx.createGain();n.buffer=b;n.playbackRate.value=rate*(.97+.06*next());e.gain.value=level*(.8+.35*next());n.connect(e).connect(out);n.start(at,last*CLICK,CLICK);n.onended=()=>e.disconnect();return true;};
 return {play,teeth:(from,to)=>Math.floor(Math.abs(Math.floor(to/TOOTH)-Math.floor(from/TOOTH)))};
}
global.TackPickupRecordings={engine,clicks,blend,LOOPS,CLICKS,CLICK,TOOTH};
})(globalThis);
