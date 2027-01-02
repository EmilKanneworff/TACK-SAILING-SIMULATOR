/* One damage system for every craft, driven by data: how fast she closed, on
 * what, what kind of craft she is (read from her card) and how heavy she is.
 * No craft is named here. This file is pure: no DOM and no three.js, so that
 * node can test it. What one sees and hears is in assets/damage-view.js.
 *
 * A damage record is {stage 0..3, cls, t, flood 0..1, fire, ...}. It only ever
 * gets worse until the craft is restarted.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Per class: the closing speeds in m/s at which each of the three stages starts,
// the stage from which the people leave her and she is out of the game (jumpAt),
// and whether the worst stage can catch fire.
const CLASSES={
 sail:{at:[1.5,4,8],jumpAt:3},
 inflatable:{at:[2,5,10],jumpAt:3},
 motor:{at:[1.5,4,9],jumpAt:2,fire:true},
 big:{at:[1,3,6],jumpAt:3,fire:true},
 jetski:{at:[2,5,10],jumpAt:1,fire:true},
 seaplane:{at:[2,6,15],jumpAt:2,fire:true},
 helicopter:{at:[1.8,4,12],jumpAt:2,fire:true}
};
// What becomes of her afterwards, from her class, the stage and her own weight:
// sink, capsize (light and without ballast), flip or roll.
function fateFor(cls,stage,card={}){
 if(cls==='motor')return stage>=2?'sink':null;
 if(cls==='sail')return stage<3?null:card.ballastMass||card.mass>=1000?'sink':'capsize';
 if(cls==='inflatable')return stage>=3?'flip':null;
 if(cls==='jetski')return stage>=2?'roll':null;
 return null;
}
// How hard the thing that is hit is, as a factor on the closing speed.
// Sand, eelgrass and mud give under her and let her slide up: a boat run
// slowly onto a beach or dragged over a spit of sand is not hurt, only one that
// comes fast. Stone and concrete do not give.
const TARGET={quay:1,mole:1.05,stone:1.1,pier:1,bridge:1,house:1,land:.9,pile:1.1,beacon:1,boat:.8,moored:.8,buoy:.35,car:.9,trailer:.9,water:.75,sand:.45,weed:.45,mud:.35};
const hardness=t=>TARGET[t]??1;

function classOf(card){
 if(!card)return 'sail';
 if(card.type==='helicopter'||card.type==='seaplane')return card.type;
 if(card.kind!=='motor'||card.sailboard)return 'sail';
 if(card.rider||card.jet&&card.mass<800)return 'jetski';
 if((card.skin??root.SailingBoatCards?.table('skin')[card.id])?.name==='tube')return 'inflatable';
 return card.mass>=15000?'big':'motor';
}
// Fire only where there is an engine with fuel.
const hasFuel=card=>card?.kind==='air'?!!card.engine:card?.kind==='motor'&&!card.sailboard;

// A blow that comes in square weighs fully; a glancing one (the angle between
// her way and the face, 0 square on, 90 degrees along it) only half.
function effective({speed,along=0,target='quay',mass=2000,soft=false}){
 // A fender or a tyre in the way takes much of the blow.
 const square=(speed+.15*along)*(soft?.6:1);
 return square*hardness(target)*clamp((mass/2000)**.06,.85,1.2);
}
// Running onto the bed, where no knock is written: what she met there (the
// bottom under her deepest point, contact.js) and how fast she came.
const BEDS={sand:'sand',weed:'weed',mud:'mud',stone:'stone',concrete:'quay'};
function bedBlow(s,speedBefore,length){
 const a=Math.atan2(s.vy,s.vx);
 return {speed:speedBefore,target:BEDS[s.ground?.point?.bottom]||'stone',x:length*.35,side:1,nx:-Math.cos(a),ny:-Math.sin(a)};
}
function stageFor(cls,blow){
 const c=CLASSES[cls];if(!c)return 0;
 const v=effective(blow);let n=0;for(const limit of c.at)if(v>=limit)n++;
 return n;
}
// The aircraft's own crash (air-helicopter.js) tells that she crashed and
// whether blades broke; her speed just before says how bad. A touch that did not
// crash her but came down hard is the light stage.
function airStage(cls,{speed,sink=0,broken=false,crashed=false,target='land'}){
 const c=CLASSES[cls];if(!c)return 0;
 if(!crashed)return sink>=c.at[0]*.75?1:0;
 const v=speed*hardness(target);
 // A seaplane only blows apart against something solid: the water lets her slide.
 // Into the water a helicopter mostly stays in one piece, as in the real
 // ditchings filmed: torn apart only far above the speed that breaks her.
 if(v>=c.at[2]*(cls==='helicopter'&&target==='water'?1.6:1)&&!(cls==='seaplane'&&target==='water'))return 3;
 return broken||v>=c.at[1]?2:1;
}

// Blades are shown broken only on a craft that has crashed by her own rules:
// on one that has not, she would fly on with stumps.
function breakBlades(s){if(s.crashed)s.broken=true;}

// Takes a blow. Returns the new stage if it got worse, else 0.
function hit(d,stage,info={}){
 if(!stage||stage<=d.stage)return 0;
 Object.assign(d,info,{stage,t:0});
 d.fate=fateFor(d.cls,stage,d.card);
 if(stage>=3&&CLASSES[d.cls]?.fire&&d.fuel&&info.target!=='water')d.fire=true;
 return stage;
}
const create=card=>({stage:0,cls:classOf(card),card,fuel:hasFuel(card),t:0,flood:0,fire:false,fate:null});
// Water comes in through the hole. A real boat holed at a quay takes minutes,
// not seconds (a cruiser with a hand-sized hole stays up for hours): a torn hull
// fills in about a minute and a half, a hole below a crack in two and a half,
// and a burning one burns for a minute before the sea gets the better of her.
function step(d,dt){
 if(!d.stage)return d;
 d.t+=dt;
 if(d.fate==='sink'&&!(d.fire&&d.t<60))d.flood=Math.min(1,d.flood+dt/(d.stage>=3?90:150));
 if(d.fire&&d.flood>.6)d.fire=false;
 return d;
}

// ---- Put back whole ---------------------------------------------------------
// How deep she reaches with all she has down: hull, keel or board, rudder, foils.
const hullDepth=c=>Math.max(c.draft??root.SailingBoatCards?.draftOf(c)??.5,c.daggerDepth||0,(c.rudderDepth||0)-(c.deckY||0),c.foilDrop||0);
// Where a repaired boat lies: where she is if she floats there, else the nearest
// water deep enough for her, stem away from the land she was on. `depth(x,y)` is
// the water's depth (negative ashore), `free(x,y,theta)` that nothing solid is
// in her, `swell` the waves' height. Gives nothing if no water is found.
function refloat(c,at,{depth,free=()=>true,swell=0}){
 const deep=hullDepth(c),L=c.length/2,B=c.beam/2;
 const floats=(x,y,h,need,end,side)=>{const cs=Math.cos(h),sn=Math.sin(h);for(const f of [-1,-.5,0,.5,1])for(const r of [-1,0,1]){const u=f*(L+end),v=r*(B+side);if(!(depth(x+cs*u-sn*v,y+sn*u+cs*v)>=need))return false;}return true;};
 if(floats(at.x,at.y,at.theta,deep+.15,0,0)&&free(at.x,at.y,at.theta))return {x:at.x,y:at.y,theta:at.theta,moved:false};
 const need=deep+.5+swell*.5;
 for(let r=1;r<=1500;r+=r<60?1:6){
  const n=Math.round(clamp(Math.PI*r,16,96));let best=null;
  for(let j=0;j<n;j++){
   const a=2*Math.PI*j/n,x=at.x+r*Math.cos(a),y=at.y+r*Math.sin(a);if(!(depth(x,y)>=need))continue;
   // Away from where she was, turned at most a quarter to either side.
   for(let k=0;k<=12;k++){
    const turn=(k%2?1:-1)*Math.ceil(k/2)*Math.PI/12,h=a+turn;if(best&&Math.abs(turn)>=best.turn)break;
    if(![1,2,3].every(q=>depth(x+Math.cos(h)*(L+1)*q,y+Math.sin(h)*(L+1)*q)>=deep)||!floats(x,y,h,need,1,.5)||!free(x,y,h))continue;
    best={x,y,theta:Math.atan2(Math.sin(h),Math.cos(h)),moved:true,turn:Math.abs(turn)};break;
   }
  }
  if(best){delete best.turn;return best;}
 }
 return null;
}

// ---- Wreckage ---------------------------------------------------------------
// World x east, y north, z up. A part is a point with a velocity and a spin.
const MAX_PARTS=40,PART_LIFE=40;
function addPart(list,p){
 list.push({x:0,y:0,z:0,vx:0,vy:0,vz:0,rx:0,ry:0,rz:0,wx:0,wy:0,wz:0,age:0,life:PART_LIFE,floats:true,drag:.12,size:.3,wet:0,rest:false,...p});
 while(list.length>MAX_PARTS)list.shift().gone=true;
}
function stepParts(list,world,dt,time,wind=[0,0]){
 for(let i=list.length-1;i>=0;i--){
  const p=list[i];p.age+=dt;
  if(p.age>=p.life){p.gone=true;list.splice(i,1);continue;}
  const g=world.ground?.(p.x,p.y),sea=world.water(p.x,p.y,time),onSea=g==null||g<sea;
  const floor=onSea?sea:g;
  if(onSea&&p.z<=sea+.02){
   // In the water: the drag is large, floaters come up to the surface and the
   // rest go down slowly.
   if(!p.wet){p.wet=1;p.splash=Math.hypot(p.vx,p.vy,p.vz);}
   const k=Math.exp(-dt*2.5);p.vx=p.vx*k+wind[0]*.03*(1-k);p.vy=p.vy*k+wind[1]*.03*(1-k);
   p.vz=p.floats?p.vz*k+(sea-p.z)*12*dt:Math.max(-.7,p.vz*k-4*dt);
   p.wx*=k;p.wy*=k;p.wz*=k;
  }else if(!onSea&&p.z<=floor+p.size*.15){
   p.z=floor+p.size*.15;
   if(p.vz<-2){p.vz*=-.3;p.vx*=.6;p.vy*=.6;p.wx*=.6;p.wz*=.6;}
   else{p.vz=0;const k=Math.exp(-dt*6);p.vx*=k;p.vy*=k;p.wx*=k;p.wy*=k;p.wz*=k;}
  }else{
   p.wet=0;p.vz-=9.81*dt;
   const rx=p.vx-wind[0],ry=p.vy-wind[1],k=Math.min(1,p.drag*dt*Math.hypot(rx,ry,p.vz)/10);
   p.vx-=rx*k;p.vy-=ry*k;p.vz-=p.vz*k;
  }
  const nx=p.x+p.vx*dt,ny=p.y+p.vy*dt,nz=p.z+p.vz*dt;
  // Houses, masts, quays and hulls stop it (world.solid). A part that began
  // inside one is let out. It bounces back along the ground and goes on falling.
  if(p.vx*p.vx+p.vy*p.vy>.2&&world.solid?.(nx,ny,nz)&&!world.solid(p.x,p.y,p.z)){p.vx*=-.25;p.vy*=-.25;p.wx*=.5;p.wz*=.5;p.hits=(p.hits||0)+1;}
  else{p.x=nx;p.y=ny;}
  p.z=nz;p.rx+=p.wx*dt;p.ry+=p.wy*dt;p.rz+=p.wz*dt;
 }
 return list;
}

// Damage can be turned off (remembered in the browser).
const KEY='tack.damage';
let on=true;try{on=root.localStorage?.getItem(KEY)!=='off';}catch{}
const enabled=()=>on;
function setEnabled(v){on=!!v;try{root.localStorage?.setItem(KEY,on?'on':'off');}catch{}}

root.TackDamage={CLASSES,TARGET,bedBlow,MAX_PARTS,PART_LIFE,classOf,fateFor,hasFuel,effective,stageFor,airStage,breakBlades,create,hit,step,hullDepth,refloat,addPart,stepParts,enabled,setEnabled};
});
