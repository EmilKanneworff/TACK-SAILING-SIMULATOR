/* The voice of a rotor craft, made from the simulation's numbers:
 * - the blades' beat: blades × rotor revolutions a second (2 × 510/60 ≈ 17 Hz
 *   for a two-blade rotor), a thump of filtered noise each time a blade passes,
 *   harder with load and much harder in a descent through the blades' own wake;
 * - a four-stroke piston engine: firing at revolutions/60 × cylinders/2, a
 *   sawtooth through a low-pass, louder with the throttle;
 * - the tail rotor's buzz at its own blade rate, and the gearbox's whine.
 * Played into the game's own mixer, so its volume and mute apply.
 *
 * TackRotorVoice.create(audio, data) → {update(s, near), stop()}. data:
 * {blades, rpm, tailBlades, tailRpm, engineRpm, cylinders, tach}; tach is the
 * rotor's revolutions at 100 % on the tachometer, for the low-rpm horn.
 */
(function(global){
'use strict';
function noiseBuffer(c){const b=c.createBuffer(1,c.sampleRate*2,c.sampleRate),d=b.getChannelData(0);let last=0;for(let i=0;i<d.length;i++){last=last*.6+(Math.random()*2-1)*.4;d[i]=last;}return b;}
// A pulse train from a sine: sharp short peaks once a cycle.
function pulseCurve(sharp){const n=1024,curve=new Float32Array(n);for(let i=0;i<n;i++){const x=i/(n-1)*2-1;curve[i]=Math.pow(Math.max(0,x),sharp);}return curve;}

function create(audio,data){
 const c=audio?.ctx,out=audio?.group?.motor||audio?.master;if(!c||!out)return null;
 const t0=c.currentTime,bus=c.createGain();bus.gain.value=0;bus.connect(out);
 const src=c.createBufferSource();src.buffer=noiseBuffer(c);src.loop=true;
 // Blade beat: noise through a band, gated by a pulse at the blade rate.
 const band=c.createBiquadFilter();band.type='bandpass';band.frequency.value=260;band.Q.value=.7;
 const gate=c.createGain();gate.gain.value=0;
 const lfo=c.createOscillator();lfo.frequency.value=17;
 const shaper=c.createWaveShaper();shaper.curve=pulseCurve(6);
 const depth=c.createGain();depth.gain.value=0;lfo.connect(shaper);shaper.connect(depth);depth.connect(gate.gain);
 const thump=c.createOscillator();thump.type='sine';thump.frequency.value=34;const thumpGain=c.createGain();thumpGain.gain.value=0;
 const thumpGate=c.createGain();thumpGate.gain.value=0;shaper.connect(thumpGate.gain);
 src.connect(band);band.connect(gate);gate.connect(bus);thump.connect(thumpGate);thumpGate.connect(thumpGain);thumpGain.connect(bus);
 // Engine.
 const eng=c.createOscillator();eng.type='sawtooth';const eng2=c.createOscillator();eng2.type='square';
 const engLow=c.createBiquadFilter();engLow.type='lowpass';engLow.frequency.value=700;engLow.Q.value=.8;
 const engGain=c.createGain();engGain.gain.value=0;const eng2Gain=c.createGain();eng2Gain.gain.value=.25;
 eng.connect(engLow);eng2.connect(eng2Gain);eng2Gain.connect(engLow);engLow.connect(engGain);engGain.connect(bus);
 // Tail rotor and gearbox.
 const tail=c.createOscillator();tail.type='triangle';const tailBand=c.createBiquadFilter();tailBand.type='bandpass';tailBand.Q.value=3;
 const tailGain=c.createGain();tailGain.gain.value=0;tail.connect(tailBand);tailBand.connect(tailGain);tailGain.connect(bus);
 const whine=c.createOscillator();whine.type='sine';const whineGain=c.createGain();whineGain.gain.value=0;whine.connect(whineGain);whineGain.connect(bus);
 // The low-rpm horn in the cabin: a steady two-tone beep while the rotor is
 // below 97 % with the lever up.
 const horn=c.createOscillator();horn.type='square';horn.frequency.value=620;const hornLow=c.createBiquadFilter();hornLow.type='lowpass';hornLow.frequency.value=1800;
 const hornGain=c.createGain();hornGain.gain.value=0;horn.connect(hornLow);hornLow.connect(hornGain);hornGain.connect(bus);
 for(const o of [src,lfo,thump,eng,eng2,tail,whine,horn])o.start(t0);
 const set=(p,v,tc=.08)=>p.setTargetAtTime(v,c.currentTime,tc);
 return {
  update(s,near=1){
   const run=Math.max(0,s.rotorSpeed/(data.rpm*Math.PI/30)),blade=data.blades*data.rpm/60*run,load=Math.max(0,Math.min(1.3,s.load||0));
   // Descending through the wake (vortex ring, flare) the blades slap.
   const slap=Math.min(1,(s.vrs||0)*1.5+Math.max(0,-(s.vz||0)-3)*.06);
   set(lfo.frequency,Math.max(.5,blade));set(thump.frequency,Math.max(8,blade*2));
   set(depth.gain,Math.min(1,run)*(.35+.4*load+.6*slap));set(band.frequency,180+120*run+300*slap);
   set(thumpGain.gain,.5*Math.min(1,run)*(.4+.6*load));
   const engineOn=s.engineOn&&s.engineStart>0,firing=data.engineRpm/60*data.cylinders/2*(engineOn?Math.max(.35,run*Math.min(1,s.engineStart*1.3)):0);
   set(eng.frequency,Math.max(20,firing));set(eng2.frequency,Math.max(10,firing/2));
   set(engGain.gain,engineOn?(.06+.12*load)*near:0,.15);set(engLow.frequency,500+700*load);
   set(tail.frequency,Math.max(10,data.tailBlades*data.tailRpm/60*run));set(tailBand.frequency,Math.max(30,data.tailBlades*data.tailRpm/60*run*2));
   set(tailGain.gain,.05*Math.min(1,run));
   set(whine.frequency,Math.max(50,1250*run));set(whineGain.gain,.012*Math.min(1,run)*near);
   const low=data.tach&&!s.crashed&&(s.collective||0)>.05&&s.rotorSpeed*30/Math.PI<.97*data.tach;
   set(hornGain.gain,low?.035*(near>1?1.4:.7):0,.02);
   set(bus.gain,.9,.2);
  },
  stop(){const t=c.currentTime;bus.gain.setTargetAtTime(0,t,.05);setTimeout(()=>{for(const o of [src,lfo,thump,eng,eng2,tail,whine,horn])try{o.stop();}catch{}bus.disconnect();},400);}
 };
}
global.TackRotorVoice={create};
})(globalThis);
