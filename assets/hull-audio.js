/* The water a boat moves through, for every boat in the game: small waves lapping
 * under her at rest, a quiet rush when she makes way, a loud one at speed, and a
 * slap when a wave hits the bottom. A foiler that lifts clear leaves all of it
 * behind; only the thin hiss of the foils remains.
 *
 * Speed, the wetted hull, the way the bow falls into a wave and the force of the
 * blow all come from the physics.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,{Knob,Bed}=Bank,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// lap: how much the water plays under her at rest. flow and fast: the speeds in
// m/s where the quiet and the loud rush begin and are full, and how loud. rate:
// big hulls sound deeper. hard: the blow, in her own weight, that is a full one. long: from the middle to the bow, m. slap: what she is made of.
const HULLS={
 laser:{hard:1.3,lap:.50,flow:[.3,2.6,.34],fast:[1.8,6.5,.40],rate:1.12,long:1.7,slap:'shell',splash:1.12},
 // A short pram: her flat bow slaps the chop, smaller and higher than the Laser.
 optimist:{hard:1.4,lap:.46,flow:[.25,1.8,.30],fast:[1.4,3.6,.32],rate:1.28,long:1.1,slap:'shell',splash:.9},
 skiff:{hard:1.1,lap:.50,flow:[.3,2.8,.36],fast:[3,9,.46],rate:1.08,long:2.4,slap:'shell',splash:1.05},
 folkboat:{hard:.6,lap:.64,flow:[.4,3.2,.40],fast:[2.6,5.5,.34],rate:.98,long:4.5,slap:'shell',splash:.85},
 '29er':{hard:1.05,lap:.46,flow:[.3,2.8,.33],fast:[3,9,.42],rate:1.13,long:2.3,slap:'shell',splash:.95},
 dinghy:{hard:0.5,lap:.60,flow:[.4,3.4,.40],fast:[2.6,7,.42],rate:1,long:4,slap:'shell',splash:.95},
 yacht:{hard:0.25,lap:.70,flow:[.4,3.4,.42],fast:[2.6,5.5,.38],rate:.88,long:5.5,slap:'glass',splash:.80},
 ac75:{hard:0.45,lap:.55,flow:[.5,4,.55],fast:[2.2,8,.85],rate:.94,long:8,slap:'carbon',splash:.76},
 ac72:{hard:0.45,lap:.60,flow:[.5,4,.55],fast:[2.2,8,.80],rate:.97,long:8,slap:'carbon',splash:.76},
 windsurfer:{lap:.30,flow:[.4,3,.20],fast:[3,10,.20],rate:1.16,long:.9,slap:null,splash:1.18},
 ferry:{lap:.75,flow:[.3,2.6,.40],fast:[1.6,5,.44],rate:.80,long:6,slap:'steel',splash:.80},
 faaborg3:{lap:.85,flow:[.3,2.8,.46],fast:[1.8,6,.50],rate:.74,long:16,slap:'steel',splash:.85},
 rib:{lap:.55,flow:[.4,4,.30],fast:[5,22,.30],rate:.94,long:3.4,slap:'rubber',splash:.95},
 // Two soft tubes and a light floor: a dull, quick slap.
 gummi:{lap:.38,flow:[.4,3,.22],fast:[4,14,.26],rate:1.16,long:1.3,slap:'rubber',splash:.9},
 jetski:{lap:.35,flow:[.4,3,.22],fast:[5,22,.26],rate:1.10,long:1.2,slap:'shell',splash:1.12},
 speedboat:{lap:.50,flow:[.4,4,.28],fast:[5,20,.30],rate:.98,long:2.8,slap:'shell',splash:.95},
 minijet:{lap:.30,flow:[.4,3,.20],fast:[4,14,.24],rate:1.18,long:1.1,slap:'shell',splash:.95},
 mahogni:{lap:.50,flow:[.4,4,.30],fast:[5,20,.32],rate:.92,long:3,slap:'wood',splash:.95},
 // Overlapping oak planks: a long, heavy wooden hull, deep and slow to answer.
 longship:{hard:0.2,lap:.75,flow:[.3,2.6,.42],fast:[2,6.5,.40],rate:.80,long:12,slap:'wood',splash:.85}
};
// A boat's card (simulation/boat-cards.js) may bring her own, under 'hull'.
Object.assign(HULLS,global.SailingBoatCards?.table('hull'));
// tone and ring: the note the hull answers with, Hz, and how long it lasts, s.
// body, knock and spray: the hull itself, the dull blow, and the water thrown up.
// along: the same wave meets the flat of the bottom further aft a moment later.
const SLAPS={
 rubber:{tone:58,ring:.055,body:.35,knock:1.45,spray:.80},
 shell:{tone:126,ring:.035,body:.14,knock:.38,spray:.95,along:.5},
 glass:{tone:82,ring:.10,body:.70,knock:.95,spray:.80},
 wood:{tone:104,ring:.085,body:.80,knock:1.10,spray:.75},
 carbon:{tone:68,ring:.17,body:.95,knock:.95,spray:.80},
 steel:{tone:46,ring:.18,body:.85,knock:.90,spray:.70}
};
const WAVES=['boelge-1','boelge-2','boelge-3','boelge-4'],SPLASHES=['plask-1','plask-2','plask-3'];
// noise: a steady hiss to filter, which is all there is until the recordings are here.
function create(ctx,out,{noise}){
 const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);return g;};
 const filter=(type,f,q,to)=>{const b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;b.connect(to);return b;};
 const lap=new Bed(ctx,'klukken',out),flow=new Bed(ctx,'skrog',out),fast=new Bed(ctx,'skrog-fart',out);
 const base=gain(out),baseTone=filter('lowpass',1400,.7,base);noise.connect(baseTone);
 const knock=gain(out),knockTone=filter('lowpass',170,1.3,knock),body=gain(out),shell=filter('bandpass',90,3.2,gain(body,3.4)),ring=ctx.createOscillator();noise.connect(knockTone);noise.connect(shell);ring.frequency.value=90;ring.connect(gain(body,.22));ring.start();
 const hiss=gain(out),hissTone=filter('bandpass',2400,2.4,hiss),song=gain(out),low=ctx.createOscillator(),high=ctx.createOscillator();noise.connect(hissTone);low.connect(song);high.connect(gain(song,.4));low.start();high.start();
 const k={base:new Knob(base.gain,0,.02),tone:new Knob(baseTone.frequency,undefined,.03),hiss:new Knob(hiss.gain,0,.02),hissTone:new Knob(hissTone.frequency,undefined,.02),song:new Knob(song.gain,0,.02),low:new Knob(low.frequency,300,.004),high:new Knob(high.frequency,900,.004),knock:new Knob(knock.gain,0),body:new Knob(body.gain,0)};
 const roll=Bank.dice(5107);let seenState=null,boat=null,force=0,struck=null,struckAt=-9,last=-1,over=false,rig=0,swim=0,gone=0,ready=false,seen=0,peak=0;
 // A blow on the bottom. Every one is a little different.
 function slap(kind,f,t){
  const q=SLAPS[kind],h=HULLS[boat],soft=mix(.75,1.15,roll());
  const note=q.tone*mix(.92,1.09,roll());shell.frequency.setValueAtTime(note*1.15,t);ring.frequency.cancelScheduledValues(t);ring.frequency.setValueAtTime(note*mix(1.35,1.6,f),t);ring.frequency.setTargetAtTime(note,t,.05);
  k.body.hit(q.body*f*soft,.004,q.ring*mix(.7,1.2,f),t);k.knock.hit(q.knock*f,.005,.055+.05*f,t);
  let n=Math.floor(roll()*WAVES.length);if(n===last)n=(n+1)%WAVES.length;last=n;
  const node=Bank.shot(ctx,WAVES[n],out,{gain:q.spray*Math.pow(f,.8)*soft,rate:h.rate*mix(1.12,.88,f)*mix(.93,1.07,roll()),pan:mix(-.3,.3,roll())});
  struck={f,node};struckAt=t;
  // The crest runs on under her and slaps the flat aft, softer and duller.
  if(q.along&&f>.2){const V=Math.max(1.5,Math.hypot(number(seenState?.vx),number(seenState?.vy))),later=clamp(h.long*1.4/V,.09,.35)*mix(.85,1.15,roll());
   let m=(n+1+Math.floor(roll()*(WAVES.length-1)))%WAVES.length;Bank.shot(ctx,WAVES[m],out,{gain:q.spray*q.along*Math.pow(f,.9)*mix(.7,1.1,roll()),rate:h.rate*mix(.9,.78,f),pan:mix(-.3,.3,roll()),at:t+later});}
 }
 return {
  // The hardest blow since last time. A wave can hit and be gone between two updates.
  feel(s){const v=number(s.motor?s.motor.slam:s.foiling?s.foiling.slamSeverity:s.hydro?.slamSeverity);if(v>peak)peak=v;},
  update(s,on,waves){
   const t=ctx.currentTime,h=HULLS[s.boatId];seenState=s;if(!h||!on){lap.to(0,1,.1,t);flow.to(0,1,.1,t);fast.to(0,1,.1,t);k.base.to(0,.1,t);k.hiss.to(0,.1,t);k.song.to(0,.1,t);force=0;return;}
   if(boat!==s.boatId){boat=s.boatId;over=!!s.capsized;rig=1;swim=number(s.crewSwim);gone=9;force=9;}
   const m=s.motor,flight=s.foiling,V=Math.hypot(number(s.vx),number(s.vy));
   // How much of her is in the water: a foiler's hull, or a planing bottom.
   const wet=flight?Math.sqrt(clamp(number(flight.hullWetFraction)*3)):m&&m.wetArea!=null?smooth(.02,.5,m.wetArea):1;
   // The bow falls into the wave, and the rush swells; lifting, it dies away.
   const fall=-(number(s.heaveVelocity)+number(s.pitchRate)*h.long),press=clamp(fall/1.3,-.7,1.1)*smooth(.3,2,V),lean=1+.35*smooth(.25,.7,Math.abs(number(s.heel)));
   const quiet=h.flow[2]*smooth(h.flow[0],h.flow[1],V)*mix(1,.65,smooth(h.fast[0],h.fast[1],V))*wet*lean*(1+.45*press),loud=h.fast[2]*Math.pow(clamp((V-h.fast[0])/(h.fast[1]-h.fast[0]),0,1.25),1.2)*wet*lean*(1+.60*press);
   flow.to(quiet,h.rate*clamp(.88+.06*V/h.flow[1]*2,.85,1.12),.09,t);fast.to(loud,h.rate*clamp(.86+.20*(V-h.fast[0])/(h.fast[1]-h.fast[0]),.84,1.12),.09,t);
   // At rest the waves and her own rolling play under her.
   const sea=clamp(number(waves)/.9),stir=clamp(Math.abs(number(s.heaveVelocity))*1.1+Math.abs(number(s.heelRate))*.9);
   lap.to(h.lap*(.16+.5*sea+.45*stir)*(1-smooth(.5,2.4,V))*wet,h.rate*mix(.94,1.06,stir),.25,t);
   // The noise underneath hides the turns of the loops, and stands in for them.
   const here=(flow.here||fast.here)?.35:1;k.base.to((.55*quiet+.6*loud+.05*(1-smooth(.4,2,V))*sea)*here,.12,t);k.tone.to(700+1500*smooth(h.flow[0],h.fast[1],V),.2,t);
   // Foils: a fine hiss and a faint note, both higher the faster she flies.
   const lift=flight?clamp(number(flight.liftFraction)):0,fly=lift*(1-wet)*smooth(6,22,V);
   k.hiss.to((.05*lift*smooth(3,12,V)+.13*fly),.2,t);k.hissTone.to(1700+62*V,.2,t);k.song.to(.007*fly,.3,t);k.low.to(240+13*V+3*Math.sin(number(s.time)*1.7),.12,t);k.high.to(3.02*(240+13*V),.12,t);
   // Slaps. The blow is heard at once, and grows if the wave goes on pushing.
   if(!ready&&(number(waves)>.12||V>3)){ready=true;for(const name of WAVES)Bank.load(ctx,name);}
   const now=h.slap?clamp(peak/(m?3:h.hard),0,1.2):0;peak=0;
   if(now>force+.07&&now>.10&&t-struckAt>.14)slap(h.slap,now,t);
   else if(struck&&t-struckAt<.10&&now>struck.f*1.18){const q=SLAPS[h.slap];k.body.hit(q.body*now,.006,q.ring,t);k.knock.hit(q.knock*now,.006,.09,t);struck.node?.level.setTargetAtTime(q.spray*now*struck.node.full,t,.02);struck.f=now;}
   force=now>force?now:mix(now,force,Math.exp(-9*clamp(t-seen,0,.2)));seen=t;
   // Over she goes: the hull and the sailor, and then the rig.
   if(Math.abs(number(s.heel))>.7||V>5)for(const name of SPLASHES)Bank.load(ctx,name);
   if(s.capsized&&!over&&!m?.act)Bank.shot(ctx,'plask-1',out,{gain:.95,rate:h.splash*mix(.95,1.05,roll())});over=!!s.capsized;
   const wetRig=number(s.hydro?.rigWet);if(wetRig>.02&&rig<=.02&&!m)Bank.shot(ctx,'plask-2',out,{gain:.35+.4*clamp(Math.abs(number(s.heelRate))/2),rate:h.splash*mix(1,1.12,roll())});rig=wetRig;
   const swims=number(s.crewSwim);if(swims>.5&&swim<=.5&&!m?.act)Bank.shot(ctx,'plask-3',out,{gain:.6,rate:mix(1,1.15,roll())});swim=swims;
   // The rider of a jetski is in the air for half a second before he lands in it.
   const away=m?.rider&&!m.act&&!m.rider.on?number(m.rider.away):0;if(away>.5&&gone<=.5)Bank.shot(ctx,'plask-3',out,{gain:.75,rate:mix(.95,1.1,roll())});gone=away;
  }
 };
}
global.TackHullAudio={create,HULLS,SLAPS};
})(globalThis);
