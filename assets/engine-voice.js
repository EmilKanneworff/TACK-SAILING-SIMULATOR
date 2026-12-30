/* One engine as it is heard. A row of loops of whole working cycles, each at its
 * own number of revolutions, all turned by one and the same drive. The two
 * nearest the revs shown are mixed, so none is stretched by more than a quarter
 * and the firing tone is always the one that belongs to the number on the panel.
 * The load decides the weight: the same revs sound heavier when she pulls, and
 * in gear (strain) she is rougher than in neutral. An old V8 crackles and pops
 * when the throttle is shut on her at speed.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,Knob=Bank.Knob,Loops=global.TackEngineLoops,FILE=global.document?.currentScript?.src?.replace('engine-voice.js','engine-loops.js');
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// How each engine meets the ear. idle and full: how far up the tone reaches at
// the slowest and the fastest, in Hz. quiet: the level at idle against full.
// heavy: dB of weight under load. bite: dB of rasp when she runs hard.
// rest: the share of the exhaust under water this describes. open: what more
// comes out when the whole pipe is in the air: tone, dB of rasp and level.
const HEARD={
// shelf: where the weight lies, Hz. floor: dB of it kept once she revs up. rough:
// how unevenly the pushes come at idle and at full. band: where the air roars.
// still: how much louder she gets at idle with the pipe in the air; an outboard
// idles through a port above the water anyway.
// growl: dB of throat on the lowest tones of the pipes, following the revs on
// the half firing tone, more of it the faster and harder she runs. Gone
// when the pipes are lifted out of the water.
// sub: a tone at half the firing tone, the roll of a bank of cylinders. It
// comes up with the revs, so that the weight sinks when the pitch climbs.
// calm: how much of the opening up is left at speed, where the old boat's
// pipes ride near the surface all the time.
// The old V8s in the wooden boat are big, slow and lumpy: a deep burble that
// stays deep. The RIB's outboards breathe through the hub: thin at the bottom,
// a dry rasp on top.
 v8:{rest:.25,calm:.2,open:{tone:3.3,bite:9,level:1.12},full:4800,tone:[300,540],quiet:.8,level:.86,roar:.95,heavy:10,bite:1,shelf:190,floor:2.5,rough:[.40,.16],band:[90,240],growl:8,sub:.05,pops:1,dip:130},
 // The wooden boat and the small outboard carry the measured colour of pipes and
 // water in their loops, so little is done to them on the way.
 riva:{rest:.25,calm:.2,open:{tone:1.5,bite:4,level:1.12},full:4800,tone:[6000,10000],quiet:.55,level:1.45,roar:.5,heavy:3,bite:2,shelf:150,floor:0,rough:[.24,.05],band:[90,240],pops:1,dip:130,growl:8,
  // One real V8 under the worked out engines all the way up: the idle as it
  // was recorded, and loops built from its own pulses at higher revs, so there
  // is nothing to hear change. Each is heard alone at its knot and fades all the
  // way to the next. at: its revs. The worked out voice steps back to `back` as
  // they take over, `rasp` is dB of raw edge added to them towards full speed, and `swell` is how much louder she gets towards full speed.
  real:[{name:'mahogni-tomgang',knot:850,at:865},{name:'mahogni-1300',knot:1300,at:1300,level:1.2},{name:'mahogni-1900',knot:1900,at:1900,level:1.6},{name:'mahogni-2700',knot:2700,at:2700,level:1},{name:'mahogni-3600',knot:3600,at:3600,level:.95},{name:'mahogni-4800',knot:4800,at:4800,level:.95}],back:.3,swell:.6,rasp:7},
 twin:{rest:.6,open:{tone:1.4,bite:3,level:1.12},full:6000,tone:[6000,10000],quiet:.5,level:1.25,roar:.08,heavy:3,bite:1,rough:[.08,.04],band:[260,560],dip:180},
 rib:{rest:1,still:0,open:{tone:3.5,bite:9,level:1.30},full:6200,tone:[500,1300],quiet:.62,level:1.28,roar:.45,heavy:3,bite:1.5,shelf:180,floor:3,rough:[.10,.04],band:[260,560],sub:.022,dip:190},
 six:{rest:0,open:{tone:1,bite:0,level:1},full:2500,tone:[1350,1000],quiet:.80,level:1.5,roar:.36,heavy:6,bite:.5,sub:.012,dip:80},
 four:{rest:0,open:{tone:1,bite:0,level:1},full:3000,tone:[700,1200],quiet:.60,level:.8,roar:.2,heavy:5,bite:1,sub:.01,dip:130},
 jet:{rest:.3,open:{tone:1.5,bite:3,level:1.1},full:8000,tone:[520,460],quiet:.95,level:.9,roar:.45,heavy:4,bite:.5,band:[200,400],sub:.045}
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
// Unburnt fuel going off in the pipes: a few short dull cracks to choose from.
const cracks=new WeakMap();
function popsOf(ctx){
 let set=cracks.get(ctx);if(set)return set;
 let seed=2203;const chance=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295;};
 set=[118,87,152,101].map(f=>{const rate=22050,b=ctx.createBuffer(1,rate*.12,rate),x=b.getChannelData(0);let low=0;
  for(let i=0;i<x.length;i++){const t=i/rate;low+=.16*(chance()*2-1-low);x[i]=Math.min(1,t*1500)*(1.5*low*Math.exp(-t*75)+.55*Math.sin(6.2832*f*t)*Math.exp(-t*48));}
  return b;});
 cracks.set(ctx,set);return set;
}
class EngineVoice{
 // seat: which engine in the boat it is. It starts its loops another place.
 // tune: what a boat's own engine changes in the look of its kind.
 constructor(ctx,out,kind,seat=0,tune){
  this.ctx=ctx;this.kind=kind;this.seat=seat;this.set=loopsOf(ctx,kind);this.look=tune?{...HEARD[kind],...tune}:HEARD[kind];this.nodes=[];this.sources=[];this.rows=[];this.turn=-1;this.pull=0;this.worked=0;this.over=0;this.geared=null;this.bit=-9;this.pop=0;this.seed=6007+seat*389;
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);this.nodes.push(g);return g;};
  const filter=(type,f,q,to,boost=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=boost;b.connect(to);this.nodes.push(b);return b;};
  this.out=gain(out,1);this.gain=out;
  // At the limiter the ignition stutters. Under water all but the depth is held back.
  const stutter=gain(this.out,1);this.limit=gain(stutter.gain,0);const trip=ctx.createOscillator();trip.frequency.value=13.5+1.1*seat;trip.connect(this.limit);trip.start();this.sources.push(trip);
  const level=gain(stutter,0),muffle=filter('lowpass',14000,.5,level),tone=filter('lowpass',900,.6,muffle),bite=filter('peaking',950,.6,tone),throat=this.look.growl?filter('peaking',110,1,bite):bite,shelf=filter('lowshelf',this.look.shelf||130,.7,throat),beat=gain(shelf,1);
  this.beat=beat;this.under=shelf;this.bus=this.look.real?filter('highshelf',700,.7,shelf):null;this.rasp=this.bus&&new Knob(this.bus.gain,0,.02);this.real=(this.look.real||[]).map(()=>null);for(const r of this.look.real||[])Bank.load(ctx,r.name);
  // Air and gas rush in time with the pistons: noise let through by the engine's own sound.
  const roar=gain(stutter,0),band=filter('bandpass',320,.7,roar),gate=gain(band,0),swing=gain(gate.gain,5);beat.connect(swing);
  const noise=this.start(this.noise(),gate);noise.playbackRate.value=1+.07*seat;
  this.drive=ctx.createConstantSource();this.drive.offset.value=0;this.drive.start();this.sources.push(this.drive);
  // The deep tone under the firing tone turns with the same drive.
  const low=gain(shelf,0),deep=ctx.createOscillator(),ratio=gain(deep.frequency,Loops.KINDS[kind].cylinders/240);deep.frequency.value=0;this.drive.connect(ratio);deep.connect(low);deep.start();this.sources.push(deep);
  const drift=ctx.createBufferSource();drift.buffer=wander(ctx);drift.loop=true;drift.playbackRate.value=.21+.03*seat;this.sway=gain(this.drive.offset,0);
  // No two pushes are quite as strong, and it never comes round.
  this.rough=gain(beat.gain,0);const uneven=ctx.createBufferSource();uneven.buffer=drift.buffer;uneven.loop=true;uneven.playbackRate.value=1.7+.19*seat;uneven.connect(this.rough);uneven.start(0,seat*.7);this.sources.push(uneven);
  drift.connect(this.sway);drift.start(0,seat*1.3);this.sources.push(drift);
  this.knob={rpm:new Knob(this.drive.offset,undefined,.0004),level:new Knob(level.gain,0,.01),tone:new Knob(tone.frequency,undefined,.01),muffle:new Knob(muffle.frequency,undefined,.02),limit:new Knob(this.limit.gain,0,.05),shelf:new Knob(shelf.gain,0,.02),bite:new Knob(bite.gain,0,.02),roar:new Knob(roar.gain,0,.01),band:new Knob(band.frequency,undefined,.02),sway:new Knob(this.sway.gain,0,.05),rough:new Knob(this.rough.gain,0,.05),sub:new Knob(low.gain,0,.02)};
  if(throat!==bite)Object.assign(this.knob,{throat:new Knob(throat.frequency,undefined,.02),growl:new Knob(throat.gain,0,.02)});
  // A supercharger: a faint whine geared to the crank, so it climbs with the
  // revs, with a second rotor tone just off the first.
  if(this.look.blower){
   const whine=gain(this.out,0);this.blower={level:new Knob(whine.gain,0,.001),
    tones:[1,1.503].map((r,i)=>{const o=ctx.createOscillator(),part=gain(whine,i?.45:1),turn=gain(o.frequency,r*this.look.blower.order/60);o.frequency.value=0;this.drive.connect(turn);o.connect(part);o.start();this.sources.push(o);return o;})};
  }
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
 // exhaust: the share of the pipe's mouth under water. cut: held at the limiter.
 // strain: 0 in neutral, towards 1 in gear and most astern. gear: which way the
 // box stands, so that the revs can sag as the clutch goes home.
 update({rpm,load,volume=1,bright=1,exhaust,cut=false,strain=0,gear},t,glide=.03){
  if(gear!==undefined){const now=Math.sign(number(gear));if(now&&this.geared===0)this.bit=t;this.geared=now;}
  const since=t-this.bit;if(this.look.dip&&since<1)rpm=Math.max(rpm*.7,rpm-this.look.dip*1.5*Math.min(1,since/.07)*Math.exp(-since/.25));
  this.fit(t);const look=this.look,k=this.knob,turns=clamp(rpm/look.full,0,1.35);strain=clamp(number(strain));
  // The propeller takes hold: even at idle there is something to push.
  load=clamp(Math.max(number(load),.65*strain));const heavy=strain*(1-.6*clamp(turns));bright*=1-.38*heavy;
  k.rpm.to(Math.max(1,rpm),glide,t);
  if(look.real)this.tick(rpm,glide,t);
  const rows=this.rows,last=rows.length-1;
  if(last>=0){
   let i=0;while(i<last-1&&rpm>rows[i+1].rpm)i++;
   const f=clamp(Math.log(rpm/rows[i].rpm)/Math.log(rows[i+1].rpm/rows[i].rpm)),q=smooth(.12,.88,f)*Math.PI/2;
   const back=this.look.back?mix(1,this.look.back,smooth(900,2200,rpm)):1;
   rows.forEach((row,n)=>row.knob.to(back*row.scale*(n===i?Math.cos(q)**1.4:n===i+1?Math.sin(q)**1.4:0),glide*1.3,t));
  }
  // First she draws breath: the throttle opens and the gas goes in before the revs come.
  const more=load-(this.load??load),gone=clamp(t-(this.at??t),0,.2);this.at=t;this.load=load;
  this.pull=Math.min(1,this.pull*Math.exp(-gone/.45)+Math.max(0,more)*.9);if(this.pull<.004)this.pull=0;
  if(look.pops)this.overrun(rpm,load,gone,volume*(1-.45*clamp(exhaust??look.rest)),t);
  const rest=look.rest,sunk=clamp(exhaust??rest),air=sunk<rest?1-sunk/rest:0,deep=sunk>rest?(sunk-rest)/(1-rest):0,open=look.open;
  // How far the lifted pipe is heard: at speed an old boat's ride there anyway.
  const lifted=air*(look.calm?mix(1,look.calm,smooth(.15,.6,turns)):1);
  volume*=mix(1,open.level,air*mix(look.still??1,1,smooth(.12,.5,turns)))*mix(1,.86,deep);bright*=Math.pow(open.tone,lifted)*mix(1,.62,deep);
  k.muffle.to(14000*Math.pow(mix(300,1300,clamp(turns))/14000,deep),glide*1.3,t);k.limit.to(cut?.42:0,.02,t);
  const running=smooth(90,320,rpm),size=mix(look.quiet,1,Math.pow(turns,.75))*(.62+.38*load+.18*this.pull)*look.level*running*volume*(1+(look.swell||0)*smooth(.15,.8,turns));
  k.level.to(size*2.4,glide*1.5,t);
  k.tone.to(mix(look.tone[0],look.tone[1],Math.pow(turns,1.15))*(.72+.55*load)*bright,glide*2,t);
  k.shelf.to((look.heavy*(load+.6*this.pull)-1)*(1-.8*turns)+(look.floor||0)*smooth(.1,.45,turns)-3*air*open.bite/11,glide*3,t);k.bite.to(look.bite*turns*turns*(.3+.7*load)+open.bite*air*mix(.45,1,smooth(.05,.5,turns)),glide*3,t);
  k.roar.to(look.roar*(.05+load*(.30+.70*turns)+1.3*this.pull)*(1+air*(open.bite/11)*mix(3,.6,clamp(turns*2)))*running*volume,glide*2,t);k.band.to(mix(...(look.band||[210,620]),turns)*(1+.25*this.pull),glide*2,t);
  k.sub.to((look.sub||0)*(.15+.85*smooth(.3,.9,turns))*smooth(.08,.25,turns)*(.55+.45*load)*(1-lifted)*running,glide*3,t);
  k.throat?.to(clamp(rpm/30,55,220),glide*3,t);k.growl?.to(look.growl*(.5+.5*load)*(.45+.55*clamp(turns))*(1-lifted)*running,glide*3,t);
  this.blower?.level.to(look.blower.level*Math.pow(clamp(turns),2)*(.35+.65*load+.3*this.pull)*running*volume*(1-.7*lifted),glide*2,t);
  k.sway.to(rpm*.0007,.3,t);k.rough.to(mix(...(look.rough||[.13,.05]),turns)*(1+2.6*heavy),.12,t);
 }
 // The recordings, each started when it has arrived. The two nearest the revs
 // are mixed, as with the worked out loops.
 tick(rpm,glide,t){
  this.rasp.to(this.look.rasp*smooth(1200,3600,rpm),glide*3,t);
  const list=this.look.real,last=list.length-1;let i=0;while(i<last-1&&rpm>list[i+1].knot)i++;
  const q=clamp(Math.log(rpm/list[i].knot)/Math.log(list[i+1].knot/list[i].knot))*Math.PI/2;
  list.forEach((r,n)=>{
   let row=this.real[n];
   if(!row){
    const source=Bank.source(this.ctx,r.name);if(!source)return;
    const gain=this.ctx.createGain();gain.gain.value=0;source.connect(gain);gain.connect(this.bus);source.start(0,source.loopStart+(this.seat*3.7)%(source.loopEnd-source.loopStart));this.nodes.push(gain);this.sources.push(source);
    row=this.real[n]={level:new Knob(gain.gain,0,.01),speed:new Knob(source.playbackRate,1,.004)};
   }
   row.level.to((r.level??1)*(n===i?Math.cos(q):n===i+1?Math.sin(q):0),glide*1.3,t);
   row.speed.to(clamp(rpm/r.at,.7,1.5)*(1+.012*this.seat),glide,t);
  });
 }
 // Throttle shut after real work, and the revs still high: she pops for a second
 // or two, thinner and fainter as the revs come down.
 overrun(rpm,load,gone,volume,t){
  this.worked=Math.max(load*smooth(1500,2600,rpm),this.worked*Math.exp(-gone/1.4));
  if(load<.2&&rpm>1100&&this.worked>.25){this.over=this.worked;this.worked=0;}
  this.over*=Math.exp(-gone/.9);if(load>.35||this.over<.06){this.over=0;return;}
  if(t<this.pop)return;
  const chance=()=>{this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return (this.seed>>>0)/4294967295;};
  const source=this.ctx.createBufferSource(),level=this.ctx.createGain(),pops=popsOf(this.ctx);source.buffer=pops[Math.floor(chance()*pops.length)%pops.length];source.playbackRate.value=mix(.8,1.25,chance());
  level.gain.value=volume*this.over*(.25+.75*chance()**2)*.8*this.look.pops;source.connect(level);level.connect(this.out);source.onended=()=>level.disconnect();source.start(t+.001);
  this.pop=t+mix(.035,.22,chance()**1.5)/Math.max(.3,this.over);
 }
 stop(){for(const s of [...this.sources,...this.rows.map(r=>r.source)])try{s.stop();}catch{}for(const n of [...this.nodes,...this.rows.flatMap(r=>[r.gain,r.rate])])n.disconnect();this.rows=[];}
}
global.TackEngineVoice={EngineVoice,HEARD,loopsOf,wander,ready:(ctx,kind)=>loopsOf(ctx,kind).ready,recorded:(ctx,kind)=>loopsOf(ctx,kind).recorded};
})(globalThis);
