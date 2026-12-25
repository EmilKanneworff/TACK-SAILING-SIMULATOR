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
const NEAR={racer:12.5,dinghy:28,yacht:34,ac75:49,ac72:74,windsurfer:10,ferry:28,rib:15.5,jetski:7.5,mahogni:14.6};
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
 constructor(game){this.ctx=null;this.game=game;this.quiet=0;this.dunked=0;this.frame=0;}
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
  const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),data=buffer.getChannelData(0);let seed=92831,low=0;
  for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const n=((seed>>>0)/4294967295)*2-1;low=.985*low+.015*n;data[i]=.62*n+low*2;}
  this.source=c.createBufferSource();this.source.buffer=buffer;this.source.loop=true;
  const lane=(type,frequency,q,group)=>{const out=gain(this.group[group],0);this.source.connect(filter(type,frequency,q,out));return out;};
  this.windGain=lane('bandpass',440,.55,'vind');this.seaGain=lane('lowpass',1400,1,'vand');this.flapGain=lane('lowpass',170,1,'vind');this.rainGain=lane('highpass',1900,1,'omgivelser');
  this.foilGain=lane('bandpass',2200,.7,'vand');this.impactGain=lane('lowpass',240,1,'vand');this.pawlGain=lane('bandpass',2900,2.4,'vind');this.source.start();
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
  this.knob.air.to(clamp(20000*(1.7*near/far)**1.35,260,this.top),.15,t);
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
  if(this.frame++%4===0){this.listen(s,t);const levels=this.game.mix?.();if(levels)for(const name of GROUPS)this.knob[name].to(number(levels[name]??1),.06,t);}
  this.sail(s,on,t);
  const engines=this.engines,vand=this.group.vand,around=this.group.omgivelser;
  if(s.boatId==='ferry')this.ferry??=global.TackFerryAudio?.create(c,engines,{water:vand,around});
  this.ferry?.update(s,on);
  if(['rib','jetski','mahogni'].includes(s.boatId))this.craft??=global.TackOutboardAudio?.create(c,engines,{water:vand,around});
  this.craft?.update(s,on);
  if(s.boatId==='windsurfer')this.board??=global.TackWindsurfAudio?.create(c,vand,{wind:this.group.vind});
  this.board?.update(s,on);
  // The car has its own way to the ears.
  this.game.launch()?.sound(c,this.group.motor,on);
  // The yacht's small diesel is the same engine, only quieter.
  const engine=global.SailingGearView?.engineVoice(s,this.game.env());
  if(engine)this.engine??=global.TackFerryAudio?.create(c,engines,{water:vand,around});
  this.engine?.update(engine||{boatId:null},engine?on*.45:0);
  // Anchor chain, splash, knocks on the hull and creaking fenders.
  this.gear??=global.TackGearAudio?.create(c,around);this.gear?.update(s,on);
 }
 sail(s,on,t){
  this.windGain.gain.setTargetAtTime(on*clamp(s.wind.aws/13,0,1)*.32,t,.18);
  const flight=s.foiling,hullWet=flight?clamp(flight.hullWetFraction||0,0,1):1;
  this.seaGain.gain.setTargetAtTime(on*clamp(s.speed/(flight?14:5),0,1)*(.22+.04*Math.sin(s.time*2))*hullWet,t,.14);
  const rig=s.rig,loose=Math.max(rig?.mainDraftLoose??0,rig?.midDraftLoose??0,rig?.headDraftLoose??0,rig?.jibDraftLoose??0);
  const cloth=Math.max(rig?.flutter??0,rig?.jibFlutter??0,(s.spinnaker?.flutter??0)*.32,.052*loose*(rig?.rippleWind??0));
  const flutter=cloth*(.48+.52*Math.sin(rig?.flutterPhase??0)**2);
  this.flapGain.gain.setTargetAtTime(on*flutter,t,.048);
  this.rainGain.gain.setTargetAtTime(on*this.game.rain(s)*.19,t,.35);
  this.foilGain.gain.setTargetAtTime(on*(flight?clamp(s.speed/30,0,1)*clamp(flight.liftFraction||0,0,1)*.21:0),t,.22);
  const impact=Math.max(clamp(s.hydro?.slamSeverity||0,0,1)*.45,(s.rig?.gybeImpact??0)*.60);
  this.impactGain.gain.setTargetAtTime(on*impact,t,.055);
  // Hauling a sheet turns a winch, or the ratchet block on the Laser. It
  // clicks once per tooth and louder under load. Easing runs silently.
  const hauled=clamp(s.sheet-(this.sheet??s.sheet),0,.05);this.sheet=s.sheet;
  this.teeth=flight||s.recovering?0:(this.teeth||0)+hauled*46;
  if(this.teeth>=1){
   this.teeth%=1;const pull=clamp(Math.abs((s.sail?.main?.pressurePa||0)*(s.sail?.main?.area||0))/(global.SailPhysics.configFor(s).mass*4),0,1);
   this.pawlGain.gain.setValueAtTime(on*(.16+.34*pull),t);this.pawlGain.gain.setTargetAtTime(0,t+.003,.009);
  }
 }
}
SeaAudio.GROUPS=GROUPS;SeaAudio.ceiling=ceiling;
global.TackSeaAudio=SeaAudio;
})(globalThis);
