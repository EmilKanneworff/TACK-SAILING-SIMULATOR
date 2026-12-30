/* The key is turned. One timeline for the start and one for the stop of each
 * kind of engine, so that the revs, the shaking, the smoke and the sound all
 * come from the same moments. Seconds throughout.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
// crank: how long the starter turns her. turn: revs while it does. beat: the
// compressions heard and felt, a second. fires: the first strokes that light,
// before she runs. flare: the revs she jumps to when she catches, against idle.
// settle: until she is even again. gap: before the next engine is started.
// stop: from the key to a still crankshaft. cough: the last stroke that lights.
const KINDS={
 outboard:{crank:1.1,turn:230,beat:6.4,fires:[.8,.97],flare:1.75,settle:2.2,gap:.7,stop:.75,cough:.42},
 v8:{crank:1.4,turn:180,beat:4.6,fires:[.93,1.13,1.29],flare:1.95,settle:2.6,gap:.9,stop:.95,cough:.55},
 jet:{crank:.8,turn:320,beat:8,fires:[.63],flare:1.9,settle:1.6,gap:0,stop:.45,cough:.25},
 ferry:{crank:2.2,turn:150,beat:4,fires:[1.05,1.45,1.72,1.98],flare:1.35,settle:3.4,gap:1.6,stop:2,cough:1.35},
 aux:{crank:1.4,turn:240,beat:5.6,fires:[1,1.21],flare:1.55,settle:1,gap:0,stop:.9,cough:.55}
};
// Every motor boat names her kind of engine in her own config; a boat that names
// none has the small diesel of a sailing boat.
const kindOf=id=>root.SailingBoats.get(id).ignition||'aux';
// The time on engine i's own timeline.
const own=(k,key,i)=>key.t-i*k.gap*(key.off?.25:1);
const length=(kind,off,engines=1)=>{const k=KINDS[kind];return (off?k.stop+.6:k.crank+k.settle)+(engines-1)*k.gap*(off?.25:1);};
// Turns the key, or lets the timeline run on. `holder` carries `key`; none
// means an engine that just runs. from: the revs as the key is turned off.
function turn(holder,kind,off,dt,from){
 let key=holder.key;
 if(off===true&&!key?.off)return holder.key={off:true,t:0,from:[...from]};
 if(off===false&&key?.off)return holder.key={off:false,t:0};
 if(!key)return null;
 key.t+=dt;
 if(!key.off&&key.t>=length(kind,false,from.length))delete holder.key;
 return holder.key||null;
}
const still=(kind,key,engines=1)=>!!key?.off&&key.t>=length(kind,true,engines);
const bump=(x,w)=>Math.exp(-((x/w)**2));
// The revs of engine i while the key is at work.
function revs(kind,key,i,idle){
 const k=KINDS[kind],t=own(k,key,i);
 if(key.off){
  const from=key.from?.[i]??idle;
  if(t<0)return from;
  if(t>=k.stop)return 0;
  return from*Math.pow(1-t/k.stop,.8)+idle*.32*bump(t-k.cough,.07);
 }
 if(t<0)return 0;
 if(t<k.crank){
  let rpm=k.turn*(1+.22*Math.sin(TAU*k.beat*t))*Math.min(1,t/.12);
  for(const f of k.fires)if(t>=f)rpm+=idle*.3*Math.exp(-(t-f)/.09);
  return rpm;
 }
 const u=t-k.crank,top=idle*k.flare,rise=.24;
 if(u<rise)return mix(k.turn,top,Math.sin(u/rise*Math.PI/2));
 // She falls to rest unevenly, and the unevenness dies with her.
 const rest=Math.max(0,1-u/k.settle);
 return idle+(top-idle)*Math.exp(-(u-rise)/(k.settle*.2))*rest+idle*.11*Math.exp(-(u-rise)/(k.settle*.3))*rest*Math.sin(TAU*k.beat*.55*u);
}
// The jerks on the mounts, about -1 to 1: every compression, every stroke that
// lights, the catch, the uneven first seconds, and the last cough and rock.
function jerk(kind,key,i){
 const k=KINDS[kind],t=own(k,key,i);
 if(t<0)return 0;
 const knock=(since,decay,hz)=>since<0?0:Math.exp(-since/decay)*Math.sin(TAU*hz*since+.6);
 if(key.off){
  if(t>k.stop+.6)return 0;
  return clamp(.18*Math.sin(TAU*k.beat*t)*(t<k.stop?t/k.stop:0)+.75*knock(t-k.cough,.11,9)+knock(t-k.stop*.92,.14,5.5),-1,1);
 }
 let j=0;
 for(const f of k.fires)j+=.7*knock(t-f,.09,10);
 if(t<k.crank)return clamp(j+.3*Math.sin(TAU*k.beat*t),-1,1);
 const u=t-k.crank,rest=Math.max(0,1-u/k.settle);
 return clamp(j+knock(u,.17,7)+.45*Math.exp(-u/(k.settle*.28))*rest*Math.sin(TAU*k.beat*.55*u),-1,1);
}
// The puff of smoke as she catches, 0 to 1.
function smoke(kind,key,i){
 if(!key||key.off)return 0;
 const k=KINDS[kind],u=own(k,key,i)-k.crank+.1;
 return u<0?0:Math.min(1,u/.15)*Math.exp(-Math.max(0,u-.15)/.7);
}
root.TackIgnition={KINDS,kindOf,length,turn,still,revs,jerk,smoke};
});
