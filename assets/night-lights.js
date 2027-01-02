/* The night's lights: every boat's lanterns by the rules of the road (COLREG,
 * and the Danish søvejsregler that repeat them), lighthouses, buoys and harbour
 * lamps, and their shine on the water. A boat's lanterns come from her data:
 * length, deck, mast, motor or sail, board, oars, anchored or made fast. No
 * boat is named here, so a new boat is lit the day she is drawn.
 *
 * All lamps are one set of points, so they cost one draw. */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const wrap=d=>((d%360)+540)%360-180;
// Where each lantern is seen from, in degrees from dead ahead, starboard positive.
const ARCS={masthead:[-112.5,112.5],starboard:[0,112.5],port:[-112.5,0],stern:[112.5,247.5],all:null};
function seen(arc,relative){
 const a=ARCS[arc];if(!a)return true;
 const d=wrap(relative),centre=(a[0]+a[1])/2,half=(a[1]-a[0])/2;
 // A degree of overlap, so that no bearing falls between two lanterns.
 return Math.abs(wrap(d-centre))<=half+1;
}

// Which lanterns she shows. motor: under power, also a sailing boat with her
// engine running. Places are in her own frame: x forward, y up, z starboard.
function lanterns(boat,{motor=false,anchored=false,madeFast=false}={}){
 if(madeFast)return [];
 const L=boat.length||5,deck=boat.deckY??.5,beam=boat.beam||L*.32,mast=boat.mastTop||boat.mastHeight||deck+4;
 const power=boat.kind==='motor'||motor,small=!!(boat.sailboard||!power&&(boat.oars||L<7));
 const lamp=(arc,colour,x,y,z=0)=>({arc,colour,x,y,z});
 const over=deck+clamp(L*.22,1.2,9);
 if(anchored){
  const fore=lamp('all','white',L*.25,Math.max(deck+1.8,power?over:Math.min(mast*.6,deck+6)));
  return L<50?[fore]:[fore,lamp('all','white',-L*.45,fore.y-2.5)];
 }
 // Rowed, paddled, on a board or a short sailing boat: a white light to show.
 if(small)return [{...lamp('all','white',-L*.15,deck+1),dim:.6}];
 const out=[lamp('starboard','green',L*.28,deck+.35,beam*.42),lamp('port','red',L*.28,deck+.35,-beam*.42)];
 // Under 12 m under power: one white light all round instead of two.
 if(power&&L<12)return [...out,lamp('all','white',-L*.12,over)];
 out.push(lamp('stern','white',-L*.48,deck+.45));
 if(power){
  const high=boat.kind==='motor'?over:Math.max(deck+2,mast*.7);
  if(L<50)out.push(lamp('masthead','white',boat.kind==='motor'?L*.05:boat.mastX||0,high));
  else out.push(lamp('masthead','white',L*.22,high),lamp('masthead','white',-L*.2,high+4.5));
 }
 return out;
}

// Is a light with this character showing at time t, in seconds?
function lit([,character,group,period],t){
 const ch=String(character).replace(/\./g,'');
 if(ch==='F')return true;
 const groups=String(group||'1').split('+').map(n=>parseInt(n,10)||1),count=groups.reduce((a,b)=>a+b,0);
 const quick=ch==='Q'?1:ch==='VQ'?.5:0,flash=quick?quick*.3:ch==='LFl'?2:.5;
 if(quick&&!period)return t%quick<flash;
 const cycle=period||(ch==='Iso'?4:ch==='Oc'?6:ch==='LFl'?10:5),at=((t%cycle)+cycle)%cycle;
 if(ch==='Iso')return at<cycle/2;
 // Flashes, or the dark spells of an occulting light, set out group by group.
 const apart=quick||(ch==='Oc'?2:Math.min(2,cycle*.7/Math.max(1,count+groups.length-1)));
 let start=0,on=false;
 for(const n of groups){
  for(let i=0;i<n;i++)if(at>=start+i*apart&&at<start+i*apart+(ch==='Oc'?.8:Math.min(flash,apart*.6)))on=true;
  start+=(n+1)*apart;
 }
 return ch==='Oc'?!on:on;
}
// A sector is given as the bearing from seaward, that is from the eye to the
// light, in degrees from north with the clock.
function inSector(from,to,bearing){
 if(from==null)return true;
 const span=((to-from)%360+360)%360||360;
 return ((bearing-from)%360+360)%360<=span;
}

