/* Sound of the windsurfer. There is no engine, so what is heard is water and
 * wind: chop drumming under a hollow board, the hiss of planing, the hum of a
 * loaded fin or foil, the sail that rustles when it is let out and cracks when
 * it fills, and the splash of a fall. Synthesised, with recorded cloth and
 * water over it once they are fetched.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,FLAPS=['dug-1','dug-2','dug-3','dug-4','dug-5'],RATE=22050,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0,mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
function noise(seconds,seed){
 const out=new Float32Array(Math.round(RATE*seconds));let low=0,power=0;
 for(let i=0;i<out.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const n=(seed>>>0)/4294967295*2-1;low=.94*low+.06*n;out[i]=n*.5+low*2.2;}
 const blend=RATE*.1|0;for(let i=0;i<blend;i++)out[i]=mix(out[out.length-blend+i],out[i],i/blend);
 const kept=out.slice(0,out.length-blend);for(const v of kept)power+=v*v/kept.length;
 const gain=.25/Math.sqrt(power);for(let i=0;i<kept.length;i++)kept[i]*=gain;return kept;
}
// wind: where the sound of the sail goes, if it has a volume of its own.
function create(ctx,destination,{wind:sky=destination}={}){
 const roll=Bank.dice(8171);let flapAt=0,g=null,connected=false,quietAt=0,tapped=0,struckAt=-9,seen={act:'sail',belly:0,warn:false,dry:true};
 function build(){
  const sources=[],nodes=[],outlet=target=>{const o=ctx.createGain();o.gain.value=0;o.target=target;nodes.push(o);return o;},output=outlet(destination),air=outlet(sky);
  const gain=(to,value=0)=>{const n=ctx.createGain();n.gain.value=value;n.connect(to);nodes.push(n);return n;};
  const filter=(type,frequency,q,to)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to);nodes.push(f);return f;};
  const buffer=ctx.createBuffer(1,noise(2.7,7331).length,RATE);buffer.copyToChannel(noise(2.7,7331),0);
  const source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;sources.push(source);
  const lane=(type,frequency,q,to=output)=>{const level=gain(to),tone=filter(type,frequency,q,level);source.connect(tone);return {level:level.gain,tone:tone.frequency};};
  const hiss=lane('bandpass',1500,.45),chop=lane('bandpass',260,1.6),knock=lane('lowpass',210,2.2),spray=lane('highpass',2600,.4),cloth=lane('bandpass',1900,.8,air),crack=lane('bandpass',900,.7,air),splash=lane('bandpass',1300,.35);
  const hum=gain(output),low=ctx.createOscillator(),high=ctx.createOscillator(),over=gain(hum,.35);low.type='sine';high.type='sine';low.connect(hum);high.connect(over);low.start();high.start();source.start();sources.push(low,high);
  return {outlets:[output,air],air,rustle:new Bank.Bed(ctx,'dug',air),hiss,chop,knock,spray,cloth,crack,splash,hum:hum.gain,low:low.frequency,high:high.frequency,sources,nodes};
 }
 const to=(param,value,seconds,t=ctx.currentTime)=>param.setTargetAtTime(value,t,seconds),ease=Bank.ease();
 const burst=(lane,peak,rise,fall,t)=>{lane.level.cancelScheduledValues(t);to(lane.level,peak,rise,t);to(lane.level,0,fall,t+rise*3);};
 function silence(t){
  if(!connected)return;if(!quietAt){for(const o of g.outlets)to(o.gain,0,.05,t);quietAt=t+.4;}else if(t>=quietAt){for(const o of g.outlets)o.disconnect();connected=false;quietAt=0;}
 }
 function update(s,volume){
  const t=ctx.currentTime,m=s?.boatId==='windsurfer'?s.motor:null,on=clamp(number(volume));
  if(!m?.rig||!on)return silence(t);
  g??=build();if(!connected){for(const o of g.outlets){o.gain.cancelScheduledValues(t);o.gain.setValueAtTime(0,t);o.connect(o.target);}connected=true;}
  quietAt=0;for(const o of g.outlets)to(o.gain,on,.08);
  const time=number(s.time),V=Math.hypot(number(s.vx),number(s.vy)),wet=smooth(.02,.35,number(m.wetArea)),plane=smooth(4,9,V),rig=m.rig,wind=number(s.wind?.aws);
  // The board is hollow and stiff, so every little wave is a tap. The taps come
  // faster with the speed and never quite evenly.
  const beat=time*(3+.9*V),tap=Math.max(0,Math.sin(beat*2*Math.PI)*Math.sin(beat*2.31+1.7))**2;
  to(g.hiss.level,(.05*smooth(.8,4,V)+.34*plane*(.75+.25*tap))*wet,.05);ease(g.hiss.tone,900+95*V,.15,t);
  to(g.chop.level,(.10*smooth(.4,2.5,V)*(1-plane)+.55*plane*tap)*wet,.022);ease(g.chop.tone,220+12*V,.1,t);
  ease(g.spray.level,.05*smooth(6,14,V)*wet,.12,t);
  // Fin and foil sing when they are pressed.
  const flying=m.foil?number(m.lift):0,load=clamp(Math.abs(number(m.bite))/450),sing=flying>.5?.050*smooth(5,13,V):.030*smooth(7,14,V)*load*wet;
  ease(g.hum,sing,.2,t);const pitch=flying>.5?150+13*V:85+9*V;to(g.low,pitch*(1+.004*Math.sin(time*5.1)),.08);to(g.high,pitch*2.98,.08);
  const loose=clamp(number(rig.luff))*(1-number(rig.wet)),shake=.5+.5*Math.sin(time*31)*Math.sin(time*12.7);
  g.rustle.to((.75*loose*(.6+.4*shake)+.10*Math.abs(number(rig.belly)))*smooth(1.5,11,wind),mix(1.06,1.2,clamp(wind/18)),.05,t);const soft=g.rustle.here?.35:1;
  if(loose>.12&&wind>2&&t>flapAt){if(flapAt){for(const name of FLAPS)Bank.load(ctx,name);Bank.shot(ctx,FLAPS[Math.floor(roll()*5)],g.air,{gain:.9*loose*smooth(1.5,11,wind)*mix(.45,1,roll()),rate:1.24*mix(.92,1.1,roll()),pan:mix(-.25,.25,roll())});}flapAt=t+mix(.10,.30,roll())*mix(1.4,.8,clamp(wind/14));}
  to(g.cloth.level,soft*(.42*loose*shake*smooth(1.5,9,wind)+.06*Math.abs(number(rig.belly))*smooth(5,16,wind)),.03);ease(g.cloth.tone,1300+90*wind,.2,t);
  const hit=clamp(number(m.slam)/2.6,0,1.1);if(hit>tapped+.12&&hit>.16&&t-struckAt>.12){burst(g.knock,1.25*hit,.005,.055,t);struckAt=t;}tapped=hit>tapped?hit:tapped*.85;
  // The battens snap over when the sail fills on its new side, and at each pump.
  const belly=number(rig.belly);if(Math.sign(belly)!==Math.sign(seen.belly)&&Math.abs(belly)>.12){for(const name of ['smaeld-1','smaeld-2'])Bank.load(ctx,name);const real=Bank.shot(ctx,belly>0?'smaeld-1':'smaeld-2',g.air,{gain:.8*smooth(2,10,wind),rate:1.22*mix(.94,1.06,roll())});burst(g.crack,(real?.15:.5)*smooth(2,9,wind),.004,.05,t);seen.belly=belly;}
   // A gust: the cloth cracks and the sail draws tight, before it throws him.
   const warn=m.act==='sail'&&m.peril?.warn>0;if(warn&&!seen.warn){Bank.load(ctx,'smaeld-1');Bank.shot(ctx,'smaeld-1',g.air,{gain:.9,rate:.92});burst(g.crack,.45,.02,.16,t);}seen.warn=warn;
   // The sailor goes in with a splash as hard as the fall.
   const splash=force=>{const real=Bank.shot(ctx,'plask-1',g.outlets[0],{gain:force,rate:1.14*mix(.95,1.05,roll())});burst(g.splash,force*(real?.26:1),.03,.42,t);};
   if(m.fly?.wet&&!seen.wet&&m.act==='fall'){splash(.45+.12*number(m.fly.hit));seen.wet=true;}
   // Torn up by the sail, the water runs and splashes off him.
   const up=m.act!=='climb'||!m.start||m.since>.55*m.span;if(up&&!seen.dry)splash(.4);seen.dry=up;
   if(m.act!==seen.act){if(m.act==='swim'&&!seen.wet)splash(.95);seen.wet=false;if(seen.act==='climb'&&m.act==='sail')burst(g.crack,.3,.006,.07,t);seen.act=m.act;}
 }
 function stop(){if(!g)return;g.rustle.stop();for(const s of g.sources)s.stop();for(const n of [...g.sources,...g.nodes])n.disconnect();g=null;connected=false;quietAt=0;}
 return {update,stop};
}
global.TackWindsurfAudio={create};
})(globalThis);
