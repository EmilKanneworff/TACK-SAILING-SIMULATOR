/* What a propeller and an exhaust do to the water, one voice for each engine.
 * Everything hangs on two shares the physics works out in every step: `under`,
 * how much of the propeller disc is below the surface, and `exhaust`, the same
 * for the mouth of the pipe. Gas let out under water gurgles; the blades drag a
 * deep rush behind them; half way up they chop the surface, and once they are
 * clear there is neither rush nor bubbles left. Going down again they splash.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,Knob=Bank.Knob,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// gear: engine turns for each turn of the propeller. push: full thrust, N.
// rush, gurgle, chop: how much of each. low: how deep the rush lies, Hz.
// spit: a wet exhaust above the water throws its cooling water out in puffs.
// whine: the gears in an outboard's leg sing, one tooth at a time (teeth).
const KINDS={
 rib:{gear:1.75,push:7000,rush:.62,low:[260,2600],gurgle:.45,chop:.95,spit:0,splash:1,whine:.045,teeth:14},
 mahogni:{gear:1.40,push:8000,rush:.55,low:[230,2100],gurgle:1.0,chop:.8,spit:.10,splash:1.1},
 gummi:{gear:2.08,push:900,rush:.40,low:[380,3400],gurgle:.55,chop:.6,spit:.05,splash:.55},
 jetski:{gear:1,push:6000,rush:.58,low:[420,4200],gurgle:.45,chop:.55,spit:.05,splash:.7},
 ferry:{gear:4.96,push:15900,rush:.95,low:[120,620],gurgle:0,chop:1,spit:0,splash:1.6},
 sail:{gear:2.55,push:3200,rush:.30,low:[170,900],gurgle:.60,chop:.6,spit:.34,splash:.8}
};
const LOOPS=['bobler','skruevand'],DROPS=['plask-1','plask-2'];
class PropVoice{
 // engine: the voice in engine-voice.js whose drive turns this propeller.
 constructor(ctx,out,kind,engine,seat=0){
  this.ctx=ctx;this.look=KINDS[kind];this.nodes=[];this.sources=[];this.out=out;this.seat=seat;this.seed=4409+seat*977;this.was=null;this.low=1;
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);this.nodes.push(g);return g;};
  const filter=(type,f,q,to,boost=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=boost;b.connect(to);this.nodes.push(b);return b;};
  const turn=(type,ratio,to)=>{const o=ctx.createOscillator(),r=gain(o.frequency,ratio);o.type=type;o.frequency.value=0;engine.drive.connect(r);o.connect(to);o.start();this.sources.push(o);return o;};
  // The gurgle comes in lumps, one for each working cycle, until they run together.
  this.gurgle=gain(out,0);const soft=filter('lowpass',700,.7,this.gurgle),lump=gain(soft,1);this.lumps=gain(lump.gain,0);turn('triangle',1/120,this.lumps);
  this.rush=gain(out,0);const tone=filter('lowpass',300,.5,this.rush),deep=filter('lowshelf',210,.7,tone,11),beat=gain(deep,1);this.beat=gain(beat.gain,.16);turn('sine',1/60/this.look.gear*3,this.beat);
  // The blades strike the surface one after the other, and never quite alike.
  this.chop=gain(out,0);const crack=filter('bandpass',1500,.45,this.chop),gate=gain(crack,.12),blade=gain(gate.gain,.5);turn('sawtooth',-1/60/this.look.gear,blade);turn('square',1/60/this.look.gear*3,gain(gate.gain,.3));
  this.uneven=gain(this.chop.gain,0);const sway=ctx.createBufferSource();sway.buffer=global.TackEngineVoice.wander(ctx);sway.loop=true;sway.playbackRate.value=3.1+.4*seat;sway.connect(this.uneven);sway.start(0,seat*2.1);this.sources.push(sway);
  this.spit=gain(out,0);const drops=filter('bandpass',1700,.5,this.spit),puff=gain(drops,.35),puffs=gain(puff.gain,.55);turn('sawtooth',-1/340,puffs);sway.connect(gain(puff.gain,.3));
  if(this.look.whine){this.whine=gain(out,0);const sing=filter('bandpass',1200,4,this.whine);turn('sine',this.look.teeth/60,sing);turn('sine',2*this.look.teeth/60,gain(sing,.25));}
  this.water=[beat,gate,puff];this.lump=lump;this.fed=false;
  this.knob={gurgle:new Knob(this.gurgle.gain,0,.01),soft:new Knob(soft.frequency,undefined,.02),lumps:new Knob(this.lumps.gain,0,.02),rush:new Knob(this.rush.gain,0,.01),tone:new Knob(tone.frequency,undefined,.02),chop:new Knob(this.chop.gain,0,.01),uneven:new Knob(this.uneven.gain,0,.02),crack:new Knob(crack.frequency,undefined,.03),spit:new Knob(this.spit.gain,0,.02),whine:this.whine&&new Knob(this.whine.gain,0,.03)};
  for(const name of [...LOOPS,...DROPS])Bank.load(ctx,name);
 }
 // The recordings come in when they are there.
 feed(){
  if(this.fed||!LOOPS.every(Bank.get))return;this.fed=true;
  const start=(name,rate,...to)=>{const s=Bank.source(this.ctx,name);s.playbackRate.value=rate;for(const n of to)s.connect(n);s.start(0,s.loopStart+(.4+this.seat*1.9)%2.5);this.sources.push(s);return s;};
  this.bubbles=new Knob(start('bobler',1,this.lump).playbackRate,1,.02);start('skruevand',this.look===KINDS.ferry?.72:1-.06*this.seat,...this.water);
 }
 chance(){this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return (this.seed>>>0)/4294967295;}
 // rpm and full: the engine's revs now and at full speed. gear: 0 in neutral.
 // wet: how well the blades hold, thrust in N. t: the audio clock.
 update({rpm,full,gear=1,under=1,exhaust=0,wet=under,thrust=0,volume=1},t){
  this.feed();const k=this.knob,look=this.look,turns=clamp(rpm/full,0,1.1),run=smooth(120,420,rpm)*volume,on=gear?1:0;
  const half=4*under*(1-under),push=clamp(Math.abs(number(thrust))/look.push);
  k.gurgle.to(look.gurgle*run*Math.pow(clamp(exhaust),.7)*mix(.75,1.15,Math.sqrt(turns))*2.2,.05,t);
  k.soft.to(mix(620,2600,turns),.1,t);k.lumps.to(mix(look===KINDS.rib?.45:.80,.10,smooth(.10,.42,turns)),.2,t);this.bubbles?.to(mix(.82,1.3,turns),.25,t);
  // Air among the blades takes the depth out of the rush before it is gone.
  k.rush.to(look.rush*run*on*Math.min(under,mix(.35,1,wet))*(.16*Math.min(1,turns*4)+.40*turns+.75*Math.pow(push,.7)),.06,t);
  k.tone.to(mix(look.low[0],look.low[1],Math.pow(turns,1.3)),.08,t);
  const chop=look.chop*run*on*Math.pow(half,1.2)*(.25+1.1*Math.sqrt(turns));k.chop.to(chop,.035,t);k.uneven.to(chop*.45,.06,t);k.crack.to(mix(900,2700,turns),.1,t);
  k.spit.to(look.spit*run*(1-exhaust)*(.6+.5*turns),.08,t);
  k.whine?.to(look.whine*run*on*under*Math.pow(turns,1.3)*(.5+.5*clamp(Math.abs(number(thrust))/look.push)),.06,t);
  // Down into the water again. The faster she drops, the harder.
  const before=this.was;this.was={under,t};this.low=under<.12?0:this.low+Math.max(0,t-(before?.t??t))*.2;
  if(before&&before.under<.5&&under>=.5&&this.low<.55){
   const pace=clamp((under-before.under)/Math.max(.012,t-before.t)/9,.08,1),force=look.splash*(.25+.75*pace)*(gear?1:.7);
   Bank.shot(this.ctx,DROPS[this.chance()<.5?0:1],this.out,{gain:.62*force*volume,rate:mix(1.18,.86,pace)*mix(.94,1.07,this.chance())});this.low=1;
  }
 }
 stop(){for(const s of this.sources)try{s.stop();}catch{}for(const n of [...this.sources,...this.nodes])n.disconnect();this.sources=[];}
}
global.TackPropAudio={PropVoice,KINDS,names:[...LOOPS,...DROPS]};
})(globalThis);
