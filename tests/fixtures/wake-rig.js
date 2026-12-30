'use strict';
// Runs the drawn wake field (assets/hull-water.js) without a browser. The
// boat, the physics and the wave packets are the real ones; only the scene
// graph around them is a stub.
const scope={performance,TackFieldSamplers:{},SailingSettings:require('../../assets/settings')};
for(const name of ['simulation/boat-cards','simulation/boats','archipelago','sea-chart','sea-depth-data','archipelago-relief','simulation/terrain','shelter','water-depth','land-cover-data','land-cover','wind-field','simulation/ferry','simulation/gear','simulation/sail-cloth','simulation/sea-spectrum','simulation/boat-water','simulation/physics','simulation/foils'])
  require('../../assets/'+name)(scope);
const P=scope.SailPhysics,B=scope.SailingBoats;
globalThis.SailingWater=scope.SailingWater;
globalThis.SailingBoats=B;globalThis.SailingBoatCards=scope.SailingBoatCards;globalThis.FoilingPhysics=scope.FoilingPhysics;globalThis.location??={search:''};
class Vector{
  constructor(...v){this.set(...v);}
  set(x=0,y=0,z=0,w=0){this.x=x;this.y=y;this.z=z;this.w=w;return this;}
}
const layers={enable(){},set(){}};
const T={Vector2:Vector,Vector3:Vector,Vector4:Vector,Color:class{},Matrix4:class{},Plane:class{},
  PerspectiveCamera:class{constructor(){this.layers=layers;}},
  WebGLRenderTarget:class{constructor(){this.texture={};}},
  DataTexture:class{constructor(data,width,height){this.image={data,width,height};}dispose(){}}};
require('../../assets/hull-water');
const HullWater=globalThis.SailingHullWater;

const calm={waveHeight:0,chop:0,waveCurrent:0,speed:0,gusts:0,shelter:false,waterCurrentSpeed:0};
function actorFor(boat){
  const model=P.configFor({boatId:boat}),box=()=>({value:new Vector()});
  const actor={model,isCat:model.hullType==='catamaran',isMotor:model.kind==='motor',isYacht:model.kind==='keelboat',isFoiler:model.kind==='foiler',
    boatRoot:1,hullWaterBound:1,halfBeamAt:x=>B.halfBeamAt(model,x),bottomAt:(x,z)=>B.hullBottom(model,x,z),foilKeys:s=>scope.FoilingPhysics.foilKeys(s),
    hullWetUniforms:{plane:box(),film:box(),bounds:box(),basis:box(),resolution:box(),active:{},datum:{},sampled:{},surface:{value:null}}};
  return actor;
}
// Sail a boat along course(t) and publish the waves around it. Speeds in m/s.
function sail(boat,speed,{seconds=40,rate=60,load=1,hulls=null,course=()=>0,pace=()=>speed,env:over={},quality='high',planing=null,after}={}){
  const env=P.environment({...P.DEFAULT_ENV,...calm,...over,boatId:boat}),actor=actorFor(boat);
  if(hulls)actor.model={...actor.model,hullOffsets:hulls};
  const scene={T,P,hemi:{layers},sun:{layers},quality,graphicsProfile:{waterSegments:144},camera:{}};
  const water=new HullWater(scene),s=P.createState({boatId:boat,x:0,y:-13000,theta:course(0),vx:speed,time:1},env);
  s.seaState=0;s.hydro=P.hydrostatics(s,env,false);
  // More cargo presses the hull deeper: the same boat, a larger displacement.
  s.hydro.submergedVolume*=load;
  if(planing!=null)s.forces={...s.forces,planingLift:planing*actor.model.mass*9.81};
  const field=new scope.SailingBoatWater.BoatWater();
  let fx;const steps=Math.round(seconds*rate),dt=1/rate,track=[];
  const camera={position:{x:0,y:62,z:0}};
  for(let i=0;i<=steps;i++){
    const t=i*dt,v=pace(t);s.theta=course(t);s.time=1+t;
    s.vx=v*Math.cos(s.theta);s.vy=v*Math.sin(s.theta);
    if(i){s.x+=s.vx*dt;s.y+=s.vy*dt;}
    field.advance(s);
    fx=water.sample('local',actor,s,env,{reset:!i,local:true});track.push([s.x,s.y]);
    after?.({t,s,fx,water,camera});
  }
  camera.position.x=s.x;camera.position.z=-s.y;water.publish(s,camera);
  // Height in boat axes: metres ahead of midships, metres to starboard.
  const at=(ahead,right)=>{const a=P.axes(s.theta);return water.contactHeight(s.x+ahead*a.fx+right*a.rx,s.y+ahead*a.fy+right*a.ry);};
  return {water,s,fx,env,actor,scene,track,at,model:actor.model,length:actor.model.length};
}
module.exports={P,B,sail,actorFor,HullWater};
