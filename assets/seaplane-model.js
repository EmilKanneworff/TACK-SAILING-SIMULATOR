/* The seaplane "Terne" as drawn in the game, and what she shows and says: a
 * high-wing two-seater on two floats, after photographs of small trainers on
 * floats (no maker's name or marks). Everything that does not move is merged
 * into a few meshes (paint, metal, glass); the propeller, flaps, ailerons,
 * elevator, rudder and water rudders are their own and follow the physics.
 * Spray and a wake from the floats are drawn here too.
 *
 * Model space: x forward, y up, z to the right (body y is -z), centre of mass at 0. */
(function(global){
'use strict';
const D=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
const WHITE='#eeebe2',RED='#9e2a2b',DARK='#2a3034',ALU='#b9c0c3',ALU_DARK='#8f989c',BLACK='#15191b',SEAT='#3b3f42',SKIN='#d9a98a',JACKET='#36506a';

// A body lofted through stations along x: each a rounded section with half
// width a, half height b, centre height c and squareness p.
function lofted(T,stations,{sides=20,caps=true}={}){
 const pos=[],index=[],row=sides+1;
 for(const s of stations)for(let j=0;j<=sides;j++){
  const t=j/sides*Math.PI*2,ct=Math.cos(t),st=Math.sin(t),k=2/(s.p||2.4);
  const y=Math.sign(st)*Math.abs(st)**k*s.b,z=Math.sign(ct)*Math.abs(ct)**k*s.a;
  // A V below the chine for the floats: the bottom comes to a keel.
  pos.push(s.x,s.c+(st<0&&s.vee?Math.max(y,-s.b+Math.abs(z)/s.a*s.vee*s.b):y),z);
 }
 for(let i=0;i<stations.length-1;i++)for(let j=0;j<sides;j++){const a=i*row+j,b=a+row;index.push(a,b,a+1,a+1,b,b+1);}
 if(caps)for(const [i,flip] of [[0,true],[stations.length-1,false]]){const c=pos.length/3,s=stations[i];pos.push(s.x,s.c,0);
  for(let j=0;j<sides;j++){const a=i*row+j;flip?index.push(c,a+1,a):index.push(c,a,a+1);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;
}
// A float hull from stations {x, a (half beam), kz (keel), top (deck)}: keel,
// chine and side and deck corner each side, the chine twice so it stays hard.
const DEADRISE=Math.tan(18*Math.PI/180);
function chineOf(s){return Math.min(s.top-.06,s.kz+s.a*DEADRISE);}
function floatLoft(T,stations){
 const pos=[],index=[],ring=[];
 const sec=s=>{const ch=chineOf(s);return [[0,s.kz],[s.a,ch],[s.a,ch],[s.a*.98,s.top-.05],[s.a*.84,s.top-.004],[0,s.top+.02],[-s.a*.84,s.top-.004],[-s.a*.98,s.top-.05],[-s.a,ch],[-s.a,ch]];};
 const m=sec(stations[0]).length;
 for(const s of stations)for(const [z,y] of sec(s))pos.push(s.x,y,z);
 for(let i=0;i<stations.length-1;i++)for(let j=0;j<m;j++){const a=i*m+j,b=i*m+(j+1)%m,c=a+m,d=b+m;index.push(a,c,b,b,c,d);}
 for(const [i,flip] of [[0,false],[stations.length-1,true]]){const s=stations[i],c=pos.length/3;pos.push(s.x,(s.kz+s.top)/2,0);
  for(let j=0;j<m;j++){const a=i*m+j,b=i*m+(j+1)%m;flip?index.push(c,b,a):index.push(c,a,b);}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();return g;
}
// A wing or tail panel: an airfoil of chord c (leading edge at x0) swept along
// z from z0 to z1, thickness t of the chord, at height y; rounded ends.
function panel(T,{x0,c,z0,z1,y=0,t=.12,n=10,vertical=false,taper=1,sweep=0}){
 const pos=[],index=[],ring=n*2;
 const section=(z,k,back=0)=>{const cc=c*k,lead=x0-back,out=[];for(let i=0;i<n;i++){const u=i/(n-1),x=lead-u*cc,h=t*cc*(.5*Math.sqrt(u)*(1-u)*2.4+.004);out.push([x,y+h,z]);}
  for(let i=n-1;i>=0;i--){const u=i/(n-1),x=lead-u*cc,h=t*cc*(.5*Math.sqrt(u)*(1-u)*1.1+.004);out.push([x,y-h,z]);}return out;};
 const rows=[section(z0,1),section(z1,taper,sweep)];
 for(const r of rows)for(const p of r)pos.push(...(vertical?[p[0],p[2],-(p[1]-y)+0]:p));
 for(let j=0;j<ring;j++){const a=j,b=(j+1)%ring;index.push(a,ring+a,b,b,ring+a,ring+b);}
 for(const base of [0,ring])for(let j=1;j<ring-1;j++)base?index.push(base,base+j,base+j+1):index.push(base,base+j+1,base+j);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(index);g.computeVertexNormals();
 if(vertical)g.translate(0,y,0);
 return g;
}

function build(scene){
 const T=scene.T,Kit=global.SailingBoatDetails.Kit,P=global.TackSeaplane,c=P.CARD,f=c.floats;
 const group=new T.Group();group.name='seaplane';
 const paint=new Kit(T),metal=new Kit(T),glass=new Kit(T),shell=new Kit(T),inside=new Kit(T);
 // Fuselage: cowling, cabin, the long tapering tail cone. (Body z is model y.)
 const fus=[
  {x:2.12,a:.30,b:.30,c:.36,p:2.2},{x:2.0,a:.40,b:.40,c:.38,p:2.4},{x:1.55,a:.44,b:.44,c:.38,p:2.8},{x:1.2,a:.44,b:.53,c:.43,p:3.2},
  {x:.8,a:.46,b:.80,c:.56,p:3.6},{x:-.6,a:.45,b:.78,c:.58,p:3.6},{x:-1.4,a:.38,b:.58,c:.62,p:3.2},{x:-2.6,a:.26,b:.38,c:.62,p:2.8},
  {x:-3.8,a:.14,b:.24,c:.60,p:2.4},{x:-4.55,a:.06,b:.12,c:.62,p:2.2}];
 // The nose to the firewall is always drawn; the cabin and tail cone are a
 // shell hidden from the cockpit camera, which sits inside them.
 paint.add(lofted(T,fus.slice(0,4),{sides:22}),WHITE);shell.add(lofted(T,fus.slice(3),{sides:22}),WHITE);
 // A red cheat line along the side and a red cowling ring.
 for(const side of [1,-1]){const st=fus.slice(2);for(let i=0;i<st.length-1;i++){const a=st[i],b=st[i+1];
  (a.x>1.2?paint:shell).quad([a.x,a.c-.05,side*(a.a+.004)],[b.x,b.c-.05,side*(b.a+.004)],[b.x,b.c+.04,side*(b.a+.004)],[a.x,a.c+.04,side*(a.a+.004)],RED);}}
 paint.add(lofted(T,[{x:2.13,a:.31,b:.31,c:.36,p:2.2},{x:1.96,a:.415,b:.415,c:.38,p:2.4}],{sides:22,caps:false}),RED);
 // Spinner and the cowling's cheeks.
 paint.place(new T.ConeGeometry(.17,.34,16),DARK,2.32,.36,0,0,0,-Math.PI/2);
 for(const side of [1,-1])metal.place(new T.CylinderGeometry(.035,.035,.32,8),ALU_DARK,1.75,.02,side*.28,0,0,Math.PI/2-.2);
 // Windows: windshield, door and rear side windows, skylight; the frame shows through.
 for(const side of [1,-1]){
  glass.quad([1.12,.9,side*.452],[.28,.96,side*.462],[.28,1.28,side*.455],[1.0,1.22,side*.448],'#9fb6c0');
  glass.quad([.22,.96,side*.462],[-.62,.94,side*.455],[-.62,1.24,side*.452],[.22,1.28,side*.455],'#9fb6c0');
 }
 glass.quad([1.48,.8,-.36],[1.48,.8,.36],[1.12,1.26,.40],[1.12,1.26,-.40],'#9fb6c0');
 // Seats and the pilot seen through the glass.
 paint.box(.35,.42,0,.4,.12,.46,SEAT);paint.box(.12,.72,0,.1,.55,.46,SEAT);
 shell.box(.42,.82,0,.28,.42,.34,JACKET);shell.ball(.44,1.15,0,.11,.13,.11,SKIN,10);shell.ball(.42,1.21,0,.12,.07,.12,DARK,10);
 // The cockpit as the pilot sees it: panel and glare shield, the dials, the
 // door sills and the window frames, the cabin sides below the glass.
 // A small panel low ahead, as in a light high-wing two-seater: five dials, a compass on top.
 inside.box(1.16,.74,0,.06,.18,.62,DARK);inside.box(1.12,.845,0,.12,.025,.64,'#1d2326');
 for(let i=0;i<5;i++){const z=-.2+i*.1,y=.75+(i%2)*.01;inside.place(new T.CylinderGeometry(.032,.032,.01,14),'#0c0f10',1.128,y,z,0,0,Math.PI/2);inside.place(new T.TorusGeometry(.033,.004,5,14),'#c9ced0',1.126,y,z,0,Math.PI/2,0);
  inside.box(1.122,y+.012,z,.004,.024,.003,'#f2f2ee');}
 inside.place(new T.SphereGeometry(.03,10,8),'#22282a',1.1,.88,0);
 for(const side of [1,-1]){
  inside.quad([1.2,.3,side*.44],[-.62,.3,side*.44],[-.62,.94,side*.45],[1.12,.9,side*.445],SEAT);
  inside.rod([1.12,.9,side*.445],[1.0,1.24,side*.44],.018,WHITE,6);inside.rod([.25,.95,side*.455],[.25,1.28,side*.45],.022,WHITE,6);
  inside.rod([1.0,1.24,side*.44],[-.62,1.25,side*.44],.02,WHITE,6);inside.rod([1.12,.92,side*.445],[-.62,.95,side*.455],.02,WHITE,6);
 }
 inside.quad([1.0,1.26,-.42],[-.62,1.27,-.42],[-.62,1.27,.42],[1.0,1.26,.42],'#d9dcd8');
 // Wing: two halves, the flap and aileron cut-outs drawn as their own meshes.
 const wy=c.wing.height,chord=1.55,le=.82,flapC=.32,span=c.span/2;
 for(const side of [1,-1]){
  paint.add(panel(T,{x0:le,c:chord-flapC,z0:side*.42,z1:side*span,y:wy,t:.15}),WHITE);
  paint.place(new T.SphereGeometry(1,10,6),WHITE,le-(chord-flapC)/2,wy,side*span,0,0,0,(chord-flapC)/2,.07,.08);
  // Red wing tips.
  paint.add(panel(T,{x0:le+.002,c:chord-flapC+.004,z0:side*(span-.45),z1:side*(span+.005),y:wy,t:.152}),RED);
 }
 paint.add(panel(T,{x0:le,c:chord,z0:-.42,z1:.42,y:wy,t:.14}),WHITE);
 // Struts: a V from the lower fuselage to the wing each side, with jury struts.
 for(const side of [1,-1]){
  metal.rod([.25,-.15,side*.42],[.55,wy-.04,side*3.05],.035,ALU,8);metal.rod([.05,-.15,side*.42],[-.3,wy-.04,side*3.05],.035,ALU,8);
  metal.rod([.42,.6,side*1.85],[.42,wy-.05,side*1.85],.015,ALU,6);
 }
 // Tail: tailplane and fin (their movable parts are separate).
 const tl=c.tail,fn=c.fin;
 // Swept leading edge, straight trailing edge, so the elevator hinges flush along the whole span.
 for(const side of [1,-1])paint.add(panel(T,{x0:-3.85,c:.62,z0:side*.08,z1:side*1.5,y:tl.at[2]+.02,t:.09,taper:.8,sweep:.124}),WHITE);
 // The fin's leading edge sweeps back; its hinge line stays straight for the rudder.
 paint.add(panel(T,{x0:-3.55,c:1.0,z0:.55,z1:1.75,y:0,t:.09,vertical:true,taper:.5,sweep:.5}),WHITE);
 paint.add(panel(T,{x0:-3.88,c:.68,z0:1.42,z1:1.76,y:0,t:.092,vertical:true,taper:.73,sweep:.18}),RED);
 for(const side of [1,-1])metal.rod([-4.0,.5,side*.12],[-4.2,.6,side*1.0],.012,ALU,5);
 // Floats: a real float's section at every station: a V bottom to hard
 // chines, near upright sides, a low crowned deck. The keel is the physics'
 // own (P.keel) except at the bow, where the drawn keel sweeps up to the deck.
 for(const side of [1,-1]){
  const st=[],n=26,stern=f.bow-f.length;
  for(let i=0;i<=n;i++){const x=f.bow-i/n*f.length,k=P.keel(c,x);
   const top=f.top+.05*smooth(f.bow-1.2,f.bow,x)-.16*smooth(stern+.6,stern,x);
   const up=Math.pow(smooth(f.bow-1.5,f.bow,x),1.5),kz=mix(k.z,top-.07,up);
   const a=Math.max(.03,k.w/2*(1-.75*Math.pow(smooth(f.bow-.7,f.bow,x),2))*(1-.5*smooth(stern+.5,stern,x)));
   st.push({x,a,kz,top});}
  const g=floatLoft(T,st);g.translate(0,0,side*f.y);paint.add(g,ALU);
  // A dark rubbing strip along both chines, deck hatches, a bow bumper, the cleat and the eye.
  for(const edge of [1,-1])for(let i=0;i<n;i++){const a=st[i],b=st[i+1],ca=chineOf(a),cb=chineOf(b),z0=side*f.y+edge*(a.a+.004),z1=side*f.y+edge*(b.a+.004);
   paint.quad(edge>0?[a.x,ca+.01,z0]:[b.x,cb+.01,z1],edge>0?[b.x,cb+.01,z1]:[a.x,ca+.01,z0],edge>0?[b.x,cb+.06,z1]:[a.x,ca+.06,z0],edge>0?[a.x,ca+.06,z0]:[b.x,cb+.06,z1],DARK);}
  for(const hx of [1.6,.7,-.4,-1.5])metal.place(new T.CylinderGeometry(.07,.07,.02,14),ALU_DARK,hx,f.top+.025,side*f.y);
  paint.ball(f.bow-.02,f.top+.015,side*f.y,.05,.045,.05,DARK,8);
  metal.place(new T.TorusGeometry(.04,.012,5,10),ALU_DARK,f.bow-.2,f.top+.06,side*f.y,0,Math.PI/2,0);
  metal.box(-.2,f.top+.035,side*f.y,.16,.03,.05,ALU_DARK);
 }
 // Float struts (N-struts) and the two spreader bars between the floats.
 for(const side of [1,-1]){
  metal.rod([1.25,f.top,side*f.y],[1.1,-.22,side*.36],.032,ALU,8);metal.rod([-.55,f.top,side*f.y],[-.4,-.22,side*.36],.032,ALU,8);
  metal.rod([1.25,f.top,side*f.y],[-.4,-.22,side*.36],.02,ALU_DARK,6);
 }
 metal.rod([1.25,f.top+.04,-f.y],[1.25,f.top+.04,f.y],.03,ALU,8);metal.rod([-.55,f.top+.04,-f.y],[-.55,f.top+.04,f.y],.03,ALU,8);
 // Exhaust stack.
 metal.rod([1.7,-.02,.3],[1.55,-.16,.36],.025,'#5b5450',6);
 const mat=(o={})=>new T.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:.05,...o});
 const shellMesh=shell.build(mat({roughness:.45})),insideMesh=inside.build(mat({roughness:.7,side:T.DoubleSide}));insideMesh.visible=false;
 group.add(paint.build(mat({roughness:.45})),metal.build(mat({roughness:.35,metalness:.55})),shellMesh,insideMesh);
 const glassMesh=glass.build(mat({transparent:true,opacity:.42,roughness:.08,metalness:.1,side:T.DoubleSide}));glassMesh.castShadow=false;group.add(glassMesh);
 // Moving parts, each hinged at its own axis.
 const hinge=(x,y,z,make,color,o)=>{const k=new Kit(T);make(k);const m=k.build(mat(o));const g=new T.Group();g.position.set(x,y,z);m.position.set(-x,-y,-z);g.add(m);group.add(g);return g;};
 const te=le-chord+flapC;
 const flaps=[1,-1].map(side=>hinge(te,wy,0,k=>k.add(panel(T,{x0:te,c:flapC,z0:side*.42,z1:side*2.95*1.06,y:wy,t:.1}),WHITE),WHITE));
 const ailerons=[1,-1].map(side=>hinge(te,wy,0,k=>k.add(panel(T,{x0:te,c:flapC,z0:side*3.15,z1:side*(span-.02),y:wy,t:.1}),WHITE),WHITE));
 const elevator=hinge(-4.47,tl.at[2]+.02,0,k=>{for(const s of [1,-1])k.add(panel(T,{x0:-4.47,c:.42,z0:s*.08,z1:s*1.5,y:tl.at[2]+.02,t:.08,taper:.8}),WHITE);});
 const rudder=hinge(-4.55,0,0,k=>{k.add(panel(T,{x0:-4.55,c:.45,z0:.5,z1:1.85,y:0,t:.08,vertical:true,taper:.85}),WHITE);k.add(panel(T,{x0:-4.548,c:.454,z0:1.55,z1:1.852,y:0,t:.082,vertical:true}),RED);});
 const waterRudders=[1,-1].map(side=>hinge(f.rudder.x-.1,P.keel(c,f.rudder.x).z+.18,-side*f.y,k=>{const kz=P.keel(c,f.rudder.x).z;k.box(f.rudder.x-.13,kz-.06,-side*f.y,.22,.2,.012,ALU_DARK);k.rod([f.rudder.x-.02,kz+.04,-side*f.y],[f.rudder.x+.1,kz+.17,-side*f.y],.012,ALU_DARK,5);},ALU_DARK,{metalness:.5}));
 // Propeller: two blades, and a pale disc that shows when it is a blur.
 const prop=new T.Group();prop.position.set(c.engine.prop.at[0],c.engine.prop.at[2],0);
 const blades=new Kit(T);for(const s of [1,-1]){blades.place(new T.BoxGeometry(.05,.92,.13),DARK,0,s*.5,0,0,0,s*.14);blades.box(-.001,s*.92,0,.052,.08,.132,'#d8c64a');}
 const bladeMesh=blades.build(mat({roughness:.4,transparent:true}));prop.add(bladeMesh);
 // Dark, as the black blades smeared round, with the yellow of the tips as a ring.
 const disc=new T.Mesh(new T.CircleGeometry(c.engine.prop.radius*.92,40),new T.MeshBasicMaterial({color:'#262b2e',transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));
 disc.rotation.y=Math.PI/2;prop.add(disc);
 const tipRing=new T.Mesh(new T.RingGeometry(c.engine.prop.radius*.92,c.engine.prop.radius,48),new T.MeshBasicMaterial({color:'#d8c64a',transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide}));
 tipRing.rotation.y=Math.PI/2;prop.add(tipRing);group.add(prop);
 // The control wheel on its column out of the panel and the throttle knob
 // below it, as in a Cessna 172, and the pilot's arms to them: the left hand
 // on the wheel, the right on the throttle. They move as the controls do.
 const yoke=new T.Group(),yokeMat=new T.MeshStandardMaterial({color:'#1b1f21',roughness:.55}),skin=new T.MeshStandardMaterial({color:SKIN,roughness:.75}),sleeve=new T.MeshStandardMaterial({color:JACKET,roughness:.8});
 const column=new T.Mesh(new T.CylinderGeometry(.014,.014,.3,8),yokeMat);column.rotation.z=Math.PI/2;column.position.x=.15;yoke.add(column);
 const wheel=new T.Group();yoke.add(wheel);
 const bar=new T.Mesh(new T.BoxGeometry(.035,.03,.26),yokeMat);wheel.add(bar);
 for(const z of [-.13,.13]){const horn=new T.Mesh(new T.CylinderGeometry(.016,.016,.1,8),yokeMat);horn.position.set(-.005,.035,z);wheel.add(horn);}
 group.add(yoke);
 const throttle=new T.Mesh(new T.SphereGeometry(.022,10,8),new T.MeshStandardMaterial({color:'#151819',roughness:.6}));throttle.position.set(1.06,.76,.06);group.add(throttle);
 const limb=(m,r)=>{const o=new T.Mesh(new T.CylinderGeometry(r,r*.9,1,8),m);group.add(o);return o;};
 const arms=[1,-1].map(side=>({side,upper:limb(sleeve,.036),fore:limb(sleeve,.03),hand:(()=>{const h=new T.Mesh(new T.SphereGeometry(.03,10,8),skin);group.add(h);return h;})()}));
 group.traverse(o=>{if(o.isMesh&&o!==disc&&o!==tipRing&&o!==glassMesh)o.castShadow=o.receiveShadow=true;});
 const wake=makeWake(scene),sheets=makeSheets(T,group,f);
 const sprayFx=makeSpray(scene);
 // Spray and wake lie in the scene, not on the plane: take them away with her.
 group.addEventListener('removed',()=>{for(const o of [sprayFx.points,wake.mesh]){o.parent?.remove(o);o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});
 return {group,flaps,ailerons,elevator,rudder,waterRudders,prop,bladeMesh,disc,tipRing,yoke,wheel,throttle,arms,wake,spray:sprayFx,shell:shellMesh,inside:insideMesh,glass:glassMesh,sheets};
}

function update(model,s,dt,mode){
 const sf=s.surfaces;
 // From the cockpit: the cabin seen from inside, and clearer glass.
 const inCockpit=!!(mode&&(mode.cockpit??mode.camera===1));
 if(model.inside.visible!==inCockpit){model.inside.visible=inCockpit;model.shell.visible=!inCockpit;model.glass.material.opacity=inCockpit?.14:.42;}
 for(const g of model.flaps)g.rotation.z=s.flaps*50*D;
 model.ailerons[0].rotation.z=sf.aileron*18*D;model.ailerons[1].rotation.z=-sf.aileron*18*D;
 // Elevator: +1 is the wheel pushed in, the trailing edge down.
 model.elevator.rotation.z=sf.elevator*24*D;
 model.rudder.rotation.y=sf.rudder*25*D;
 for(const g of model.waterRudders){g.rotation.z=s.waterRudder?0:65*D;g.rotation.y=s.waterRudder?sf.rudder*30*D:0;}
 // The propeller: blades you can follow when it turns slowly; fast, a pale
 // disc with a ghost of the blades in it that drifts slowly round, forwards
 // or back, as a camera sees it (the blades passing against 30 pictures a
 // second), fainter the faster it turns.
 const blur=clamp((s.rpm-600)/900,0,1),pass=s.rpm/60*2,alias=pass-30*Math.round(pass/30);
 model.ghost=(model.ghost||0)+alias/2*.35*2*Math.PI*(dt||1/60);
 model.prop.rotation.x=-(blur<.5?s.propAngle:model.ghost);
 model.disc.material.opacity=.16*blur;model.tipRing.material.opacity=.3*blur;model.bladeMesh.material.opacity=1-.62*blur;model.bladeMesh.material.depthWrite=blur<.5;
 // The wheel: pushed in for the nose down, turned for a roll; the throttle
 // in for power. The pilot's arms follow: left hand on the wheel's left horn,
 // right hand on the throttle.
 model.yoke.position.set(.93+sf.elevator*.07,.8,0);model.wheel.rotation.x=sf.aileron*50*D;
 model.throttle.position.x=1.0+s.throttle*.07;
 model.yoke.updateMatrix();model.wheel.updateMatrix();const T=model.yoke.position.constructor,up=new T(0,1,0);
 const horn=new T(-.02,.06,-.13).applyMatrix4(model.wheel.matrix).applyMatrix4(model.yoke.matrix);
 for(const a of model.arms){
  const shoulder=new T(.44,1.0,a.side*.16),hand=a.side<0?horn:model.throttle.position.clone().add(new T(-.035,.01,0));
  const elbow=shoulder.clone().lerp(hand,.45).add(new T(-.04,-.17,a.side*.13));
  for(const [m,p,q] of [[a.upper,shoulder,elbow],[a.fore,elbow,hand]]){const d=q.clone().sub(p),l=d.length();m.position.copy(p).addScaledVector(d,.5);m.scale.set(1,l,1);m.quaternion.setFromUnitVectors(up,d.divideScalar(l));}
  a.hand.position.copy(hand);a.upper.visible=!inCockpit;
 }
}

// White water: a short-lived cloud of drops thrown from the floats.
function makeSpray(scene){
 const T=scene.T,n=640,pos=new Float32Array(n*3),vel=new Float32Array(n*3),life=new Float32Array(n);
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));
 // Round, soft drops: a small radial texture, not the square points WebGL draws by itself.
 let map=null;const doc=global.document;if(doc){const c=doc.createElement('canvas');c.width=c.height=32;const g2=c.getContext('2d'),gr=g2.createRadialGradient(16,16,0,16,16,16);
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.45,'rgba(255,255,255,.75)');gr.addColorStop(1,'rgba(255,255,255,0)');g2.fillStyle=gr;g2.fillRect(0,0,32,32);map=new T.CanvasTexture(c);}
 const m=new T.PointsMaterial({color:'#f4f8fa',size:.5,map,transparent:true,opacity:.85,depthWrite:false,sizeAttenuation:true});
 const points=new T.Points(g,m);points.frustumCulled=false;scene.scene.add(points);
 return {points,pos,vel,life,next:0,n,acc:0};
}
// The sheets of water the floats throw aside: a curved veil out and up from
// each side of each float, from the bows while she plows and from the step
// once she planes, as high and as white as the spray is heavy.
function makeSheets(T,group,f){
 const nu=9,nv=4,pos=[],uv=[],idx=[];
 for(let i=0;i<nu;i++)for(let j=0;j<nv;j++){pos.push(0,0,0);uv.push(i/(nu-1),j/(nv-1));}
 for(let i=0;i<nu-1;i++)for(let j=0;j<nv-1;j++){const a=i*nv+j;idx.push(a,a+nv,a+1,a+1,a+nv,a+nv+1);}
 const out=[];
 for(const float of [1,-1])for(const side of [1,-1]){
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos.slice(),3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);
  const m=new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:{strength:{value:0},seed:{value:Math.random()*10}},
   vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:'uniform float strength;uniform float seed;varying vec2 vUv;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){float body=sin(3.14159*vUv.x)*(1.-vUv.y)*(.55+.45*vUv.y);float n=h(floor(vUv*vec2(26.,9.))+seed);float a=strength*body*(.55+.45*n);if(a<.01)discard;gl_FragColor=vec4(.96,.98,1.,a*.85);}'});
  const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;mesh.renderOrder=3;mesh.visible=false;group.add(mesh);
  out.push({mesh,float,side,mat:m});
 }
 return out;
}
function laySheet(sheet,f,{x0,length,width,height,waterY,strength,t}){
 const p=sheet.mesh.geometry.attributes.position,zc=sheet.float*f.y+sheet.side*f.width*.5;
 for(let i=0;i<9;i++)for(let j=0;j<4;j++){const u=i/8,v=j/3,k=(i*4+j)*3,wob=.06*Math.sin(t*9+i*1.7+j);
  p.array[k]=x0-u*length;p.array[k+1]=waterY+v*height*(.35+.65*Math.sin(Math.PI*Math.min(1,u*1.3)))+wob;p.array[k+2]=zc+sheet.side*(u*width+v*height*.35);}
 p.needsUpdate=true;sheet.mat.uniforms.strength.value=strength;sheet.mesh.visible=strength>.02;
}

