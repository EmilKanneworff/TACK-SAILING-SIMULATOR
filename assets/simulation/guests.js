/* Extra people and a dog aboard, beyond the crew each boat already has. How
 * many there is room for, where they sit and what they weigh. Coordinates are
 * the boat's own: x forward, y up, z to starboard. guests-view.js draws them. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
 'use strict';
 const KINDS=[
  {id:'mand',name:'Mand',mass:80,up:.28},
  {id:'dame',name:'Dame',mass:80,up:.26},
  {id:'pige',name:'Pige',mass:35,up:.18},
  {id:'dreng',name:'Dreng',mass:35,up:.19},
  {id:'hund',name:'Hund',mass:25,up:.22}
 ];
 // y is what they sit on, floor where the feet rest, face the way they look:
 // 0 ahead, 1 to starboard, -1 to port, 2 astern. Without floor the knees are up.
 const seat=(x,y,z,face=0,floor=y,more)=>({x,y,z,face,floor,...more});
 const pair=(x,y,z,floor)=>[seat(x,y,-z,0,floor),seat(x,y,z,0,floor)];
 /* The list is filled from the front, so it goes from side to side to keep her
    level. `dog` is where the first dog sits. Boats left out have no room. */
 const BOATS={
  jetski:{max:2,seats:[seat(-.42,.59,0,0,.135,{wide:.30}),seat(-.72,.60,0,0,.135,{wide:.30})]},
  gummi:{max:3,seats:[seat(-.62,.355,-.54,1,0),seat(.12,.355,.54,-1,0),seat(.74,-.02,0,2)],dog:seat(-.26,-.02,0)},
  rib:{max:8,seats:[...pair(-2.62,.49,.40,.19),...pair(.98,.645,.38,.19),...pair(1.86,.645,.33,.19),...pair(2.58,.645,.27,.19)],dog:seat(3.15,0.601,0)},
  mahogni:{max:5,seats:[seat(.06,.35,.46,0,.012),seat(-.84,.27,-.55,0,.012),seat(-.84,.27,.55,0,.012),seat(-.84,.27,0,0,.012),
   seat(-2.05,.93,0,0,.93,{long:true})],dog:seat(-.34,-.05,0)},
  yacht:{max:6,seats:[seat(-1.45,1.055,-.84,1,.70),seat(-1.45,1.055,.84,-1,.70),
   seat(2.7,1.11,-.78,-1,1.11,{long:true}),seat(2.7,1.11,.78,1,1.11,{long:true}),seat(3.7,1.14,-.60,-1,1.14,{long:true}),seat(3.7,1.14,.60,1,1.14,{long:true})],dog:seat(-2.3,.70,0,2)},
  dinghy:{max:3,seats:[seat(-1.0,.37,0),seat(-1.85,.37,0),seat(-2.7,.37,0)],dog:seat(-3.75,.37,0)},
  longship:{max:10,seats:[-2.6,2.6,-4,4,-5.4,5.4,-6.8,6.8,-8.2,8.2].map(x=>seat(x,.27,0)),dog:seat(9.5,.27,0,2)}
 };
 const NONE=Object.freeze([0,0,0,0,0]);
 const max=id=>BOATS[id]?.max??0;
 // How many of each kind, cut to what the boat has room for.
 function counts(id,key){
  if(!key)return NONE;
  let left=max(id);const given=String(key).split(',');
  return KINDS.map((_,i)=>{const n=Math.max(0,Math.min(left,Math.floor(+given[i])||0));left-=n;return n;});
 }
 const keyOf=list=>list.some(n=>n>0)?list.join(','):'';
 const total=list=>list.reduce((a,b)=>a+b,0);
 // Who sits where.
 function places(id,key){
  const boat=BOATS[id],list=counts(id,key);if(!boat||!total(list))return [];
  const free=[...boat.seats],out=[];let dog=boat.dog;
  KINDS.forEach((kind,i)=>{for(let n=0;n<list[i];n++){let at;if(kind.id==='hund'&&dog){at=dog;dog=null;}else at=free.shift()??dog;out.push({kind,seat:at});}});
  return out;
 }
 // The same hull with their weight where they sit.
 const made=new WeakMap();
 function load(config,key){
  const id=config.id,list=counts(id,key);if(!total(list))return config;
  let own=made.get(config);if(!own)made.set(config,own=new Map());
  const name=list.join(',');let c=own.get(name);if(c)return c;
  const add=places(id,name).map(({kind,seat})=>({mass:kind.mass,x:seat.x,y:seat.y+kind.up,z:seat.z}));
  const extra=add.reduce((sum,m)=>sum+m.mass,0),inertia={...config.originInertia};
  for(const m of add)root.SailingBoats.addPointInertia(inertia,m,m.mass);
  c={...config,mass:config.mass+extra,hullRigMass:config.hullRigMass+extra,massPoints:[...config.massPoints,...add],
   originInertia:inertia,rollInertia:inertia.roll,pitchInertia:inertia.pitch,yawInertia:inertia.yaw};
  own.set(name,c);return c;
 }
 root.TackGuests={KINDS,BOATS,max,counts,keyOf,total,places,load};
});
