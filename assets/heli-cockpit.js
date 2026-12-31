/* The inside of "Libel": the instrument pod and its console, the T-bar cyclic,
 * the collective with its twist grip, the pedals, seats and belts, the frames
 * of the bubble, a compass, a faint reflection and the flicker of the blades'
 * shadow. It takes the place of the plain parts in heli-model.js, only on the
 * higher graphics settings and only when seen from inside or close by; on Low
 * nothing here is built and she looks as before.
 *
 * Positions are written in the craft's frame (x forward, y left, z up) as in
 * heli-model.js. Everything that stands still is one mesh with a colour per
 * corner, and everything that is read is one mesh with one small canvas, so
 * the whole cockpit is a handful of draw calls.
 */
(function(global){
'use strict';
const NEAR=25,REDRAW=.2;
// The cabin's outline, as turned in heli-model.js: radius along the length.
const PROFILE=[[0,-.42],[.46,-.4],[.6,-.15],[.67,.2],[.68,.5],[.63,.85],[.5,1.15],[.3,1.4],[.12,1.52],[0,1.56]];
const radius=x=>{const l=x/1.02;for(let i=1;i<PROFILE.length;i++){const [r0,a]=PROFILE[i-1],[r1,b]=PROFILE[i];if(l<=b)return r0+(r1-r0)*Math.max(0,(l-a)/(b-a));}return 0;};
// A point on the inside of the bubble: phi from the top, positive to the left.
const skin=(x,phi,in_=.975)=>{const r=radius(x)*in_,a=phi*Math.PI/180;return [x,.86*r*Math.sin(a),-.14+r*Math.cos(a)];};
// The canvas: the panel on top, the console under it and the compass card.
const W=512,HP=280,HC=440,HN=64,HT=HP+HC+HN;
const POD=[.47,.257],CON=[.19,.34];
// Where each gauge sits on the panel, in canvas pixels, in the panel's order.
const SPOTS=[[92,100],[201,90],[311,90],[420,100],[128,204],[256,204],[384,204]];

function kit(T){
 const V=(x,y,z)=>new T.Vector3(x,z,-y),UP=new T.Vector3(0,1,0);
 // Collects shapes in one buffer, each with its own colour.
 const pile=()=>{const p=[],n=[],c=[],uv=[];return {
  add(geo,color,matrix,flip){const g=geo.index?geo.toNonIndexed():geo.clone();if(matrix)g.applyMatrix4(matrix);
   const P=g.attributes.position.array,N=g.attributes.normal.array,U=g.attributes.uv?.array,col=new T.Color(color);
   for(let t=0;t<P.length/3;t+=3)for(const k of flip?[0,2,1]:[0,1,2]){const i=t+k,s=flip?-1:1;
    p.push(P[i*3],P[i*3+1],P[i*3+2]);n.push(N[i*3]*s,N[i*3+1]*s,N[i*3+2]*s);c.push(col.r,col.g,col.b);uv.push(U?U[i*2]:0,U?U[i*2+1]:0);}
   geo.dispose();if(g!==geo)g.dispose();},
  mesh(material){const g=new T.BufferGeometry();
   for(const [name,data,size] of [['position',p,3],['normal',n,3],['color',c,3],['uv',uv,2]])g.setAttribute(name,new T.Float32BufferAttribute(data,size));
   const m=new T.Mesh(g,material);m.receiveShadow=false;m.castShadow=false;return m;}};};
 const place=(x,y,z,rx=0,ry=0,rz=0)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(1,1,1));
 // A rod between two points given in the group's own axes.
 const rod=(into,a,b,r,color,sides=7)=>{const d=b.clone().sub(a),len=d.length();
  into.add(new T.CylinderGeometry(r,r,len,sides),color,new T.Matrix4().compose(a.clone().addScaledVector(d,.5),new T.Quaternion().setFromUnitVectors(UP,d.divideScalar(len)),new T.Vector3(1,1,1)));};
 // A bar through points in the craft's frame.
 const bar=(into,points,r,color,sides=6)=>into.add(new T.TubeGeometry(new T.CatmullRomCurve3(points.map(p=>V(...p))),Math.max(6,points.length*5),r,sides,false),color);
 // A cushion: a box with soft edges, sizes along x, up and across.
 const soft=(dx,dz,dy,r=.025)=>{const s=new T.Shape(),w=dx/2-r,h=dz/2-r;s.moveTo(-w,-h);s.lineTo(w,-h);s.lineTo(w,h);s.lineTo(-w,h);s.closePath();
  const g=new T.ExtrudeGeometry(s,{depth:dy-2*r,bevelThickness:r,bevelSize:r,bevelSegments:2});g.translate(0,0,-(dy/2-r));return g;};
 return {V,pile,place,rod,bar,soft};
}

// The hooded outline of the instrument pod, wide above and narrower below.
function outline(T,w,h){const s=new T.Shape(),x=w/2,y=h/2;
 s.moveTo(-x*.62,-y);s.lineTo(x*.62,-y);s.quadraticCurveTo(x*.95,-y*.85,x,-y*.1);s.quadraticCurveTo(x*1.04,y*.9,x*.8,y*.94);
 s.quadraticCurveTo(x*.3,y*1.05,0,y);s.quadraticCurveTo(-x*.3,y*1.05,-x*.8,y*.94);s.quadraticCurveTo(-x*1.04,y*.9,-x,-y*.1);s.quadraticCurveTo(-x*.95,-y*.85,-x*.62,-y);return s;}
// Give a flat face its place on the canvas: the rows y0 to y1 from its top to its bottom.
function paintOn(geo,w,h,y0,y1,x0=0,x1=W){const p=geo.attributes.position,uv=geo.attributes.uv;
 for(let i=0;i<p.count;i++)uv.setXY(i,(x0+(p.getX(i)/w+.5)*(x1-x0))/W,1-(y0+(.5-p.getY(i)/h)*(y1-y0))/HT);return geo;}

function detail(m){
 const T=m.T,{V,pile,place,rod,bar,soft}=kit(T),group=new T.Group();group.name='libel-cockpit';m.body.add(group);
 const still=pile(),face=pile();
 const BLACK='#191b1e',PLASTIC='#25282c',FRAME='#2b3038',METAL='#8f979b',CLOTH='#31506e',SEAM='#223a52',CARPET='#2c3742',STRAP='#777a6a',FOAM='#6d7275',SUIT='#3d4a3f',SHOE='#17181a';

 // The tub seen from inside, and a floor of carpet.
 still.add(new T.LatheGeometry(PROFILE.map(([r,y])=>new T.Vector2(r,y)),22,0,Math.PI),CARPET,
  new T.Matrix4().compose(V(0,0,-.14),new T.Quaternion().setFromEuler(new T.Euler(0,0,-Math.PI/2)),new T.Vector3(.99,1.01,.851)),true);
 const floor=new T.Shape(),xs=[-.3,0,.35,.7,.95,1.1],half=x=>.86*Math.sqrt(Math.max(.01,(radius(x)*.97)**2-.41**2));
 xs.forEach((x,i)=>floor[i?'lineTo':'moveTo'](x,half(x)));[...xs].reverse().forEach(x=>floor.lineTo(x,-half(x)));
 still.add(new T.ShapeGeometry(floor),'#394653',place(0,0,-.55,-Math.PI/2));

 // The bubble's frames: the post down the middle of the windscreen, the hoop
 // behind the doors, each door's edge and the sill under the glass.
 const along=(x0,x1,phi0,phi1,n=8)=>Array.from({length:n+1},(_,i)=>skin(x0+(x1-x0)*i/n,phi0+(phi1-phi0)*i/n));
 bar(still,along(-.2,1.42,0,0,10),.013,FRAME);
 bar(still,along(-.2,-.2,-118,118,14),.028,FRAME);
 for(const k of [1,-1]){
  bar(still,along(.28,.86,9*k,100*k,10),.018,FRAME);
  bar(still,along(-.2,.86,100*k,100*k),.022,FRAME);
  bar(still,along(.86,1.42,100*k,96*k),.016,FRAME);
  // Door handle and the hinge strip.
  bar(still,[skin(.12,88*k,.95),skin(.24,88*k,.93)],.012,METAL);
 }

 // Two seats: cushion, bolsters, tilted back with seams, and their frame.
 for(const y of [.27,-.27]){
  still.add(soft(.42,.09,.38),CLOTH,place(-.04,y,-.35,0,0,.05));
  still.add(soft(.1,.5,.38,.035),CLOTH,place(-.29,y,-.08,0,0,.14));
  for(const s of [1,-1]){
   still.add(soft(.4,.07,.05,.02),SEAM,place(-.04,y+s*.19,-.325));
   still.add(soft(.1,.46,.055,.022),SEAM,place(-.265,y+s*.19,-.08,0,0,.14));
   rod(still,V(.12,y+s*.15,-.4),V(.14,y+s*.15,-.55),.014,METAL);
  }
  for(const s of [.065,-.065]){
   still.add(new T.BoxGeometry(.012,.42,.008),SEAM,place(-.23,y+s,-.09,0,0,.14));
   still.add(new T.BoxGeometry(.38,.008,.008),SEAM,place(-.04,y+s,-.3,0,0,.05));
  }
 }
 // Belts: on the pilot across her lap and chest, on the empty seat lying ready.
 bar(still,[[-.16,-.37,.19],[.05,-.26,.09],[.06,-.17,-.07],[-.02,-.08,-.24]],.016,STRAP,4);
 bar(still,[[-.04,-.41,-.27],[.09,-.29,-.17],[.09,-.15,-.18],[-.02,-.05,-.27]],.018,STRAP,4);
 still.add(new T.BoxGeometry(.03,.05,.06),METAL,place(.1,-.16,-.16));
 bar(still,[[-.27,.43,.18],[-.215,.34,.02],[-.2,.24,-.17],[-.17,.16,-.29]],.015,STRAP,4);
 bar(still,[[-.12,.46,-.31],[.02,.36,-.29],[.05,.29,-.295]],.015,STRAP,4);
 bar(still,[[-.12,.08,-.31],[.02,.18,-.29],[.05,.25,-.295]],.015,STRAP,4);
 still.add(new T.BoxGeometry(.06,.025,.05),METAL,place(.06,.27,-.29));
 // Fire extinguisher by the left door.
 rod(still,V(.12,.51,-.45),V(.4,.5,-.45),.045,'#b3271d',10);rod(still,V(.4,.5,-.45),V(.46,.5,-.45),.018,BLACK);

 // The instrument pod: a deep hood round the dials, leaning back to the eye.
 const pod=new T.Group();pod.position.copy(V(.75,0,.005));pod.rotation.y=-Math.PI/2;
 const lean=new T.Group();lean.rotation.x=-.24;pod.add(lean);pod.updateMatrixWorld(true);
 const shell=new T.ExtrudeGeometry(outline(T,POD[0]+.035,POD[1]+.032),{depth:.11,bevelThickness:.012,bevelSize:.01,bevelSegments:2,curveSegments:5});
 shell.translate(0,0,-.124);still.add(shell,BLACK,lean.matrixWorld);
 face.add(paintOn(new T.ShapeGeometry(outline(T,...POD),6),...POD,0,HP),'#ffffff',lean.matrixWorld.clone().multiply(new T.Matrix4().makeTranslation(0,0,.001)));
 // The glare shield's lip over the dials.
 const lip=[[-.212,.1,.012],[-.1,.14,.02],[0,.137,.022],[.1,.14,.02],[.212,.1,.012]].map(p=>new T.Vector3(...p).applyMatrix4(lean.matrixWorld));
 still.add(new T.TubeGeometry(new T.CatmullRomCurve3(lip),20,.012,6,false),PLASTIC);
 // The console below it, down to the floor, with its own face.
 const top=V(.715,0,-.12),foot=V(.62,0,-.46),run=top.clone().sub(foot),tall=run.length();run.normalize();
 const out=new T.Vector3(-run.y,run.x,0),basis=new T.Matrix4().makeBasis(new T.Vector3(0,0,1),run,out);
 const mid=foot.clone().addScaledVector(run,tall/2),at=d=>basis.clone().setPosition(mid.clone().addScaledVector(out,d));
 still.add(new T.BoxGeometry(CON[0]+.02,tall,.11),PLASTIC,at(-.057));
 face.add(paintOn(new T.PlaneGeometry(CON[0],tall),CON[0],tall,HP,HP+HC,136,376),'#ffffff',at(.001));
 rod(still,V(.62,0,-.45),V(.66,0,-.55),.06,PLASTIC);
 // Two knobs and the key on the console.
 for(const [u,v,c] of [[-.055,-.16,'#a3231b'],[.0,-.165,METAL],[.055,-.16,METAL]])still.add(new T.CylinderGeometry(.012,.012,.028,8),c,at(.012).multiply(new T.Matrix4().makeTranslation(u,v,0)).multiply(new T.Matrix4().makeRotationX(Math.PI/2)));
 // The magnet compass on its foot on top of the pod.
 rod(still,V(.79,0,.13),V(.79,0,.175),.012,METAL);
 still.add(soft(.07,.065,.13,.018),BLACK,place(.79,0,.2));
 const card=new T.Group();card.position.copy(V(.74,0,.2));card.rotation.y=-Math.PI/2;card.updateMatrixWorld(true);
 face.add(paintOn(new T.PlaneGeometry(.1,.032),.1,.032,HP+HC,HT,156,356),'#ffffff',card.matrixWorld);

 // The pilot's shins down to the pedals.
 for(const y of [-.32,-.12])rod(still,V(.38,y+(y<-.22?.03:-.03),-.27),V(.87,y,-.47),.055,SUIT,8);
 for(const y of [-.32,-.12,.12,.32])rod(still,V(1.0,y,-.55),V(.97,y,-.5),.016,METAL);

 const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,metalness:.12});
 group.add(still.mesh(paint));
 // The dials glow a little of themselves, so they read in the shade of the hood.
 const canvas=global.document?.createElement?.('canvas')||null,ctx=canvas?.getContext?.('2d')||null;
 let texture=null;
 if(ctx){canvas.width=W;canvas.height=HT;texture=new T.CanvasTexture(canvas);if(T.SRGBColorSpace)texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;}
 const dials=new T.MeshBasicMaterial({map:texture,color:'#ffffff'});
 group.add(face.mesh(dials));

 // Pedals: the two right-foot ones move together, and the two left-foot ones against them.
 const foots=[[-.32,.12],[-.12,.32]].map(ys=>{const g=pile();for(const y of ys){
   rod(g,V(.97,y,-.5),V(.95,y,-.44),.014,METAL);rod(g,V(.95,y-.055,-.44),V(.95,y+.055,-.44),.019,BLACK,8);
   if(y<0){g.add(soft(.2,.075,.095,.028),SHOE,place(.915,y,-.445,0,0,.45));}}
  const mesh=g.mesh(paint);group.add(mesh);return mesh;});

 // The cyclic: a column between the seats with a T-bar, a grip hanging at each
 // end. The pilot's end is where her hand already goes. Axes of the stick's
 // group: x forward, y up, z to the right of the pivot, which is at y=-.22.
 const P=(x,y,z)=>new T.Vector3(x,y,z),stick=pile(),c=-.22;
 stick.add(new T.ConeGeometry(.055,.12,10),BLACK,new T.Matrix4().makeTranslation(0,.06,c));
 rod(stick,P(0,0,c),P(0,.5,c),.017,PLASTIC);
 stick.add(new T.SphereGeometry(.035,10,8),BLACK,new T.Matrix4().makeTranslation(0,.505,c));
 for(const z of [0,2*c]){
  rod(stick,P(0,.505,c),P(0,.53,z),.014,PLASTIC);
  rod(stick,P(.012,.545,z),P(-.012,.475,z),.017,BLACK,9);rod(stick,P(-.006,.492,z),P(-.026,.425,z),.024,FOAM,9);
  stick.add(new T.SphereGeometry(.009,8,6),'#c0271c',new T.Matrix4().makeTranslation(.004,.556,z));
 }
 const cyclic=stick.mesh(paint);m.cyclic.add(cyclic);
 // The collective: the lever with the throttle's twist grip at its end.
 const lever=pile();
 rod(lever,P(0,0,0),P(.44,0,0),.018,METAL);rod(lever,P(0,-.19,0),P(0,.02,0),.022,PLASTIC);
 rod(lever,P(.43,0,0),P(.56,0,0),.027,BLACK,12);
 for(let x=.445;x<.555;x+=.018)rod(lever,P(x,0,0),P(x+.007,0,0),.031,PLASTIC,12);
 rod(lever,P(.56,0,0),P(.595,0,0),.022,METAL,10);rod(lever,P(.595,0,0),P(.61,0,0),.01,'#c0271c',8);
 const collective=lever.mesh(paint);m.collective.add(collective);

 // Two faint streaks of sky caught in the glass.
 const pos=[],col=[];
 for(const [x0,x1,phi,wide,a] of [[.3,1.3,34,12,.07],[.55,1.15,-52,6,.045],[-.05,.75,18,4,.04]]){
  const quad=(i,j)=>{const t=i/8,u=j/4,p=skin(x0+(x1-x0)*t,phi+(u-.5)*wide+t*14,.985),g=a*Math.sin(Math.PI*t)*Math.sin(Math.PI*u);return [V(...p),g];};
  for(let i=0;i<8;i++)for(let j=0;j<4;j++)for(const [di,dj] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]]){const [v,g]=quad(i+di,j+dj);pos.push(v.x,v.y,v.z);col.push(g*.85,g*.95,g);}
 }
 const gg=new T.BufferGeometry();gg.setAttribute('position',new T.Float32BufferAttribute(pos,3));gg.setAttribute('color',new T.Float32BufferAttribute(col,3));
 const glint=new T.Mesh(gg,new T.MeshBasicMaterial({vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide}));
 glint.renderOrder=4;group.add(glint);

 const spec=global.TackAirCraft?.libel?.panel;
 return {group,cyclic,collective,foots,paint,dials,canvas,ctx,texture,glint,wait:REDRAW,
  gauges:(spec?.gauges||[]).map(g=>({...g,v:null})),lights:spec?.lights||[]};
}

