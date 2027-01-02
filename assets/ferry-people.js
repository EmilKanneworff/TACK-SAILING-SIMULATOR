/* The people on the ferry. The skipper stands at the wheel, hand over hand,
   and takes the lever when the engine gets an order. The passengers wait on
   the quay, walk over the gate one after the other, find a place, sit down,
   and go ashore again. How many there are is counted in simulation/ferry.js.

   All passengers are one instanced mesh. The figure is built in six parts,
   and the vertex shader bends its knees, swings its arms and turns its head. */
(function(global){
  'use strict';
  const {clamp,mix,smooth,Ride,upright,body,loft}=global.TackCraftKit;
  const TAU=Math.PI*2,FLOOR=1.50,WHEEL={x:2.30,y:2.52,tilt:.25,rim:.23},LEVER={x:2.53,y:2.43,z:.42,length:.18,swing:.75};
  const point=(x,y,z)=>({x,y,z}),lerp=(a,b,t)=>point(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

  // ---- The skipper ---------------------------------------------------------
  // A dark jersey instead of the life vest, and no sunglasses in the wheelhouse.
  function dress(T,person){
    const JERSEY='#2f3a45',TROUSERS='#43474a',kit=new global.SailingBoatDetails.Kit(T),ring=(y,a,b,z=0)=>({y,a,b,z,p:2.3});
    loft(kit,[ring(-.60,.156,.110),ring(-.55,.166,.120),ring(-.40,.166,.120),ring(-.20,.166,.118,.004),ring(.04,.176,.122,.006),ring(.22,.194,.120,.004),ring(.34,.198,.110),ring(.42,.172,.096),ring(.485,.098,.076),ring(.545,.066,.066),ring(.56,.062,.062),ring(.53,.056,.056)],JERSEY,{sides:16,cap:false});
    for(const s of [-1,1])kit.ball(s*.182,.405,-.020,.064,.128,.064,JERSEY,8);
    person.torso.geometry=kit.build(null).geometry;person.torso.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.95,envMapIntensity:.2,side:T.DoubleSide});
    for(const part of person.vestDetails)part.count=0;
    // Arms are the second half of the mesh.
    const own=person.rig.mesh.geometry=person.rig.mesh.geometry.clone(),c=own.attributes.color,half=c.count/2,arm=new T.Color(JERSEY),leg=new T.Color(TROUSERS);own.userData={};
    for(let i=0;i<c.count;i++){const shade=c.getX(i),tone=i<half?leg:arm;c.setXYZ(i,tone.r*shade,tone.g*shade,tone.b*shade);}
    person.rig.mesh.material.color.set('#ffffff');person.belt.material.color.set(TROUSERS);person.cap.material.color.set('#24313f');person.glasses.material.visible=false;
  }
  // Each hand holds one place on the rim and goes with it. When it has gone as
  // far as an arm likes, it lets go and takes a new hold, one hand at a time.
  const HOME=[.95,-.95],FAR=.62,FRESH=.50,MOVE=.24;
  function steer(own,turned,dt){
    const by=own.turned==null?0:turned-own.turned;own.turned=turned;
    for(const [i,h] of own.hands.entries()){
      if(h.u<1){
        h.u=Math.min(1,h.u+dt/MOVE);if(h.u===1)h.at=h.to;
      }else{
        h.at+=by;const off=h.at-HOME[i];
        if(Math.abs(off)>FAR&&own.hands[1-i].u>=1&&!own.lever&&dt){h.from=h.at;h.to=HOME[i]-Math.sign(off)*FRESH;h.u=0;}
        // Faster than the hands can follow, the rim slides through them.
        h.at=HOME[i]+clamp(off,-FAR*1.35,FAR*1.35);
      }
    }
  }
  // A hand closes round a bar at p along `d`, its palm towards `face`.
  function clasp(p,elbow,d,face){
    const long=q=>Math.hypot(q.x,q.y,q.z)||1,unit=q=>{const l=long(q);return point(q.x/l,q.y/l,q.z/l);},cross=(a,b)=>point(a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x),dot=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
    const f=unit(point(p.x-elbow.x,p.y-elbow.y,p.z-elbow.z)),k=dot(d,f);let a=unit(point(d.x-k*f.x,d.y-k*f.y,d.z-k*f.z)),n=cross(a,f);if(dot(n,face)<0){a=point(-a.x,-a.y,-a.z);n=point(-n.x,-n.y,-n.z);}
    return {at:point(p.x-.034*n.x-.018*f.x,p.y-.034*n.y-.018*f.y,p.z-.034*n.z-.018*f.z),knuckles:a};
  }
  const onRim=a=>{const r=WHEEL.rim,c=Math.cos(a),n=Math.sin(a),s=Math.sin(WHEEL.tilt),k=Math.cos(WHEEL.tilt);return {p:point(WHEEL.x-s*c*r,WHEEL.y+k*c*r,n*r),along:point(s*n,-k*n,c),face:point(.5+s*c,-k*c,-n)};};
  function skipper(scene){
    scene.buildSailor();const person=scene.person,group=scene.sailor;dress(scene.T,person);
    return {person,group,ride:new Ride(),hands:HOME.map(at=>({at,from:at,to:at,u:1})),turned:null,lever:0,hold:0,order:0,back:0,glance:0};
  }
  function pose(scene,own,f,s,m,dt){
    const T=scene.T,ride=own.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.5),order=m.order||0,ease=(k,to,tau)=>{own[k]=dt?own[k]+(to-own[k])*(1-Math.exp(-dt/tau)):to;};
    // The right hand is on the lever while the order changes and a moment after.
    if(Math.abs(order-own.order)>.004)own.hold=1.1;else own.hold=Math.max(0,own.hold-dt);own.order=order;
    const wants=own.hold>0?1:0;own.lever=dt?own.lever+clamp(wants-own.lever,-dt/.38,dt/.38):wants;
    steer(own,f.wheel.rotation.x,dt);
    // Going astern, and while the gate is down, the skipper looks aft.
    const a=scene.P.axes(s.theta),way=s.vx*a.fx+s.vy*a.fy,aft=(order<-.02&&way<.4)||way<-.25||(m.moored&&(m.ramp>.05||m.rampOrder));
    ease('back',aft?1:0,.35);
    const time=s.time||0,idle=.10*Math.sin(time*.31)+.07*Math.sin(time*.83+1);
    ease('glance',clamp((s.omega||0)*2.2-(s.rudder||0)*.25,-.6,.6)+idle,.30);
    const deck=FLOOR+.055,feet=[point(1.80,deck,.17),point(1.72,deck,-.17)],stand=.890+ride.sink*.6+.004*Math.sin(time*1.6);
    const pelvis=point(1.82+.08*own.lever+up.x*stand*.6,deck+stand,.02*own.back+up.z*stand*.6);
    const hands=own.hands.map((h,i)=>{
      if(h.u>=1)return onRim(h.at);
      // Off the rim, towards the body, and on again.
      const t=smooth(0,1,h.u),q=onRim(mix(h.from,h.to,t));q.p.x-=.07*Math.sin(Math.PI*t);return q;
    });
    const lean=order*LEVER.swing,knob=point(LEVER.x+Math.sin(lean)*LEVER.length,LEVER.y+Math.cos(lean)*LEVER.length+.01,LEVER.z),t=smooth(0,1,own.lever);
    const right=lerp(hands[0].p,knob,t);right.y+=.05*Math.sin(Math.PI*t);right.x-=.05*Math.sin(Math.PI*t);
    const p=body({pelvis,up,feet,hands:[right,hands[1].p],bow:.10+.14*own.lever,elbow:point(-.35,-.85,0),spread:.34,lookDown:.04*(1-own.back)+.07*own.back,lookYaw:0});
    // Chest and head turn over the right shoulder, the feet stay.
    const twist=-.55*own.back+.10*own.glance*(1-own.back)+.34*own.lever*(1-own.back),c=Math.cos(twist),n=Math.sin(twist),joint=global.SailingBoats.jointBetween;p.facing=twist;
    p.knuckles=[];own.grips=[right,hands[1].p];own.reach=[];
    for(let i=0;i<2;i++){
      const side=i?-1:1,o=p.shoulders[i]=point(p.chest.x-.02*c+side*.19*n,p.chest.y-.045,p.chest.z+.02*n+side*.19*c),bar=own.grips[i],bend=to=>{const l=Math.hypot(to.x-o.x,to.y-o.y,to.z-o.z);p.hands[i]=lerp(o,to,Math.min(1,.625/l));p.elbows[i]=joint(o,p.hands[i],.32,.31,point(-.35,-.85,side*.34));return Math.max(0,l-.625);};
      const along=i?hands[1].along:lerp(hands[0].along,point(0,0,1),t),face=i?hands[1].face:lerp(hands[0].face,point(.35,-1,0),t);
      bend(bar);const held=clasp(bar,p.elbows[i],along,face);own.reach[i]=bend(held.at);p.knuckles[i]=held.knuckles;
    }
    p.lookYaw=Math.PI/2+mix(own.glance,-1.75,own.back);p.bootYaw=[-.12,.12];
    own.pose=p;scene.posePerson(own.person,p);for(const [i,foot] of own.person.feet.entries())foot.rotation.y=i?.12:-.12;
  }

  // ---- The passengers ------------------------------------------------------
  const HIP=.92,KNEE=.49,SHOULDER=1.38,MOST=60,STRIDE=1.24,PACE=1.25;
  // The same shapes as the people who stand on the quays, with a number for
  // the limb each point belongs to.
  function figure(T){
    const {JACKET,LEGS,SKIN,HAIR,SHOE}=global.TackFerry.FIGURE,kit=new global.SailingBoatDetails.Kit(T),limb=[],mark=n=>{while(limb.length<kit.position.length/3)limb.push(n);};
    kit.ball(0,HIP+.01,0,.125,.12,.165,LEGS,10);kit.ball(.005,HIP+.16,0,.118,.20,.158,JACKET,12);kit.ball(0,HIP+.35,0,.122,.20,.178,JACKET,12);kit.rod([0,HIP+.48,0],[.012,HIP+.60,0],.050,SKIN,8);mark(0);
    for(const [z,n] of [[1,1],[-1,2]]){
      const knee=[.03,KNEE,z*.095],foot=[0,.08,z*.10];
      kit.rod([0,HIP,z*.09],knee,.082,LEGS,8,.060);kit.ball(...knee,.062,.062,.062,LEGS,8);mark(n);kit.rod(knee,foot,.060,LEGS,8,.043);kit.ball(foot[0]+.05,.045,foot[2],.135,.048,.052,SHOE,8);mark(n+10);
    }
    for(const [z,n] of [[1,3],[-1,4]]){
      const shoulder=[0,SHOULDER,z*.185],elbow=[-.03,HIP+.20,z*.245],hand=[.12,HIP+.02,z*.20];
      kit.ball(...shoulder,.068,.068,.062,JACKET,8);kit.rod(shoulder,elbow,.056,JACKET,7,.048);kit.ball(...elbow,.048,.048,.048,JACKET,7);kit.rod(elbow,hand,.046,JACKET,7,.036);kit.ball(...hand,.045,.042,.032,SKIN,7);mark(n);
    }
    kit.ball(.02,HIP+.69,0,.093,.120,.078,SKIN,12);kit.ball(.112,HIP+.68,0,.018,.022,.014,SKIN,6);kit.ball(-.008,HIP+.735,0,.098,.098,.087,HAIR,12);mark(5);
    const g=kit.build(null).geometry;g.setAttribute('limb',new T.Float32BufferAttribute(limb,1));return g;
  }
  // gait: where in the step, how much of a step, how far down on the seat, and
  // the turn of the head. tone: the shade of trousers and hair.
  const BEND=`
attribute float limb;attribute vec4 gait;attribute float tone;
void swing(inout vec3 p,inout vec3 n,vec2 o,float a){float c=cos(a),s=sin(a);p.xy-=o;p.xy=vec2(p.x*c-p.y*s,p.x*s+p.y*c)+o;n.xy=vec2(n.x*c-n.y*s,n.x*s+n.y*c);}
void walk(inout vec3 p,inout vec3 n){
  float part=mod(limb,10.),mine=gait.x+(part==1.||part==4.?0.:3.14159265),lift=max(0.,cos(mine));
  if(part==1.||part==2.){
    if(limb>10.)swing(p,n,vec2(.03,.49),-(gait.y*(.08+.80*lift*lift)+1.42*gait.z));
    swing(p,n,vec2(0.,.92),.365*gait.y*sin(mine)+.10*gait.y*lift*lift+1.42*gait.z);
  }else if(part==3.||part==4.)swing(p,n,vec2(0.,1.38),.34*gait.y*sin(mine)+.44*gait.z);
  else if(part==5.){float c=cos(gait.w),s=sin(gait.w);p.xz=vec2(p.x*c+p.z*s,p.z*c-p.x*s);n.xz=vec2(n.x*c+n.z*s,n.z*c-n.x*s);}
  p.y-=.86*(1.-cos(.365*gait.y*sin(gait.x)))+.37*gait.z;
}
`;
  function crowd(scene,material){
    const T=scene.T,g=figure(T),paint=material.clone(),shade=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking});
    // The jacket is drawn in pure white and takes the passenger's own colour.
    paint.onBeforeCompile=q=>{q.vertexShader=BEND+q.vertexShader.replace('#include <beginnormal_vertex>','vec3 objectNormal=normal,bent=position;walk(bent,objectNormal);').replace('#include <begin_vertex>','vec3 transformed=bent;')
      .replace('#include <color_vertex>','vColor=color;if(min(color.r,min(color.g,color.b))>.995)vColor*=instanceColor;else if(max(color.r,color.b)<.12)vColor*=tone;');};
    paint.customProgramCacheKey=()=>'ferry-walk';
    shade.onBeforeCompile=q=>{q.vertexShader=BEND+q.vertexShader.replace('#include <begin_vertex>','vec3 transformed=position,spare=vec3(0.,1.,0.);walk(transformed,spare);');};shade.customProgramCacheKey=()=>'ferry-walk-shade';
    const mesh=new T.InstancedMesh(g,paint,MOST);mesh.count=0;mesh.name='ferry-passengers';mesh.castShadow=true;mesh.frustumCulled=false;mesh.customDepthMaterial=shade;
    const gait=new T.InstancedBufferAttribute(new Float32Array(MOST*4),4),tone=new T.InstancedBufferAttribute(new Float32Array(MOST),1);gait.setUsage(T.DynamicDrawUsage);g.setAttribute('gait',gait);g.setAttribute('tone',tone);
    mesh.setColorAt(0,new T.Color('#fff'));scene.scene.add(mesh);return {mesh,gait,tone};
  }
  // Six on each bench, their backs to the bulwark; the others stand on deck.
  const DECK=.42,BENCH=12,PLACES=Array.from({length:20},(_,i)=>{const side=i%2?1:-1;
    return i<BENCH?{x:-2.55-(i>>1)*.48,z:side*1.42,turn:side*Math.PI/2+.16*Math.sin(i*2.4),side,seat:true}
      :{x:-2.65-((i-BENCH)>>1)*.72,z:side*.40+.08*Math.sin(i*3.1),turn:i*1.7,side};});
  /* The gate has a flap at its end. It comes down until it rests on the ramp in
     the quay (ferry-landing.js), however she lies in the water. */
  const GATE={x:-6.14,y:.42,length:1.52,flap:.50};
  function slope(scene,b){
    const near=b?1-smooth(4,7,b.distance):0;if(!near)return .30;
    scene.hull.updateWorldMatrix(true,false);
    // How high the hinge is, and how she trims, are read off the drawn hull.
    const e=scene.hull.matrixWorld.elements,L=GATE.length+GATE.flap,hinge=e[1]*GATE.x+e[5]*GATE.y+e[13],x=e[0]*GATE.x+e[4]*GATE.y+e[12],z=e[2]*GATE.x+e[6]*GATE.y+e[14],lies=Math.hypot(e[1],e[5]);let angle=.33;
    for(let i=0;i<3;i++){const out=L*Math.cos(angle);angle=Math.asin(clamp((ground(x-e[0]*out,z-e[2]*out)+.045-hinge)/L/lies,-.1,.75));}
    // Nor may she cut into the edge or the ramp on either side on the way there.
    const least=angle;for(const side of [-1.05,1.05])for(const l of [.8,1.15,1.5]){
      const out=l*Math.cos(least),px=x+side*e[8]-e[0]*out,pz=z+side*e[10]-e[2]*out;if((global.SailingWorld?.heightAt(px,-pz)||0)<.5)continue;
      angle=Math.max(angle,Math.asin(clamp((ground(px,pz)+.02-hinge-side*e[9])/l/lies,-.1,.75)));
    }
    return mix(.30,Math.atan2(e[1],e[5])+angle,near);
  }
  // A way is a row of points, on deck (in the axes of the hull) or ashore:
  // how far from the edge of the quay, and how far to starboard of her keel.
  const deck=(x,z,y=DECK)=>({hull:true,x,y,z});
  const ground=(x,z)=>global.TackFerryLanding?.height(x,-z)??Math.max(.98,(global.SailingWorld?.shownHeight(x,-z)||0)-.015);
  function ashore(b,back,off){
    const fx=Math.cos(b.heading),fy=Math.sin(b.heading),x=b.quayX-fx*back+fy*off,y=b.quayY-fy*back-fx*off;
    return {x,y:ground(x,-y),z:-y};
  }
  /* Every berth has its own ways, clear of houses, crane and shelter: where
     people queue, the way to town on foot and by car, and where the next car
     waits, its tail towards the gate. In metres from the berth: how far in on
     the quay, how far to starboard of her keel. */
  const QUAYS={
    'faaborg-havn':{queue:[1.9,-2.3],walk:[[3.2,.3],[4.9,2.8],[5.3,9],[4.9,20],[4.7,44],[8,46.6],[17.5,46.4]],road:[[3.6,.1],[6.1,3.6],[6.3,10],[5.4,30],[5.2,43],[8,46],[17.5,45.9],[31.8,46],[34.4,33]],wait:[[3.4,1.1],[3.5,6.5]]},
    'dyreborg-havn':{queue:[1.4,2.2],walk:[[3.2,-.3],[4.7,-3],[4.9,-15],[5.4,-29],[6.5,-34.6],[13,-36.6],[23,-34.6]],road:[[3.6,-.1],[5.4,-3.4],[5.6,-15],[5.0,-29]],wait:[[3.2,-1.0],[3.1,-7.6]]},
    'bjorno-havn':{queue:[3.0,2.1],walk:[[3.4,.5],[7,-.2],[11.6,-5.2],[17.0,-15.6],[19.5,-22.6],[34.4,-48.3],[48.1,-65.6]],road:[[3.4,.8],[5.2,.8],[7.6,-.1],[11.9,-4.9],[12.3,-7.2],[17.5,-15.6],[20.0,-22.7],[34.4,-48.5],[48.1,-66],[71.5,-89.4]],wait:[[3.5,1.2],[3.4,8.0]]}
  },quay=b=>QUAYS[b.id]||QUAYS['faaborg-havn'];
  /* The ways at the berths of the car ferry to Lyø and Avernakø, in map metres.
     `road` leads ashore from her ramp and the queue stands along it from `from`
     metres on; `out` is the way the cars she lands take, ending at the ramp;
     `folk` is where the first waits, and the step to the next. */
  const CAR_QUAYS={
    'faaborg-lyo':{road:[[108.8,-49],[111,-45],[113,-39],[113,-26],[112,-10],[112,0],[116,3],[121,2],[123,-4],[124,-20],[125,-32]],from:8,out:[[140,4],[136,-12],[132,-30],[120,-46],[109.6,-50]],folk:[106,-40,0,1.1]},
    'lyo-havn':{road:[[-1299.5,-1125],[-1298.4,-1129],[-1297.6,-1134],[-1301,-1143],[-1305,-1156],[-1308,-1170],[-1309,-1181],[-1308,-1194]],from:24,out:[[-1301,-1143],[-1297.6,-1134],[-1298.4,-1129],[-1299.5,-1125]],folk:[-1298.2,-1126.5,.25,-.95]},
    'avernako-havn':{road:[[171,-1461],[170.9,-1469.6],[172,-1474],[170.6,-1478],[172,-1482],[174,-1486],[177,-1491],[180,-1497],[190,-1511],[197,-1526]],from:33,out:[[177,-1491],[172,-1482],[172,-1474],[170.9,-1469.6],[171,-1461]],folk:[169.3,-1471.3,-.1,-1]}
  };
  const queuePlace=(b,i)=>{const [back,off]=quay(b).queue;return ashore(b,back+.85*(i%2)+.12*Math.sin(i*5.1),off+Math.sign(off)*(.68*(i>>1)+.10*Math.sin(i*2.3)));};
  // The upper side of the gate, from the hinge to the end of the flap.
  const gate=turn=>{const l=GATE.length+GATE.flap;return [deck(GATE.x+.12,0,GATE.y+.03),deck(GATE.x-Math.sin(turn)*l,0,GATE.y+.02+Math.cos(turn)*l)];};
  const rounded=(at,d,by)=>at(d-by).add(at(d+by)).multiplyScalar(.5);
  function follow(pts){return d=>{let i=0,rest=Math.max(0,d);for(;i<pts.length-2;i++){const l=pts[i].distanceTo(pts[i+1]);if(rest<=l)break;rest-=l;}return pts[i].clone().lerp(pts[i+1],Math.min(1,rest/(pts[i].distanceTo(pts[i+1])||1)));};}
  // No rounding past the ends of the way.
  const spare=(d,all,by)=>clamp(Math.min(d,all-d),0,by);
  const long=pts=>pts.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(pts[i]),0);

  class People{
    constructor(scene,material){
      Object.assign(this,crowd(scene,material));this.scene=scene;this.folk=[];this.time=null;this.aboard=-1;this.left=0;this.port=null;this.queue=0;
      const T=scene.T;this.matrix=new T.Matrix4();this.point=new T.Vector3();this.turn=new T.Quaternion();this.roll=new T.Quaternion();this.size=new T.Vector3();this.up=new T.Vector3(0,1,0);this.made=0;
    }
    // One person: the looks follow the number.
    person(state,more){const n=this.made++;return {n,state,size:.93+.13*((n*.618)%1),jacket:global.TackFerry.FIGURE.JACKETS[(n*5+2)%6],tone:.75+1.5*((n*.382)%1),phase:0,step:0,sit:0,d:0,u:0,yaw:null,...more};}
    world(p,out=this.point){out.set(p.x,p.y,p.z);return p.hull?out.applyMatrix4(this.scene.hull.matrixWorld):out;}
    // The way from the quay to a place on board, or back again.
    way(q,b,turn){
      const place=PLACES[q.slot],stop=place.seat?deck(place.x,place.side*1.02):deck(place.x,place.z),aisle=deck(place.x-(place.seat?.25:.7),place.seat?0:.1*place.side);
      if(place.seat&&aisle.x<GATE.x+.6)aisle.x=GATE.x+.6;
      const over=gate(turn);
      return q.state==='in'?[q.start,ashore(b,3,1.5*Math.sign(quay(b).queue[1])),ashore(b,1.7,.3*Math.sign(quay(b).queue[1])),over[1],over[0],aisle,stop]:[stop,aisle,over[0],over[1],ashore(b,1.7,-.2*Math.sign(quay(b).queue[1])),...quay(b).walk.map(([u,v])=>ashore(b,u+.3*(q.n%3-1),v))];
    }
    // Where on the way, and which way it leads. Corners are rounded.
    along(q,way){
      const pts=way.map(p=>this.world(p,new this.scene.T.Vector3())),at=follow(pts);q.length=long(pts);
      q.shore=0;for(let i=1;i<pts.length&&way[i-1].hull===way[i].hull;i++)q.shore+=pts[i].distanceTo(pts[i-1]);
      // The step between the quay and the end of the gate, and where the hinge is.
      const upTo=n=>{let l=0;for(let i=1;i<=n;i++)l+=pts[i].distanceTo(pts[i-1]);return l;};
      q.over=q.state==='out'?upTo(4):upTo(3);q.hinge=q.state==='out'?upTo(2):upTo(4);
      const a=at(q.d-.25),b=at(q.d+.25);q.at=rounded(at,q.d,spare(q.d,q.length,.25));
      // On the quay the feet follow the ground between the points of the way.
      const out=q.state==='out',last=pts[out?4:1];if(out?q.d>q.shore+pts[3].distanceTo(last):q.d<q.shore)q.at.y=ground(q.at.x,q.at.z);
      if(Math.hypot(b.x-a.x,b.z-a.z)>.05)q.to=Math.atan2(-(b.z-a.z),b.x-a.x);
    }
    reset(m){this.folk=[];for(let i=0;i<this.aboard;i++)this.folk.push(this.person('there',{slot:i,sit:PLACES[i].seat?1:0}));this.port=null;}
    count(s,m,b,near){
      const F=global.SailingFerry,aboard=clamp(m.passengers||0,0,20),step=aboard-this.aboard;
      if(this.fresh||Math.abs(step)>1){this.aboard=aboard;this.reset(m);}
      else if(step>0){
        // The one in front goes first.
        const first=this.folk.filter(q=>q.state==='wait').sort((p,q)=>p.i-q.i)[0],q=first||this.person('in',{});q.state='in';q.slot=this.aboard;q.d=0;q.start=first?queuePlace(b,first.i):ashore(b,3,1);
        if(!first)this.folk.push(q);this.aboard=aboard;this.queue=Math.max(0,this.queue-1);
      }else if(step<0){const q=this.folk.find(q=>(q.state==='there'||q.state==='in')&&q.slot===aboard);if(q){q.state='out';q.d=0;q.u=0;q.rise=q.sit;}this.aboard=aboard;}
      // Those who wait. Before she is alongside they are the ones for this trip.
      // She takes a car or passengers, not both.
      const next=!near?null:m.lastPort===b.id&&m.waiting?.[b.id]?m.waiting[b.id]:F.crowd(b.id,(m.trips||0)+(m.lastPort&&m.lastPort!==b.id?1:0)),waiting=!next||next.car?0:next.passengers;
      if((near?b.id:null)!==this.port||waiting!==this.queue){
        this.folk=this.folk.filter(q=>q.state!=='wait'&&(near||q.state!=='behind'));this.port=near?b.id:null;this.queue=waiting;
        for(let i=0;i<waiting;i++)this.folk.push(this.person('wait',{i}));
      }
    }
    update(s,m,b,near,turn){
      const {scene}=this,dt=this.time!=null&&s.time>this.time&&s.time-this.time<.5?s.time-this.time:0;this.fresh=this.time==null||(!dt&&s.time!==this.time);this.time=s.time;
      scene.hull.updateWorldMatrix(true,false);this.count(s,m,b,near);
      const T=scene.T,hullTurn=this.roll.setFromRotationMatrix(scene.hull.matrixWorld),open=m.ramp||0,shut=!m.moored||!m.rampOrder,home=PLACES,time=s.time||0;
      this.folk=this.folk.filter(q=>q.state!=='gone').slice(0,MOST);
      for(const [i,q] of this.folk.entries()){
        let stance=q.state==='there'?.35:1,pace=0,yaw;
        if(q.state==='in'||q.state==='out'){
          if(q.state==='out'&&q.u<1){q.u=Math.min(1,q.u+dt/.8);q.sit=q.rise*(1-smooth(0,1,q.u));}
          const goes=q.state==='in'||q.u>=1,berth=b||this.berth;this.along(q,this.way(q,berth,turn));
          // Nobody is left on the gate when it goes up, and nobody walks out
          // over the water after her. Who is still on the quay when she goes
          // stays behind; who has a foot on the gate is on board.
          // Nor while she lies off the berth, whatever her lines say.
          const away=!m.moored||open<.55||berth.distance>3;
          if(away&&q.state==='in'&&q.d<q.over){
            if(q.d<q.shore||(!m.moored&&q.d<(q.shore+q.over)/2)){q.state='behind';q.d=Math.min(q.d,q.shore);}
            else q.d=Math.max(q.d,open<.55?q.hinge:q.over);
          }else if(away&&q.state==='out'&&q.d<q.over)q.d=q.over;
          pace=q.state==='behind'?0:goes?PACE*(shut&&q.d<q.shore?2.2:1):0;q.d+=pace*dt;
          if(q.state!=='behind'&&q.d>=q.length){if(q.state==='out')q.state='gone';else{q.state='settle';q.u=0;}}
          yaw=q.to;if(q.state==='out'&&q.u<1)yaw=null;
          if(q.state==='out'&&q.d>q.shore||q.state==='in'&&q.d<q.shore)stance=0;
        }
        // Left on the quay: back to where they queued, and they wait there.
        if(q.state==='behind'){
          const at=follow(q.left||=this.way({...q,state:'in'},this.berth,turn).slice(0,3).map(p=>this.world(p,new T.Vector3())));
          const before=q.d;q.d=Math.max(0,q.d-PACE*dt);pace=before>q.d?PACE:0;q.at=at(q.d);q.at.y=ground(q.at.x,q.at.z);
          const a=at(q.d+.25),c=at(Math.max(0,q.d-.25));yaw=pace&&Math.hypot(c.x-a.x,c.z-a.z)>.05?Math.atan2(-(c.z-a.z),c.x-a.x):this.berth.heading+.7*Math.sin(q.n*2.4);stance=0;
        }
        if(q.state==='settle'){q.u=Math.min(1,q.u+dt/1.1);q.sit=home[q.slot].seat?smooth(.35,1,q.u):0;if(q.u===1)q.state='there';}
        if(q.state==='settle'||q.state==='there'||(q.state==='out'&&q.u<1)){
          const place=home[q.slot],z=place.seat?mix(place.side*1.02,place.z,q.sit):place.z;
          q.at=this.world(deck(place.x,z),new T.Vector3());yaw=s.theta+place.turn;if(q.state!=='settle')stance=mix(.2,.75,q.sit);
        }else if(q.state==='wait'){const p=queuePlace(b,q.i);q.at=new T.Vector3(p.x,p.y,p.z);yaw=b.heading+.7*Math.sin(q.i*2.4);stance=0;}
        q.yaw=yaw==null||q.yaw==null||!dt?yaw??q.yaw??0:q.yaw+wrap(yaw-q.yaw)*(1-Math.exp(-dt*6));
        q.step+=((pace>0?1:0)-q.step)*(1-Math.exp(-dt*7));q.phase=(q.phase+dt*TAU*Math.max(pace,q.step*.5)/STRIDE/q.size)%TAU;
        const look=(.42*Math.sin(time*.23+q.n*1.7)+.30*Math.sin(time*.47+q.n))*(1-.7*q.step);
        // Those who stand keep themselves upright; those who sit go with the ship.
        this.turn.setFromAxisAngle(this.up,s.theta).slerp(hullTurn,stance).multiply(TURN.setFromAxisAngle(this.up,q.yaw-s.theta));
        this.matrix.compose(q.at,this.turn,this.size.setScalar(q.size));this.mesh.setMatrixAt(i,this.matrix);
        this.gait.setXYZW(i,q.phase,q.step,q.sit,look);this.tone.setX(i,q.tone);this.mesh.setColorAt(i,this.tint(q.jacket));
      }
      this.berth=b||this.berth;this.mesh.count=this.folk.length;
      this.mesh.instanceMatrix.needsUpdate=this.gait.needsUpdate=this.tone.needsUpdate=this.mesh.instanceColor.needsUpdate=true;
    }
    tint(c){this.colours||={};return this.colours[c]||=new this.scene.T.Color(c).lerp(new this.scene.T.Color('#fff'),.12);}
    dispose(){const {mesh}=this;this.scene.scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh.customDepthMaterial.dispose();mesh.dispose();}
  }
  const TURN=new global.THREE.Quaternion();

  // ---- The car -------------------------------------------------------------
  // It backs on board, so that it can drive ashore. Its weight moves in the six
  // seconds simulation/ferry.js counts; the drawn car may take a little longer.
  const AXLE=1.08,PARKED=-4.0,HEAD=-1.5;
  // Two cars in a row are never the same colour.
  const kind=trip=>Math.floor(trip/3)%3;
  function car(scene,f,s,m,b,near,dt,turn){
    const F=global.SailingFerry,T=scene.T,trip=(m.trips||0)+(m.lastPort&&b&&m.lastPort!==b.id?1:0),paint=(car,k)=>{car.geometry=f.coats[k];},at=m.moored,open=m.ramp||0,down=at&&open>=.98,shut=!m.moored||!m.rampOrder;
    const queue=!near?null:m.lastPort===b.id&&m.waiting?.[b.id]?m.waiting[b.id]:F.crowd(b.id,trip);
    const unloading=!!(down&&m.car&&m.lastPort!==at),loading=!!(down&&!m.car&&m.lastPort===at&&queue?.car);
    if(!near)f.out=f.in=null;
    f.car.visible=!!m.car;f.shoreCar.visible=f.leftCar.visible=false;
    if(!near){f.unloads=false;f.had=!!m.car;return;}
    const [hinge,end]=gate(turn),world=row=>row.map(p=>f.people.world(p,new T.Vector3())),board=[deck(HEAD,0),hinge,end,ashore(b,1.7,0)],parked=HEAD-PARKED,over=long(world(board.slice(0,3)))+AXLE+.6;
    const sill=long(world(board)),axle=(on,d)=>{const p=rounded(on,d,.3);if(d>sill)p.y=ground(p.x,p.z);return p;};
    const put=(car,on,d)=>{const front=axle(on,d+AXLE),back=axle(on,d-AXLE);car.position.copy(front).add(back).multiplyScalar(.5);front.sub(back).normalize();car.rotation.set(0,Math.atan2(-front.z,front.x),Math.asin(clamp(front.y,-1,1)),'YXZ');car.visible=true;};
    // One goes ashore and up the road.
    if(unloading&&!f.unloads){f.out={d:parked,v:0,left:false};paint(f.leftCar,f.coat||0);}f.unloads=unloading;
    if(f.out&&!m.car)f.out.left=true;if(f.out&&!f.out.left&&!unloading)f.out=null;
    if(f.out){
      const o=f.out,pts=world([...board,...quay(b).road.map(([u,v])=>ashore(b,u,v))]),stop=long(pts)-AXLE-.3;
      o.v=Math.max(0,Math.min(o.v+1.1*dt,(o.d<over+1?1.7:5.5)*(shut&&o.d<over?2.2:1),Math.sqrt(2.4*Math.max(0,stop-o.d))));o.d=Math.min(stop,o.d+o.v*dt);if(open<.55)o.d=Math.max(o.d,over);
      if(!o.left)f.car.visible=false;
      if(o.d<stop-.05||b.id==='dyreborg-havn')put(f.leftCar,follow(pts),o.d);
    }
    // The next one waits until the gate is clear, and backs on board.
    const pts=world([...board,...quay(b).wait.map(([u,v])=>ashore(b,u,v))]),waits=long(pts)-AXLE-.3,busy=f.out&&f.out.d<over+5||f.people.folk.some(q=>q.state==='out'&&q.d<q.shore+3);
    if(!f.in&&(loading&&!busy||m.car&&!f.had&&dt&&!unloading&&at)){f.in={d:waits,v:0};paint(f.shoreCar,kind(trip));f.coat=kind(trip);paint(f.car,f.coat);}f.had=!!m.car;
    if(f.in&&!loading&&!m.car)f.in=null;
    if(f.in){
      const i=f.in;i.v=Math.max(.08,Math.min(i.v+.9*dt,shut?3.4:1.6,Math.sqrt(1.2*Math.max(0,i.d-parked))));i.d-=i.v*dt;
      if(i.d<=parked+.02||open<.55&&m.car)f.in=null;else{f.car.visible=false;put(f.shoreCar,follow(pts),i.d);}
    }else if(queue?.car){paint(f.shoreCar,kind(trip));put(f.shoreCar,follow(pts),waits);}
  }
  global.TackFerryPeople={skipper,pose,People,PLACES,FLOOR,WHEEL,LEVER,GATE,QUAYS,CAR_QUAYS,slope,ground,ashore,queuePlace,car};
})(globalThis);
