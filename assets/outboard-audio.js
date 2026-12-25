/* Sound of the fast motor craft: the RIB's two V8 outboards, the pair of old V8s
 * in the wooden boat, and the jetski's engine and pump. The engines themselves
 * are in engine-voice.js and what they do to the water in propeller-audio.js.
 * Here are the pump, the rush of a planing bottom and its slaps on the waves.
 */
(function(global){
'use strict';
const RATE=22050;
// The RIB sends her exhaust out through the hub, deep under water while she
// runs. The old boat's pipes end at the waterline.
const VOICES={
 rib:{engine:'rib',engines:2,full:6300,level:1},
 jetski:{engine:'jet',engines:1,full:8000,level:.92,pump:true},
 mahogni:{engine:'v8',engines:2,full:4800,level:1}
};
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0,mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};}
function level(samples,rms){
 let mean=0,power=0;
 for(const v of samples)mean+=v/samples.length;
 for(const v of samples)power+=(v-mean)**2/samples.length;
 const gain=rms/Math.sqrt(power);
 for(let i=0;i<samples.length;i++)samples[i]=(samples[i]-mean)*gain;
 return samples;
}
function rush(){
 const out=new Float32Array(RATE*3),noise=random(5150);
 let low=0,slow=0;
 // Bubbles tear off in gusts, not evenly.
 for(let i=0;i<out.length;i++){const n=noise();low=.96*low+.04*n;slow=.9994*slow+.0006*noise();out[i]=(n*.5+low*2.4)*(1+22*slow);}
 for(let i=0,blend=RATE*.1;i<blend;i++)out[i]=mix(out[out.length-Math.round(blend)+i],out[i],i/blend);
 return level(out.subarray(0,out.length-Math.round(RATE*.1)).slice(),.25);
}