const RGB={white:[1,.93,.76],red:[1,.08,.04],green:[.05,1,.42],w:[1,.93,.76],r:[1,.08,.04],g:[.05,1,.42],y:[1,.7,.08],b:[.15,.35,1],sodium:[1,.62,.24]};
// The lamps whose shine is worked out on the water: so many, the strongest.
const MIRRORED=12;
const shader=`
 uniform int nightLampCount;uniform vec4 nightLamps[${MIRRORED}];uniform vec3 nightLampColours[${MIRRORED}];
 // A lamp in the water: narrow across, long up and down, broken by the ripples.
 vec3 nightShine(vec3 at,vec3 reflected){
  vec3 shine=vec3(0.);
  for(int i=0;i<${MIRRORED};i++){
   if(i>=nightLampCount)break;
   vec3 to=nightLamps[i].xyz-at;float far=length(to);to/=far;
   float across=max(0.,dot(normalize(reflected.xz+1e-5),normalize(to.xz+1e-5)));
   float up=reflected.y-to.y,narrow=pow(across,900.)+.25*pow(across,80.);
   shine+=nightLampColours[i]*nightLamps[i].w*narrow*exp(-up*up*22.)/(1.+far*.012);
  }
  return shine;
 }
`;
const uniforms=T=>({nightLampCount:{value:0},nightLamps:{value:Array.from({length:MIRRORED},()=>new T.Vector4())},nightLampColours:{value:Array.from({length:MIRRORED},()=>new T.Vector3())}});

// Lamps along the quays of the coast and of the harbours, a lamp post each 34
// metres.
function quayLines(ports,islands){
 const out=[];
 for(const island of islands||[])for(const [from,to] of island.quays||[])out.push(island.points.slice(from,to+1).map(p=>[p.x,p.y]));
 for(const port of ports||[])for(const [,stone,path,,,floating] of port.docks||[])if(stone&&!floating)out.push(path);
 return out;
}
function quayLamps(lines,heightAt){
 const out=[];
 for(const line of lines){
  let run=12;
  for(let i=1;i<line.length;i++){
   const [a,b]=line[i-1],[u,v]=line[i],length=Math.hypot(u-a,v-b);
   for(;run<length;run+=34){
    const x=a+(u-a)*run/length,y=b+(v-b)*run/length;
    if(!out.some(o=>Math.hypot(o.x-x,o.y-y)<18))out.push({x,y,h:Math.max(1.5,heightAt?.(x,y)||0)+4.2});
   }
   run-=length;
  }
 }
 return out;
}

// A lit window here and there in the houses by the harbours, on one long side
// or the other, always the same ones.
function windowLamps(ports,heightAt){
 const out=[],luck=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v);};
 for(const port of ports||[])for(const [id,,,,a,...parts] of [...port.buildings||[],...port.town||[]])for(let k=0;k<parts.length;k+=4){
  const [x,y,width,depth]=parts.slice(k,k+4),seed=(id%100000)+k;
  for(const side of [-1,1]){
   if(luck(seed+side)<.55)continue;
   const along=(luck(seed*3+side)-.5)*width*.7,off=side*(depth/2+.25),c=Math.cos(a),n=Math.sin(a);
   const wx=port.cx+x+along*c+off*n,wy=port.cy+y+along*n-off*c;
   out.push({x:wx,y:wy,h:Math.max(1.2,heightAt?.(wx,wy)||0)+1.7});
  }
 }
 return out;
}

