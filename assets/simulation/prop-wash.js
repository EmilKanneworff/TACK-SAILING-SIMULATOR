/* The streams of water that propellers and jets drive, and how hard they push
 * on the boats they run into. SI units. x forward, y up, z to starboard.
 *
 * A round jet keeps its thrust while it widens, so its speed falls as it runs.
 * Seen from the water the thrust is T = rho pi b^2 v (V + v), with b its width,
 * v its speed and V the speed at which the propeller runs away from it.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const RHO=1025,limit=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const smooth=(a,b,x)=>{const t=limit((x-a)/(b-a));return t*t*(3-2*t);};
// A round jet widens by a fifth of the way it runs. With the thrust kept, its
// speed then falls as Fuehrer and Roemisch measured behind ships' propellers:
// 2.8 diameters over the distance. Behind the blades it draws together to .7
// of their width, which gives .354 D for the radius that carries the thrust.
const WIDENS=.2,NARROW=.3536;
const speedOf=(K,b,V)=>(Math.sqrt(V*V+4*K/(b*b))-V)/2;

// The one rule for every propeller, jet and rotor: it throws water only while
// its engine runs. Not on the trailer, not once the key is turned off, not while
// the starter still turns her, and not at a standstill of the crankshaft,
// however the boat drifts, coasts or where the lever stands. A boat that sails
// without an engine in her state has none running.
function running(s){
  const m=s.motor||s.gear?.engine;if(!m||m.off)return false;
  const key=m.key,I=root.TackIgnition;
  if(key&&(key.off||I&&key.t<I.KINDS[I.kindOf(s.boatId)].crank))return false;
  const all=m.engines||m.diesels;
  return all?.length?!all.every(e=>e.rpm===0):m.rpm!==0;
}

// Every stream of water the machinery of a boat drives: where it starts, seen
// from the boat, its width there, the force behind it and which way it leaves.
// `air` is the share of it that is torn white from the start.
function streams(s,m){
  const motor=s.motor||{},p=m.propulsion,out=[];
  if(!running(s))return out;
  if(m.kind==='motor'&&!m.vee){
    const T=motor.thrust||0,ahead=motor.shaft>0,bend=ahead?.75*(s.rudder||0):0;
    // A pod throws its race the way it points, against its own thrust.
    if(m.azimuth)(motor.pods||[]).forEach((pod,i)=>{const at=p.pods[i];if(at&&pod.thrust>60&&(motor.revs||0)>.03)
      out.push({...at,D:p.diameter,T:pod.thrust,x1:-Math.cos(pod.angle),z1:-Math.sin(pod.angle),rise:Math.cos(pod.angle)>0?.20+.60*(motor.churn||0):.90,air:Math.max(.30+.70*smooth(.15,.85,motor.revs),motor.churn||0),astern:Math.cos(pod.angle)<0});});
    else if(Math.abs(motor.shaft||0)>.03)out.push({...p.position,D:p.diameter,T:Math.abs(T),x1:ahead?-Math.cos(bend):1,z1:ahead?Math.sin(bend):0,rise:ahead?.20+.60*(motor.churn||0):.90,air:Math.max(.30+.70*smooth(.15,.85,Math.abs(motor.shaft)),motor.churn||0),astern:!ahead});
    const force=Math.abs(motor.bowForce||0),side=-Math.sign(motor.bow||0);
    if(force>60)out.push({x:p.bowPosition.x,y:p.bowPosition.y,z:side*root.SailingBoats.halfBeamAt(m,p.bowPosition.x),D:p.bowDiameter||.45,T:force,x1:0,z1:side,rise:p.bowRise??.10,air:.9});
    return out;
  }
  if(p?.positions&&motor.engines&&!m.sailboard){
    const drive=root.SailingPowerboat;
    motor.engines.forEach((e,i)=>{
      // A pump throws its water out in a thin, hard jet just under the surface.
      // The bucket turns it forward under her. A slow jet is a pale beam under the
      // water. Only a fast one tears air down with it and comes up white.
      if(m.jet){
        const way=Math.sign(e.wash||0),angle=s.rudder||0,at=drive.hub(p,p.nozzle,motor.trim||0);
        if(way)out.push({...at,D:Math.sqrt(4*p.area/Math.PI)*1.414,T:RHO*p.area*Math.abs((motor.jet||0)*e.wash),x1:-way*Math.cos(angle),z1:way*Math.sin(angle)*(way<0?-.6:1),rise:way>0?.10+Math.max(0,motor.trim||0):.30,air:.26+.74*smooth(8,20,Math.abs(motor.jet||0)),astern:way<0});
        return;
      }
      const way=Math.sign(e.gear||0),T=(e.thrust||0)*way;if(!way||!(T>8))return;
      // An outboard turns with the wheel. Behind a shaft the rudder bends the race.
      const angle=m.shafts?(way>0?.75*(s.rudder||0):0):s.rudder||0,trim=motor.trim||0,at=drive.hub(p,p.positions[i],trim),hard=smooth(.05,.6,Math.abs(e.order||0));
      if(!m.shafts){at.x-=(Math.cos(angle)-1)*.25;at.z+=Math.sin(angle)*.25;}
      // The exhaust of an outboard leaves through the hub, so its race is white even at low revs.
      out.push({...at,D:p.diameter,T,x1:-way*Math.cos(angle),z1:way*Math.sin(angle),rise:way>0?(m.shafts?.16:.20+Math.max(0,trim)*.5):.50+.45*(motor.churn||0),air:m.shafts?.24+.60*hard:Math.max(.55+.45*hard,motor.churn||0),astern:way<0});
    });
    return out;
  }
  const e=s.gear?.engine,screw=root.SailingGear?.ENGINE?.[m.id];
  if(e&&screw&&Math.abs(e.shaft||0)>.03){
    const ahead=e.shaft>0,bend=ahead?.8*(s.rudder||0):0;
    out.push({...screw.position,D:screw.diameter,T:Math.abs(e.thrust||0),x1:ahead?-Math.cos(bend):1,z1:ahead?Math.sin(bend):0,rise:ahead?.16:.80,air:.12+.36*smooth(.2,.9,Math.abs(e.shaft)),astern:!ahead});
  }
  // The bow thruster throws its water out on the other side than she turns to.
  const force=Math.abs(e?.bowForce||0);
  if(force>40){
    const b=screw.bow,side=-Math.sign(e.bow);
    out.push({...b.position,z:b.folds?side*.1:side*root.SailingBoats.halfBeamAt(m,b.position.x),D:b.diameter,T:force,x1:0,z1:side,rise:.10,air:.7});
  }
  return out;
}

// How fast the stream `e` of the boat `s` runs at a place on the sea, and where to.
function flowFrom(s,m,e,x,y){
  const P=root.SailPhysics,a=P.axes(s.theta),at=P.bodyPoint(s,{x:e.x,y:e.y,z:e.z}),l=Math.hypot(e.x1,e.z1)||1,ux=(e.x1*a.fx+e.z1*a.rx)/l,uy=(e.x1*a.fy+e.z1*a.ry)/l;
  const dx=x-at.x,dy=y-at.y,far=dx*ux+dy*uy;if(far<.5||far>60)return null;
  const K=e.T/(RHO*Math.PI),V=Math.max(0,-(s.vx*ux+s.vy*uy)),b0=e.D*NARROW,aside=dx*uy-dy*ux;
  // It widens by the way it runs through the water, not by the way she has gone.
  let v=speedOf(K,b0,V),b=b0;for(let i=0;i<4;i++){b=b0+WIDENS*far*v/Math.max(1e-6,v+V);v=speedOf(K,(b0+b)/2,V);}
  v=speedOf(K,b,V)*Math.exp(-aside*aside/(1.1*b*b));
  // Astern her own hull parts it and takes much of it.
  if(e.astern)v*=.5;
  return v>.01?{x:ux*v,y:uy*v}:null;
}
// The water that the other boats' streams drive past this one, felt over her
// whole length. It reaches her with a little delay, and dies out as slowly.
// Land and quay walls stand in a stream's way: a boat behind them feels nothing
// of it. The same depth as the shared water's walls, looked at every 1.5 m.
let depthAt=null;
function open(ax,ay,bx,by){
  depthAt??=root.SailingBoatWater?.seaDepth?.()||(()=>1);
  const n=Math.ceil(Math.hypot(bx-ax,by-ay)/1.5);
  for(let i=1;i<n;i++){const t=i/n;if(depthAt(ax+(bx-ax)*t,ay+(by-ay)*t)<=0)return false;}
  return true;
}
function pushOn(s,others,dt){
  const P=root.SailPhysics,m=P.configFor(s),a=P.axes(s.theta);let x=0,y=0;
  for(const o of others){
    if(o===s||Math.hypot(o.x-s.x,o.y-s.y)>70)continue;
    const c=P.configFor(o),list=streams(o,c);
    for(const e of list){
      let from=null;
      for(const at of [-.35,0,.35]){
        const px=s.x+at*m.length*a.fx,py=s.y+at*m.length*a.fy,f=flowFrom(o,c,e,px,py);if(!f)continue;
        from??=P.bodyPoint(o,{x:e.x,y:e.y,z:e.z});
        if(open(from.x,from.y,px,py)){x+=f.x/3;y+=f.y/3;}
      }
    }
  }
  if(!x&&!y&&!s.waterX&&!s.waterY)return;
  const k=1-Math.exp(-dt/1.4);s.waterX=(s.waterX||0)+(x-(s.waterX||0))*k;s.waterY=(s.waterY||0)+(y-(s.waterY||0))*k;
  if(!x&&!y&&Math.hypot(s.waterX,s.waterY)<.002)s.waterX=s.waterY=0;
}
root.SailingPropWash={running,streams,flowFrom,pushOn,open,speedOf,WIDENS,NARROW};
});
