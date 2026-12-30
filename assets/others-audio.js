/* The other players, heard where they are: engine, sails and the water round the
 * hull of the nearest boats. Nothing is sent for it. The sounds are those of her
 * own boat, made here from what the others' states already tell, so fainter and
 * duller with the distance to the camera and from the side they lie on.
 */
(function(global){
'use strict';
// How many are heard at once, and how far off the last of them can be.
const VOICES=2,REACH=160,CLOSE=14;
const MOTOR=['rib','jetski','mahogni','gummi','minijet','speedboat','sportsfisker','racerkat','wakeboard'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
function create(ctx,groups,noise,{env,eye,winch=0}){
 const slots=[];let turn=0;
 // One boat's own way to the ears, in each of the three groups it is heard in.
 function slot(){
  const way=to=>{
   const gain=ctx.createGain(),tone=ctx.createBiquadFilter(),pan=ctx.createStereoPanner?.();
   gain.gain.value=0;tone.type='lowpass';tone.frequency.value=8000;gain.connect(tone);
   if(pan){tone.connect(pan);pan.connect(to);}else tone.connect(to);
   return {in:gain,tone,pan};
  };
  const ways={motor:way(groups.motor),water:way(groups.vand),wind:way(groups.vind)};
  // Wind past the ears is heard only aboard, so hers goes nowhere.
  const nowhere=ctx.createGain();nowhere.gain.value=0;nowhere.connect(ways.wind.in);
  return {id:null,state:null,ways,nowhere,voices:{},heard:false};
 }
 function set(one,level,dull,side,t){
  for(const way of Object.values(one.ways)){
   way.in.gain.setTargetAtTime(level,t,.12);way.tone.frequency.setTargetAtTime(dull,t,.15);way.pan?.pan.setTargetAtTime(side,t,.12);
  }
 }
 function sound(one,s,on){
  const v=one.voices,{motor,water,wind}=one.ways,engines={water:water.in,around:water.in};
  v.hull??=global.TackHullAudio.create(ctx,water.in,{noise});v.hull.feel(s);v.hull.update(s,on,env().waveHeight);
  v.sail??=global.TackSailAudio.create(ctx,wind.in,{noise,breeze:one.nowhere});v.sail.feel(s);v.sail.update(s,on,winch);
  if(MOTOR.includes(s.boatId))v.craft??=global.TackOutboardAudio?.create(ctx,motor.in,engines);
  v.craft?.update(s,on);
  if(s.boatId==='ferry')v.ferry??=global.TackFerryAudio?.create(ctx,motor.in,engines);
  v.ferry?.update(s,on,false,env().waveHeight);
  // A sailing boat's small diesel. The one voice is shared, so it is read now.
  const small=global.SailingGearView?.engineVoice(s,env());
  if(small)v.small??=global.TackFerryAudio?.create(ctx,motor.in,engines);
  v.small?.update(small||{boatId:null},small?on*.45:0);
  if(s.boatId==='longship')v.longship??=global.TackLongshipAudio?.create(ctx,motor.in);
  v.longship?.update(s,on);
  if(s.boatId==='skiff'||s.boatId==='29er')v.skiff??=global.TackSkiffAudio?.create(ctx,water.in,noise,{rush:false});
  v.skiff?.update(s,on);
  if(s.boatId==='windsurfer')v.board??=global.TackWindsurfAudio?.create(ctx,water.in,{wind:wind.in});
  v.board?.update(s,on);
 }
 return {
  // What is heard now, for tests and for looking into.
  get heard(){return slots.filter(one=>one.heard).map(one=>({id:one.id,level:one.ways.motor.in.gain.value,distance:one.distance}));},
  // boats: the others by their id. time: her own clock, which theirs are heard by.
  update(boats,on,time){
   const camera=eye()?.matrixWorld.elements,t=ctx.currentTime;
   const near=!on||!camera||!boats?[]:[...boats].map(([id,s])=>({id,s,far:Math.hypot(s.x-camera[12],-s.y-camera[14])}))
    .filter(boat=>boat.far<REACH).sort((a,b)=>a.far-b.far).slice(0,VOICES);
   if(!near.length&&!slots.some(one=>one.heard))return;
   while(slots.length<near.length)slots.push(slot());
   // A boat keeps her voice for as long as she is among the nearest.
   for(const one of slots)if(!near.some(boat=>boat.id===one.id))one.id=null;
   for(const boat of near)if(!slots.some(one=>one.id===boat.id))slots.find(one=>one.id===null).id=boat.id;
   // One boat in each picture: two cost no more than one.
   const one=slots[turn++%slots.length],boat=near.find(boat=>boat.id===one.id);
   if(boat){
    const x=boat.s.x-camera[12],z=-boat.s.y-camera[14],far=Math.max(1,boat.far);
    set(one,clamp((CLOSE/far)**.9,0,1)*smooth(REACH,REACH*.7,far),clamp(20000*(24/far)**1.35,500,ctx.sampleRate/2),
     .7*clamp((camera[0]*x+camera[2]*z)/far,-1,1)*smooth(2,10,far),t);
    one.state={...boat.s,time};one.distance=far;one.heard=true;sound(one,one.state,1);
   }else if(one.heard){
    one.heard=false;set(one,0,500,0,t);sound(one,one.state,0);
   }
  }
 };
}
global.TackOthersAudio={create,VOICES,REACH};
})(globalThis);
