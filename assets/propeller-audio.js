/* What a propeller and an exhaust do to the water, one voice for each engine.
 * Everything hangs on two shares the physics works out in every step: `under`,
 * how much of the propeller disc is below the surface, and `exhaust`, the same
 * for the mouth of the pipe. Gas let out under water gurgles; the blades drag a
 * deep rush behind them; half way up they chop the surface, and once they are
 * clear there is neither rush nor bubbles left. Going down again they splash.
 * The gearbox is heard each time it goes in or out, and going astern the blades
 * work in their own foul water and never run evenly.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,Knob=Bank.Knob,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// gear: engine turns for each turn of the propeller. push: full thrust, N.
// rush, gurgle, chop: how much of each. low: how deep the rush lies, Hz.
// spit: a wet exhaust above the water throws its cooling water out in puffs.
// clunk: the gearbox, [kind, level, rate]. back: how foul the water is astern.
// slosh: astern, the water thrown forward slaps along the hull.
// deep: astern she thrums low and the exhaust bubbles up around the transom.
// No hiss then: broad noise with the propeller under water sounded like wind.
// calm: a motor boat whose bubbles stay faint, without a beat at idle, and are
// gone once she planes and the propeller sits in solid water. The owner heard
// them as a rattle, and as an odd bubbling at full speed.
// A jetski has no gear, only a bucket (outboard-audio.js).
const KINDS={
 rib:{gear:1.75,push:7000,rush:.62,low:[220,1300],gurgle:.45,chop:.95,spit:0,splash:1,clunk:['metal',2.6,1],deep:1,back:1,slosh:1,calm:1},
 mahogni:{gear:1.40,push:8000,rush:.55,low:[200,1100],gurgle:1.0,chop:.8,spit:.10,splash:1.1,clunk:['stern',1.8,1],deep:1,back:.9,calm:1},
 sportsfisker:{gear:2.0,push:36000,rush:.80,low:[140,800],gurgle:.8,chop:.9,spit:.05,splash:1.4,clunk:['deep',1.7,.8],deep:1,back:.85,calm:1},
 gummi:{gear:2.08,push:900,rush:.40,low:[320,1700],gurgle:.55,chop:.6,spit:.05,splash:.55,clunk:['metal',3,1.3],deep:1,back:.7,slosh:.8,calm:1},
 wakeboard:{gear:1.50,push:7000,rush:.55,low:[200,1100],gurgle:.95,chop:.8,spit:.08,splash:1.0,clunk:['stern',1.8,1],deep:1,back:.85,calm:1},
 racerkat:{gear:1.60,push:11000,rush:.75,low:[180,1200],gurgle:.7,chop:1,spit:.15,splash:1.2,clunk:['stern',1.9,1],deep:1,back:.85,calm:1},
 jetski:{gear:1,push:6000,rush:.58,low:[340,1500],gurgle:.45,chop:.55,spit:.05,splash:.7},
 // The Daycruiser's sterndrive shifts like the Mahogni's: a dog clutch down in the leg.
 speedboat:{gear:1.50,push:4500,rush:.58,low:[240,1400],gurgle:.42,chop:.85,spit:0,splash:.9,clunk:['stern',1.6,1],deep:1,back:.9,calm:1},
 minijet:{gear:1,push:2500,rush:.48,low:[340,1400],gurgle:.40,chop:.5,spit:.03,splash:.45,calm:1},
 ferry:{gear:4.96,push:15900,rush:.95,low:[120,620],gurgle:0,chop:1,spit:0,splash:1.6,clunk:['deep',1.7,.72],back:.8,tune:.72},
 // A ferry on pods: astern they swing round, and the screws go on turning the
 // right way in clean water, so nothing chops or chatters.
 pods:{gear:4.96,push:15900,rush:.95,low:[120,620],gurgle:0,chop:1,spit:0,splash:1.6,clunk:['deep',1.7,.72],back:0,tune:.72},
 sail:{gear:2.55,push:3200,rush:.30,low:[170,900],gurgle:.60,chop:.6,spit:.34,splash:.8,clunk:['deep',3.2,1.3],back:.7,slosh:.8}
};
// The gear change is made from real recordings (docs/LYDKILDER.md), in two
// files. As the lever goes, a short scrape of the teeth. Then a deep, damped
// bump in the very update the boat gets her jolt and dips, or, in a boat with no
// jolt, when the box takes hold. Coming out into neutral there is no bump. The one worked out above is
// heard only until the files are there.
const CLUNK='gearklonk',BITE='gearbid';
const LOOPS=['bobler','skruevand'],DROPS=['plask-1','plask-2'];
// The dog clutch going home: heavy steel dogs meeting at once, the casing
// ringing low and the hull taking a thud. metal: an outboard's leg. stern: the
// V8's drive. deep: a big gearbox inside the hull.
// ring: [Hz, how fast it dies, level]. thud: [Hz, how fast it dies, level].
const CLUNKS={
 metal:{ring:[[96,20,.85],[182,28,.9],[437,44,.55],[905,70,.3],[1520,110,.14]],thud:[62,16,1.0]},
 stern:{ring:[[74,15,.9],[131,22,.95],[288,34,.55],[610,60,.26],[1080,100,.1]],thud:[46,11,1.25]},
 deep:{ring:[[47,11,1],[83,17,.8],[196,30,.4],[520,70,.12]],thud:[34,8,1.1]}
};
// What happens, by the way she goes: [when, how hard, which part]. Ahead the
// dogs slam home, bounce once and the shaft takes up its slack. Astern they
// skip over each other before they catch. Coming out is one short let-go.
const WAYS={
 ahead:[[0,1,'all'],[.036,.45,'ring'],[.115,.5,'thud']],
 astern:[[0,.5,'ring'],[.028,.38,'ring'],[.055,.45,'ring'],[.092,1,'all'],[.19,.55,'thud']],
 out:[[0,.6,'ring'],[.004,.35,'thud'],[.06,.2,'ring']]
};
const clunks=new WeakMap();
function clunk(ctx,kind,way='ahead'){
 let set=clunks.get(ctx);if(!set)clunks.set(ctx,set={});const key=kind+way;if(set[key])return set[key];
 const rate=22050,c=CLUNKS[kind],buffer=ctx.createBuffer(1,rate*.6,rate),x=buffer.getChannelData(0);let seed=kind==='deep'?811:577,low=0,peak=0;
 for(const [at,force,part] of WAYS[way])for(let i=Math.round(at*rate);i<x.length;i++){
  const t=i/rate-at;let v=0;
  // The blow itself is short and dull, and its parts rise in a millisecond
  // or two: a knock of weight, not a click.
  if(part!=='thud'){
   seed=(Math.imul(seed,1664525)+1013904223)|0;low+=.3*((seed>>>0)/4294967295*2-1-low);v+=1.3*low*Math.exp(-t*130);
   for(const [f,fall,level] of c.ring)v+=level*Math.sin(6.2832*f*t)*Math.exp(-t*fall);
  }
  if(part!=='ring'){const [f,fall,level]=c.thud;v+=level*1.6*Math.sin(6.2832*f*(t+.012*(1-Math.exp(-t*40))))*Math.exp(-t*fall);}
  x[i]+=force*v*Math.min(1,t*600);
 }
 for(const v of x)peak=Math.max(peak,Math.abs(v));for(let i=0;i<x.length;i++)x[i]*=.9/peak*Math.min(1,(x.length-i)/(rate*.05));
 return set[key]=buffer;
}
class PropVoice{
 // engine: the voice in engine-voice.js whose drive turns this propeller.
 constructor(ctx,out,kind,engine,seat=0,box=out){
  if(KINDS[kind].clunk){Bank.load(ctx,CLUNK);Bank.load(ctx,BITE);}
  this.ctx=ctx;this.look=KINDS[kind];this.nodes=[];this.sources=[];this.out=out;this.box=box;this.shifted=null;this.asked=null;this.runUp=null;this.driven=0;this.seat=seat;this.seed=4409+seat*977;this.was=null;this.low=1;
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);this.nodes.push(g);return g;};
  const filter=(type,f,q,to,boost=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=boost;b.connect(to);this.nodes.push(b);return b;};
  const turn=(type,ratio,to)=>{const o=ctx.createOscillator(),r=gain(o.frequency,ratio);o.type=type;o.frequency.value=0;engine.drive.connect(r);o.connect(to);o.start();this.sources.push(o);return o;};
  // The gurgle comes in lumps, one for each working cycle, until they run together.
  this.gurgle=gain(out,0);const soft=filter('lowpass',700,.7,this.gurgle),lump=gain(soft,1);this.lumps=gain(lump.gain,0);turn('triangle',1/120,this.lumps);
  this.rush=gain(out,0);const tone=filter('lowpass',300,.5,this.rush),deep=filter('lowshelf',210,.7,tone,11),beat=gain(deep,1);this.beat=gain(beat.gain,.16);turn('sine',1/60/this.look.gear*3,this.beat);this.thump=this.beat.gain;
  // The blades strike the surface one after the other, and never quite alike.
  this.chop=gain(out,0);const crack=filter('bandpass',1500,.45,this.chop),gate=gain(crack,.12),blade=gain(gate.gain,.5);turn('sawtooth',-1/60/this.look.gear,blade);turn('square',1/60/this.look.gear*3,gain(gate.gain,.3));
  this.uneven=gain(this.chop.gain,0);const sway=ctx.createBufferSource();sway.buffer=global.TackEngineVoice.wander(ctx);sway.loop=true;sway.playbackRate.value=3.1+.4*seat;sway.connect(this.uneven);sway.start(0,seat*2.1);this.sources.push(sway);
  // Astern the whole rush heaves too.
  this.heave=gain(this.rush.gain,0);sway.connect(this.heave);
  this.spit=gain(out,0);const drops=filter('bandpass',1700,.5,this.spit),puff=gain(drops,.35),puffs=gain(puff.gain,.55);turn('sawtooth',-1/340,puffs);sway.connect(gain(puff.gain,.3));
  this.water=[beat,gate,puff];this.lump=lump;this.fed=false;this.slapAt=0;
  if(this.look.slosh){this.slosh=gain(out,0);this.water.push(this.look.deep?filter('lowpass',420,.7,this.slosh):filter('bandpass',850,.6,this.slosh));this.surge=gain(this.slosh.gain,0);sway.connect(this.surge);}
  this.knob={thump:new Knob(this.thump,.16,.02),gurgle:new Knob(this.gurgle.gain,0,.01),soft:new Knob(soft.frequency,undefined,.02),lumps:new Knob(this.lumps.gain,0,.02),rush:new Knob(this.rush.gain,0,.01),tone:new Knob(tone.frequency,undefined,.02),chop:new Knob(this.chop.gain,0,.01),uneven:new Knob(this.uneven.gain,0,.02),heave:new Knob(this.heave.gain,0,.03),crack:new Knob(crack.frequency,undefined,.03),spit:new Knob(this.spit.gain,0,.02),slosh:this.slosh&&new Knob(this.slosh.gain,0,.03),surge:this.surge&&new Knob(this.surge.gain,0,.03)};
  for(const name of [...LOOPS,...DROPS])Bank.load(ctx,name);
 }
 // The recordings come in when they are there.
 feed(){
  if(this.fed||!LOOPS.every(Bank.get))return;this.fed=true;
  const start=(name,rate,...to)=>{const s=Bank.source(this.ctx,name);s.playbackRate.value=rate;for(const n of to)s.connect(n);s.start(0,s.loopStart+(.4+this.seat*1.9)%2.5);this.sources.push(s);return s;};
  this.bubbles=new Knob(start('bobler',1,this.lump).playbackRate,1,.02);start('skruevand',this.look.tune||1-.06*this.seat,...this.water);
 }
 // The lever moves (order), and a moment later the box takes hold (bite). The
 // bump is harder with fast revs, with gas on the lever and when she comes from
 // the other direction. Twin engines never go home in quite the same instant.
 // kick: the jolt the physics gives the boat (s.motor.kick), null between
 // jolts, left out for a boat that gets none. With a jolt the bump comes in the
 // update the jolt begins and is as hard as it; without one, when the box takes hold.
 shift(order,bite,rpm,gas,volume,t,kick){
  const lever=Math.sign(number(order)),now=Math.sign(number(bite)),was=this.shifted,asked=this.asked;this.shifted=now;this.asked=lever;
  // A new jolt is one whose age has started over.
  const fresh=!!kick&&kick.age<(this.joltAge??Infinity)&&kick.age<.25;this.joltAge=kick?kick.age:null;
  const c=this.look.clunk;if(!c||was===null||rpm<300||!(volume>0))return;
  const rate=Math.sqrt(c[2])*mix(.95,1.05,this.chance()),play=(buffer,level,at,speed=rate)=>{
   const source=this.ctx.createBufferSource(),gain=this.ctx.createGain();source.buffer=buffer;source.playbackRate.value=speed;gain.gain.value=level;source.connect(gain);gain.connect(this.box);source.onended=()=>gain.disconnect();source.start(at);return {source,gain};};
  if(asked!==lever){const up=Bank.get(CLUNK);if(up)this.runUp=play(up.buffer,1.3*c[1]*volume,t+.001+.055*this.seat);}
  if(was===now||!now||kick!==undefined&&!fresh)return;
  const real=Bank.get(BITE),back=!!now&&this.driven===-now,force=kick?1.15*clamp(Math.abs(kick.way),.35,1.8):mix(.85,1.4,smooth(600,1800,rpm))*Math.min(1.6,(back?1.25:1)*(1+.4*clamp(Math.abs(number(gas)))));
  if(now)this.driven=now;
  play(real?real.buffer:clunk(this.ctx,c[0],now>0?'ahead':'astern'),(real?3:1)*c[1]*volume*force*mix(.95,1.05,this.chance()),t+.001+.018*this.seat,real?rate:c[2]);
  // What is left of the run-up gives way to the klonk.
  this.runUp?.gain.gain.setTargetAtTime(0,t+.06,.035);this.runUp=null;
 }
 chance(){this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return (this.seed>>>0)/4294967295;}
 // rpm and full: the engine's revs now and at full speed. gear: 0 in neutral.
 // wet: how well the blades hold, thrust in N. t: the audio clock.
 update({rpm,full,gear=1,order=gear,bite=order,gas=0,under=1,exhaust=0,wet=under,thrust=0,volume=1,kick},t){
  this.feed();const k=this.knob,look=this.look,turns=clamp(rpm/full,0,1.1),run=smooth(120,420,rpm)*volume,on=gear?1:0;
  this.shift(order,bite,rpm,gas,volume,t,kick);
  const back=gear<0?look.back||0:0,half=4*under*(1-under),push=clamp(Math.abs(number(thrust))/look.push);
  // hum: astern in one of the boats that thrum instead of hissing.
  const hum=back&&look.deep?1:0;k.thump.to(hum?.5:.16,.15,t);
  k.gurgle.to(look.gurgle*run*Math.pow(clamp(exhaust),.7)*mix(.75,1.15,Math.sqrt(turns))*2.2*(1+.5*hum)*(look.calm?.45*(1-smooth(.3,.65,turns)):1),.05,t);
  k.soft.to(mix(620,2600,turns),.1,t);k.lumps.to(mix(look.calm?.15:.80,.10,smooth(.10,.42,turns)),.2,t);this.bubbles?.to(mix(.82,1.3,turns),.25,t);
  // Air among the blades takes the depth out of the rush before it is gone.
  const rush=look.rush*(1+(hum?.3:.6)*back)*run*on*Math.min(under,mix(.35,1,wet))*(.16*Math.min(1,turns*4)+.40*turns+.75*Math.pow(push,.7)+(look.clunk?.11+.09*back:0));k.rush.to(rush,.06,t);k.heave.to(.45*back*rush,.06,t);
  k.tone.to(mix(look.low[0],look.low[1],Math.pow(turns,1.3))*(hum?.6:1),.08,t);
  const chop=look.chop*run*on*(Math.pow(half,1.2)*(.25+1.1*Math.sqrt(turns))+(hum?0:back*under*(.9+2.2*Math.sqrt(turns))));k.chop.to(chop,.035,t);k.uneven.to(chop*(back&&!hum?1.3:.45),.06,t);k.crack.to(mix(700,1300,turns)*(back?.7:1),.1,t);
  if(this.slosh){
   const wash=back?look.slosh*run*under*(.7+1.6*Math.sqrt(turns))*(hum?.7:1):0;k.slosh.to(wash,.12,t);k.surge.to(wash*.9,.12,t);
   if(wash&&t>=this.slapAt){Bank.shot(this.ctx,DROPS[this.chance()<.5?0:1],this.out,{gain:(look.calm?.12:.34)*look.slosh*volume*mix(.6,1.3,this.chance()),rate:mix(.95,1.3,this.chance())});this.slapAt=t+mix(.3,.75,this.chance());}
  }
  k.spit.to(look.spit*run*(1-exhaust)*(.6+.5*turns),.08,t);
  // Down into the water again. The faster she drops, the harder.
  const before=this.was;this.was={under,t};this.low=under<.12?0:this.low+Math.max(0,t-(before?.t??t))*.2;
  if(before&&before.under<.5&&under>=.5&&this.low<.55){
   const pace=clamp((under-before.under)/Math.max(.012,t-before.t)/9,.08,1),force=look.splash*(.25+.75*pace)*(gear?1:.7);
   Bank.shot(this.ctx,DROPS[this.chance()<.5?0:1],this.out,{gain:.62*force*volume,rate:mix(1.18,.86,pace)*mix(.94,1.07,this.chance())});this.low=1;
  }
 }
 stop(){for(const s of this.sources)try{s.stop();}catch{}for(const n of [...this.sources,...this.nodes])n.disconnect();this.sources=[];}
}
global.TackPropAudio={PropVoice,KINDS,clunk,names:[...LOOPS,...DROPS]};
})(globalThis);
