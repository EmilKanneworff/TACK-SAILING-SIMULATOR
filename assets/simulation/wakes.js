/* The stern waves that reach other hulls. Metres, seconds; x east, y north.
 *
 * The player's boat sails in the grid of boat-water.js, which every hull near
 * her presses. A boat that is reckoned without that grid (a computer boat, a
 * guest the host of a shared race steps) feels the others here: each boat
 * leaves a track, and two arms of waves run out from it at Kelvin's angle,
 * their height and length from her weight, length, beam and speed. The surf
 * wave of a ballasted tow boat is here too, for the drawing and the physics.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const G=9.81,TAU=2*Math.PI;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// The front of a wake runs out from the track at this share of her speed.
const SPREAD=.333;
// Seconds a wave is followed, and between two points of a track.
const LIFE=18,APART=.15;
// The highest the arms of all boats stand together at one place, m.
const MOST=.6;
// A ship's waves run much further than a boat's: seconds hers are followed, at
// most, and how fast the wave train behind the first crest dies (a boat's: 2).
const SHIP_LIFE=110,SHIP_TRAIN=.6;

// The big wave a loaded tow boat pulls behind her: her transom and way
// forward, and her half beam, the height at surfing speed (6 to 14 knots) and
// at towing speed (14 to 21), and the side the surf gate throws it. Null when
// she pulls none. The sea's shader (hull-water.js) draws the same shape.
function surfOf(s){
  if(!s||s.airborne||s.capsized)return null;
  const m=root.SailPhysics.configFor(s),load=root.SailingBoatCards.surf(m,s);
  if(!(load?.height>0))return null;
  const cos=Math.cos(s.theta),sin=Math.sin(s.theta),aft=m.hullSections[0][0];
  const way=((s.vx||0)-(s.waterX||0))*cos+((s.vy||0)-(s.waterY||0))*sin;
  const surf=load.height*smooth(2.8,4.6,way)*(1-smooth(6,7.6,way));
  const tow=.85*load.height*smooth(6.8,8.6,way)*(1-smooth(11,14,way));
  if(surf+tow<.01)return null;
  return {at:[s.x+aft*cos,-(s.y+aft*sin),cos,-sin],size:[(m.hullBeam??m.beam)/2,surf,tow,load.side]};
}
// Across the crest, q metres out from its top: a hollow face that stands almost
// upright under the lip on the boat's side, and a long back.
const surfFace=q=>q<0?Math.exp(-(Math.sqrt(q*q+.04)-.2)/.62):Math.exp(-q*q/1.21);
// The height of one surf wave at (x, z); z runs south, as in the picture.
function surfShape({at,size},time,x,z){
  const [half,high,towed,side]=size,dx=x-at[0],dz=z-at[1];
  const d=-(dx*at[2]+dz*at[3]),lat=dz*at[2]-dx*at[3];
  if(d<0||d>26||Math.abs(lat)>half+4+.45*d)return 0;
  const hole=Math.exp(-((d-1.8)**2)/4.8)*Math.exp(-lat*lat/(half*half))*smooth(0,.7,d);
  let h=-(.38*high+.3*towed)*hole;
  const surf=high*smooth(0,2.2,d)*Math.exp(-(Math.max(d-3.5,0)**2)/42),tow=towed*smooth(0,2,d)*Math.exp(-(Math.max(d-4,0)**2)/81);
  for(const one of [-1,1]){
    const across=lat*one,q=across-(.85*half+.29*d),share=side===0?.75:one*side>0?1:.22;
    let crest=share*surf*surfFace(q);
    if(share<.5)crest*=1+.8*Math.sin(d*2.3+lat*1.7+time*3)*Math.sin(lat*3.1-d*1.1+time*5);
    const t=across-(.8*half+.34*d);
    h+=crest+tow*Math.exp(-t*t/.56);
  }
  return h;
}

// How high her arms stand a few metres off, and how long their waves are. A
// hull that has not got going leaves none, a planing one less than at its hump.
function wave(s){
  const m=root.SailPhysics.configFor(s),speed=Math.hypot((s.vx||0)-(s.waterX||0),(s.vy||0)-(s.waterY||0));
  const size=Math.cbrt(m.mass/(m.waterDensity||1025)),froude=speed/Math.sqrt(G*size);
  const rise=root.SailingBoatCards.surf(m,s)?.rise??1;
  const height=clamp(.16*size*smooth(.3,1.1,froude)*Math.min(1,Math.pow(Math.max(froude,1.6)/1.6,-.58))*rise,0,.45);
  // Never so short for its height that it would break.
  const long=clamp(.6*TAU*speed*speed/G,Math.max(3,14*height),2*m.length+4);
  const ship=root.SailingBoatCards.form(m).shipHull?smooth(1.6,2.6,size):0;
  return {speed,height,long,near:(m.hullBeam??m.beam)+1,life:LIFE+(SHIP_LIFE-LIFE)*ship,fade:2+(SHIP_TRAIN-2)*ship};
}

class Wakes{
  constructor(){this.tracks=new Map();this.time=0;}
  // Where every boat is now. The same object must stand for the same boat.
  record(states,time){
    this.time=time;
    for(const s of states){
      let track=this.tracks.get(s);
      if(!track)this.tracks.set(s,track={points:[]});
      track.seen=time;track.surf=surfOf(s);
      const points=track.points,last=points[points.length-1];
      // A new clock or a boat put somewhere else starts a new track.
      if(last&&(time<last.t||Math.hypot(s.x-last.x,s.y-last.y)>30+40*(time-last.t)))points.length=0;
      const before=points[points.length-1];
      if(!before||time-before.t>=APART&&Math.hypot(s.x-before.x,s.y-before.y)>=1)points.push({x:s.x,y:s.y,t:time,...wave(s)});
      while(points.length&&time-points[0].t>(points[0].life??LIFE))points.shift();
    }
    for(const [s,track] of this.tracks)if(track.seen!==time)this.tracks.delete(s);
  }
  /* A whole track at once, oldest first, for a boat whose way is known (the
   * ferries by their timetable): points {x,y,t,vx,vy,boatId}. */
  lay(key,poses,time){
    this.time=time;
    this.tracks.set(key,{seen:time,surf:null,points:poses.map(p=>({x:p.x,y:p.y,t:p.t,...wave(p)}))});
  }
  /* What `state` feels of the other boats, as the physics reads the hulls'
   * water (env.hullWater), or null where no wave can touch her. Only the part
   * of each track abreast of her is kept, as a straight line. */
  reader(state,{reach=0,from=0,to=0}={}){
    // `reach` widens the search to water that far round her; between `from` and
    // `to` metres off a track her arms fade in (nearer, the water's grid has them).
    const half=Math.max(reach,root.SailPhysics.configFor(state).length*.6),now=this.time,arms=[],surfs=[];
    for(const [other,track] of this.tracks){
      if(other===state)continue;
      if(track.surf){const [x,z]=track.surf.at;if(Math.hypot(state.x-x,-state.y-z)<34+half)surfs.push(track.surf);}
      const points=track.points;
      let best=null,away=Infinity;
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i],ux=b.x-a.x,uy=b.y-a.y,span=ux*ux+uy*uy;
        const share=clamp(((state.x-a.x)*ux+(state.y-a.y)*uy)/span,0,1),x=a.x+ux*share,y=a.y+uy*share;
        const r=Math.hypot(state.x-x,state.y-y),age=now-(a.t+(b.t-a.t)*share);
        // How far she is from where the arms from here have got to.
        const off=Math.abs(r-SPREAD*b.speed*age);
        if(b.height>.005&&age<b.life&&off<away&&off<2.5*b.long+half){away=off;best={x,y,age,span,ux,uy,b,r};}
      }
      if(!best)continue;
      const {b}=best,len=Math.sqrt(best.span),share=to>from?smooth(from,to,best.r):1;
      if(share>0)arms.push({x:best.x,y:best.y,ux:best.ux/len,uy:best.uy/len,age:best.age,speed:Math.max(.5,b.speed),height:share*b.height,long:b.long,near:b.near,life:b.life,fade:b.fade});
    }
    if(!arms.length&&!surfs.length)return null;
    const read=(x,y)=>{
      let height=0,dx=0,dy=0,rise=0;
      for(const w of arms){
        const px=x-w.x,py=y-w.y,along=px*w.ux+py*w.uy,side=py*w.ux-px*w.uy,r=Math.abs(side);
        // Water further along her track was passed later.
        const age=w.age-along/w.speed;
        if(age<=0||age>=w.life)continue;
        const out=SPREAD*w.speed,u=(r-out*age)/w.long,wide=w.fade<2?2.6:1.6;
        if(u>wide||u<-wide)continue;
        const top=w.height*Math.cbrt(w.near/Math.max(w.near,r))*Math.exp(-u*u*w.fade)*smooth(0,1,age)*(1-smooth(.65*w.life,w.life,age));
        const turn=TAU*u,cos=Math.cos(turn),slope=top*(-TAU*Math.sin(turn)-2*w.fade*u*cos)/w.long,over=side<0?-1:1;
        height+=top*cos;dx+=-w.uy*over*slope;dy+=w.ux*over*slope;rise-=out*slope;
      }
      if(height>MOST||height<-MOST){const k=MOST/Math.abs(height);height*=k;dx*=k;dy*=k;rise*=k;}
      for(const wave of surfs){
        const h=surfShape(wave,now,x,-y);
        if(!h)continue;
        height+=h;dx+=(surfShape(wave,now,x+.2,-y)-h)/.2;dy+=(surfShape(wave,now,x,-(y+.2))-h)/.2;
      }
      return height||dx||dy?{height,dx,dy,rise,flowX:0,flowY:0}:null;
    };
    // The height alone, as read() gives it, without the slopes: asked for at
    // many points of a hull and of the drawn sea.
    read.height=(x,y)=>{
      let height=0;
      for(const w of arms){
        const px=x-w.x,py=y-w.y,age=w.age-(px*w.ux+py*w.uy)/w.speed;
        if(age<=0||age>=w.life)continue;
        const r=Math.abs(py*w.ux-px*w.uy),u=(r-SPREAD*w.speed*age)/w.long,wide=w.fade<2?2.6:1.6;
        if(u>wide||u<-wide)continue;
        height+=w.height*Math.cbrt(w.near/Math.max(w.near,r))*Math.exp(-u*u*w.fade)*smooth(0,1,age)*(1-smooth(.65*w.life,w.life,age))*Math.cos(TAU*u);
      }
      height=clamp(height,-MOST,MOST);
      for(const wave of surfs)height+=surfShape(wave,now,x,-y);
      return height;
    };
    read.water={crest:MOST+surfs.reduce((sum,s)=>sum+s.size[1]+s.size[2],0),streams:[]};
    return read;
  }
}
root.SailingWakes={Wakes,surfOf,surfShape,SPREAD,LIFE,SHIP_LIFE,MOST};
});