// The floats' wake: two foam strips laid on the water behind them.
function makeWake(scene){
 const T=scene.T,n=80,pos=new Float32Array(n*2*2*3),alpha=new Float32Array(n*2*2),idx=[];
 for(const f of [0,1])for(let i=0;i<n-1;i++){const a=(f*n+i)*2;idx.push(a,a+1,a+2,a+1,a+3,a+2);}
 // Each strip has a side 0 and a side 1: foam is thickest down its middle,
 // fades to its edges, and breaks up in patches, as foam does on the water.
 const side=new Float32Array(n*2*2);for(let i=0;i<side.length;i++)side[i]=i%2;
 const g=new T.BufferGeometry();g.setAttribute('position',new T.BufferAttribute(pos,3));g.setAttribute('alpha',new T.BufferAttribute(alpha,1));g.setAttribute('side',new T.BufferAttribute(side,1));g.setIndex(idx);
 const m=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{},
  vertexShader:'attribute float alpha;attribute float side;varying float a;varying float v;varying vec2 w;void main(){a=alpha;v=side;w=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'varying float a;varying float v;varying vec2 w;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}'+
   'void main(){float e=1.-pow(abs(v*2.-1.),1.6);float b=n(w*1.7)*.6+n(w*5.3)*.4;float k=a*e*smoothstep(.25,.75,b);if(k<.01)discard;gl_FragColor=vec4(.95,.97,.98,k*.6);}'});
 const mesh=new T.Mesh(g,m);mesh.frustumCulled=false;scene.scene.add(mesh);
 return {mesh,pos,alpha,n,trail:[[],[]],last:0};
}