// water: where the sound of water goes, if it has a volume of its own.
function create(ctx,destination,{water:sea=destination,around=destination}={}){
 let graph=null,voices=null,boat=null,connected=false,quietAt=0,slam=0,struckAt=-9;
 function build(){
  const sources=[],nodes=[];
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);nodes.push(g);return g;};
  const filter=(type,frequency,q,to,boost)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;if(boost)f.gain.value=boost;f.connect(to);nodes.push(f);return f;};
  const pan=(to,value)=>{if(!value||!ctx.createStereoPanner)return to;const p=ctx.createStereoPanner();p.pan.value=value;p.connect(to);nodes.push(p);return p;};
  const loop=(samples,...to)=>{const buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);
   const node=ctx.createBufferSource();node.buffer=buffer;node.loop=true;for(const target of to)node.connect(target);node.start(0,0);sources.push(node);return node;};
  const tone=(type,frequency,to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;o.connect(to);o.start();sources.push(o);return o;};
  const outlet=target=>{const g=ctx.createGain();g.gain.value=0;g.target=target;nodes.push(g);return g;},output=outlet(destination),wet=outlet(sea),call=outlet(around),outlets=[output,wet,call];
  const engines=Array.from({length:voices.engines},(_,i)=>{
   const seat=voices.engines<2?0:i?.28:-.28,engine=new global.TackEngineVoice.EngineVoice(ctx,pan(output,seat),voices.engine,i);
   return {engine,prop:new global.TackPropAudio.PropVoice(ctx,pan(wet,seat),boat,engine,i)};
  });
  const n=rush(),water=gain(wet),waterTone=filter('bandpass',900,.45,water),thump=gain(wet),thumpTone=filter('lowpass',150,1.6,thump),splash=gain(wet),splashTone=filter('bandpass',2300,.5,splash);
  const noise=loop(n,waterTone,thumpTone,splashTone);
  // The pump's blades sing. When it draws air they howl, and the air hisses in.
  let pump=null;
  if(voices.pump){const sing=gain(output),body=filter('bandpass',900,1.1,sing),suck=gain(output),throat=filter('bandpass',1600,2.6,suck);noise.connect(throat);pump={sing,body,suck,throat,blades:tone('sawtooth',300,body),over:tone('triangle',600,body)};}
  const horn=gain(call),bell=filter('lowpass',1700,.9,horn),hornLow=tone('sawtooth',392,bell),hornHigh=tone('sawtooth',494,bell);
  return {outlets,engines,pump,water,waterTone,thump,splash,horn,hornLow,hornHigh,sources,nodes};
 }
 const to=(param,value,seconds,t=ctx.currentTime)=>param.setTargetAtTime(value,t,seconds);
 // Fade out, then take the graph off the output so it costs nothing at all.
 function silence(t){
  if(!connected)return;
  if(!quietAt){for(const o of graph.outlets)to(o.gain,0,.05,t);quietAt=t+.4;}
  else if(t>=quietAt){for(const o of graph.outlets)o.disconnect();connected=false;quietAt=0;}
 }
 // The bottom meets a wave: a deep blow, and the water it throws falls after.
 function strike(t,force){
  for(const [g,peak,rise,fall] of [[graph.thump.gain,1.5*force,.006,.075],[graph.splash.gain,.34*force,.03,.26]]){
   g.cancelScheduledValues(t);to(g,peak,rise,t);to(g,0,fall,t+rise*4);
  }
 }
 function update(state,volume){
  const t=ctx.currentTime,own=VOICES[state?.boatId],m=own?state.motor:null,on=clamp(number(volume));
  if(!m?.engines||!on){slam=0;return silence(t);}
  if(own!==voices){stop();voices=own;boat=state.boatId;}
  graph??=build();
  if(!connected){for(const o of graph.outlets){o.gain.cancelScheduledValues(t);o.gain.setValueAtTime(0,t);o.connect(o.target);}connected=true;}
  quietAt=0;
  const g=graph,speed=Math.hypot(number(state.vx),number(state.vy));
  for(const o of g.outlets)to(o.gain,on,.08);
  g.engines.forEach(({engine,prop},i)=>{
   const e=m.engines[i],rpm=number(e.shown??e.rpm),wet=clamp(number(e.wet??1)),under=clamp(number(e.under??wet)),exhaust=e.exhaust,volume=voices.level*(i?.86:1);
   // An engine with nothing to push races, but it does not roar as under load.
   engine.update({rpm,load:number(e.load)*(e.gear===0?1:mix(.45,1,wet)),exhaust,cut:!!e.cut,volume},t);
   prop.update({rpm,full:voices.full,gear:e.gear,under,wet,exhaust:number(exhaust??0),thrust:e.thrust,volume},t);
   if(g.pump){
    const p=g.pump,turns=clamp(rpm/voices.full,0,1.1),dry=(1-wet)*smooth(.16,.5,turns),note=rpm/60*7;
    to(p.blades.frequency,note,.03);to(p.over.frequency,note*2.01,.03);to(p.body.frequency,note*mix(1.1,1.9,dry),.05);
    to(p.sing.gain,(.020+.05*turns)*smooth(.15,.7,turns)+.17*dry*turns,.05);to(p.suck.gain,.95*dry*turns,.045);to(p.throat.frequency,mix(900,2700,turns),.06);
   }
  });
  // Water along the bottom: nothing at rest, a hiss over the hump, and loud on
  // the plane. In the air it stops at once.
  const wet=smooth(.2,2.2,number(m.wetArea)),wanted=(.10*smooth(1,5,speed)+.62*smooth(5,27,speed))*wet;
  to(g.water.gain,wanted,wanted?.09:.04);to(g.waterTone.frequency,520+38*speed,.2);
  const hit=clamp(number(m.slam)/3.2,0,1.2);
  if(hit>slam+.10&&hit>.14&&t-struckAt>.11){strike(t,hit);struckAt=t;}
  slam=hit>slam?hit:slam*.86;
  const horn=number(m.horn)>=1;
  to(g.horn.gain,horn?.16:0,horn?.02:.05);to(g.hornLow.frequency,horn?392:380,.04);to(g.hornHigh.frequency,horn?494:480,.04);
 }
 function stop(){
  if(!graph)return;
  for(const {engine,prop} of graph.engines){prop.stop();engine.stop();}
  for(const source of graph.sources)source.stop();
  for(const node of [...graph.sources,...graph.nodes])node.disconnect();
  graph=null;connected=false;quietAt=0;slam=0;struckAt=-9;
 }
 return {update,stop};
}
global.TackOutboardAudio={create};
})(globalThis);
