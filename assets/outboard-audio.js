/* Sound of the fast motor craft: the RIB's two V8 outboards, the pair of old V8s
 * in the wooden boat, and the jetski's engine and pump. The engines themselves
 * are in engine-voice.js and what they do to the water in propeller-audio.js.
 * Here are the pump, the jetski's bucket, the hiss of a planing bottom, and the horn. Its slaps on the
 * waves are in hull-audio.js with those of all the others.
 */
(function(global){
'use strict';
const RATE=22050;
// The RIB sends her exhaust out through the hub, deep under water while she
// runs. The old boat's pipes end at the waterline.
const VOICES={
 rib:{engine:'rib',engines:2,full:6300,level:1},
 jetski:{engine:'jet',engines:1,full:8000,level:.92,pump:true},
 mahogni:{engine:'riva',engines:2,full:4800,level:1},
 // One small twin on the transom of the inflatable, under a hand.
 gummi:{engine:'twin',engines:1,full:6000,level:.8},
 speedboat:{engine:'v8',engines:1,full:4800,level:.9},
 // Two supercharged racing V8s with open pipes: the V8 loops, harsher and
 // louder than in any other boat, with the blower's whine, hard spitting when
 // the gas is shut and the two engines a little out of step.
 racerkat:{engine:'v8',engines:2,full:5300,level:1,detune:.018,
  tune:{level:1.2,tone:[420,1050],quiet:.85,roar:1.5,heavy:12,bite:5,growl:12,sub:.08,rough:[.46,.26],pops:2.8,blower:{order:9,level:.05}}},
 // One big V8 boxed in under the aft seats, through a muffler: the same V8
 // loops as the racing catamaran's, but low, smooth and with hardly a pop.
 wakeboard:{engine:'v8',engines:1,full:5600,level:.82,
  tune:{tone:[190,380],quiet:.78,roar:.55,heavy:13,bite:0,growl:9,sub:.085,rough:[.20,.07],pops:.3}},
 // Two big diesels below the salon floor: the ferry's slow six.
 sportsfisker:{engine:'six',engines:2,full:2300,level:1},
 // The Minijet has a water scooter's engine, smaller than the jetski's.
 minijet:{engine:'jet',engines:1,full:7000,level:.78,pump:true}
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
 let graph=null,voices=null,boat=null,connected=false,quietAt=0;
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
   const seat=voices.engines<2?0:i?.28:-.28,engine=new global.TackEngineVoice.EngineVoice(ctx,pan(output,seat),voices.engine,i,voices.tune);
   return {engine,prop:new global.TackPropAudio.PropVoice(ctx,pan(wet,seat),boat,engine,i,pan(output,seat))};
  });
  const n=rush(),water=gain(wet),waterTone=filter('lowpass',600,.6,water);
  const noise=loop(n,waterTone);
  // The pump's blades sing. When it draws air they howl, and the air hisses in.
  let pump=null,bucket=null;
  if(voices.pump){const spill=gain(wet),mouth=filter('bandpass',480,.7,spill),slop=gain(mouth,1),lap=gain(slop.gain,.45),other=gain(slop.gain,.3);noise.connect(slop);tone('sine',5.3,lap);tone('sine',8.7,other);bucket={spill,mouth,was:null,moved:0};const sing=gain(output),body=filter('bandpass',900,1.1,sing),suck=gain(output),throat=filter('bandpass',1600,2.6,suck);noise.connect(throat);pump={sing,body,suck,throat,blades:tone('triangle',300,body),over:tone('sine',150,body)};}
  const horn=gain(call),bell=filter('lowpass',1700,.9,horn),hornLow=tone('sawtooth',392,bell),hornHigh=tone('sawtooth',494,bell);
  return {outlets,engines,pump,bucket,water,waterTone,horn,hornLow,hornHigh,sources,nodes};
 }
 const to=(param,value,seconds,t=ctx.currentTime)=>param.setTargetAtTime(value,t,seconds),ease=global.TackSoundBank.ease();
 // Fade out, then take the graph off the output so it costs nothing at all.
 function silence(t){
  if(!connected)return;
  if(!quietAt){for(const o of graph.outlets)to(o.gain,0,.05,t);quietAt=t+.4;}
  else if(t>=quietAt){for(const o of graph.outlets)o.disconnect();connected=false;quietAt=0;}
 }
 function update(state,volume){
  const t=ctx.currentTime,own=VOICES[state?.boatId],m=own?state.motor:null,on=clamp(number(volume));
  if(!m?.engines||!on)return silence(t);
  if(own!==voices){stop();voices=own;boat=state.boatId;}
  graph??=build();
  if(!connected){for(const o of graph.outlets){o.gain.cancelScheduledValues(t);o.gain.setValueAtTime(0,t);o.connect(o.target);}connected=true;}
  quietAt=0;
  const g=graph,speed=Math.hypot(number(state.vx),number(state.vy));
  for(const o of g.outlets)to(o.gain,on,.08);
  g.engines.forEach(({engine,prop},i)=>{
   const e=m.engines[i],rpm=number(e.shown??e.rpm)*(1-(voices.detune||0)*i),wet=clamp(number(e.wet??1)),under=clamp(number(e.under??wet)),exhaust=e.exhaust,volume=voices.level*(i?.86:1);
   // An engine with nothing to push races, but it does not roar as under load.
   // In gear at low revs the propeller drags on her, astern more than ahead.
   const strain=!e.gear||voices.pump&&e.gear>0?0:(e.gear<0?1:.7)*wet*smooth(200,600,rpm);
   engine.update({rpm,load:number(e.load)*(e.gear===0?1:mix(.45,1,wet)),exhaust,cut:!!e.cut,volume,gear:voices.pump?undefined:e.gear,strain:strain*(1-smooth(.25,.65,rpm/voices.full))},t);
   prop.update({rpm,full:voices.full,gear:e.gear,order:Math.abs(number(e.order??e.gear))<.04?0:e.order??e.gear,bite:e.gear,gas:e.order,under,wet,exhaust:number(exhaust??0),thrust:e.thrust,volume,kick:m.kick??null},t);
   if(g.pump){
    const p=g.pump,turns=clamp(rpm/voices.full,0,1.1),dry=(1-wet)*smooth(.16,.5,turns),note=rpm/60*3;
    ease(p.blades.frequency,note,.03,t);ease(p.over.frequency,note*.503,.03,t);ease(p.body.frequency,note*mix(1.1,2.2,dry),.05,t);
    // The bucket turns the jet down and forward. Halfway it spills both ways
    // and she stands still; right down the water boils back under the hull.
    const b=g.bucket,where=clamp(number(m.bucket??1),-1,1),down=(1-where)/2,run=smooth(120,420,rpm)*volume;
    if(b.was!==null)b.moved=Math.max(Math.abs(where-b.was)*9,b.moved*.82);b.was=where;
    ease(b.spill.gain,run*wet*(down*(.20+.50*down+1.1*turns*(.3+down))+Math.min(.45,b.moved)),.06,t);ease(b.mouth.frequency,mix(760,330,down)+500*turns,.08,t);
    ease(p.sing.gain,((.015+.025*turns)*smooth(.15,.7,turns))*(1-.5*down)+.14*dry*turns,.05,t);ease(p.suck.gain,.95*dry*turns,.045,t);ease(p.throat.frequency,mix(700,1500,turns),.06,t);
   }
  });
  // Water along the bottom: nothing at rest, a hiss over the hump, and loud on
  // the plane. In the air it stops at once.
  const wet=smooth(.2,2.2,number(m.wetArea)),wanted=(.10*smooth(1,5,speed)+.62*smooth(5,27,speed))*wet;
  ease(g.water.gain,wanted,wanted?.09:.04,t);ease(g.waterTone.frequency,420+14*speed,.2,t);
  const horn=number(m.horn)>=1;
  ease(g.horn.gain,horn?.16:0,horn?.02:.05,t);ease(g.hornLow.frequency,horn?392:380,.04,t);ease(g.hornHigh.frequency,horn?494:480,.04,t);
 }
 function stop(){
  if(!graph)return;
  for(const {engine,prop} of graph.engines){prop.stop();engine.stop();}
  for(const source of graph.sources)source.stop();
  for(const node of [...graph.sources,...graph.nodes])node.disconnect();
  graph=null;connected=false;quietAt=0;
 }
 return {update,stop};
}
global.TackOutboardAudio={create,VOICES};
})(globalThis);