function spray(scene,s,world,env,model,boat){
 if(!model)return;
 const A=global.TackAir,sp=model.spray,c=s.card,f=c.floats,dt=1/60;
 // A crash in the water throws up one big splash, as hard as she hit: for half
 // a second a dense white column where she went in, thrown on in her own
 // direction, and a low ring of spray around it.
 if(s.crashed&&!sp.burst&&s.phase==='havari'){sp.burst=true;
  if(!world.ground?.(s.x,s.y))sp.burstLeft=.5,sp.burstHard=Math.min(1,(s.wreck?.speed||10)/30),sp.burstAt=[s.x,s.y,s.vx||0,s.vy||0],sp.burstCarry=[...sp.burstAt.slice(2)];}
 if(sp.burstLeft>0){const hard=sp.burstHard,[bx,by]=sp.burstAt,[cx,cy]=sp.burstCarry,base=world.water(bx,by,s.time),m=scene.shedDrops&&boat?0:Math.ceil(sp.n*.3*dt/.5);
  sp.burstLeft-=dt;
  for(let i=0;i<m;i++){const k=sp.next,a=Math.random()*Math.PI*2,col=Math.random()<.65,r=col?Math.random()*1.4:1+Math.random()*2.5;
   const out=col?.5+Math.random()*2.5:2+Math.random()*5*hard,up=col?4+Math.random()*8*hard:1+Math.random()*3,carry=col?.3:.15;
   sp.pos[k*3]=bx+Math.cos(a)*r;sp.pos[k*3+1]=base+.1;sp.pos[k*3+2]=-(by+Math.sin(a)*r);
   sp.vel[k*3]=Math.cos(a)*out+cx*carry;sp.vel[k*3+1]=up;sp.vel[k*3+2]=-(Math.sin(a)*out+cy*carry);sp.life[k]=.9+Math.random()*1.1;sp.next=(k+1)%sp.n;}
  // The white mass itself comes from the game's own spray, as on the boats:
  // jets all round that swell into clouds and drift off with the wind.
  if(scene.shedDrops&&boat){const by2={...boat,theta:Math.atan2(cy,cx),vx:cx*.3,vy:cy*.3};
   for(let j=0;j<8;j++){const a=Math.random()*Math.PI*2,out=1+Math.random()*4*hard,r=Math.random()*1.5;
    scene.shedDrops(by2,{x:bx+Math.cos(a)*r,y:by+Math.sin(a)*r,h:base+.1,vx:Math.cos(a)*out+cx*.25,vy:Math.sin(a)*out+cy*.25,vh:3+Math.random()*6*hard,ax:0,ay:0,strength:.6+.4*hard,heft:1.25,life:2.2},3*hard+1,1,.03);}}}
 if(!s.crashed)sp.burst=false,sp.burstLeft=0;
 // New drops where the floats meet the water, more with speed.
 const speed=Math.hypot(s.vx,s.vy);
 const th=A.angles(s.q).theta,fw=[Math.cos(th),Math.sin(th)];
 const drop=(x,y,vx,vy,up,life)=>{const k=sp.next;sp.pos[k*3]=x;sp.pos[k*3+1]=world.water(x,y,s.time)+.05;sp.pos[k*3+2]=-y;
  sp.vel[k*3]=vx;sp.vel[k*3+1]=up;sp.vel[k*3+2]=-vy;sp.life[k]=life;sp.next=(k+1)%sp.n;};
 // In the game the spray is the game's own, as on every boat: one jet per
 // drop, which the game turns into drops and swelling puffs. Our own round
 // drops are only the stand-in where there is no game (the tests).
 const own=!(scene.shedDrops&&boat),wind=boat?.wind||{vx:0,vy:0},via=own?null:{...boat,theta:th,vx:s.vx,vy:s.vy};
 const emit=(x,y,vx,vy,up,life,strength,fine)=>own?drop(x,y,vx,vy,up,life):
  scene.shedDrops(via,{x,y,h:world.water(x,y,s.time)+.05,vx,vy,vh:up,ax:wind.vx*.12,ay:wind.vy*.12,strength,heft:.95,drops:!!fine,life:life*1.6},1.5,.4,.02);
 // Sheets thrown out and up where the floats push the water aside: the bows
 // while she plows, the step once she planes.
 sp.acc+=s.spray*260*dt;
 while(sp.acc>=1){sp.acc--;const side=Math.random()<.5?1:-1,bow=s.sprayFrom!=='trin';
  const x=bow?mix(f.bow-1.6,f.bow-.5,Math.random()):mix(f.step-.4,f.step+.5,Math.random()),p=A.pointWorld(s,[x,side*(f.y+f.width*.45),f.keel+.15]);
  const out=[-fw[1]*side,fw[0]*side],v=(bow?2.5+speed*.45:1.2+speed*.22)*(.6+Math.random()*.6),up=(bow?2.2+speed*.45:1+speed*.16)*(.5+Math.random()*.7);
  emit(p[0],p[1],s.vx*.55+out[0]*v,s.vy*.55+out[1]*v,up,.5+Math.random()*.7,Math.min(1,.4+s.spray*.6),!bow&&Math.random()<.5);}
 // A wave that slams into a float throws a burst out of its sides, as big as the blow.
 const blow=s.slamPeak||0;if(blow>.3&&!(sp.slamWas>.3)){const n=Math.round(Math.min(40,8+blow*14));
  for(let i=0;i<n;i++){const side=i%2?1:-1,x=mix(f.step,f.bow-.6,Math.random()),p=A.pointWorld(s,[x,side*(f.y+f.width*.5),f.keel+.1]),out=[-fw[1]*side,fw[0]*side],v=(1.5+blow*1.2)*(.5+Math.random());
   emit(p[0],p[1],s.vx*.6+out[0]*v,s.vy*.6+out[1]*v,(1.2+blow*.9)*(.5+Math.random()*.8),.4+Math.random()*.5,Math.min(1,.4+blow*.3),Math.random()<.6);}}
 sp.slamWas=blow;
 // The veils, in the model's own frame: x forward, y up; the water's height
 // there from the sea under the bows.
 if(model.sheets){const bow=s.sprayFrom!=='trin',xr=bow?f.bow-.9:f.step+.35,wp=A.pointWorld(s,[xr,0,f.keel]),wy=world.water(wp[0],wp[1],s.time)-s.z;
  const k=s.spray||0,st=Math.min(1,k*1.3);
  for(const sh of model.sheets)laySheet(sh,f,{x0:xr,length:bow?2+speed*.2:2.4+speed*.12,width:bow?.7+speed*.16:.4+speed*.07,height:bow?.4+speed*.17:.2+speed*.06,waterY:wy,strength:st*(bow?1:.7),t:s.time});}
 // The propeller's blast tears spray off the water and blows it aft.
 sp.pacc=(sp.pacc||0)+(s.propSpray||0)*120*dt;
 while(sp.pacc>=1){sp.pacc--;const pr=c.engine.prop,a=Math.random()*Math.PI*2,r=Math.sqrt(Math.random())*pr.radius*.9;
  const p=A.pointWorld(s,[pr.at[0]-.3-Math.random()*1.5,Math.cos(a)*r,0]),w=8+Math.random()*7;
  emit(p[0],p[1],s.vx-fw[0]*w+(Math.random()-.5)*2,s.vy-fw[1]*w+(Math.random()-.5)*2,.6+Math.random()*1.6,.35+Math.random()*.45,.5,false);}
 for(let i=0;i<sp.n;i++){if(sp.life[i]<=0){sp.pos[i*3+1]=-999;continue;}sp.life[i]-=dt;sp.vel[i*3+1]-=9.81*dt;
  for(let k=0;k<3;k++)sp.pos[i*3+k]+=sp.vel[i*3+k]*dt;}
 sp.points.geometry.attributes.position.needsUpdate=true;
 // Wake: a point behind each float's step every few metres while it is wet.
 const wk=model.wake;
 for(const [fi,side] of [[0,1],[1,-1]]){
  const p=A.pointWorld(s,[f.step-.6,side*f.y,f.keel]),wet=s.wet>0&&p[2]<world.water(p[0],p[1],s.time)+.15,tr=wk.trail[fi],last=tr[tr.length-1];
  if(!last||Math.hypot(p[0]-last.x,p[1]-last.y)>1.2){tr.push({x:p[0],y:p[1],t:s.time,wet,theta:A.angles(s.q).theta,v:speed});if(tr.length>wk.n)tr.shift();}
  for(let i=0;i<wk.n;i++){const q=tr[Math.max(0,tr.length-1-i)],k=((fi*wk.n+i)*2);
   const age=q?s.time-q.t:99,half=q?.35+age*.35:0,nx=q?-Math.sin(q.theta):0,ny=q?Math.cos(q.theta):0,h=q?world.water(q.x,q.y,s.time)+.03:-999;
   const a=q&&q.wet?clamp(1-age/14,0,1)*clamp(q.v/6,0,1):0;
   wk.pos[k*3]=q?q.x+nx*half:0;wk.pos[k*3+1]=h;wk.pos[k*3+2]=q?-(q.y+ny*half):0;
   wk.pos[k*3+3]=q?q.x-nx*half:0;wk.pos[k*3+4]=h;wk.pos[k*3+5]=q?-(q.y-ny*half):0;
   wk.alpha[k]=a;wk.alpha[k+1]=a;}
 }
 wk.mesh.geometry.attributes.position.needsUpdate=true;wk.mesh.geometry.attributes.alpha.needsUpdate=true;
}

