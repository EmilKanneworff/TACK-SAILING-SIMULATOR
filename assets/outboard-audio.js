/* Sound of the fast motor craft: the RIB's two four-stroke outboards, the
 * jetski's one engine and its pump, or a pair of old V8s, the rush of a planing bottom and its slaps
 * against the waves. Synthesised without samples. Each engine is one
 * looped buffer whose playback rate follows its own revolutions, so two of
 * them beat against each other whenever they do not run quite alike.
 */
(function(global){
'use strict';
const RATE=22050;
// Cylinders, the revolutions the loop is made at, full speed, how high the tone
// is, and how many times a turn the gears or the pump's blades sing.
const VOICES={
 // Two V8s, each one in engine-voice.js: the RIB's outboards send their gas out
 // through the hub, and the old boat's pipes end at the waterline.
 rib:{engine:'rib',seeds:[4711,8121],full:6000,level:1},
 jetski:{seeds:[6007],cylinders:4,base:3200,full:8000,pitch:1.5,sing:8,song:.040,level:1.15,breath:1.35},
 mahogni:{engine:'v8',seeds:[3301,9473],full:4800,level:1}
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
// Sixteen working cycles. The exhaust goes out under the water, so each stroke
// is a soft push with a gurgle behind it.
function strokes(seed,{cylinders:CYLINDERS,base,pitch,strength=[1,.86,.97,1.07,.83,.95],hollow=1,edge=.50}){
 const cycles=16,cycle=Math.round(RATE*120/base),out=new Float32Array(cycle*cycles),noise=random(seed);
 const tail=Math.round(RATE*.045*hollow);
 for(let k=0;k<cycles*CYLINDERS;k++){
  const at=Math.round((k+noise()*.035)*cycle/CYLINDERS),power=strength[k%CYLINDERS]*(1+noise()*.12);
  let water=0;
  for(let i=0;i<tail;i++){
   const t=i/RATE,push=1-Math.exp(-t*2600);
   water+=.30*(noise()-water);
   out[(at+i+out.length)%out.length]+=power*push*(Math.exp(-t*120/hollow)*Math.sin(2*Math.PI*150*pitch*t)+edge*Math.exp(-t*190)*Math.sin(2*Math.PI*390*pitch*t+.6)+.55*Math.exp(-t*210)*water);
  }
 }
 return level(out,.25);
}
function rush(){
 const out=new Float32Array(RATE*3),noise=random(5150);
 let low=0,slow=0;
 // Bubbles tear off in gusts, not evenly.
 for(let i=0;i<out.length;i++){const n=noise();low=.96*low+.04*n;slow=.9994*slow+.0006*noise();out[i]=(n*.5+low*2.4)*(1+22*slow);}
 for(let i=0,blend=RATE*.1;i<blend;i++)out[i]=mix(out[out.length-Math.round(blend)+i],out[i],i/blend);
 return level(out.subarray(0,out.length-Math.round(RATE*.1)).slice(),.25);
}

function create(ctx,destination){
 let graph=null,voices=null,connected=false,quietAt=0,slam=0,struckAt=-9;
 function build(){
  const sources=[],nodes=[];
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);nodes.push(g);return g;};
  const filter=(type,frequency,q,to,boost)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;if(boost)f.gain.value=boost;f.connect(to);nodes.push(f);return f;};
  const pan=(to,value)=>{if(!ctx.createStereoPanner)return to;const p=ctx.createStereoPanner();p.pan.value=value;p.connect(to);nodes.push(p);return p;};
  const loop=(samples,...to)=>{const buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);
   const node=ctx.createBufferSource();node.buffer=buffer;node.loop=true;for(const target of to)node.connect(target);node.start(0,0);sources.push(node);return node;};
  const tone=(type,frequency,to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;o.connect(to);o.start();sources.push(o);return o;};
  const output=ctx.createGain();output.gain.value=0;nodes.push(output);
  const engines=voices.seeds.map((seed,i,all)=>{
   const side=pan(output,all.length<2?0:i?.28:-.28);
   if(voices.engine)return new global.TackEngineVoice.EngineVoice(ctx,side,voices.engine,i);
   const body=gain(side),lowpass=filter('lowpass',420,.6,body),hum=filter('peaking',118,1.1,lowpass,7),roar=gain(side),air=filter('bandpass',900,.7,roar),whine=gain(side);
   return {body,hum,lowpass,roar,air,whine,motor:loop(strokes(seed,voices),hum,air),gears:tone('triangle',400,whine)};
  });
  const n=rush(),water=gain(output),waterTone=filter('bandpass',900,.45,water),thump=gain(output),thumpTone=filter('lowpass',150,1.6,thump),splash=gain(output),splashTone=filter('bandpass',2300,.5,splash);
  loop(n,waterTone,thumpTone,splashTone);
  const horn=gain(output),bell=filter('lowpass',1700,.9,horn),hornLow=tone('sawtooth',392,bell),hornHigh=tone('sawtooth',494,bell);
  return {output,engines,water,waterTone,thump,splash,horn,hornLow,hornHigh,sources,nodes};
 }
 const to=(param,value,seconds,t=ctx.currentTime)=>param.setTargetAtTime(value,t,seconds);
 // Fade out, then take the graph off the output so it costs nothing at all.
 function silence(t){
  if(!connected)return;
  if(!quietAt){to(graph.output.gain,0,.05,t);quietAt=t+.4;}
  else if(t>=quietAt){graph.output.disconnect();connected=false;quietAt=0;}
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
  if(own!==voices){stop();voices=own;}
  graph??=build();
  if(!connected){graph.output.gain.cancelScheduledValues(t);graph.output.gain.setValueAtTime(0,t);graph.output.connect(destination);connected=true;}
  quietAt=0;
  const g=graph,time=number(state.time),speed=Math.hypot(number(state.vx),number(state.vy));
  to(g.output.gain,on,.08);
  g.engines.forEach((voice,i)=>{
   const e=m.engines[i];if(voices.engine)return voice.update({rpm:number(e.shown??e.rpm),load:number(e.load),volume:voices.level*(i?.86:1)},t);
   const rpm=Math.max(300,number(e.rpm)),turns=rpm/voices.full,load=clamp(number(e.load)),free=1-clamp(number(e.wet??1));
   const hunt=1+(1-smooth(.12,.35,turns))*(.013*Math.sin(time*(2.1+i*.4))+.008*Math.sin(time*5.7+i))+.0016*Math.sin(time*(.31+i*.17)+i*2);
   to(voice.motor.playbackRate,rpm/voices.base*hunt,.05);
   // The far engine is a little fainter, so the two never cancel out.
   to(voice.body.gain,voices.level*(i?.72:1)*(mix(.33,.58,turns)+.24*load+.25*free*turns),.10);
   to(voice.lowpass.frequency,voices.breath*(240+520*turns+900*load*turns+1500*free*turns),.10);
   to(voice.hum.frequency,voices.pitch*mix(96,190,turns),.15);
   to(voice.roar.gain,(.04+.42*turns*turns*(.35+.65*load))+.35*free*turns,.12);
   to(voice.air.frequency,mix(420,1250,turns),.15);
   to(voice.whine.gain,voices.song*smooth(.2,.8,turns)*(e.gear?1:.3)*(1-.6*free),.15);
   to(voice.gears.frequency,rpm/60*voices.sing,.05);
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
  if(voices.engine)for(const voice of graph.engines)voice.stop();
  for(const source of graph.sources)source.stop();
  for(const node of [...graph.sources,...graph.nodes])node.disconnect();
  graph=null;connected=false;quietAt=0;slam=0;struckAt=-9;
 }
 return {update,stop};
}
global.TackOutboardAudio={create};
})(globalThis);
