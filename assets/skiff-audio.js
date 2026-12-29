/* Sound of Skiff 49 on top of the wind, sea and sails every boat has: the hiss
 * when she planes, small waves drumming under a light hollow hull, the boards
 * that hum at speed, and the crack when the gennaker fills. It is shaped from
 * the noise the game already plays, so nothing is loaded. Where the recordings
 * of water and cloth play as well, `rush: false` leaves the hiss, the spray and
 * the crack to them.
 */
(function(global){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
function create(ctx,destination,noise,{rush=true}={}){
 let g=null,slack=0,heardAt=0,crackedAt=-9;
 function build(){
  const output=ctx.createGain();output.gain.value=0;output.connect(destination);
  const lane=(type,frequency,q)=>{const tone=ctx.createBiquadFilter(),level=ctx.createGain();tone.type=type;tone.frequency.value=frequency;tone.Q.value=q;level.gain.value=0;noise.connect(tone);tone.connect(level);level.connect(output);return {level:level.gain,tone:tone.frequency,nodes:[tone,level]};};
  const drum=lane('bandpass',230,1.5),[hiss,spray,crack]=rush?[lane('bandpass',1500,.45),lane('highpass',2600,.4),lane('bandpass',820,.7)]:[],hum=ctx.createOscillator(),level=ctx.createGain();
  hum.type='sine';level.gain.value=0;hum.connect(level);level.connect(output);hum.start();
  return {output,hiss,drum,spray,crack,hum,humLevel:level.gain,stop(){hum.stop();for(const n of [hum,level,output])n.disconnect();for(const l of [hiss,drum,spray,crack])if(l){noise.disconnect(l.nodes[0]);for(const n of l.nodes)n.disconnect();}}};
 }
 function stop(){g?.stop();g=null;slack=0;}
 function update(s,volume){
  if(s?.boatId!=='skiff'&&s?.boatId!=='29er')return stop();
  g??=build();const t=ctx.currentTime,to=(param,value,seconds)=>param.setTargetAtTime(value,t,seconds);
  const on=clamp(number(volume)),V=Math.hypot(number(s.vx),number(s.vy)),upright=s.capsized||s.recovering?0:1,time=number(s.time);
  to(g.output.gain,on,.08);
  // The waves come faster with the speed, and never quite evenly.
  const beat=time*(1.6+.62*V),tap=Math.max(0,Math.sin(beat*6.283)*Math.sin(beat*2.31+1.7))**2,plane=smooth(3.6,8.5,V)*upright;
  if(rush){to(g.hiss.level,(.04*smooth(.8,4,V)*upright+.27*plane)*(.8+.2*tap),.06);to(g.hiss.tone,850+85*V,.15);to(g.spray.level,.048*smooth(6,13,V)*upright,.12);}
  to(g.drum.level,(.07*smooth(.5,3,V)+.42*plane)*tap*upright,.025);to(g.drum.tone,190+9*V,.1);
  to(g.humLevel,.018*smooth(6.5,11,V)*upright,.25);to(g.hum.frequency,96+11*V,.1);
  if(!rush)return;
  // A sail that has hung loose cracks when the wind takes hold of it again.
  const loose=s.spinnaker?.hoist>.8?number(s.spinnaker.flutter):0;
  slack=Math.max(loose,slack*Math.exp(-clamp(t-heardAt,0,.5)/1.3));heardAt=t;
  if(slack>.3&&loose<slack*.45&&t-crackedAt>.8){const p=g.crack.level;p.cancelScheduledValues(t);p.setTargetAtTime(.55*smooth(2,9,number(s.wind?.aws)),t,.004);p.setTargetAtTime(0,t+.012,.06);crackedAt=t;slack=loose;}
 }
 return {update,stop};
}
global.TackSkiffAudio={create};
})(globalThis);
