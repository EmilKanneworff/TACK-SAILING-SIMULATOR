/* The wake of floats in the water, laid with the boats' own wake: the V of the
 * sea's shader (v-wake.js) and the white water of the foam map (foam-map.js), as
 * behind a catamaran. Data only: a flying craft whose state tells what is wet
 * (floatWet: rows of {side, y, length, x, beam, draft} in her own axes) and
 * whose card describes its floats. Nothing flying, nothing added.
 */
(function(root){
'use strict';
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t);};
// Seconds off the water before the V she left is taken down.
const GONE=1.5;
let hull=null;

// The pseudo boat: two hulls of the floats' own measures, no halves to wipe.
function make(card){
  const f=card.floats,mid=(f.bow+f.bow-f.length)/2;
  const model={length:f.length,referenceWaterline:f.length*.9,beam:2*f.y+f.width,hullBeam:f.width,hullOffsets:[-f.y,f.y],
    hullSections:[[f.bow-f.length,f.width/2],[mid,f.width/2],[f.bow,0]],kind:'motor',mass:card.mass};
  const actor={isCat:true,isMotor:true,isFoiler:false,model,hullOffsets:model.hullOffsets,halfBeamAt:()=>0,
    craft:{effects:{lay:(map,self,s,fx)=>lay(map,s,fx)}}};
  return {card,actor,fx:{actor,path:[],tracks:{},strengths:{},films:[0,0,0,0],contacts:[],heaviness:5,local:false,recovering:false},last:[],wet:-1e9};
}

// White water behind the wet part of each float: a strip from where its aft end
// was in the last picture to where it is now, which the map then keeps and fades.
function lay(map,s,fx){
  const D=map.drift,speed=Math.hypot(s.vx,s.vy),white=smooth(2.5,11,speed),churn=smooth(.8,5,speed);
  for(const f of s.floats){
    const now={x:f.x-D.x,z:-f.y-D.z,wx:f.x,wy:f.y},was=hull.last[f.side];
    hull.last[f.side]={wx:f.x,wy:f.y};
    if(!was||churn<.01)continue;
    const px=was.wx-D.x,pz=-was.wy-D.z,far=Math.hypot(now.x-px,now.z-pz);
    if(far<.05||far>15)continue;
    // Across the track, half as wide as the float and a little more.
    const half=f.beam*(.55+.5*white),nx=-(now.z-pz)/far*half,nz=(now.x-px)/far*half;
    const row=(x,z)=>({a:{x:x+nx,z:z+nz},b:{x:x-nx,z:z-nz},amount:[.8*white,.55*white+.15*churn,.8*churn,.3*churn]});
    map.band([row(px,pz),row(now.x,now.z)],.9,-.35);
  }
}

// Each drawn picture: the floats' place in the water, or null when none is near.
function show(scene,time,craft){
 if(!root.TackFloatWake.on){hull=null;return null;}
  const s=craft?.active&&craft.state,wet=s&&s.floatWet,card=s&&s.card;
  if(!card?.floats){hull=null;return null;}
  if(hull?.card!==card||time<hull.fx.time)hull=make(card);
  const A=root.TackAir,fx=hull.fx,theta=A.angles(s.q).theta;
  const floats=(wet||[]).map(o=>{const p=A.pointWorld(s,[o.x-o.length/2,o.y,card.floats.keel]);return {side:o.side>0?1:0,beam:o.beam,x:p[0],y:p[1]};});
  if(floats.length)hull.wet=time;else hull.last.length=0;
  const state={time,x:s.x,y:s.y,theta,vx:s.vx,vy:s.vy,heel:0,floats};
  const speed=Math.hypot(s.vx,s.vy),forwardX=Math.cos(theta),forwardY=Math.sin(theta);
  Object.assign(fx,{time,x:s.x,y:s.y,state});
  if(floats.length)scene.hullWater.recordPath(fx,state,speed,0,smooth(6,12,speed),forwardX,forwardY);
  fx.recovering=time-hull.wet>GONE||!fx.path.length;
  return hull;
}

// The hulls' water with the floats among its boats, as the V reads it.
function among(water,floats){
  if(!floats)return water;
  return {actors:new Map([...water.actors,['floats',floats.fx]]),pathAt:(path,time)=>water.pathAt(path,time)};
}
// Off until the owner says yes (31 Dec): "Fælles kølvand på pontonerne: ja, men ikke live før mit ja".
// Set on to true to turn it on.
root.TackFloatWake={show,among,on:false};
})(globalThis);
