/* What lies around her: rain, the masts of a harbour in the wind, water under the
 * quays, waves on a shore, and gulls. Nothing is fetched before she is near it.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,{Knob,Bed}=Bank,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
const GULLS=['maage-1','maage-2','maage-3'];
// How near a harbour is, 0 to 1, and the way to it. Metres on the chart.
function harbour(x,y){
 let best=0,at=null;
 for(const p of global.SeaChart?.ports||[]){const r=p.radius||90,d=Math.hypot(p.x-x,p.y-y),near=smooth(r+330,r*.55,d);if(near>best){best=near;at=p;}}
 return {near:best,at};
}
function create(ctx,out,{noise}){
 const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);return g;};
 const rain=gain(out),drops=ctx.createBiquadFilter();drops.type='highpass';drops.frequency.value=1900;noise.connect(drops);drops.connect(rain);
 const masts=new Bed(ctx,'havnerig',out),quay=new Bed(ctx,'klukken',out,{rate:.92}),shore=new Bed(ctx,'braending',out),falling=new Knob(rain.gain,0,.02);
 const roll=Bank.dice(6011);let tick=0,near=0,land=900,cry=0,at=null;
 return {
  get near(){return near;},
  update(s,on,env,wet){
   const t=ctx.currentTime;falling.to(on*number(wet)*.19,.35,t);
   if(!on){for(const b of [masts,quay,shore])b.to(0,1,.1,t);return;}
   if(tick++%12)return;
   if(tick%60===1){({near,at}=harbour(number(s.x),number(s.y)));land=number(global.SailingWorld?.sample(s.x,s.y)?.distance??900);}
   const tws=number(s.wind?.tws??s.wind?.aws),waves=number(env?.waveHeight);
   masts.to(.36*near*mix(.18,1,smooth(2.5,13,tws)),clamp(.90+.012*tws,.9,1.14),.6,t);
   quay.to(.20*near*(.35+.65*clamp(waves/.6)),.92,.6,t);
   // Waves break on a shore, and far out only when it blows hard.
   const close=smooth(260,20,land)*(1-.75*near);
   shore.to(.42*close*mix(.12,1,clamp(waves/1.1))+.15*smooth(.7,2,waves)*smooth(7,15,tws),mix(.86,1,close),.8,t);
   if(!cry)cry=t+mix(3,9,roll());
   else if(t>cry){
    const place=Math.max(near,.45*smooth(320,60,land))*(1-smooth(11,17,tws))*(1-smooth(.6,.95,number(env?.daylight)))*(1-smooth(.3,.8,number(wet)));
    if(place>.12){let n=Math.floor(roll()*3);for(const name of GULLS)Bank.load(ctx,name);Bank.shot(ctx,GULLS[n],out,{gain:.24*place*mix(.35,1,roll()),rate:mix(.92,1.08,roll()),pan:mix(-.85,.85,roll())});}
    cry=t+mix(2.5,17,roll())/Math.max(.35,near);
   }
  }
 };
}
global.TackPlaceAudio={create,harbour};
})(globalThis);
