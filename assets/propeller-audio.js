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
// A jetski has no gear, only a bucket (outboard-audio.js).
const KINDS={
 rib:{gear:1.75,push:7000,rush:.62,low:[220,1300],gurgle:.45,chop:.95,spit:0,splash:1,clunk:['metal',2.6,1],back:1,slosh:1},
 mahogni:{gear:1.40,push:8000,rush:.55,low:[200,1100],gurgle:1.0,chop:.8,spit:.10,splash:1.1,clunk:['stern',1.8,1],back:.9},
 gummi:{gear:2.08,push:900,rush:.40,low:[320,1700],gurgle:.55,chop:.6,spit:.05,splash:.55,clunk:['metal',3,1.25],idle:900,back:.7,slosh:.8},
 jetski:{gear:1,push:6000,rush:.58,low:[340,1500],gurgle:.45,chop:.55,spit:.05,splash:.7},
 ferry:{gear:4.96,push:15900,rush:.95,low:[120,620],gurgle:0,chop:1,spit:0,splash:1.6,clunk:['deep',1.7,.72],back:.8},
 sail:{gear:2.55,push:3200,rush:.30,low:[170,900],gurgle:.60,chop:.6,spit:.34,splash:.8,clunk:['deep',1.7,1.25],idle:900,back:.7,slosh:.8}
};
const LOOPS=['bobler','skruevand'],DROPS=['plask-1','plask-2'];
// The dog clutch going home, heard from the boat: it happens down in the
// gearcase, so what arrives has come up through the leg and the transom. Dull,
// ringing mostly between 200 and 500 Hz, and slow enough to follow: the dogs
// rap against each other, meet, and the shaft takes up its slack. Lengths and
// pitch follow recordings of real shifts. metal: an outboard's leg. stern: the
// V8's drive. deep: a big gearbox inside the hull.
// ring: [Hz, how fast it dies, level]. thud: [Hz, how fast it dies, level].
const CLUNKS={
 metal:{ring:[[232,13,.9],[294,14,1],[383,17,.7],[512,24,.4],[810,45,.14],[236,6,.2]],thud:[96,13,.45]},
 stern:{ring:[[206,11,.9],[257,12,1],[341,15,.75],[452,21,.45],[700,40,.13],[214,5,.22]],thud:[72,10,.55]},
 deep:{ring:[[128,8,.9],[207,10,1],[266,13,.7],[375,20,.4],[560,35,.14],[132,4.5,.22]],thud:[46,8,1.1]}
};
// What happens, by the way she goes: [when, how hard, which part]. Astern the
// dogs skip over each other longer before they catch. Coming out is a let-go.
const WAYS={
 ahead:[[0,.13,'tick'],[.022,.2,'tick'],[.042,1,'all'],[.175,.3,'ring'],[.19,.3,'thud']],
 astern:[[0,.16,'tick'],[.034,.26,'tick'],[.066,.3,'tick'],[.11,1,'all'],[.255,.35,'ring'],[.27,.35,'thud']],
 out:[[0,.2,'tick'],[.018,.55,'ring'],[.024,.3,'thud']]
};
const clunks=new WeakMap();
function clunk(ctx,kind,way='ahead'){
 let set=clunks.get(ctx);if(!set)clunks.set(ctx,set={});const key=kind+way;if(set[key])return set[key];
 const rate=22050,c=CLUNKS[kind],buffer=ctx.createBuffer(1,rate*.9,rate),x=buffer.getChannelData(0);let seed=kind==='deep'?811:577,peak=0;
 const chance=()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};
 for(const [at,force,part] of WAYS[way]){
  let low=0;
  for(let i=Math.round(at*rate);i<x.length;i++){
   const t=i/rate-at;low+=.12*(chance()-low);let v;
   // A rap of the dogs is short; the blow itself swells for a hundredth or two
   // of a second, as heavy parts and the water round them give way.
   if(part==='tick')v=(2.5*low+Math.sin(6.2832*c.ring[2][0]*t))*Math.exp(-t*90)*Math.min(1,t*350);
   else{
    v=0;
    if(part!=='thud'){v+=2.2*low*Math.exp(-t*45);for(const [f,fall,level] of c.ring)v+=level*Math.sin(6.2832*f*t)*Math.exp(-t*fall);}
    if(part!=='ring'){const [f,fall,level]=c.thud;v+=level*1.3*Math.sin(6.2832*f*(t+.012*(1-Math.exp(-t*40))))*Math.exp(-t*fall);}
    v*=t<.022?.5-.5*Math.cos(Math.PI*t/.022):1;
   }
   x[i]+=force*v;
  }
 }
 // The hull between the gearcase and the ear takes the edge off it.
 const soft=1-Math.exp(-6.2832*1100/rate);let one=0,two=0;
 for(let i=0;i<x.length;i++){one+=soft*(x[i]-one);two+=soft*(one-two);x[i]=two;peak=Math.max(peak,Math.abs(two));}
 for(let i=0;i<x.length;i++)x[i]*=.9/peak*Math.min(1,(x.length-i)/(rate*.1));
 return set[key]=buffer;
}
// The faster she idles when the lever is pulled, the harder the dogs meet, as
// far as the boat's own jolt goes.
const clunkStrength=(rpm,idle=650)=>clamp(rpm/idle,1,1.8);
class PropVoice{
 // engine: the voice in engine-voice.js whose drive turns this propeller.
 constructor(ctx,out,kind,engine,seat=0,box=out){
  this.ctx=ctx;this.look=KINDS[kind];this.nodes=[];this.sources=[];this.out=out;this.box=box;this.shifted=null;this.seat=seat;this.seed=4409+seat*977;this.was=null;this.low=1;
  const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);this.nodes.push(g);return g;};
  const filter=(type,f,q,to,boost=0)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.gain.value=boost;b.connect(to);this.nodes.push(b);return b;};
  const turn=(type,ratio,to)=>{const o=ctx.createOscillator(),r=gain(o.frequency,ratio);o.type=type;o.frequency.value=0;engine.drive.connect(r);o.connect(to);o.start();this.sources.push(o);return o;};
  // The gurgle comes in lumps, one for each working cycle, until they run together.
  this.gurgle=gain(out,0);const soft=filter('lowpass',700,.7,this.gurgle),lump=gain(soft,1);this.lumps=gain(lump.gain,0);turn('triangle',1/120,this.lumps);
  this.rush=gain(out,0);const tone=filter('lowpass',300,.5,this.rush),deep=filter('lowshelf',210,.7,tone,11),beat=gain(deep,1);this.beat=gain(beat.gain,.16);turn('sine',1/60/this.look.gear*3,this.beat);
  // The blades strike the surface one after the other, and never quite alike.
  this.chop=gain(out,0);const crack=filter('bandpass',1500,.45,this.chop),gate=gain(crack,.12),blade=gain(gate.gain,.5);turn('sawtooth',-1/60/this.look.gear,blade);turn('square',1/60/this.look.gear*3,gain(gate.gain,.3));
  this.uneven=gain(this.chop.gain,0);const sway=ctx.createBufferSource();sway.buffer=global.TackEngineVoice.wander(ctx);sway.loop=true;sway.playbackRate.value=3.1+.4*seat;sway.connect(this.uneven);sway.start(0,seat*2.1);this.sources.push(sway);
  // Astern the whole rush heaves too.
  this.heave=gain(this.rush.gain,0);sway.connect(this.heave);
  this.spit=gain(out,0);const drops=filter('bandpass',1700,.5,this.spit),puff=gain(drops,.35),puffs=gain(puff.gain,.55);turn('sawtooth',-1/340,puffs);sway.connect(gain(puff.gain,.3));
  this.water=[beat,gate,puff];this.lump=lump;this.fed=false;this.slapAt=0;
  if(this.look.slosh){this.slosh=gain(out,0);this.water.push(filter('bandpass',850,.6,this.slosh));this.surge=gain(this.slosh.gain,0);sway.connect(this.surge);}
  this.knob={gurgle:new Knob(this.gurgle.gain,0,.01),soft:new Knob(soft.frequency,undefined,.02),lumps:new Knob(this.lumps.gain,0,.02),rush:new Knob(this.rush.gain,0,.01),tone:new Knob(tone.frequency,undefined,.02),chop:new Knob(this.chop.gain,0,.01),uneven:new Knob(this.uneven.gain,0,.02),heave:new Knob(this.heave.gain,0,.03),crack:new Knob(crack.frequency,undefined,.03),spit:new Knob(this.spit.gain,0,.02),slosh:this.slosh&&new Knob(this.slosh.gain,0,.03),surge:this.surge&&new Knob(this.surge.gain,0,.03)};
  for(const name of [...LOOPS,...DROPS])Bank.load(ctx,name);
 }
 // The recordings come in when they are there.
 feed(){
  if(this.fed||!LOOPS.every(Bank.get))return;this.fed=true;
  const start=(name,rate,...to)=>{const s=Bank.source(this.ctx,name);s.playbackRate.value=rate;for(const n of to)s.connect(n);s.start(0,s.loopStart+(.4+this.seat*1.9)%2.5);this.sources.push(s);return s;};
  this.bubbles=new Knob(start('bobler',1,this.lump).playbackRate,1,.02);start('skruevand',this.look===KINDS.ferry?.72:1-.06*this.seat,...this.water);
 }
 // In or out of gear: a knock, harder going in than coming out. Twin engines
 // never go home in quite the same instant.
 shift(gear,rpm,volume,t){
  const was=this.shifted,now=Math.sign(number(gear));this.shifted=now;
  const c=this.look.clunk;if(!c||was===null||was===now||rpm<300||!(volume>0))return;
  const source=this.ctx.createBufferSource(),level=this.ctx.createGain();source.buffer=clunk(this.ctx,c[0],now>0?'ahead':now<0?'astern':'out');source.playbackRate.value=c[2]*mix(.95,1.05,this.chance());
  // The faster she idles, the harder the dogs meet.
  level.gain.value=c[1]*volume*(now?1:.55)*clunkStrength(rpm,this.look.idle)*mix(.92,1.08,this.chance());source.connect(level);level.connect(this.box);source.onended=()=>level.disconnect();source.start(t+.001+.055*this.seat);
 }
 chance(){this.seed=(Math.imul(this.seed,1664525)+1013904223)|0;return (this.seed>>>0)/4294967295;}
 // rpm and full: the engine's revs now and at full speed. gear: 0 in neutral.
 // wet: how well the blades hold, thrust in N. t: the audio clock.
 update({rpm,full,gear=1,order=gear,under=1,exhaust=0,wet=under,thrust=0,volume=1},t){
  this.feed();const k=this.knob,look=this.look,turns=clamp(rpm/full,0,1.1),run=smooth(120,420,rpm)*volume,on=gear?1:0;
  this.shift(order,rpm,volume,t);
  const back=gear<0?look.back||0:0,half=4*under*(1-under),push=clamp(Math.abs(number(thrust))/look.push);
  k.gurgle.to(look.gurgle*run*Math.pow(clamp(exhaust),.7)*mix(.75,1.15,Math.sqrt(turns))*2.2,.05,t);
  k.soft.to(mix(620,2600,turns),.1,t);k.lumps.to(mix(look===KINDS.rib?.45:.80,.10,smooth(.10,.42,turns)),.2,t);this.bubbles?.to(mix(.82,1.3,turns),.25,t);
  // Air among the blades takes the depth out of the rush before it is gone.
  const rush=look.rush*(1+.6*back)*run*on*Math.min(under,mix(.35,1,wet))*(.16*Math.min(1,turns*4)+.40*turns+.75*Math.pow(push,.7)+(look.clunk?.11+.09*back:0));k.rush.to(rush,.06,t);k.heave.to(.45*back*rush,.06,t);
  k.tone.to(mix(look.low[0],look.low[1],Math.pow(turns,1.3)),.08,t);
  const chop=look.chop*run*on*(Math.pow(half,1.2)*(.25+1.1*Math.sqrt(turns))+back*under*(.9+2.2*Math.sqrt(turns)));k.chop.to(chop,.035,t);k.uneven.to(chop*(back?1.3:.45),.06,t);k.crack.to(mix(700,1300,turns)*(back?.7:1),.1,t);
  if(this.slosh){
   const wash=back?look.slosh*run*under*(.7+1.6*Math.sqrt(turns)):0;k.slosh.to(wash,.12,t);k.surge.to(wash*.9,.12,t);
   if(wash&&t>=this.slapAt){Bank.shot(this.ctx,DROPS[this.chance()<.5?0:1],this.out,{gain:.34*look.slosh*volume*mix(.6,1.3,this.chance()),rate:mix(.95,1.3,this.chance())});this.slapAt=t+mix(.3,.75,this.chance());}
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
global.TackPropAudio={PropVoice,KINDS,clunk,clunkStrength,names:[...LOOPS,...DROPS]};
})(globalThis);
