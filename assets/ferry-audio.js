/* Sound of the motor ferry: two heavy six-cylinder diesels, each at the revs its
 * own counter shows (engine-voice.js), the gearbox, the propeller, the thruster,
 * the gate and the horn. A single diesel with a shaft may borrow the voice.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,IDLE=650,FULL=2500,BOLLARD=15900;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0;
const smooth=x=>{x=clamp(x,0,1);return x*x*(3-2*x);};
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};}

function loop(ctx,samples,rate){
 const buffer=ctx.createBuffer(1,samples.length,rate);
 buffer.copyToChannel(samples,0);
 const node=ctx.createBufferSource();
 node.buffer=buffer;node.loop=true;
 return node;
}
function rumble(){
 const rate=22050,out=new Float32Array(rate*2),noise=random(90210);
 let low=0;
 for(let i=0;i<out.length;i++){const n=noise();low=.97*low+.03*n;out[i]=.5*n+low*3;}
 return normalise(out,rate);
}
function normalise(samples,rate){
 let mean=0,power=0;
 for(const v of samples)mean+=v/samples.length;
 for(const v of samples)power+=(v-mean)**2/samples.length;
 const gain=.25/Math.sqrt(power);
 for(let i=0;i<samples.length;i++)samples[i]=(samples[i]-mean)*gain;
 return {samples,rate};
}

// water, around: where the sound of water and of the horn goes, if they have
// a volume of their own.
function create(ctx,destination,{water:sea=destination,around=destination}={}){
 let graph=null,connected=false,quietAt=0,last=null,movedAt=-1,blowing=false,real=false;
 const lone=[{rpm:IDLE,load:0}];
 function build(count,kind,water){
  const sources=[],nodes=[],dial=(param,value)=>new Bank.Knob(param,value,0);
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);nodes.push(g);return g;};
  const filter=(type,frequency,q,to)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to);nodes.push(f);return f;};
  const run=(node,...to)=>{for(const target of to)node.connect(target);node.start();sources.push(node);return node;};
  const tone=(type,frequency,to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;return run(o,to);};
  const outlet=target=>{const g=ctx.createGain();g.target=target;g.level=dial(g.gain,0);nodes.push(g);return g;},output=outlet(destination),wet=outlet(sea),call=outlet(around),outlets=[output,wet,call];
  // Port and starboard. The far one is a little fainter, so they never cancel out.
  const engines=Array.from({length:count},(_,i)=>{
   let side=output;if(count>1&&ctx.createStereoPanner){side=ctx.createStereoPanner();side.pan.value=i?.3:-.3;side.connect(output);nodes.push(side);}
   return new global.TackEngineVoice.EngineVoice(ctx,side,kind,i);
  });
  // One slow propeller for the ferry, and a small one for a sailing boat's engine.
  const prop=water?new global.TackPropAudio.PropVoice(ctx,wet,water,engines[0],0,output):null;
  const thruster=gain(wet),thrusterTone=filter('bandpass',210,.8,thruster);
  const clunk=gain(output),clunkTone=filter('lowpass',150,3,clunk);
  // On deck every loose thing answers the engines, once for each firing.
  const rattle=gain(output),plate=filter('bandpass',1750,1.6,rattle),shake=gain(plate,.28);
  engines.forEach((engine,i)=>{const o=ctx.createOscillator(),turn=gain(o.frequency,1/20),depth=gain(shake.gain,.30);o.type='triangle';o.frequency.value=0;engine.drive.connect(turn);o.connect(depth);o.start();sources.push(o);});
  const n=rumble();run(loop(ctx,n.samples,n.rate),thrusterTone,clunkTone,shake);
  const whine=gain(output),whineTone=tone('triangle',300,whine);
  const pump=gain(output),pumpTone=tone('sawtooth',98,filter('lowpass',420,1.2,pump));
  // Two horns a major third apart.
  const horn=gain(call),bell=filter('lowpass',760,1.1,horn);
  const blast=new Bank.Bed(ctx,'horn',call),storm=new Bank.Bed(ctx,'faerge-storm',wet);
  const hornLow=tone('sawtooth',116.5,bell),hornHigh=tone('sawtooth',146.8,bell);
  const dials=Object.fromEntries(Object.entries({thruster:thruster.gain,thrusterTone:thrusterTone.frequency,whine:whine.gain,whineTone:whineTone.frequency,pump:pump.gain,pumpTone:pumpTone.frequency,horn:horn.gain,hornLow:hornLow.frequency,hornHigh:hornHigh.frequency}).map(([name,param])=>[name,dial(param)]));
  return {outlets,kind,water,engines,prop,clunk,blast,storm,dials,rattle:new Bank.Knob(rattle.gain,0,.03),sources,nodes};
 }
 function to(param,value,seconds,t=ctx.currentTime){param.setTargetAtTime(value,t,seconds);}
 // Fade out, then take the graph off the output so it costs nothing at all.
 function silence(t){
  if(!connected)return;
  if(!quietAt){for(const o of graph.outlets)o.level.to(0,.05,t);quietAt=t+.4;}
  else if(t>=quietAt){for(const o of graph.outlets)o.disconnect();connected=false;quietAt=0;}
 }
 function strike(t,force,late=0){
  const g=graph.clunk.gain;t+=late;
  g.cancelScheduledValues(t);to(g,force,.004,t);to(g,0,.085,t+.02);
 }
 // aboard: heard on her own deck. waves: height of the sea, m.
 function update(state,volume,aboard=false,waves=0){
  const t=ctx.currentTime,m=state&&global.SailingFerry.isFerry(state.boatId)?state.motor:null,on=clamp(number(volume),0,1);
  const before=last,ramp=clamp(number(m?.ramp),0,1);
  const gear=Math.sign(number(m?.throttle));
  last=m?{ramp,moored:m.moored||null,gear}:null;
  if(!m||!on)return silence(t);
  const all=m.diesels||lone,kind=m.voice||'six';
  // The propeller is heard by how she is driven, as the boat's own data has it.
  const water=m.water??(m.diesels?global.SailingBoats?.CONFIGS[state.boatId]?.azimuth?'pods':'ferry':null);
  if(graph&&(graph.kind!==kind||graph.water!==water||graph.engines.length!==all.length)){const keep=last;stop();last=keep;}
  graph??=build(all.length,kind,water);
  if(!connected){for(const o of graph.outlets){o.gain.cancelScheduledValues(t);o.gain.setValueAtTime(0,t);o.level.last=0;o.connect(o.target);}connected=true;}
  quietAt=0;
  const g=graph,k=g.dials;
  // While the horn sounds, engines and water give way to it, as ears do.
  const give=number(m.horn)>=1&&m.diesels?.4:1,[machine,sea,call]=g.outlets;
  machine.level.to(on*give,.08,t);sea.level.to(on*give,.08,t);call.level.to(on,.08,t);
  const shaft=clamp(Math.abs(number(m.shaft)),0,1),order=clamp(Math.abs(number(m.throttle)),0,1);
  const push=clamp(Math.abs(number(m.thrust))/BOLLARD,0,1);
  if(all===lone){lone[0].rpm=Math.max(IDLE,FULL*shaft);lone[0].load=clamp(.1+.65*push+.5*Math.max(0,order-shaft),0,1);}
  // In gear at low revs the propeller drags on her, astern more than ahead.
  const way=shaft>.03?Math.sign(m.shaft):0,strain=(way<0?1:way?.6:0)*(1-smooth((shaft-.3)/.4));
  all.forEach((e,i)=>g.engines[i].update({rpm:number(e.shown??e.rpm),load:number(e.load),exhaust:e.exhaust,volume:all.length>1?(i?.62:.74):1.25,strain,gear},t,.05));
  if(g.prop){const e=all[0];g.prop.update({rpm:number(e.shown??e.rpm),full:m.full||FULL,gear:way,order:gear,bite:m.water==='sail'?(shaft>=.10?Math.sign(m.shaft):0):gear,gas:order,under:number(m.under??e.under??1),exhaust:number(e.exhaust??0),thrust:m.thrust,kick:m.kick??(m.water==='sail'?undefined:null)},t);}
  // The clutch takes hold, or lets go.
  if(before&&before.gear!==gear)strike(t,gear?1.1:.55,.03);
  const bow=clamp(Math.abs(number(m.bow)),0,1);
  // A sailing boat's is small and electric. Lifted clear by a wave it only whines.
  const dry=1-clamp(number(m.bowWet??1),0,1),small=m.voice==='four'?1.35:1;
  k.thruster.to(.50*smooth(bow)*(1-dry),.12,t);
  k.thrusterTone.to((130+190*bow)*small,.15,t);
  k.whine.to(.055*smooth(bow),.12,t);
  k.whineTone.to((150+290*bow)*small*(1+.15*dry),.2,t);
  if(before&&before.ramp!==ramp)movedAt=t;
  const moving=movedAt>=0&&t-movedAt<.15;
  k.pump.to(moving?.11:0,moving?.12:.07,t);
  k.pumpTone.to(moving?(number(m.rampOrder)?92:104):70,.25,t);
  if(before&&before.ramp<1&&ramp===1)strike(t,1.5);
  else if(before&&before.ramp>0&&ramp===0)strike(t,.8);
  else if(before&&!before.moored&&last.moored)strike(t,1);
  // The air pressure builds for a moment, and the pitch rises with it.
  const horn=number(m.horn)>=1;
  if(m.diesels)Bank.load(ctx,'horn');
  // One recorded blast, if it is here when she sounds it.
  if(horn&&!blowing)real=!!Bank.get('horn');blowing=horn;
  g.blast.to(horn&&real?(m.diesels?7:2.1):0,horn?1:.97,horn?.05:.10,t);
  k.horn.to(horn&&!real?(m.diesels?.75:.32):0,horn?.07:.11,t);
  if(m.diesels){
   const load=(number(all[0].load)+number(all[1]?.load))/2,turns=number(all[0].shown)/FULL;
   g.rattle.to(aboard?smooth(turns*8)*.075*(.5+load)*(1.15-.5*turns):0,.2,t);
   g.storm.to(.55*smooth(clamp((number(waves)-.35)/1.3,0,1))*smooth((number(state.wind?.aws)-4)/12)*(aboard?1:.55),aboard?1:.94,.6,t);
  }
  k.hornLow.to(horn?116.5:112,.09,t);
  k.hornHigh.to(horn?146.8:141,.09,t);
 }
 function stop(){
  if(!graph)return;
  graph.prop?.stop();graph.blast.stop();graph.storm.stop();for(const engine of graph.engines)engine.stop();
  for(const source of graph.sources)source.stop();
  for(const node of [...graph.sources,...graph.nodes])node.disconnect();
  graph=null;connected=false;quietAt=0;last=null;movedAt=-1;
 }
 return {update,stop};
}
global.TackFerryAudio={create};
})(globalThis);