function readings(h){
 const KNOT=1.943844;
 return [['Lufthast.',Math.round(h.airspeed*KNOT)+' kn',h.stall?'bad':''],['Omdr.',Math.round(h.rpm/10)*10+' o/min',''],
  ['Gas',Math.round(h.throttle*100)+' %',''],['Flaps',h.flaps,''],['På vandet',h.phase,h.porpoise>.2?'warn':''],
  ...(h.glassy&&h.height<60?[['Vandet','blankt: svært at se højden','warn']]:[]),
  // Light floatplanes keep out of waves much over half a metre: the floats slam.
  ...(h.rough>.5&&h.height<150?[['Bølger',String(h.rough.toFixed(1)).replace('.',',')+' m: for høje til at lande',h.rough>.9?'bad':'warn']]:[]),
  // On the step at lift-off speed: she will not fly off by herself, the pilot raises the nose.
  ...(h.phase==='på trinet'&&h.airspeed>(h.liftoff||22)?[['Fart','nok: ↓ for at lette','']]:[]),
  ...(h.stall?[['STALL','sænk næsen','bad']]:[]),...(h.porpoise>.2?[['Marsvin','ret næsen','warn']]:[]),
  ...(h.landing?[['Landing',h.landing,h.landing==='hård'?'warn':h.landing==='havari'?'bad':'']]:[])];
}