// The panel, the console and the compass, from the same numbers as the HUD.
function draw(d,h){
 const c=d.ctx,K=global.TackAirPanel?.KINDS;if(!c||!K||!h)return;
 const disc=(x,y,r,fill)=>{c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();};
 const text=(t,x,y,size,color='#c9ced0')=>{c.fillStyle=color;c.font=`600 ${size}px -apple-system,system-ui,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);};
 c.fillStyle='#16181a';c.fillRect(0,0,W,HT);
 d.gauges.forEach((g,i)=>{const k=K[g.kind],spot=SPOTS[i];if(!k||!spot)return;const R=50;
  g.v=k.value(h,g);c.save();c.translate(...spot);
  disc(0,0,R+4,'#3a3f43');disc(0,0,R,'#0d0f10');
  c.beginPath();c.arc(0,0,R,0,Math.PI*2);c.clip();k.face(g,c,R);k.hands(g,c,R);c.restore();});
 // The row of warning lamps along the top.
 d.lights.forEach((l,i)=>{const x=W/2+(i-(d.lights.length-1)/2)*44,on=!!l.when(h);
  disc(x,20,8,on?(l.tone==='red'?'#ff4a36':l.tone==='green'?'#47d465':'#ffb52b'):'#3b2f22');text(l.label,x,35,9,'#8d9395');});
 for(const [x,y] of [[34,190],[478,190],[192,148],[320,148]]){disc(x,y,9,'#383d40');disc(x,y,5,'#0d0f10');}
 // The console: engine needles, two radios, switches and the fuel cock's plate.
 c.save();c.translate(136,HP);c.fillStyle='#202326';c.fillRect(0,0,240,HC);
 const load=Math.min(1,h.load||0),run=h.engine?1:0;
 [['OIL',.62*run],['CHT',.55*run],['FUEL',.7],['AMP',.5+.1*run],['CARB',.4+.2*load*run],['TEMP',.45*run]].forEach(([name,v],i)=>{const x=44+(i%3)*76,y=38+Math.floor(i/3)*76;
  disc(x,y,31,'#0d0f10');c.strokeStyle=i===4?'#e6c13a':'#35b552';c.lineWidth=5;c.beginPath();c.arc(x,y,24,Math.PI*1.05,Math.PI*1.65);c.stroke();
  const a=Math.PI*(.85+1.1*v);c.strokeStyle='#f6f6f2';c.lineWidth=3;c.beginPath();c.moveTo(x,y);c.lineTo(x+Math.cos(a)*24,y+Math.sin(a)*24);c.stroke();
  text(name,x,y+17,11);});
 for(const [y,a,b] of [[160,'118.40','123.50'],[216,'112.90','7000']]){c.fillStyle='#3a3f43';c.fillRect(14,y,212,48);c.fillStyle='#08090a';c.fillRect(22,y+8,196,32);
  text(a,74,y+25,19,'#ffb04a');text(b,166,y+25,19,'#7fd07a');}
 for(let i=0;i<6;i++){const x=20+i*35,up=run&&i<4;c.fillStyle='#0b0c0d';c.fillRect(x,284,24,46);c.fillStyle='#b9bec0';c.fillRect(x+6,up?290:310,12,16);}
 ['BAT','ALT','NAV','STB','PTT','AUX'].forEach((t,i)=>text(t,32+i*35,344,11));
 c.fillStyle='#d8d4c4';c.fillRect(40,368,160,46);text('FUEL  ON',120,382,15,'#22241f');text('PULL OFF',120,401,13,'#8a1f16');
 c.restore();
 // The compass card behind its lubber line.
 const head=((450-h.heading*180/Math.PI)%360+360)%360;
 c.save();c.beginPath();c.rect(156,HP+HC,200,HN);c.clip();c.fillStyle='#0b0c0d';c.fillRect(156,HP+HC,200,HN);
 for(let a=0;a<360;a+=10){const off=((a-head+540)%360)-180;if(Math.abs(off)>55)continue;const x=256+off*2;
  c.fillStyle='#e9ebe6';c.fillRect(x-1,HP+HC+6,2,a%30?10:16);
  if(a%30===0)text(({0:'N',90:'E',180:'S',270:'W'})[a]??String(a/10),x,HP+HC+42,26,'#f2f2ee');}
 c.fillStyle='#f39a1e';c.fillRect(254,HP+HC,4,HN);c.restore();
 d.texture.needsUpdate=true;
}

global.TackHeliCockpit={
 // Only notes what is to be replaced; nothing is made until it is first seen.
 build(T,body,mats,opts){
  const plain=body.children.filter(o=>o.isMesh&&o.material===mats.dark&&o.geometry.type==='BoxGeometry'&&o.position.x>-.5);
  return {T,body,cyclic:opts.cyclic,collective:opts.collective,detail:null,
   old:[...plain,...opts.rings,...opts.cyclic.children,...opts.collective.children]};
 },
 // s is her state, hud() the panel's numbers, mode the flying view.
 update(m,s,hud,dt,mode){
  const scene=mode?.scene,q=scene?.quality;
  // The flying camera's own place: the scene's camera still has the boat's at this point.
  const eye=mode?.camPos||scene?.camera?.position,near=mode?.cockpit||(eye&&eye.distanceTo(m.body.parent.position)<NEAR);
  const on=!!q&&q!=='low'&&q!=='minimum'&&near;
  if(!on&&!m.detail)return;
  const d=m.detail??=detail(m);
  for(const o of m.old)o.visible=!on;
  d.group.visible=d.cyclic.visible=d.collective.visible=on;
  if(!on){d.wait=REDRAW;return;}
  d.glint.visible=!!mode.cockpit;
  // Right pedal forward is a lower s.pedal.
  const way=(s.pedal||0)*.06;d.foots[0].position.x=-way;d.foots[1].position.x=way;
  // The blades' shadow passes over the cabin, sharp while they turn slowly
  // and a softer flicker at flying speed.
  const run=(s.rotorSpeed||0)/55,shade=run<.02?0:Math.pow(Math.abs(Math.cos(s.rotorAngle||0)),6)*(run<.5?.3:.16);
  d.paint.color.setScalar(1-shade);d.dials.color.setScalar(1-shade*.6);
  d.wait+=dt;if(d.wait>=REDRAW&&d.ctx){d.wait=0;draw(d,hud?.());}
 }
};
})(globalThis);
