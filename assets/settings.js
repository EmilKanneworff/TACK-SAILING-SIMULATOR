(function(root){
'use strict';

const WIND_REFERENCE_HEIGHT=2;
const MAX_WAVE_HEIGHT=2.5;
const FIRST_PERSON_CAMERA=4;
const DRONE_CAMERA=5;
// How the drone flies, in metres for a boat of about seven metres; bigger boats push it out.
// Aslant behind and out to one side, as in a boat maker's film: the owner's choice of four tried.
const DRONE_FLIGHT=Object.freeze({back:14,side:16,up:12,ahead:-4,aim:0,lag:1.5,fov:50});
const oldSeaHeights=Object.freeze({calm:0,small:.35,large:.85});
const seaShapes=[
  {height:0,period:3.6,spread:.72,short:.34,ripples:.43},
  {height:.35,period:4.2,spread:.85,short:.93,ripples:.77},
  {height:.85,period:5.15,spread:1.04,short:1.22,ripples:1}
];
const defaults=Object.freeze({speed:5,direction:0,gusts:.20,waveHeight:.26,chop:.35,clouds:.18,rain:0,fog:.04,daylight:0,night:0});
const personalDefaults=Object.freeze({camera:0,mapDimensions:null,mapPlace:null,mapFolded:false,startLocation:null,quality:'auto',autoLevel:null,fpsLimit:0,meter:false,volume:1,mix:Object.freeze({motor:1,vand:1,vind:1,omgivelser:1}),windArrows:true,crestSpray:true,motionBlur:true,windSea:true,difficulty:'hard',helmLock:true,launch:'water',launchTips:true,launchLines:true,surf:Object.freeze({sail:8,foil:false})});
const key='fri-vind.settings.v3';
const previousKeys=['fri-vind.settings.v2','fri-vind.settings.v1','fri-vind-settings'];
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const numeric=(v,fallback)=>typeof v==='number'&&Number.isFinite(v)?v:fallback;
const integer=(n,a,b)=>Math.round(clamp(n,a,b));
const bearing=n=>((n%360)+360)%360;
const legacySeaName=height=>Object.keys(oldSeaHeights).find(name=>oldSeaHeights[name]===height);

function normalize(values={},base=defaults){
  const value=name=>numeric(values?.[name],numeric(base?.[name],defaults[name]));
  const result={speed:clamp(value('speed'),0,20),
    direction:bearing(Math.round(value('direction'))),
    waveHeight:clamp(value('waveHeight'),0,MAX_WAVE_HEIGHT)};
  for(const name of ['chop','gusts','clouds','rain','fog','daylight','night'])result[name]=clamp(value(name),0,1);
  return result;
}

function migrate(values={}){
  const namedHeight=Object.hasOwn(oldSeaHeights,values.sea)?oldSeaHeights[values.sea]:undefined;
  const namedLight=values.daylight==='day'?0:values.daylight==='evening'||values.weather==='sunset'?1:0;
  const height=numeric(values.waveHeight,namedHeight??numeric(values.waves,defaults.waveHeight));
  return normalize({...values,waveHeight:height,chop:numeric(values.chop,height===0?0:defaults.chop),
    daylight:numeric(values.daylight,namedLight)});
}

function seaShape(height){
  const [calm,small,large]=seaShapes;
  if(height>=large.height)return large;
  const [from,to]=height<=small.height?[calm,small]:[small,large];
  const t=clamp((height-from.height)/(to.height-from.height),0,1);
  const blend=name=>from[name]+(to[name]-from[name])*t;
  return {period:blend('period'),spread:blend('spread'),short:blend('short'),ripples:blend('ripples')};
}

function personal(values={}){
  const size=values.mapDimensions;
  const mapDimensions=Number.isFinite(size?.width)&&size.width>0&&Number.isFinite(size?.height)&&size.height>0
    ?{width:Math.max(1,Math.round(size.width)),height:Math.max(1,Math.round(size.height))}
    :values.mapSize===1?{width:470,height:330}:values.mapSize===2?{width:920,height:600}:null;
  const at=values.mapPlace;
  const mapPlace=[at?.x,at?.y,at?.wide,at?.high].every(n=>Number.isFinite(n)&&n>=0)
    ?{left:at.left===true,low:at.low===true,x:at.x,y:at.y,wide:at.wide,high:at.high}:null;
  const point=values.startLocation;
  const startLocation=Number.isFinite(point?.x)&&Number.isFinite(point?.y)&&typeof point.mapVersion==='string'
    ?{x:point.x,y:point.y,mapVersion:point.mapVersion}:null;
  return {camera:integer(numeric(values.camera,0),0,DRONE_CAMERA),mapDimensions,mapPlace,mapFolded:values.mapFolded===true,startLocation,
    quality:['auto','low','balanced','high','ultra'].includes(values.quality)?values.quality:'auto',
    autoLevel:['high','balanced','low','minimum'].includes(values.autoLevel?.tier)&&[0,1,2].includes(values.autoLevel?.detail)?{tier:values.autoLevel.tier,detail:values.autoLevel.detail,...(values.autoLevel.sharp===false&&{sharp:false})}:null,
    fpsLimit:[30,60].includes(values.fpsLimit)?values.fpsLimit:0,meter:values.meter===true,
    volume:clamp(numeric(values.volume,values.soundEnabled===false?0:1),0,1),
    mix:Object.fromEntries(Object.keys(personalDefaults.mix).map(name=>[name,clamp(numeric(values.mix?.[name],1),0,1)])),windArrows:values.windArrows!==false,crestSpray:values.crestSpray!==false,motionBlur:values.motionBlur!==false,windSea:values.windSea!==false,
    difficulty:values.difficulty==='easy'?'easy':'hard',helmLock:values.helmLock!==false,launch:['land','town'].includes(values.launch)?values.launch:'water',launchTips:values.launchTips!==false,launchLines:values.launchLines!==false,
    surf:{sail:[4,5,6,7,8,9].includes(values.surf?.sail)?values.surf.sail:8,foil:values.surf?.foil===true}};
}
// The sea used to be set by hand only. Whoever never touched it gets the sea
// the wind raises; a sea somebody chose stays as chosen.
const untouchedSea=weather=>[.35,defaults.waveHeight].includes(weather.waveHeight)&&weather.chop===defaults.chop;
function restored(weather,values={}){
  return {weather,personal:personal({...values,windSea:values.windSea??untouchedSea(weather)})};
}
function load(storage){
  try{
    const current=JSON.parse(storage.getItem(key));
    if(current){
      const settings=restored(migrate(current.weather),current.personal||{});
      if(Object.hasOwn(current.personal||{},'showWind')||Object.hasOwn(current.weather||{},'waves'))save(storage,settings);
      return settings;
    }
    for(const previousKey of previousKeys){
      const old=JSON.parse(storage.getItem(previousKey));
      if(!old)continue;
      const migrated=restored(migrate(old.weather&&typeof old.weather==='object'?old.weather:old.env||old),old.personal||old);
      save(storage,migrated);
      return migrated;
    }
  }catch{}
  return {weather:{...defaults},personal:{...personalDefaults}};
}
function save(storage,data){
  try{storage.setItem(key,JSON.stringify(data));}catch{}
}
function live(env,state){
  return state?.windClimate?{...env,...state.windClimate}:env;
}
// Gusts travel with the wind, at this share of its speed near the water.
const GUST_PACE=.84;
// Where a point lies in the pattern of gusts: metres along and across the wind.
function inGusts(x,y,{speed,direction,gustAlong=0,gustAcross=0},time){
  const a=direction*Math.PI/180,sin=Math.sin(a),cos=Math.cos(a);
  return {along:x*sin+y*cos+speed*GUST_PACE*time+gustAlong,across:x*cos-y*sin+gustAcross};
}
function advanceWind(state,env,dt,at=state){
  // Standalone physics runs may only specify one wind component.
  if(env.direction==null||env.speed==null||env.gusts==null)
    env={...env,speed:env.speed??defaults.speed,direction:env.direction??defaults.direction,gusts:env.gusts??defaults.gusts};
  const old=state.windClimate||env;
  const gain=1-Math.exp(-dt/1.05),delta=bearing(env.direction-old.direction+180)-180;
  const ease=(a,b,tolerance)=>Math.abs(b-a)<tolerance?b:a+(b-a)*gain;
  state.windClimate={speed:ease(old.speed,env.speed,.01),direction:bearing(ease(old.direction,old.direction+delta,.06)),
    gusts:ease(old.gusts,env.gusts,.002)};
  // The pattern is counted from the start of the trip. When the wind changes an
  // hour later the count changes with it, and a boat would race through a dozen
  // gusts in a second. Shift the pattern, so she stays in the gust she was in.
  const now=state.windClimate,x=at.x||0,y=at.y||0,time=state.time||0;
  if(old.gustAlong||old.gustAcross)Object.assign(now,{gustAlong:old.gustAlong||0,gustAcross:old.gustAcross||0});
  if(now.speed!==old.speed||now.direction!==old.direction){
    const was=inGusts(x,y,old,time),is=inGusts(x,y,now,time);
    now.gustAlong=(now.gustAlong||0)+was.along-is.along;now.gustAcross=(now.gustAcross||0)+was.across-is.across;
  }
  return live(env,state);
}

const api={WIND_REFERENCE_HEIGHT,MAX_WAVE_HEIGHT,FIRST_PERSON_CAMERA,DRONE_CAMERA,DRONE_FLIGHT,seaShape,legacySeaName,defaults,personalDefaults,key,normalize,migrate,personal,load,save,live,advanceWind,GUST_PACE,inGusts};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.SailingSettings=api;
})(globalThis);
