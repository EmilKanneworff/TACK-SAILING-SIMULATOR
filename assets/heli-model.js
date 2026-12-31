/* "Libel", the two-seat helicopter, drawn after the Robinson R22's shape and
 * size without its name or marks. A glass bubble of a cabin, the mast and the
 * engine behind the seats, a thin tail boom with the tail rotor on its left,
 * two skids. The rotor turns at the simulation's speed, tilts with the cyclic
 * and blurs into a disc when it runs fast.
 *
 * Built in the craft's own frame (x forward, y left, z up, from the centre of
 * gravity) and set into three.js as x, z, -y, the way air-mode.js places her.
 */
(function(global){
'use strict';
const H=global.TackHelicopter;
const WHITE='#eef0ec',BLUE='#1f3f6e',STRIPE='#e2a72a',GLASS='#203a4a',METAL='#9aa3a6',DARK='#26292b',BLADE='#2b2f33';

function build(scene){
 const T=scene.T,c=H.CARD,root=new T.Group();root.name='libel';
 const body=new T.Group();root.add(body);
 const mat=(color,o={})=>new T.MeshStandardMaterial({color,roughness:.45,metalness:.1,...o});
 const white=mat(WHITE),blue=mat(BLUE),stripe=mat(STRIPE),metal=mat(METAL,{metalness:.6,roughness:.35}),dark=mat(DARK),blade=mat(BLADE,{roughness:.6});
 const glass=mat(GLASS,{transparent:true,opacity:.58,roughness:.04,metalness:.55,depthWrite:false,envMapIntensity:1.4});
 // Craft frame to the group's frame.
 const at=(m,x,y,z)=>{m.position.set(x,z,-y);return m;};
 const add=(parent,geo,material,x,y,z)=>{const m=new T.Mesh(geo,material);at(m,x,y,z);m.castShadow=true;parent.add(m);return m;};

 // The cabin: a teardrop turned about the craft's length, tinted glass above
 // and a painted tub below. The lathe's length becomes the craft's x.
 const profile=[[0,-.42],[.46,-.4],[.6,-.15],[.67,.2],[.68,.5],[.63,.85],[.5,1.15],[.3,1.4],[.12,1.52],[0,1.56]].map(([r,y])=>new T.Vector2(r,y));
 const lathe=(material,from,span,grow=1)=>{const m=new T.Mesh(new T.LatheGeometry(profile,28,from,span),material);m.rotation.z=-Math.PI/2;m.scale.set(grow,1.02*grow,.86*grow);at(m,0,0,-.14);m.castShadow=true;body.add(m);return m;};
 lathe(blue,0,Math.PI*1.08,1.006);
 const bubble=lathe(glass,0,Math.PI*2);bubble.renderOrder=2;
 const band=lathe(stripe,Math.PI*1.04,Math.PI*.06,1.012);band.renderOrder=3;
 const band2=lathe(stripe,-Math.PI*.1,Math.PI*.06,1.012);band2.renderOrder=3;
 // Door posts: the frame that holds the glass.
 const rings=[];for(const [x,r] of [[.42,.67],[-.2,.6]]){const ring=new T.Mesh(new T.TorusGeometry(r,.022,5,30,Math.PI*1.04),white);ring.rotation.set(0,Math.PI/2,Math.PI*.48);ring.scale.set(1,1.02,.86);at(ring,x,0,-.14);body.add(ring);rings.push(ring);}
 // Two seats, a centre post, the stick and a small panel seen through the glass.
 for(const y of [.27,-.27]){add(body,new T.BoxGeometry(.12,.42,.46),dark,-.28,y,-.1);add(body,new T.BoxGeometry(.5,.1,.44),dark,-.05,y,-.36);}
 add(body,new T.BoxGeometry(.25,.22,.7),dark,1.0,0,-.38).rotation.z=-.5;
 add(body,new T.CylinderGeometry(.015,.015,.5,5),metal,.45,0,-.3).rotation.z=.25;
 // The pilot in the right seat, as in a two-seater flown from the right: torso,
 // head with a helmet and headset, arms forward to the stick and the lever.
 const suit=mat('#3d4a3f'),skin=mat('#d9a68a'),helmet=mat('#e8e6df',{roughness:.3});
 const py=-.22,torso=add(body,new T.CapsuleGeometry(.17,.36,4,8),suit,-.12,py,-.03);torso.rotation.z=.18;
 const head=new T.Group();body.add(head);const addH=(g,m,x,y,z)=>add(head,g,m,x,y,z);
 addH(new T.SphereGeometry(.12,12,10),skin,-.08,py,.27);
 const hat=addH(new T.SphereGeometry(.135,12,8,0,Math.PI*2,0,Math.PI*.6),helmet,-.09,py,.30);
 for(const y of [py+.13,py-.13])addH(new T.SphereGeometry(.05,8,6),mat(DARK),-.08,y,.27);
 for(const y of [py+.17,py-.17]){const arm=add(body,new T.CapsuleGeometry(.05,.34,3,6),suit,.12,y,0);arm.rotation.z=1.15;}
 const thigh=add(body,new T.CapsuleGeometry(.075,.34,3,6),suit,.2,py,-.28);thigh.rotation.z=Math.PI/2-.12;
 const thigh2=add(body,new T.CapsuleGeometry(.075,.34,3,6),suit,.2,py-.12,-.28);thigh2.rotation.z=Math.PI/2-.12;
 // Behind the seats: the white cowl over the gearbox, the mast, and the engine below it in the open frame.
 const cowl=add(body,new T.SphereGeometry(1,18,10),white,-.75,0,.45);cowl.scale.set(.78,.34,.3);
 add(body,new T.CylinderGeometry(.06,.1,.9,10),white,-.38,0,1.05);
 add(body,new T.CylinderGeometry(.045,.045,.3,8),metal,-.32,0,1.45);
 add(body,new T.BoxGeometry(.5,.36,.4),dark,-.8,0,-.2);
 add(body,new T.CylinderGeometry(.22,.22,.18,14),metal,-.55,0,-.18).rotation.x=Math.PI/2;
 for(const y of [.28,-.28])add(body,new T.CylinderGeometry(.025,.025,.95,5),metal,-.75,y,.12).rotation.z=.9;
 add(body,new T.CylinderGeometry(.05,.05,.45,8),dark,-1.05,-.24,-.32).rotation.z=Math.PI/2;
 // The tail boom, thinner towards the tail.
 const boomLen=c.tail.arm*-1-1.1,boom=add(body,new T.CylinderGeometry(.06,.11,boomLen,10),white,-1.1-boomLen/2,0,.42);boom.rotation.z=Math.PI/2+.035;
 add(body,new T.CylinderGeometry(.02,.02,boomLen*.85,5),metal,-1.25-boomLen*.42,-.1,.3).rotation.z=Math.PI/2+.05;
 // Fin, small stabiliser below and the tail guard.
 const fin=add(body,new T.BoxGeometry(.55,.9,.03),blue,c.tail.arm+.05,0,.62);fin.rotation.z=-.35;
 add(body,new T.BoxGeometry(.5,.03,.75),blue,c.tail.arm+.1,0,.25);
 add(body,new T.CylinderGeometry(.02,.02,.7,6),metal,c.tail.arm-.05,0,-.05).rotation.z=.5;
 // Skids and their cross tubes.
 const sk=c.skids;
 for(const y of [sk[0][1],-sk[0][1]]){
  const z=sk[0][2];
  add(body,new T.CylinderGeometry(.035,.035,2.6,8),metal,.1,y,z).rotation.z=Math.PI/2;
  const tip=add(body,new T.CylinderGeometry(.035,.035,.38,8),metal,1.5,y,z+.12);tip.rotation.z=-(Math.PI/2-.75);
  for(const x of [.75,-.55]){const leg=add(body,new T.CylinderGeometry(.03,.03,Math.hypot(.62,.52),6),metal,x,y*.72,z+.3);leg.rotation.x=(y>0?1:-1)*.88;}
 }
 for(const x of [.75,-.55])add(body,new T.CylinderGeometry(.03,.03,1.5,6),metal,x,0,-.5).rotation.x=Math.PI/2;

 // The main rotor: a hub that tilts with the cyclic, blades that turn and a
 // faint disc that takes over from the blades as they blur.
 const r=c.rotor,tilt=new T.Group(),spin=new T.Group();at(tilt,r.hub[0],r.hub[1],r.hub[2]);body.add(tilt);tilt.add(spin);
 add(spin,new T.CylinderGeometry(.1,.12,.16,10),metal,0,0,0);
 const blades=[];
 for(const side of [1,-1]){const b=new T.Mesh(new T.BoxGeometry(r.radius-.15,.035,r.chord),blade);b.position.set(side*(r.radius/2+.07),0,0);b.castShadow=true;
  const hinge=new T.Group();hinge.add(b);hinge.userData.side=side;spin.add(hinge);blades.push(hinge);}
 const disc=new T.Mesh(new T.RingGeometry(.25,r.radius,48,1),new T.MeshBasicMaterial({color:'#5a6266',transparent:true,opacity:0,side:T.DoubleSide,depthWrite:false}));
 disc.rotation.x=-Math.PI/2;tilt.add(disc);
 // The tail rotor on the left of the fin.
 const tr=c.tail,tailHub=new T.Group();at(tailHub,tr.arm,.16,tr.height);body.add(tailHub);
 const tailSpin=new T.Group();tailHub.add(tailSpin);
 for(const side of [1,-1]){const b=new T.Mesh(new T.BoxGeometry(.06,tr.radius*1.9/2,.015),blade);b.position.set(0,side*tr.radius*.47,0);tailSpin.add(b);}
 const tailDisc=new T.Mesh(new T.CircleGeometry(tr.radius,24),disc.material.clone());tailHub.add(tailDisc);
 // Navigation light and the red beacon on top.
 const beacon=add(body,new T.SphereGeometry(.05,8,6),new T.MeshBasicMaterial({color:'#ff2a1a'}),-.35,0,.82);
 return {group:root,body,head,rings,bands:[band,band2],tilt,spin,blades,disc,tailSpin,tailDisc,beacon};
}

function update(m,s,dt,mode){
 m.head.visible=!mode?.cockpit;
 const c=H.CARD,omega0=c.rotor.rpm*2*Math.PI/60,run=Math.min(1.2,s.rotorSpeed/omega0);
 // The disc leans with the cyclic. Craft pitch about y is the group's -z, roll about x is the group's x.
 m.tilt.rotation.set(-(s.tilt?.[1]||0),0,-(s.tilt?.[0]||0),'XZY');
 m.spin.rotation.y=s.rotorAngle;
 // Blades cone up with thrust and droop when they stop.
 const weight=c.mass*9.81,cone=Math.max(-.05,Math.min(.09,(s.thrust||0)/weight*.05))-(run<.3?.05*(1-run/.3):0);
 for(const b of m.blades)b.rotation.z=b.userData.side*cone;
 const blur=Math.max(0,Math.min(1,(run-.25)/.45));
 m.disc.material.opacity=.13*blur;for(const b of m.blades)b.children[0].material.opacity=1;
 m.tailSpin.rotation.z=s.tailAngle;m.tailDisc.material.opacity=.16*blur;
 m.beacon.visible=s.engineOn&&Math.sin((s.time||0)*6)>.2;
}

// Instruments beyond speed, height and climb.
// On Hard the lever stays where it is put, so its place is shown.
function readings(h,how){
 const pct=v=>Math.round(v*100)+' %';
 return [...(how?.hard?[['Kollektiv',pct(h.collective),'']]:[]),['Rotor',pct(h.rotor),h.rotor<.9||h.rotor>1.08?'warn':''],['Last',pct(h.load),h.load>1?'bad':h.load>.9?'warn':''],['Motor',h.engine?'kører':'stop',h.engine?'':'warn'],
  ...(h.vrs>.15?[['Vortex ring','pas på','bad']]:h.overWater&&h.height<8&&!h.crashed?[['Under dig','vand','warn']]:h.groundEffect>1.03?[['Jordeffekt','ja','']]:[])];
}

global.TackAirCraft=global.TackAirCraft||{};
// Rotor wash on the water: below about two rotor widths the downwash fans out
// along the surface and tears spray off it in a ring, thrown outwards. Uses
// the scene's own spray, the same drops as the boats'.
function spray(scene,s,world,env,dt,boat){
 const c=H.CARD,R=c.rotor.radius,hub=s.z+c.rotor.hub[2],x=s.x,y=s.y,t=s.time;
 if(world.ground?.(x,y)!=null)return;
 // Down in the water: one big splash from the shared spray, for half a second.
 if(s.crashed){
  if(!s.splash)s.splash={left:.5,at:[x,y],way:[s.vx,s.vy]};
  const sp=s.splash;if(sp.left<=0||!scene.shedDrops||!boat)return;sp.left-=dt;
  const base=world.water(sp.at[0],sp.at[1],t),by={...boat,theta:Math.atan2(sp.way[1],sp.way[0]),vx:sp.way[0]*.3,vy:sp.way[1]*.3};
  for(let i=0;i<10;i++){const a=Math.random()*Math.PI*2,r=Math.random()*R*.8,out=2+Math.random()*5;
   scene.shedDrops(by,{x:sp.at[0]+Math.cos(a)*r,y:sp.at[1]+Math.sin(a)*r,h:base+.1,vx:Math.cos(a)*out+sp.way[0]*.25,vy:Math.sin(a)*out+sp.way[1]*.25,vh:3+Math.random()*6,ax:0,ay:0,strength:1,heft:1.25,life:2.2},4,1,.03);}
  return;}
 const sea=world.water(x,y,t),h=hub-sea,reach=3.2*R;if(h>reach||!(s.thrust>0))return;
 const area=Math.PI*R*R,vi=Math.sqrt(s.thrust/(2*1.225*area)),near=1-h/reach,strength=Math.min(1,near**1.5*vi/7);
 if(strength<.04)return;
 const n=420*strength*dt;let count=Math.floor(n);if(Math.random()<n-count)count++;
 for(let i=0;i<count;i++){const a=Math.random()*Math.PI*2,r=R*(.7+.7*Math.random()),px=x+Math.cos(a)*r,py=y+Math.sin(a)*r,out=vi*(.6+.8*Math.random())*(.5+near);
  scene.shedDrops(boat,{x:px,y:py,h:world.water(px,py,t)+.03,vx:Math.cos(a)*out+s.vx*.3,vy:Math.sin(a)*out+s.vy*.3,vh:.6+1.4*Math.random()*near,ax:0,ay:0,strength,heft:.9,drops:Math.random()<.5,life:1.2},1,.2,dt);}
}
// The sound: the shared rotor voice, from her own numbers. Inside the bubble
// the engine behind the seats is nearer than the blades.
function sound(voice,s,scene,mode){
 if(!voice){const audio=global.SAILING_GAME?.audio;if(!audio?.ctx||!global.TackRotorVoice)return null;
  const c=H.CARD;voice=global.TackRotorVoice.create(audio,{blades:c.rotor.blades,rpm:c.rotor.rpm,tailBlades:2,tailRpm:c.tail.rpm,engineRpm:c.engine.rpm||2652,cylinders:c.engine.cylinders||4});}
 voice?.update(s,mode?.cockpit?1.6:1);return voice;
}
// The panel: the gauges of a small two-seat trainer, with her own limits as the
// coloured arcs (see docs/LUFT.md), and the lamps that warn.
const panel={gauges:[
 {kind:'dualTach',max:120,arcs:[[60,70,'yellow'],[97,104,'green'],[104,110,'yellow']],title:'Motor og rotor, procent'},
 {kind:'asi',max:120,step:20,arcs:[[0,102,'green']],red:102,title:'Fart gennem luften, knob'},
 {kind:'attitude',title:'Kunstig horisont'},
 {kind:'altimeter',title:'Højde, fod'},
 {kind:'vsi',max:2,title:'Stig og synk, 100 fod i minuttet'},
 {kind:'heading',title:'Kurs'},
 {kind:'manifold',min:10,max:30,arcs:[[15,23.5,'green'],[23.5,25.4,'yellow']],red:25.4,title:'Manifold-tryk, tommer kviksølv'}],
 lights:[
  {label:'LOW RPM',tone:'red',title:'Rotoren drejer for langsomt',when:h=>h.rotor<.97&&h.collective>.05&&!h.crashed},
  {label:'CLUTCH',title:'Koblingen strammer remmene',when:h=>h.clutch},
  {label:'STARTER',title:'Starteren kører',when:h=>h.starting},
  {label:'ALT',title:'Generatoren lader ikke',when:h=>!h.engine||h.engineRpm<.5},
  {label:'GOV',tone:'green',title:'Regulatoren holder omdrejningerne',when:h=>h.engine&&h.engineRpm>.8}],
 covers:['Rotor','Last']};
global.TackAirCraft.libel={physics:H,build,update,readings,sound,spray,panel,eye:[.02,-.22,.29],look:1.8,
 about:'Tosædet helikopter',
 help:'I starter motoren, W stiger, S synker, pilene flytter den og A/D drejer halen.',
 keys:'I motor · W/S op og ned · pile fly · A/D drej'};
})(globalThis);
