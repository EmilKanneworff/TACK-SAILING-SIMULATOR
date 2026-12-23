/* Sound of the motor ferry, synthesised without samples. The diesel is one
 * looped buffer whose playback rate follows the shaft, so firing frequency
 * and overtones move together at the cost of a single source node.
 */
(function(){
'use strict';
const IDLE=650,FULL=2500,CYLINDERS=6,BOLLARD=15900;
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
// Eight working cycles at idle. No two cylinders fire quite alike, and each
// stroke comes a little early or late. The tail wraps, so the loop is seamless.
function diesel(){
 const rate=22050,cycles=8,cycle=Math.round(rate*120/IDLE),out=new Float32Array(cycle*cycles),noise=random(4711);
 const strength=[1,.84,.95,1.08,.8,.97],tail=Math.round(rate*.11);
 for(let k=0;k<cycles*CYLINDERS;k++){
  const at=Math.round((k+noise()*.03)*cycle/CYLINDERS),power=strength[k%CYLINDERS]*(1+noise()*.09);
  let rattle=0;
  for(let i=0;i<tail;i++){
   const t=i/rate,push=1-Math.exp(-t*900);
   rattle+=.35*(noise()-rattle);
   const v=push*(Math.exp(-t*42)*Math.sin(2*Math.PI*47*t)+.42*Math.exp(-t*75)*Math.sin(2*Math.PI*118*t+.5)+.30*Math.exp(-t*170)*rattle);
   out[(at+i+out.length)%out.length]+=power*v;
  }
 }
 return normalise(out,rate);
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

function create(ctx,destination){
 let graph=null,connected=false,quietAt=0,last=null,movedAt=-1;
 function build(){
  const sources=[],nodes=[];
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);nodes.push(g);return g;};
  const filter=(type,frequency,q,to)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to);nodes.push(f);return f;};
  const run=(node,...to)=>{for(const target of to)node.connect(target);node.start();sources.push(node);return node;};
  const tone=(type,frequency,to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;return run(o,to);};
  const output=ctx.createGain();output.gain.value=0;nodes.push(output);
  const engine=gain(output),engineTone=filter('lowpass',190,.8,engine);
  const growl=gain(output),growlTone=filter('bandpass',330,.9,growl);
  const d=diesel(),motor=run(loop(ctx,d.samples,d.rate),engineTone,growlTone);
  const thruster=gain(output),thrusterTone=filter('bandpass',210,.8,thruster);
  const clunk=gain(output),clunkTone=filter('lowpass',150,3,clunk);
  const n=rumble();run(loop(ctx,n.samples,n.rate),thrusterTone,clunkTone);
  const whine=gain(output),whineTone=tone('triangle',300,whine);
  const pump=gain(output),pumpTone=tone('sawtooth',98,filter('lowpass',420,1.2,pump));
  // Two horns a major third apart.
  const horn=gain(output),bell=filter('lowpass',760,1.1,horn);
  const hornLow=tone('sawtooth',116.5,bell),hornHigh=tone('sawtooth',146.8,bell);
  return {output,engine,engineTone,growl,growlTone,motor,thruster,thrusterTone,clunk,whine,whineTone,pump,pumpTone,horn,hornLow,hornHigh,sources,nodes};
 }
 function to(param,value,seconds,t=ctx.currentTime){param.setTargetAtTime(value,t,seconds);}
 // Fade out, then take the graph off the output so it costs nothing at all.
 function silence(t){
  if(!connected)return;
  if(!quietAt){to(graph.output.gain,0,.05,t);quietAt=t+.4;}
  else if(t>=quietAt){graph.output.disconnect();connected=false;quietAt=0;}
 }
 function strike(t,force){
  const g=graph.clunk.gain;
  g.cancelScheduledValues(t);to(g,force,.004,t);to(g,0,.085,t+.02);
 }
 function update(state,volume){
  const t=ctx.currentTime,m=state?.boatId==='ferry'?state.motor:null,on=clamp(number(volume),0,1);
  const before=last,ramp=clamp(number(m?.ramp),0,1);
  last=m?{ramp,moored:m.moored||null}:null;
  if(!m||!on)return silence(t);
  graph??=build();
  if(!connected){graph.output.gain.cancelScheduledValues(t);graph.output.gain.setValueAtTime(0,t);graph.output.connect(destination);connected=true;}
  quietAt=0;
  const g=graph;
  to(g.output.gain,on,.08);
  const shaft=clamp(Math.abs(number(m.shaft)),0,1),order=clamp(Math.abs(number(m.throttle)),0,1);
  const push=clamp(Math.abs(number(m.thrust))/BOLLARD,0,1),load=clamp(.75*push+.5*Math.max(0,order-shaft),0,1);
  const time=number(state.time),hunt=1+(1-shaft)*(.010*Math.sin(time*2.3)+.006*Math.sin(time*5.9));
  to(g.motor.playbackRate,Math.max(IDLE,FULL*shaft)/IDLE*hunt,.18);
  to(g.engine.gain,.55+.25*shaft+.30*load,.25);
  to(g.engineTone.frequency,170+260*shaft+330*load,.3);
  to(g.growl.gain,.05+.55*load*load+.12*shaft,.3);
  to(g.growlTone.frequency,260+240*shaft,.3);
  const bow=clamp(Math.abs(number(m.bow)),0,1);
  to(g.thruster.gain,.50*smooth(bow),.12);
  to(g.thrusterTone.frequency,130+190*bow,.15);
  to(g.whine.gain,.055*smooth(bow),.12);
  to(g.whineTone.frequency,150+290*bow,.2);
  if(before&&before.ramp!==ramp)movedAt=t;
  const moving=movedAt>=0&&t-movedAt<.15;
  to(g.pump.gain,moving?.11:0,moving?.12:.07);
  to(g.pumpTone.frequency,moving?(number(m.rampOrder)?92:104):70,.25);
  if(before&&before.ramp<1&&ramp===1)strike(t,1.5);
  else if(before&&before.ramp>0&&ramp===0)strike(t,.8);
  else if(before&&!before.moored&&last.moored)strike(t,1);
  // The air pressure builds for a moment, and the pitch rises with it.
  const horn=number(m.horn)>=1;
  to(g.horn.gain,horn?.32:0,horn?.07:.11);
  to(g.hornLow.frequency,horn?116.5:112,.09);
  to(g.hornHigh.frequency,horn?146.8:141,.09);
 }
 function stop(){
  if(!graph)return;
  for(const source of graph.sources)source.stop();
  for(const node of [...graph.sources,...graph.nodes])node.disconnect();
  graph=null;connected=false;quietAt=0;last=null;movedAt=-1;
 }
 return {update,stop};
}
globalThis.TackFerryAudio={create};
})();
