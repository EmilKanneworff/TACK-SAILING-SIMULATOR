/* One engine as it is heard. A row of loops of whole working cycles, each at its
 * own number of revolutions, all turned by one and the same drive. The two
 * nearest the revs shown are mixed, so none is stretched by more than a quarter
 * and the firing tone is always the one that belongs to the number on the panel.
 * The load decides the weight: the same revs sound heavier when she pulls.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,Knob=Bank.Knob,Loops=global.TackEngineLoops,FILE=global.document?.currentScript?.src?.replace('engine-voice.js','engine-loops.js');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// How each engine meets the ear. idle and full: how far up the tone reaches at
// the slowest and the fastest, in Hz. quiet: the level at idle against full.
// heavy: dB of weight under load. bite: dB of rasp when she runs hard.
const HEARD={
 v8:{full:4800,tone:[620,3600],quiet:.62,level:1,roar:.55,heavy:6,bite:9},
 rib:{full:6200,tone:[420,2300],quiet:.56,level:.95,roar:.34,heavy:5,bite:4},
 six:{full:2500,tone:[1500,2300],quiet:.72,level:1,roar:.30,heavy:6,bite:3},
 four:{full:3000,tone:[700,1700],quiet:.60,level:.8,roar:.2,heavy:5,bite:2},
 jet:{full:8000,tone:[1500,5200],quiet:.40,level:.9,roar:.5,heavy:4,bite:8}
};
const sets=new Map();
// The loops of one kind of engine. The recordings are asked for first. Are they
// not here in a moment, the same loops are worked out from the firings instead.
function loopsOf(ctx,kind,patience=900){
 let set=sets.get(kind);if(set)return set;
 const steps=Loops.KINDS[kind].steps,names=steps.map(rpm=>kind+'-'+rpm);
 set={kind,steps,layers:null,real:false,turn:0,made:null};sets.set(kind,set);
 const use=(layers,real)=>{if(set.real&&!real)return;set.layers=layers;set.real=real;set.turn++;};
 const make=()=>set.made??=work(ctx,kind).then(all=>use(all,false));
 const known=names.every(n=>Bank.names.includes(n));
 set.recorded=known?Bank.loadAll(ctx,names).then(all=>{if(!all)return make();use(all.map((c,i)=>({buffer:c.buffer,start:Bank.START,loop:c.loop,rpm:steps[i],gain:c.gain})),true);}):make();
 set.make=make;
 set.ready=known?Promise.race([set.recorded,new Promise(done=>setTimeout(done,patience)).then(()=>set.layers||make())]):set.recorded;
 return set;
}
function work(ctx,kind){
 const steps=Loops.KINDS[kind].steps,buffers=[];
 const take=({step,samples,rate,rpm,cycles})=>{const b=ctx.createBuffer(1,samples.length,rate);b.copyToChannel(samples,0);buffers[step]={buffer:b,start:0,loop:cycles*120/rpm,rpm,gain:1};};
 const here=async()=>{for(let i=0;i<steps.length;i++)if(!buffers[i]){take({step:i,...Loops.render(kind,i)});await new Promise(done=>setTimeout(done,20));}return buffers;};
 if(!FILE||!global.Worker)return here();
 return new Promise((done,fail)=>{const w=new Worker(FILE);let left=steps.length;w.onerror=fail;w.onmessage=({data})=>{take(data);if(!--left){w.terminate();done(buffers);}};w.postMessage({kind});}).catch(here);
}
// Slow chance: twelve seconds of wandering, so that no two moments are alike.
const chance=new WeakMap();
function wander(ctx){
 let b=chance.get(ctx);if(b)return b;
 const n=24000,x=new Float32Array(n);b=ctx.createBuffer(1,n,8000);let seed=7717,low=0,mid=0,power=0;
 for(let r=0;r<2;r++)for(let i=0;i<n;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const v=(seed>>>0)/4294967295*2-1;mid+=.12*(v-mid);low+=.006*(mid-low);x[i]=low*5+mid*.35;}
 for(const v of x)power+=v*v/n;for(let i=0;i<n;i++)x[i]/=Math.sqrt(power);
 b.copyToChannel(x,0);chance.set(ctx,b);return b;
}
class EngineVoice{
 // seat: which engine in the boat it is. It starts its loops another place.
 constructor(ctx,out,kind,seat=0){
  this.ctx=ctx;this.kind=kind;this.seat=seat;this.set=loopsOf(ctx,kind);this.look=HEARD[kind];this.nodes=[];this.sources=[];this.rows=[];this.turn=-1;this.pull=0;
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);this.nodes.push(g);return g;};
  const filter=(type,f,q,to,boost=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=boost;b.connect(to);this.nodes.push(b);return b;};
  this.out=gain(out,1);this.gain=out;
  const level=gain(this.out,0),tone=filter('lowpass',900,.6,level),bite=filter('peaking',950,.6,tone),shelf=filter('lowshelf',130,.7,bite),beat=gain(shelf,1);
  this.beat=beat;
  // Air and gas rush in time with the pistons: noise let through by the engine's own sound.
  const roar=gain(this.out,0),band=filter('bandpass',320,.7,roar),gate=gain(band,0),swing=gain(gate.gain,5);beat.connect(swing);
  const noise=this.start(this.noise(),gate);noise.playbackRate.value=1+.07*seat;
  this.drive=ctx.createConstantSource();this.drive.offset.value=0;this.drive.start();this.sources.push(this.drive);
  const drift=ctx.createBufferSource();drift.buffer=wander(ctx);drift.loop=true;drift.playbackRate.value=.21+.03*seat;this.sway=gain(this.drive.offset,0);
  // No two pushes are quite as strong, and it never comes round.
  this.rough=gain(beat.gain,0);const uneven=ctx.createBufferSource();uneven.buffer=drift.buffer;uneven.loop=true;uneven.playbackRate.value=1.7+.19*seat;uneven.connect(this.rough);uneven.start(0,seat*.7);this.sources.push(uneven);
  drift.connect(this.sway);drift.start(0,seat*1.3);this.sources.push(drift);
  this.knob={rpm:new Knob(this.drive.offset,undefined,.0004),level:new Knob(level.gain,0,.01),tone:new Knob(tone.frequency,undefined,.01),shelf:new Knob(shelf.gain,0,.02),bite:new Knob(bite.gain,0,.02),roar:new Knob(roar.gain,0,.01),band:new Knob(band.frequency,undefined,.02),sway:new Knob(this.sway.gain,0,.05),rough:new Knob(this.rough.gain,0,.05)};
 }
 noise(){
  const set=EngineVoice.hiss??=new WeakMap();let b=set.get(this.ctx);if(b)return b;const rate=22050,n=rate*5;b=this.ctx.createBuffer(1,n,rate);const x=b.getChannelData(0);let seed=5150,low=0;
  for(let r=0;r<2;r++)for(let i=0;i<(r?n:2000);i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const v=(seed>>>0)/4294967295*2-1;low=.9*low+.1*v;x[i]=.2*v+low;}
  set.set(this.ctx,b);return b;
 }
 start(buffer,to){const s=this.ctx.createBufferSource();s.buffer=buffer;s.loop=true;s.connect(to);s.start(0,this.seat*1.7%buffer.duration);this.sources.push(s);return s;}
 // New loops take over from the old while both turn with the same drive.
 fit(t){
  const set=this.set;if(!set.layers||this.turn===set.turn)return;this.turn=set.turn;
  for(const row of this.rows){row.gain.gain.cancelScheduledValues(t);row.gain.gain.setTargetAtTime(0,t,.06);row.source.stop(t+.5);const g=row.gain,r=row.rate;row.source.onended=()=>{g.disconnect();r.disconnect();};}
  const ctx=this.ctx,when=t+.02;
  this.rows=set.layers.map(l=>{
   const source=ctx.createBufferSource(),gain=ctx.createGain(),rate=ctx.createGain();source.buffer=l.buffer;source.loop=true;source.loopStart=l.start;source.loopEnd=l.start+l.loop;
   // All of them begin on the same stroke of the same cylinder.
   source.playbackRate.value=0;rate.gain.value=1/l.rpm;this.drive.connect(rate);rate.connect(source.playbackRate);
   gain.gain.value=0;source.connect(gain);gain.connect(this.beat);source.start(when,l.start+(this.seat*8*120/l.rpm)%l.loop);
   return {source,gain,rate,rpm:l.rpm,knob:new Knob(gain.gain,0,.004),scale:l.gain};
  });
 }
 // rpm as the panel shows it, load 0..1. volume: how loud this engine is here.
 update({rpm,load,volume=1,bright=1},t,glide=.03){
  this.fit(t);const look=this.look,k=this.knob,turns=clamp(rpm/look.full,0,1.35);load=clamp(number(load));
  k.rpm.to(Math.max(1,rpm),glide,t);
  const rows=this.rows,last=rows.length-1;
  if(last>=0){
   let i=0;while(i<last-1&&rpm>rows[i+1].rpm)i++;
   const f=clamp(Math.log(rpm/rows[i].rpm)/Math.log(rows[i+1].rpm/rows[i].rpm)),q=smooth(.12,.88,f)*Math.PI/2;
   rows.forEach((row,n)=>row.knob.to(row.scale*(n===i?Math.cos(q)**1.4:n===i+1?Math.sin(q)**1.4:0),glide*1.3,t));
  }
  // First she draws breath: the throttle opens and the gas goes in before the revs come.
  const more=load-(this.load??load),gone=clamp(t-(this.at??t),0,.2);this.at=t;this.load=load;
  this.pull=Math.min(1,this.pull*Math.exp(-gone/.45)+Math.max(0,more)*.9);if(this.pull<.004)this.pull=0;
  const running=smooth(90,320,rpm),size=mix(look.quiet,1,Math.pow(turns,.75))*(.62+.38*load+.18*this.pull)*look.level*running*volume;
  k.level.to(size*2.4,glide*1.5,t);
  k.tone.to(mix(look.tone[0],look.tone[1],Math.pow(turns,1.15))*(.72+.55*load)*bright,glide*2,t);
  k.shelf.to((look.heavy*(load+.6*this.pull)-1)*(1-.8*turns),glide*3,t);k.bite.to(look.bite*turns*turns*(.3+.7*load),glide*3,t);
  k.roar.to(look.roar*(.05+load*(.30+.70*turns)+1.3*this.pull)*running*volume,glide*2,t);k.band.to(mix(210,620,turns)*(1+.25*this.pull),glide*2,t);
  k.sway.to(rpm*mix(.0022,.0007,turns),.3,t);k.rough.to(mix(.13,.05,turns),.3,t);
 }
 stop(){for(const s of [...this.sources,...this.rows.map(r=>r.source)])try{s.stop();}catch{}for(const n of [...this.nodes,...this.rows.flatMap(r=>[r.gain,r.rate])])n.disconnect();this.rows=[];}
}
global.TackEngineVoice={EngineVoice,HEARD,loopsOf,wander,ready:(ctx,kind)=>loopsOf(ctx,kind).ready,recorded:(ctx,kind)=>loopsOf(ctx,kind).recorded};
})(globalThis);