// The engine and propeller through the shared voice, on the game's engine bus,
// quieter with the camera's distance and muffled from the cockpit.
function sound(prev,s,scene,given){
 const audio=global.SAILING_GAME?.audio,ctx=audio?.ctx,V=global.TackPropVoice;if(!ctx||!V)return prev;
 const voice=prev||V.create(ctx,audio.group?.motor||audio.master||ctx.destination,{cylinders:4,blades:2,level:.9});
 const m=global.TackAirCraft.terne._model,cam=scene?.camera,mode=given||global.TackAirMode?.mode;
 const d=m&&cam?cam.position.distanceTo(m.group.position):10,inside=!!(mode&&(mode.cockpit??mode.camera===1));
 voice.set({rpm:s.crashed?0:s.rpm,load:s.load,airspeed:s.airspeed,splash:s.spray,near:inside?1:Math.min(1,14/Math.max(6,d)),inside});
 floatSound(voice,s,ctx,audio,inside?.5:Math.min(1,14/Math.max(6,d)));
 return voice;
}
// The floats in the water through the boats' own hull sound: the lapping at
// rest, the rush under way, and a slap each time a wave hits a float, as hard
// as the physics says. Two riveted aluminium drums: a hollow, ringing blow.
const FLOATS={lap:.45,flow:[.4,4,.30],fast:[5,20,.34],rate:1.02,long:2.5,slap:'aluminium',splash:.95};
const ALUMINIUM={tone:142,ring:.12,body:.75,knock:.95,spray:.85};
function floatSound(voice,s,ctx,audio,near){
 const H=global.TackHullAudio;if(!H)return;
 if(!voice.floats){H.HULLS.terne??=FLOATS;H.SLAPS.aluminium??=ALUMINIUM;
  const out=ctx.createGain();out.connect(audio.group?.vand||audio.master||ctx.destination);
  const len=ctx.sampleRate*2,buf=ctx.createBuffer(1,len,ctx.sampleRate),d=buf.getChannelData(0);for(let i=0;i<len;i++)d[i]=Math.random()*2-1;
  const noise=ctx.createBufferSource();noise.buffer=buf;noise.loop=true;noise.start();
  voice.floats={hull:H.create(ctx,out,{noise}),out,noise};
  const stop=voice.stop?.bind(voice);voice.stop=()=>{try{noise.stop();}catch{}out.disconnect();stop?.();};}
 const f=voice.floats,ang=global.TackAir.angles(s.q),wet=!s.crashed&&(s.wetArea||0)>0;
 f.out.gain.setTargetAtTime(near,ctx.currentTime,.1);
 const st={boatId:'terne',vx:s.vx,vy:s.vy,time:s.time,heaveVelocity:s.vz,pitchRate:0,heel:ang.roll,heelRate:0,motor:{slam:(s.slamPeak||0)*1.5,wetArea:s.wetArea||0}};
 f.hull.feel(st);f.hull.update(st,wet,s.rough||0);
}

