/* All that is heard on board, and the way it takes to the ears. No sound before
 * the player has touched the game.
 *
 * Four groups with a volume each: engine, water, wind, and what lies around.
 * The engines are heard from where the camera is: fainter and without the high
 * notes at a distance, and from the side she lies on. At the end stand a limiter
 * and a soft ceiling, so that much at once is only loud and never harsh.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,Knob=Bank.Knob,GROUPS=['motor','vand','vind','omgivelser'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0,mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// Where the camera follows each boat from, in metres. There she sounds as she is.
const NEAR={laser:12.5,optimist:6,skiff:15.6,'29er':14,folkboat:20,dinghy:28,yacht:34,ac75:49,ac72:74,windsurfer:10,ferry:28,faaborg3:45,rib:15.5,jetski:7.5,mahogni:14.6,longship:40,gummi:7,minijet:6.5,speedboat:13};
// A boat's card (simulation/boat-cards.js) may bring her own, under 'near'.
Object.assign(NEAR,global.SailingBoatCards?.table('near'));
const LEVEL=.38;
// A straight line up to `knee`, and from there a bend that never reaches 1.
function ceiling(reach,knee=.80){
 const n=4097,out=new Float32Array(n),room=.97-knee;
 for(let i=0;i<n;i++){const x=(i/(n-1)*2-1)*reach,a=Math.abs(x);out[i]=Math.sign(x)*(a<knee?a:knee+room*Math.tanh((a-knee)/room));}
 return out;
}
class SeaAudio{
 // game: what the sound needs to know. volume(), mix(), rain(s), env(), launch()
 // and ears(): {eye, head}, the camera, and whether it is somebody's own eyes.
 constructor(game){this.ctx=null;this.game=game;this.quiet=0;this.dunked=0;this.at=this.turned=-1;this.done={};}
 start(){
  try{
   if(!this.ctx){const C=global.AudioContext||global.webkitAudioContext;if(!C)return;this.build(this.ctx=new C());}
   if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
  }catch(e){console.warn('Lyd er ikke tilgængelig:',e.message);}
 }
 build(c){
  const gain=(to,value=1)=>{const g=c.createGain();g.gain.value=value;g.connect(to);return g;};
  const filter=(type,frequency,q,to)=>{const f=c.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to);return f;};
  // The limiter lifts everything as it is built into the browser; `made` takes
  // that away again, so a quiet sea is as quiet as it was.
  const reach=4,bend=c.createWaveShaper();bend.curve=ceiling(reach);bend.connect(c.destination);
  const made=gain(bend,1/reach/1.22536),limit=c.createDynamicsCompressor();for(const [name,v] of Object.entries({threshold:-4,knee:3,ratio:20,attack:.002,release:.16}))limit[name].value=v;limit.connect(made);
  this.master=gain(limit,LEVEL);this.top=c.sampleRate/2;this.hush=filter('lowpass',this.top,.5,this.master);
  this.group=Object.fromEntries(GROUPS.map(name=>[name,gain(this.hush)]));
  // The boat's own engines, at their distance.
  this.air=filter('lowpass',this.top,.5,this.group.motor);this.side=c.createStereoPanner?.();if(this.side)this.side.connect(this.air);
  // Two channels from here, or the panner would take three decibels off a lone engine.
  this.engines=gain(this.side||this.air);this.engines.channelCount=2;this.engines.channelCountMode='explicit';
  this.knob={master:new Knob(this.master.gain,LEVEL),hush:new Knob(this.hush.frequency,this.top,.03),air:new Knob(this.air.frequency,this.top,.03),near:new Knob(this.engines.gain,1,.02),...Object.fromEntries(GROUPS.map(name=>[name,new Knob(this.group[name].gain,1)]))};
  if(this.side)this.knob.side=new Knob(this.side.pan,0,0);
  // The water she stirs up is as far away as she is.
  this.foam=filter('lowpass',this.top,.5,this.group.vand);this.wake=gain(this.foam);this.knob.foam=new Knob(this.foam.frequency,this.top,.03);this.knob.wake=new Knob(this.wake.gain,1,.02);
  // The wind comes from its own side.
  const lee=c.createStereoPanner?.();if(lee){lee.connect(this.group.vind);this.knob.lee=new Knob(lee.pan,0,0);}
  this.breeze=gain(lee||this.group.vind);this.breeze.channelCount=2;this.breeze.channelCountMode='explicit';
  const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),data=buffer.getChannelData(0);let seed=92831,low=0;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const n=((seed>>>0)/4294967295)*2-1;low=.985*low+.015*n;data[i]=.62*n+low*2;}
  this.source=c.createBufferSource();this.source.buffer=buffer;this.source.loop=true;
  this.source.start();
 }
 // From the camera to the boat: how far, which side, and whether the ears are in
 // the water. The game keeps the eyes of a swimmer just above it, so eyes that
 // low belong to a head that is under.
 listen(s,t){
  const ears=this.game.ears?.(),eye=ears?.eye,m=eye?.matrixWorld.elements;if(!m)return;
  const near=NEAR[s.boatId]||20,back=near*.12,x=s.x-Math.cos(s.theta)*back-m[12],y=.3-m[13],z=-(s.y-Math.sin(s.theta)*back)-m[14],far=Math.max(.5,Math.hypot(x,y,z));
  this.aboard=far<near*.42;
  this.knob.near.to(clamp((near/far)**.6,.10,1.25),.12,t);
  this.knob.side?.to(.6*(m[0]*x+m[1]*y+m[2]*z)/far*smooth(1,6,far),.10,t);
  const w=s.wind;if(w?.aws>.5)this.knob.lee?.to(clamp(-.45*(m[0]*number(w.avx)-m[2]*number(w.avy))/w.aws,-.45,.45),.4,t);
  // On deck and in the wheelhouse of the ferry there is steel between.
  const dull=clamp(20000*(1.7*near/far)**1.35,260,this.top);this.knob.air.to(this.aboard&&global.SailingFerry.isFerry(s.boatId)?2600:dull,.15,t);
  this.knob.foam.to(Math.max(500,dull),.15,t);this.knob.wake.to(clamp((near/far)**.6,.10,1.1),.12,t);
  let deep=0;if(m[13]<2.6){const wave=global.SailPhysics.waveHeightAt(m[12],-m[14],s.time,this.game.env()),low=m[13]-wave;deep=low<0?1:ears.head?smooth(.19,.165,low):0;}
  if(deep||this.dunked){this.dunked=deep;this.knob.hush.to(deep?mix(this.top**.5,420**.5,deep)**2:this.top,deep?.05:.12,t);}
 }
 // Nobody listens: the whole graph stands still until there is something to hear.
 rest(t){
  if(this.quiet===0)this.quiet=t+1.5;
  else if(t>this.quiet&&this.ctx.state==='running'&&this.ctx.close){this.ctx.suspend().catch(()=>{});this.slept=true;}
 }
 update(s,active){
  if(!this.ctx)return;const c=this.ctx,t=c.currentTime,volume=this.game.volume(),on=active&&volume>0?1:0;
  if(on){this.quiet=0;if(this.slept){this.slept=false;c.resume().catch(()=>{});}}else this.rest(t);
  this.knob.master.to(on*volume*LEVEL,.06,t);
  // Sails and water are heard twenty times a second, the rest more seldom, and at
  // sixty pictures a second they take turns, one in each picture.
  let left=t-this.at>.036?9:1;this.at=t;const due=(name,every)=>{if(!left||t-(this.done[name]??-9)<every)return false;this.done[name]=t;left--;return true;};
  const sails=due('sail',.045),water=due('hull',.045),place=due('place',.2);
  if(due('listen',.09)){this.listen(s,t);const levels=this.game.mix?.();if(levels)for(const name of GROUPS)this.knob[name].to(number(levels[name]??1),.06,t);}
  const noise=this.source,env=this.game.env();
  this.sail??=global.TackSailAudio.create(c,this.group.vind,{noise,breeze:this.breeze});this.sail.feel(s);if(sails)this.sail.update(s,on,this.game.winch?.()||0);
  this.hull??=global.TackHullAudio.create(c,this.wake,{noise});this.hull.feel(s);if(water)this.hull.update(s,on,env.waveHeight);
  this.place??=global.TackPlaceAudio.create(c,this.group.omgivelser,{noise});if(place)this.place.update(s,on,env,this.game.rain(s));
  // The car has its own way to the ears.
  this.game.launch()?.sound(c,this.group.motor,on);
  // A board under sail slaps too quickly to be left out of any picture.
  if(s.boatId==='windsurfer')this.board??=global.TackWindsurfAudio?.create(c,this.wake,{wind:this.group.vind});
  this.board?.update(s,on);
  // Hollow and light: the small waves drum under the skiff, and her boards hum.
  if(s.boatId==='skiff'||s.boatId==='29er')this.skiff??=global.TackSkiffAudio?.create(c,this.wake,noise,{rush:false});
  this.skiff?.update(s,on);
  // Sixty oars in time, and oak that creaks.
  if(s.boatId==='longship')this.longship??=global.TackLongshipAudio?.create(c,this.wake);
  this.longship?.update(s,on);
  // The other players, from where they are.
  if(this.game.others){
   this.peers??=global.TackOthersAudio.create(c,this.group,noise,{env:this.game.env,eye:()=>this.game.ears?.()?.eye});
   try{this.peers.update(this.game.others(),on,s.time);}catch(e){global.TackCrashLog?.record('contained',e,{part:'lyd'});}
  }
  // Every second picture is enough for an engine: each value glides to the next.
  if(t-this.turned<.022)return;this.turned=t;
  const engines=this.engines,vand=this.wake,around=this.group.omgivelser;
  // The starter and the last cough, on the timeline the shaking follows.
  this.starter??=global.TackStartAudio?.create(c,engines);this.starter?.update(s,on);
  if(global.SailingFerry.isFerry(s.boatId))this.ferry??=global.TackFerryAudio?.create(c,engines,{water:vand,around});
  this.ferry?.update(s,on,this.aboard,env.waveHeight);
  if(['rib','jetski','mahogni','gummi','minijet','speedboat','sportsfisker','racerkat','wakeboard'].includes(s.boatId))this.craft??=global.TackOutboardAudio?.create(c,engines,{water:vand,around});
  this.craft?.update(s,on);
  // The yacht's small diesel is the same engine, only quieter.
  const engine=global.SailingGearView?.engineVoice(s,env);
  if(engine)this.engine??=global.TackFerryAudio?.create(c,engines,{water:vand,around});
  this.engine?.update(engine||{boatId:null},engine?on*.45:0);
  // Anchor chain, splash, knocks on the hull and creaking fenders.
  this.gear??=global.TackGearAudio?.create(c,around);this.gear?.update(s,on);
 }
}
SeaAudio.GROUPS=GROUPS;SeaAudio.NEAR=NEAR;SeaAudio.ceiling=ceiling;
global.TackSeaAudio=SeaAudio;
})(globalThis);
