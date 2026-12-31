/* A piston engine and its propeller as they are heard, worked out from the
 * numbers alone (no recordings): shared by the craft that fly.
 *
 * The engine: one working cycle is two revolutions, and a four-cylinder fires
 * four times in it, so the firing tone is rpm/60 × cylinders/2. The cycle's own
 * tone and its other multiples are there too but weaker: no two cylinders push
 * quite alike, and that unevenness is what makes an engine lumpy at idle.
 * The propeller: each blade passing gives a beat at rpm/60 × blades, a buzz
 * that grows with the load and the speed of the tips; above it the tips roar.
 * The air past the cabin hisses with the airspeed, the floats in the water with
 * the spray. From the cockpit the cabin takes the top off.
 *
 * TackPropVoice.create(ctx, destination, {cylinders, blades, level})
 *  → {set({rpm, shaft, load, airspeed, splash, near, inside}), stop()}
 * shaft: the propeller's or rotor's revolutions when they are not the engine's.
 */
(function(global){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),n=x=>Number.isFinite(x)?x:0;

// The spectrum of one working cycle: strong on the firing orders, weak between.
function cycleWave(ctx,cylinders,seed=7,fall=.85){
 const N=48,re=new Float32Array(N+1),im=new Float32Array(N+1);
 let r=seed;const rnd=()=>{r=(Math.imul(r,1664525)+1013904223)|0;return (r>>>0)/4294967295;};
 for(let k=1;k<=N;k++){
  const firing=k%cylinders===0,half=k%(cylinders/2)===0;
  const r2=k/cylinders,a=(firing?1:half?.32:.12+.1*rnd())*(r2<1?Math.pow(r2,-.85):Math.pow(r2,-fall));
  const ph=rnd()*Math.PI*2;re[k]=a*Math.cos(ph);im[k]=a*Math.sin(ph);
 }
 return ctx.createPeriodicWave(re,im);
}
// One revolution of the propeller: a sharp pulse per blade.
function bladeWave(ctx,blades,fall=1.1){
 const N=40,re=new Float32Array(N+1),im=new Float32Array(N+1);
 for(let k=1;k<=N;k++){const pass=k%blades===0;im[k]=(pass?1:.05)/Math.pow(k/blades,fall);}
 return ctx.createPeriodicWave(re,im);
}
function noise(ctx){
 const b=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate),d=b.getChannelData(0);let s=4471;
 for(let i=0;i<d.length;i++){s=(Math.imul(s,1664525)+1013904223)|0;d[i]=(s>>>0)/4294967295*2-1;}
 const src=ctx.createBufferSource();src.buffer=b;src.loop=true;return src;
}

function create(ctx,destination,{cylinders=4,blades=2,level=1}={}){
 const nodes=[],put=x=>(nodes.push(x),x);
 const gain=(to,v=0)=>{const g=put(ctx.createGain());g.gain.value=v;g.connect(to);return g;};
 const filter=(type,f,q,to)=>{const x=put(ctx.createBiquadFilter());x.type=type;x.frequency.value=f;x.Q.value=q;x.connect(to);return x;};
 const out=gain(destination,0),cabin=filter('lowpass',20000,.6,out);
 // The engine: the cycle's wave, through the exhaust's body.
 // Inside the cabin the walls take the overtones much more than the
 // fundamental: measured against a CC0 recording inside a Cessna 172 (Freesound
 // 322321, compared only, not used), the blade and firing tone leads there and
 // nine tenths of the sound lies under 200 Hz.
 const waves={out:[cycleWave(ctx,cylinders),bladeWave(ctx,blades)],in:[cycleWave(ctx,cylinders,7,1.5),bladeWave(ctx,blades,1.8)]};
 const engine=put(ctx.createOscillator());engine.setPeriodicWave(waves.out[0]);
 const body=filter('lowpass',900,.7,cabin),thump=gain(body,0);engine.connect(thump);
 // Unevenness: the firing comes a little stronger and weaker from cycle to cycle.
 const wobble=put(ctx.createOscillator()),wob=gain(thump.gain,0);wobble.frequency.value=3.1;wobble.connect(wob);
 // The propeller's beat.
 const prop=put(ctx.createOscillator());prop.setPeriodicWave(waves.out[1]);let where='out';
 const buzz=gain(filter('lowpass',1400,.8,cabin),0);prop.connect(buzz);
 // Tip roar, wind past the cabin and the floats in the water, from one noise.
 const hiss=put(noise(ctx));
 const tipBand=filter('bandpass',900,.9,cabin),tip=gain(tipBand,0);hiss.connect(tip);
 const windBand=filter('lowpass',500,.5,cabin),wind=gain(windBand,0);hiss.connect(wind);
 const waterBand=filter('bandpass',1600,.7,cabin),water=gain(waterBand,0);hiss.connect(water);
 for(const o of [engine,wobble,prop,hiss])o.start();
 const to=(p,v,t=.08)=>p.setTargetAtTime(n(v),ctx.currentTime,t);
 return {
  set({rpm=0,shaft,load=0,airspeed=0,splash=0,near=1,inside=false}={}){
   const r=Math.max(0,n(rpm)),sr=shaft==null?r:Math.max(0,n(shaft)),run=clamp(r/350),L=clamp(load),loud=clamp(r/2700);
   to(engine.frequency,Math.max(1,r/120),.05);to(prop.frequency,Math.max(1,sr/60),.05);
   to(thump.gain,run*(.32+.25*L)*(1-.25*loud));to(wob.gain,run*.08*(1-loud));
   to(buzz.gain,run*(.06+.3*L)*loud*loud);
   to(tipBand.frequency,600+900*loud);to(tip.gain,run*.12*L*loud*loud*loud);
   to(wind.gain,clamp(airspeed/45)**2*.22);to(water.gain,clamp(splash)*.18);
   to(body.frequency,500+900*loud);to(cabin.frequency,inside?320:20000,.05);
   if((inside?'in':'out')!==where){where=inside?'in':'out';engine.setPeriodicWave(waves[where][0]);prop.setPeriodicWave(waves[where][1]);}
   to(out.gain,level*clamp(near)*(inside?1.15:1),.1);
  },
  stop(){to(out.gain,0,.05);setTimeout(()=>{for(const x of nodes){try{x.stop?.();}catch(e){}try{x.disconnect();}catch(e){}}},400);}
 };
}

global.TackPropVoice={create,cycleWave,bladeWave};
})(typeof window!=='undefined'?window:globalThis);