const MOST=1800;
class NightLights{
 constructor(scene){
  const T=this.T=scene.T;this.scene=scene;this.count=0;this.mirror=[];
  const geometry=this.geometry=new T.BufferGeometry();
  for(const [name,size] of [['position',3],['colour',3],['size',1]])geometry.setAttribute(name,new T.BufferAttribute(new Float32Array(MOST*size),size).setUsage(T.DynamicDrawUsage));
  const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:{height:{value:720},fogDensity:{value:0},amount:{value:1}},
   vertexShader:`attribute vec3 colour;attribute float size;uniform float height,fogDensity;varying vec3 vColour;varying float vHaze;
    void main(){vec4 v=viewMatrix*vec4(position,1.);float far=max(1.,-v.z);gl_Position=projectionMatrix*v;
     // A lamp near at hand is a glow, far off still a point to steer by.
     gl_PointSize=clamp(size*720.*projectionMatrix[1][1]/(far*2.),size>0.5?7.:size>0.2?4.:2.5,34.)*(height/720.);
     vHaze=exp(-pow(far*fogDensity,2.));vColour=colour;}`,
   fragmentShader:`uniform float amount;varying vec3 vColour;varying float vHaze;
    void main(){float r=length(gl_PointCoord-.5)*2.;if(r>1.)discard;
     float core=1.-smoothstep(.12,.34,r),halo=exp(-r*r*6.)*.55;
     gl_FragColor=vec4((vColour*(core+halo)+vec3(core*core*.25))*vHaze*amount,1.);
     #include <colorspace_fragment>
    }`});
  this.points=new T.Points(geometry,material);this.points.name='night-lights';this.points.frustumCulled=false;this.points.renderOrder=4;scene.scene.add(this.points);
  const faaborg=(global.TackRegion?.id||'faaborg')==='faaborg';
  this.marks=faaborg?global.TackNightLightsData||[]:[];
  this.quays=quayLamps(quayLines(global.SeaChart?.ports,global.SailingWorld?.ISLANDS),global.SailingWorld?.heightAt);
  this.windows=windowLamps(global.SeaChart?.ports,global.SailingWorld?.heightAt);
 }
 // A lamp for this picture. reach is how far it can be seen, in metres.
 add(x,y,z,colour,size,reach,eye,mirrored=true){
  const far=Math.hypot(x-eye.x,y-eye.y,z-eye.z);
  if(far>reach||this.count>=MOST)return;
  const i=this.count++,a=this.geometry.attributes,c=RGB[colour]||RGB.white;
  a.position.array.set([x,y,z],i*3);a.colour.array.set(c,i*3);a.size.array[i]=size;
  if(mirrored)this.mirror.push({x,y,z,c,weight:size/(25+far),size});
 }
 boat(model,s,state,eye){
  const theta=s.theta||0,c=Math.cos(theta),n=Math.sin(theta),heel=s.heel||0,ch=Math.cos(heel),sh=Math.sin(heel);
  for(const l of lanterns(model,state)){
   const side=l.y*sh+l.z*ch,up=l.y*ch-l.z*sh;
   const x=s.x+l.x*c+side*n,y=(s.heave||0)+up,z=-s.y-l.x*n+side*c;
   // Seen from where? Degrees from her bow, starboard positive.
   const ex=eye.x-x,ez=eye.z-z,relative=Math.atan2(ex*n+ez*c,ex*c-ez*n)*180/Math.PI;
   // Two miles for a small boat's lanterns, more for a ship's.
   if(seen(l.arc,relative))this.add(x,y,z,l.colour,((model.length||5)<12?.48:.7)*(l.dim||1),(model.length||5)<12?3700:5500,eye);
  }
 }
 stateOf(s,model){
  return {motor:model.kind!=='motor'&&s.gear?.engine!=null,anchored:!!s.gear?.anchor&&s.gear.anchor.phase!=='dropping',
   madeFast:!!(s.motor?.moored||s.gear?.berth||s.gear?.mooring)};
 }
 update(s,env,amount,others=[]){
  this.points.visible=amount>.02;
  const water=this.scene.waterUniforms;
  if(!this.points.visible){if(water?.nightLampCount)water.nightLampCount.value=0;return;}
  const camera=this.scene.camera,eye=camera.position,t=s.time||0;
  this.count=0;this.mirror.length=0;
  if(!global.TackAirMode?.active){const model=this.scene.model;if(model)this.boat(model,s,this.stateOf(s,model),eye);}
  for(const other of others){
   if(Math.hypot(other.x-s.x,other.y-s.y)<.5)continue;
   const model=this.scene.modelFor(other.boatId);if(model)this.boat(model,other,this.stateOf(other,model),eye);
  }
  for(const [,x,y,lamps] of this.marks){
   const ex=x-eye.x,ez=-y-eye.z,bearing=(Math.atan2(ex,-ez)*180/Math.PI+360)%360;
   for(const lamp of lamps){
    const [colour,,,,high,range,from,to]=lamp;
    if(inSector(from,to,bearing)&&lit(lamp,t))this.add(x,high,-y,colour,range>=8?1.1:.55,Math.min(7500,range*1852),eye);
   }
  }
  for(const q of this.quays)this.add(q.x,q.h,-q.y,'sodium',.9,2600,eye);
  for(const w of this.windows)this.add(w.x,w.h,-w.y,'sodium',.22,1800,eye,false);
  const geometry=this.geometry;geometry.setDrawRange(0,this.count);
  for(const a of Object.values(geometry.attributes))a.needsUpdate=true;
  const u=this.points.material.uniforms;
  u.height.value=this.scene.renderer.domElement.height;u.fogDensity.value=this.scene.scene.fog?.density||0;u.amount.value=amount;
  if(water?.nightLamps){
   const best=this.mirror.sort((a,b)=>b.weight-a.weight).slice(0,MIRRORED);
   // The water's colour is toned with the picture, so the exposure is undone.
   const strength=amount*.4/Math.max(.2,this.scene.renderer.toneMappingExposure);
   for(const [i,lamp] of best.entries()){
    water.nightLamps.value[i].set(lamp.x,lamp.y,lamp.z,strength*clamp(lamp.size*1.6,.4,1.4));
    water.nightLampColours.value[i].set(...lamp.c);
   }
   water.nightLampCount.value=best.length;
  }
 }
 // Called once a picture. Nothing is made until the first night.
 static show(scene,s,env){
  const amount=scene.atmosphere?.night||0;
  if(amount<=.02&&!scene.nightLights)return;
  const lights=scene.nightLights??=new NightLights(scene);
  const others=[...global.FriVindLobby?.fleet?.inWorld?global.FriVindLobby.fleet.mapBoats():[],...global.TackRivalView?.fleet?.mapBoats()||[]];
  lights.update(s,env,clamp((amount-.15)/.35,0,1),others);
 }
}
const api={ARCS,seen,lanterns,lit,inSector,quayLines,quayLamps,windowLamps,shader,uniforms,MIRRORED,NightLights,show:NightLights.show};
global.TackNightLights=api;
if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