// Her own keys answer on the game's message line, as the shared keys do.
function say(text){const t=global.document?.getElementById('toast');if(!text||!t)return;t.textContent=text;t.hidden=false;clearTimeout(say.t);say.t=setTimeout(()=>t.hidden=true,2500);}

global.TackAirCraft=global.TackAirCraft||{};
global.TackAirCraft.terne={
 physics:{...global.TackSeaplane,create:(w,o)=>global.TackSeaplane.create(w,{...o,place:true})},build,update,tap:(code,s)=>say(global.TackSeaplane.tap(code,s)),readings,eye:[.45,0,1.1],
 // From the seat the eye rests a little low, as in cockpit films: the panel and the wheel in the picture.
 look:1.4,
 spray:(scene,s,world,env,dt,boat)=>spray(scene,s,world,env,global.TackAirCraft.terne._model,boat),
 sound,
 keys:'W/S gas · ↑/↓ pind (↓ = næsen op) · ←/→ krængeror · A/D sideror · F flaps · G vandror · I motor',
 // Her panel as a Cessna 172's on floats: the airspeed arcs are the ones the
 // floatplane supplement keeps from the landplane (white 33-85 kn with flaps,
 // green 44-127, yellow to the red line at 160), the tachometer's green 2100-2700.
 panel:{gauges:[
  {kind:'asi',max:180,step:20,arcs:[[33,85,'white'],[44,127,'green'],[127,160,'yellow']],red:160,title:'Fart gennem luften, knob'},
  {kind:'attitude'},{kind:'altimeter'},{kind:'turn'},{kind:'heading'},{kind:'vsi',max:2},
  {kind:'tach',max:35,arcs:[[21,27,'green']],red:27,title:'Omdrejninger, o/min ÷ 100'}],
  lights:[{label:'STALL',tone:'red',title:'Stallvarsel',when:h=>h.stall}],
  covers:['Lufthast.','Omdr.']},
 help:'Tryk I for motoren, giv fuld gas med W, hold ↓ for at løfte næsen ved ca. 45 knob.',
 about:'Lille højvinget tosædet vandflyver på to pontoner. Tal fra en typisk skoleflyver: 750 kg, 110 kW (150 hk), spændvidde 10,7 m.'
};
// air-mode builds the model once; keep it so the spray can find its particles.
const plainBuild=build;global.TackAirCraft.terne.build=scene=>(global.TackAirCraft.terne._model=plainBuild(scene));
global.TackSeaplaneModel={build:plainBuild,update,lofted,panel};
})(globalThis);
