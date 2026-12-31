/* What one sees and hears of a damaged craft: wreckage, fire, smoke, sparks,
 * the crew jumping clear, the sound of each stage and a short camera that
 * follows. The rules are in assets/simulation/damage.js. Everything here is
 * driven from one call per frame, TackDamageView.frame(scene, s, env, dt), and
 * reads the boat (SAILING_GAME.state) or the flying craft (TackAirMode). No
 * craft is named here.
 *
 * Damage is local: in a shared game it is off, for the others would not see it.
 */
(function(global){
'use strict';
const D=()=>global.TackDamage,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),rnd=(a,b)=>a+Math.random()*(b-a);
const NAMES=['','Let skade','Hård skade','Voldsomt havari'];
const WORDS={motor:['','skrammer i siden','hul i skroget: hun tager vand ind og synker','motorbrand'],
 helicopter:['','hård landing på mederne','rotoren knækkede','hun blev revet fra hinanden']};
const CAMERA_SECONDS=[0,3,7,10];
let run=null,lastTime=performance.now();

// ---- One wreck at a time -----------------------------------------------------
function begin(scene,key,card,air){
 end();const T=scene.T;
 run={scene,key,card,air,d:D().create(card),parts:[],puffs:[],people:[],group:new T.Group(),n:0,prev:null,hole:null,camera:null,hidden:[],fireAt:null,sink:0,burst:0};
 scene.scene.add(run.group);run.cloud=cloud(T,run.group,T.NormalBlending);run.glow=cloud(T,run.group,T.AdditiveBlending);
}
function end(){
 const r=run;run=null;if(!r)return;
 r.group.parent?.remove(r.group);for(const c of [r.cloud,r.glow]){c.geometry.dispose();c.material.dispose();}
 r.hole?.parent?.remove(r.hole);
 for(const o of r.hidden)o.visible=true;
 r.voice?.stop();
}

// ---- Smoke, fire and sparks: two clouds of soft dots, two draw calls ---------
const MAX_PUFFS=420,LOW_PUFFS=180;
function cloud(T,parent,blending){
 const g=new T.BufferGeometry(),make=(name,n)=>{const a=new T.BufferAttribute(new Float32Array(MAX_PUFFS*n),n).setUsage(T.DynamicDrawUsage);g.setAttribute(name,a);return a;};
 make('position',3);make('tint',4);make('size',1);g.setDrawRange(0,0);
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,blending,uniforms:{pixels:{value:700}},
  vertexShader:`attribute vec4 tint;attribute float size;uniform float pixels;varying vec4 c;
   void main(){c=tint;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=clamp(size*pixels*projectionMatrix[1][1]/max(.5,-q.z),1.,256.);}`,
  fragmentShader:`varying vec4 c;void main(){vec2 p=gl_PointCoord*2.-1.;float r=dot(p,p);if(r>1.)discard;float a=1.-r;gl_FragColor=vec4(c.rgb,c.a*a*(2.-a));}`});
 const mesh=new T.Points(g,material);mesh.frustumCulled=false;mesh.renderOrder=6;parent.add(mesh);
 return {geometry:g,material,mesh};
}
const KINDS={
 //       life  size grow rise  colour from      colour to        alpha
 smoke:{life:5,size:.7,grow:3.6,rise:1.6,from:[.05,.045,.04],to:[.22,.21,.2],alpha:.75},
 fire:{life:.7,size:.9,grow:-.5,rise:2.6,from:[1,.72,.2],to:[.85,.16,.02],alpha:.95,glow:true},
 ball:{life:1.3,size:2.2,grow:3.5,rise:2,from:[1,.66,.18],to:[.5,.08,.01],alpha:.95,glow:true},
 spark:{life:.8,size:.12,grow:0,rise:-9,from:[1,.85,.5],to:[1,.3,.05],alpha:1,glow:true},
 chip:{life:1.2,size:.14,grow:0,rise:-9,from:[.9,.9,.86],to:[.7,.7,.68],alpha:1},
 dust:{life:1.8,size:.6,grow:2.2,rise:.3,from:[.5,.45,.37],to:[.6,.57,.5],alpha:.55}
};
function puff(kind,x,y,z,vx=0,vy=0,vz=0,scale=1){
 const low=run.scene.quality==='low'||run.scene.quality==='minimum';
 if(run.puffs.length>=(low?LOW_PUFFS:MAX_PUFFS))run.puffs.shift();
 run.puffs.push({k:KINDS[kind],x,y,z,vx,vy,vz,age:0,scale});
}
function burst(kind,n,at,speed,up=1,scale=1){for(let i=0;i<n;i++){const a=rnd(0,6.283),v=rnd(.2,1)*speed;puff(kind,at[0]+rnd(-.4,.4),at[1]+rnd(-.4,.4),at[2]+rnd(-.2,.4),Math.cos(a)*v,Math.sin(a)*v,rnd(0,speed*up),scale*rnd(.7,1.3));}}
function drawPuffs(dt,wind){
 const r=run,n=[0,0];
 for(let i=r.puffs.length-1;i>=0;i--){const p=r.puffs[i];p.age+=dt;if(p.age>=p.k.life)r.puffs.splice(i,1);}
 for(const p of r.puffs){const k=p.k,t=p.age/k.life,drag=Math.exp(-dt*1.6);
  // Air takes hold: a puff ends up going with the wind; sparks and chips fall.
  if(k.rise>=0){p.vx=p.vx*drag+wind[0]*(1-drag);p.vy=p.vy*drag+wind[1]*(1-drag);p.vz=p.vz*drag+k.rise*(1-drag);}else p.vz+=k.rise*dt;
  p.x+=p.vx*dt;p.y+=p.vy*dt;p.z+=p.vz*dt;
  const c=k.glow?r.glow:r.cloud,j=n[k.glow?1:0]++,g=c.geometry,pos=g.attributes.position.array,tint=g.attributes.tint.array;
  pos[j*3]=p.x;pos[j*3+1]=p.z;pos[j*3+2]=-p.y;
  for(let q=0;q<3;q++)tint[j*4+q]=k.from[q]+(k.to[q]-k.from[q])*t;
  tint[j*4+3]=k.alpha*Math.min(1,p.age*12)*(1-t);
  g.attributes.size.array[j]=Math.max(.04,(k.size+k.grow*t)*p.scale);
 }
 [r.cloud,r.glow].forEach((c,q)=>{const g=c.geometry;g.setDrawRange(0,n[q]);for(const a of Object.values(g.attributes))a.needsUpdate=true;c.material.uniforms.pixels.value=r.scene.renderer.domElement.height/2;});
}

// ---- Wreckage ----------------------------------------------------------------
function part(mesh,p){run.group.add(mesh);D().addPart(run.parts,{mesh,...p});}
function splinters(n,at,colour,speed,up,size){
 const T=run.scene.T,mat=new T.MeshLambertMaterial({color:colour});
 for(let i=0;i<n;i++){const s=rnd(.5,1.5)*size,m=new T.Mesh(new T.BoxGeometry(s*rnd(1,2.5),s*.18,s*rnd(.4,1)),mat),a=rnd(0,6.283),v=rnd(.3,1)*speed;
  part(m,{x:at[0],y:at[1],z:at[2],vx:Math.cos(a)*v,vy:Math.sin(a)*v,vz:rnd(.3,1)*speed*up,wx:rnd(-8,8),wy:rnd(-8,8),wz:rnd(-8,8),size:s,floats:i%4!==3,drag:.4});}
}
// Cuts real pieces off a model: copies of its meshes, thrown from where they
// sit. `pick` chooses which; the biggest first, never more than `most`.
function tear(model,pick,throwAt,most=28){
 const T=run.scene.T,found=[],box=new T.Box3(),size=new T.Vector3(),mid=new T.Vector3();
 model.updateMatrixWorld(true);
 model.traverse(o=>{if(!o.isMesh||!o.visible||o.material?.transparent&&o.material.opacity<.6)return;
  box.setFromObject(o);if(box.isEmpty())return;box.getSize(size);box.getCenter(mid);const big=Math.max(size.x,size.y,size.z);
  if(big>.2&&pick(big,mid,size))found.push({o,big,at:mid.clone()});});
 found.sort((a,b)=>b.big-a.big);
 for(const f of found.slice(0,most)){
  const wrap=new T.Group(),m=f.o.clone(false);f.o.matrixWorld.decompose(m.position,m.quaternion,m.scale);m.position.sub(f.at);wrap.add(m);
  const way=throwAt(f);part(wrap,{x:f.at.x,y:-f.at.z,z:f.at.y,size:Math.min(1.2,f.big),floats:f.big<2.5&&Math.random()<.7,drag:.25,...way});
  f.o.visible=false;run.hidden.push(f.o);
 }
 return found.length;
}

// ---- People jumping clear ----------------------------------------------------
function person(T){
 const g=new T.Group(),mat=c=>new T.MeshLambertMaterial({color:c}),add=(geo,m,x,y,z)=>{const o=new T.Mesh(geo,m);o.position.set(x,y,z);g.add(o);return o;};
 const vest=mat('#e8641c'),skin=mat('#d8a582'),dark=mat('#1d2b3a');
 add(new T.CylinderGeometry(.2,.17,.55,8),vest,0,1.12,0);add(new T.SphereGeometry(.13,10,8),skin,0,1.55,0);
 for(const s of [-1,1]){add(new T.CylinderGeometry(.075,.06,.85,6),dark,0,.43,s*.11);const arm=add(new T.CylinderGeometry(.05,.04,.6,6),vest,0,1.15,s*.3);arm.rotation.x=-s*.5;g.userData['arm'+s]=arm;}
 return g;
}
function jump(from,towards,count=2){
 const T=run.scene.T;
 for(let i=0;i<count;i++){const m=person(T),a=towards+(i-(count-1)/2)*.9,far=rnd(4.5,7);run.group.add(m);
  run.people.push({m,from:[...from],to:[from[0]+Math.cos(a)*far,from[1]+Math.sin(a)*far],t:-i*.25,phase:rnd(0,6)});}
}
function movePeople(dt,world,time){
 for(const p of run.people){p.t+=dt;const k=clamp(p.t/1.1,0,1),x=p.from[0]+(p.to[0]-p.from[0])*k,y=p.from[1]+(p.to[1]-p.from[1])*k;
  const g=world.ground(x,y),sea=world.water(x,y,time),wet=g==null||g<sea,rest=wet?sea-1.18+Math.sin(time*2+p.phase)*.07:g;
  const z=p.from[2]+(rest-p.from[2])*k+Math.sin(Math.PI*k)*2.2;
  p.m.position.set(x,z,-y);p.m.rotation.set(0,Math.atan2(p.to[1]-p.from[1],p.to[0]-p.from[0]),k<1?-Math.sin(Math.PI*k)*.9:0);p.m.visible=p.t>=0;
  if(k>=1){p.m.userData.arm1.rotation.x=-1.4-Math.sin(time*5+p.phase)*.4*(wet?1:0);p.m.userData['arm-1'].rotation.x=1.4+Math.sin(time*5+p.phase+2)*.4*(wet?1:0);}
  if(k>=1&&wet&&!p.splashed){p.splashed=true;splash([x,y,sea],10,2.5);noise(.45,900,'bandpass',.5);}
 }
}

// The game's own spray. It needs a boat-like record to start from.
function splash(at,n,speed){
 const r=run,s=global.SAILING_GAME?.state;if(!r.scene.shedDrops||!s)return;const by={...s,vx:0,vy:0};
 for(let i=0;i<n;i++){const a=rnd(0,6.283),v=rnd(.3,1)*speed;r.scene.shedDrops(by,{x:at[0]+Math.cos(a)*rnd(0,1),y:at[1]+Math.sin(a)*rnd(0,1),h:at[2]+.1,vx:Math.cos(a)*v,vy:Math.sin(a)*v,vh:rnd(.6,1.5)*speed,ax:0,ay:0,strength:1,heft:1.1,life:1.8},3,.6,.03);}
}

// ---- Sound: made here, through the game's own master volume ------------------
let buffer=null;
const audio=()=>{const a=global.SAILING_GAME?.audio;return a?.ctx&&a.master?a:null;};
function noiseBuffer(ctx){
 if(buffer?.sampleRate===ctx.sampleRate)return buffer;
 buffer=ctx.createBuffer(1,ctx.sampleRate*2,ctx.sampleRate);const d=buffer.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return buffer;
}
function noise(gain,freq,type='lowpass',seconds=.4,delay=0){
 const a=audio();if(!a)return;const c=a.ctx,t=c.currentTime+delay,src=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
 src.buffer=noiseBuffer(c);src.loop=true;f.type=type;f.frequency.value=freq;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(gain,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
 src.connect(f).connect(g).connect(a.master);src.start(t,rnd(0,1.5));src.stop(t+seconds+.05);
}
function thud(gain,from,to,seconds){
 const a=audio();if(!a)return;const c=a.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();
 o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+seconds);g.gain.setValueAtTime(gain,t);g.gain.exponentialRampToValueAtTime(.0001,t+seconds);
 o.connect(g).connect(a.master);o.start(t);o.stop(t+seconds+.05);
}
const SOUND=[null,
 // A knock and a scrape.
 ()=>{thud(.5,140,60,.25);noise(.18,2200,'bandpass',.5,.02);},
 // A crack and splitting: a run of short sharp bursts.
 ()=>{thud(.9,110,38,.5);noise(.7,1500,'bandpass',.18);for(let i=0;i<9;i++)noise(rnd(.15,.45),rnd(900,4200),'bandpass',rnd(.04,.12),i*rnd(.04,.09));},
 // A blast, rumbling away.
 ()=>{thud(1,90,24,1.6);noise(1,520,'lowpass',2.6);noise(.6,3000,'highpass',.3);for(let i=0;i<20;i++)noise(rnd(.1,.35),rnd(600,3500),'bandpass',rnd(.03,.1),.2+i*rnd(.05,.12));}];
function crackle(dt){
 // Fire: a low roar and pops.
 run.burst-=dt;if(run.burst>0)return;run.burst=rnd(.05,.16);
 noise(rnd(.05,.2),rnd(1200,5000),'bandpass',rnd(.02,.07));if(Math.random()<.3)noise(.12,260,'lowpass',.7);
}

// Said a moment later, so that it follows the knock's own words and stays.
function say(text,later=900){
 const mine=run;clearTimeout(mine.words);mine.words=setTimeout(()=>{const t=document.getElementById('toast');if(run!==mine||!t)return;t.textContent=text;t.hidden=false;clearTimeout(mine.toast);mine.toast=setTimeout(()=>t.hidden=true,6000);},later);
}

// ---- Boats -------------------------------------------------------------------
function boatBlow(s,speedBefore){
 const r=run,t=s.touch,dmg=D(),mass=r.card.mass*(s.massScale||1);let blow=null;
 if(t&&t.n>r.n){r.n=t.n;const l=t.last;if(l)blow={speed:l.speed,soft:l.soft,along:t.slide||0,target:l.against,x:l.x,side:l.side,nx:l.nx,ny:l.ny};}
 // Running onto the shore or a rock: no knock is written, only the bed is met.
 const bed=!!(s.ground?.contact&&!s.ground.dockId);
 if(!blow&&bed&&!r.bed&&!s.tow){const a=Math.atan2(s.vy,s.vx);blow={speed:speedBefore,target:'stone',x:r.card.length*.35,side:1,nx:-Math.cos(a),ny:-Math.sin(a)};}
 r.bed=bed;
 if(!blow)return;
 const stage=dmg.stageFor(r.d.cls,{...blow,mass});
 if(dmg.hit(r.d,stage,{target:blow.target,x:blow.x,side:blow.side||1,nx:blow.nx,ny:blow.ny,speed:blow.speed}))boatStage(s,stage);
}
// Where the blow landed on her. The hull is found with rays from outside, so
// that the hole lies on her own skin whatever shape she has.
function skin(x,y,side){
 const r=run,T=r.scene.T,hull=r.scene.hull,half=(r.card.beam||2)/2;
 const from=hull.localToWorld(new T.Vector3(x,y,side*(half+2))),to=hull.localToWorld(new T.Vector3(x,y,0));
 const ray=new T.Raycaster(from,to.sub(from).normalize(),0,half+2),found=ray.intersectObject(hull,true).find(h=>h.object.isMesh&&h.object.visible&&!h.object.material?.transparent);
 return found?hull.worldToLocal(found.point.clone()):null;
}
function hullPoint(s){
 const r=run,d=r.d,half=(r.card.beam||2)/2,x=clamp(d.x??0,-r.card.length*.4,r.card.length*.2);
 const T=r.scene.T,hull=r.scene.hull,y=(r.card.deckY||.8)*.5;
 hull.updateWorldMatrix(true,true);
 const local=skin(x,y,d.side)||new T.Vector3(x,y,d.side*half*.85);
 return {local,world:hull.localToWorld(local.clone())};
}
// A torn hole: splintered edge and dark inside, each ring laid onto the hull.
function makeHole(at,side,size){
 const r=run,T=r.scene.T,g=new T.Group(),n=16;
 const ring=(scale,colour,out)=>{
  const points=[[0,0]];for(let i=0;i<n;i++){const a=i/n*6.283,k=(i%2?.6:1)*size*scale*(.8+.2*Math.sin(i*5.7));points.push([Math.cos(a)*k*1.4,Math.sin(a)*k*.8]);}
  const v=points.map(([dx,dy])=>{const p=skin(at.x+dx,at.y+dy,side)||new T.Vector3(at.x+dx,at.y+dy,at.z);return [p.x,p.y,p.z+out*side];});
  const geo=new T.BufferGeometry(),flat=[];for(let i=1;i<=n;i++)flat.push(...v[0],...v[i],...v[i%n+1]);
  geo.setAttribute('position',new T.Float32BufferAttribute(flat,3));
  g.add(new T.Mesh(geo,new T.MeshBasicMaterial({color:colour,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4})));
 };
 ring(1,'#b9955f',.04);ring(.7,'#0b0807',.06);
 r.hole?.parent?.remove(r.hole);r.scene.hull.add(g);r.hole=g;
}
// Long scrapes in the paint, laid onto her skin the same way.
function makeScratches(at,side){
 const r=run,T=r.scene.T,flat=[];
 for(const [dy,from,to,w] of [[.34,-.8,.55,.03],[.24,-.5,.85,.05],[.15,-.7,.25,.025]]){
  const line=[];for(let i=0;i<=8;i++){const dx=from+(to-from)*i/8,thin=w*Math.sin(Math.PI*(i+.5)/9);
   line.push([1,-1].map(k=>{const p=skin(at.x+dx,at.y+dy+dx*.07+k*thin,side)||new T.Vector3(at.x+dx,at.y+dy,at.z);return [p.x,p.y,p.z+.025*side];}));}
  for(let i=0;i<8;i++){const [a,b]=line[i],[c,d]=line[i+1];flat.push(...a,...b,...c,...b,...d,...c);}
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(flat,3));
 r.hole?.parent?.remove(r.hole);r.hole=new T.Mesh(geo,new T.MeshBasicMaterial({color:'#4a4038',side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-4}));r.scene.hull.add(r.hole);
}
function boatStage(s,stage){
 const r=run,d=r.d,at=hullPoint(s),p=[at.world.x,-at.world.z,at.world.y],out=Math.atan2(d.ny??0,d.nx??1);
 SOUND[stage]();r.camera={t:0,seconds:CAMERA_SECONDS[stage],stage,bearing:s.theta-d.side*1.35};
 say(NAMES[stage]+': '+(WORDS[d.cls]?.[stage]||'')+'. Tryk R for at starte forfra.');
 if(stage===1){makeScratches(at.local,d.side);burst('chip',26,p,3,1);burst('spark',8,p,3,1);return;}
 r.holeAt=at.local;makeHole(at.local,d.side,stage===2?.45:.6);
 burst('chip',50,p,5,1.2);splinters(stage===2?10:22,p,'#e9e6dc',stage===2?4:8,1,stage===2?.28:.42);splash(p,8,3);
 jump([s.x,s.y,p[2]+.3],out);
 if(stage===3){
  const c=Math.cos(s.theta),sn=Math.sin(s.theta),back=-r.card.length*.33;r.fireAt=back;
  const engine=[s.x+c*back,s.y+sn*back,(s.heave||0)+(r.card.deckY||.8)*.9];
  if(d.fire){burst('ball',34,engine,4,1,1.1);burst('smoke',26,engine,3,1,1.2);splinters(12,engine,'#3a2a1c',9,1.2,.35);}
 }
}
function boatFrame(scene,s,state,env,dt,world){
 const r=run,d=r.d,dmg=D();
 boatBlow(state,r.prev??0);r.prev=Math.hypot(state.vx,state.vy);
 dmg.step(d,dt);
 if(!d.stage)return;
 if(d.stage>=2){
  // The engine is dead and the way goes off her.
  const e=state.gear?.engine;if(e){e.order=0;e.shaft=0;e.rpm=0;}
  const k=Math.exp(-dt*.9);state.vx*=k;state.vy*=k;
  for(const o of [scene.sailor,...(scene.racingCrew||[]).map(c=>c.person?.group)])if(o){if(o.visible)r.hidden.push(o);o.visible=false;}
 }
 const deck=r.card.deckY||.8;
 if(d.flood>0){
  const f=d.flood*d.flood*(3-2*d.flood);
  scene.boatRoot.position.y-=f*(deck+1.1);
  scene.hull.rotation.x+=d.side*f*.35;scene.hull.rotation.z+=((d.x??0)>0?-1:1)*f*.22;
  // Full of water, she no longer keeps the sea out of her own shape.
  if(d.flood>.2)scene.waterUniforms?.hullBounds?.value.set(1e6,-1e6,0,-1e6);
  if(d.flood<.95&&Math.random()<dt*14){const q=r.holeAt?scene.hull.localToWorld(r.holeAt.clone()):scene.boatRoot.position;splash([q.x,-q.z,world.water(q.x,-q.z,s.time)],1,1.1);}
  if(d.flood>=1&&!r.gone){r.gone=true;say('Båden er gået ned. Besætningen er i sikkerhed. Tryk R for at starte forfra.');}
 }
 if(d.fire){
  const q=scene.hull.localToWorld(new scene.T.Vector3(r.fireAt??-r.card.length*.33,deck*.75,0));
  for(let i=0;i<3;i++)if(Math.random()<dt*26)puff('fire',q.x+rnd(-.5,.5),-q.z+rnd(-.5,.5),q.y+rnd(0,.3),0,0,rnd(.5,1.5),rnd(.6,1.2));
  if(Math.random()<dt*16)puff('smoke',q.x+rnd(-.3,.3),-q.z+rnd(-.3,.3),q.y+.7,0,0,1,rnd(.8,1.3));
  crackle(dt);
 }
}

// ---- Aircraft ----------------------------------------------------------------
// The craft's own crash is the way in (s.crashed, s.broken; air-helicopter.js).
// How fast she was going just before says how bad it is.
function airFrame(scene,air,env,dt,world){
 const r=run,d=r.d,s=air.s,dmg=D(),before=r.prev,model=air.model;
 const now={v:Math.hypot(s.vx,s.vy,s.vz),sink:-s.vz,crashed:!!s.crashed,onGround:!!s.onGround};
 const was=before||now;
 // Keep the speed she had before the ground took it from her.
 r.prev={...now,fast:Math.max(now.v,(was.fast||0)-30*dt)};
 let stage=0,info=null;
 const g=world.ground(s.x,s.y),sea=world.water(s.x,s.y,s.time),wet=g==null||g<sea,why=s.crashed||'';
 const target=wet?'water':/hus|tag/.test(why)?'house':/kaj|pæl/.test(why)?'quay':/bro/.test(why)?'bridge':'land';
 if(now.crashed&&!was.crashed)stage=dmg.airStage(d.cls,{speed:was.fast??was.v,broken:s.broken,crashed:true,target}),info={speed:was.fast??was.v,target};
 else if(!now.crashed&&now.onGround&&before&&!before.onGround)stage=dmg.airStage(d.cls,{speed:was.v,sink:was.sink}),info={speed:was.v,target};
 const at=[s.x,s.y,s.z];
 if(stage&&dmg.hit(d,stage,info)){
  if(stage>=2){s.broken=true;s.rotorSpeed*=.6;}
  SOUND[stage]();r.camera={t:0,seconds:CAMERA_SECONDS[stage],stage,bearing:(s.hitBearing??Math.atan2(-s.vy,-s.vx))+1.2};
  say(NAMES[stage]+': '+WORDS.helicopter[stage]+'. Tryk R for at starte forfra.');
  const floor=wet?sea:g;
  if(stage===1){burst(wet?'chip':'dust',24,[s.x,s.y,floor+.2],3,.3);}
  if(stage===2){
   burst('spark',40,[s.x,s.y,s.z+1.2],9,.6);burst(wet?'chip':'dust',26,[s.x,s.y,floor+.3],4,.5);
   // The blades fly off as whole pieces, each its own way.
   const R=r.card.rotor?.radius||3;
   tear(model.group,(big,mid)=>big>R*.55&&mid.y>s.z+.8,f=>{const a=rnd(0,6.283);return {vx:s.vx*.3+Math.cos(a)*rnd(7,14),vy:s.vy*.3+Math.sin(a)*rnd(7,14),vz:rnd(2,6),wx:rnd(-3,3),wy:rnd(8,16),wz:rnd(-3,3),floats:true,drag:.5};},6);
   splinters(10,[s.x,s.y,s.z+1.3],'#2c3236',9,.7,.3);
  }
  if(stage===3){
   const mid=new scene.T.Vector3(s.x,s.z,-s.y),speed=Math.min(18,info.speed);
   tear(model.group,()=>true,f=>{const away=f.at.clone().sub(mid),a=Math.atan2(-away.z,away.x)+rnd(-.5,.5),v=rnd(3,6)+speed*.25;
    return {vx:s.vx*.35+Math.cos(a)*v,vy:s.vy*.35+Math.sin(a)*v,vz:rnd(2,8)+away.y*2,wx:rnd(-9,9),wy:rnd(-9,9),wz:rnd(-9,9)};},34);
   model.group.visible=false;r.hidden.push(model.group);
   splinters(14,at,'#b9c2c6',12,.9,.3);burst('spark',60,at,12,.7);burst(wet?'chip':'dust',30,[s.x,s.y,floor+.4],6,.6,1.6);
   if(d.fire){burst('ball',40,[s.x,s.y,floor+1],5,.8,1.4);burst('smoke',34,[s.x,s.y,floor+1],4,1,1.5);r.fireAt=[s.x,s.y,floor+.4];}
  }
  if(wet&&stage>1)splash([s.x,s.y,sea],30,6);
  if(stage>1)jump([s.x,s.y,Math.max(s.z,floor+.5)],Math.atan2(-s.vy,-s.vx)+rnd(-.6,.6));
 }
 dmg.step(d,dt);
 if(d.stage===1&&d.t<8){
  // Splayed skids: she sits low and a little askew.
  const k=Math.min(1,d.t*6);model.body.position.y-=.09*k;model.body.rotation.z+=.035*k;model.body.rotation.x+=.02*k;
 }else if(d.stage===1){model.body.position.y-=.09;model.body.rotation.z+=.035;model.body.rotation.x+=.02;}
 if(d.stage>=2){model.head&&(model.head.visible=false);for(const arm of model.arms||[])arm.visible=false;}
 if(d.fire&&r.fireAt&&d.t<30){
  const q=r.fireAt,fade=clamp((30-d.t)/10,0,1);
  for(let i=0;i<4;i++)if(Math.random()<dt*22*fade)puff('fire',q[0]+rnd(-.8,.8),q[1]+rnd(-.8,.8),q[2]+rnd(0,.4),0,0,rnd(.5,1.8),rnd(.7,1.4));
  if(Math.random()<dt*14*fade)puff('smoke',q[0]+rnd(-.5,.5),q[1]+rnd(-.5,.5),q[2]+1.2,0,0,1.2,rnd(1,1.6));
  if(fade>0)crackle(dt);
 }
}

// ---- The camera that follows -------------------------------------------------
function follow(scene,target,length,dt,world){
 const c=run.camera;if(!c)return;c.t+=dt;if(c.t>c.seconds){run.camera=null;return;}
 const T=scene.T,cam=scene.camera,far=clamp(length*1.6+(c.stage===3?6:3),9,24),a=c.bearing+c.t*.14;
 const want=new T.Vector3(target.x+Math.cos(a)*far,target.y+far*.36,target.z-Math.sin(a)*far);
 want.y=Math.max(want.y,Math.max(world.water(want.x,-want.z,c.t),world.ground(want.x,-want.z)??-99)+1.4);
 // It swings out from where the helm's camera was, and back again at the end.
 const k=Math.min(1,c.t/.7,(c.seconds-c.t)/.8),s=k*k*(3-2*k),eye=cam.position.clone().lerp(want,s);
 const look=new T.Vector3(0,0,-1).applyQuaternion(cam.quaternion).multiplyScalar(cam.position.distanceTo(target)).add(cam.position).lerp(target.clone().setY(target.y+.6),s);
 cam.position.copy(eye);cam.up.set(0,1,0);cam.lookAt(look);cam.updateMatrixWorld(true);
}

// ---- One call a frame --------------------------------------------------------
const boatWorld=(scene,env,s)=>({water:(x,y,t)=>scene.P.waveHeightAt(x,y,t??s.time,env),ground:(x,y)=>{const h=global.SailingWorld?.heightAt?.(x,y);return h>.05?h:null;}});
function frame(scene,s,env){
 const dmg=D();if(!dmg||!scene?.T)return;
 // Real time between frames: the scene's own dt is zero on a paused picture.
 const now=performance.now(),dt=global.SAILING_GAME?.paused?0:Math.min(.1,(now-lastTime)/1000);lastTime=now;
 const air=global.TackAirMode?.active?global.TackAirMode.mode:null;
 const key=air?air.s:global.SAILING_GAME?.state;if(!key)return;
 if(!dmg.enabled()||global.FriVindLobby?.fleet?.inWorld){end();return;}
 const card=air?air.s.card:global.SailingBoats.get(key.boatId);
 if(!dmg.CLASSES[dmg.classOf(card)]?.ready){end();return;}
 if(!run||run.key!==key||run.scene!==scene){if(air&&!air.model)return;begin(scene,key,card,!!air);run.n=air?0:key.touch?.n||0;}
 const world=air?air.world:boatWorld(scene,env,s),r=run;
 if(air)airFrame(scene,air,env,dt,world);else boatFrame(scene,s,key,env,dt,world);
 if(!r.d.stage)return;
 let wind=[0,0];try{const w=scene.P.windAt(key.x,key.y,key.time||s.time,env,3);wind=[w.vx,w.vy];}catch{}
 dmg.stepParts(r.parts,world,dt,s.time,wind);
 for(const p of r.parts){p.mesh.position.set(p.x,p.z,-p.y);p.mesh.rotation.set(p.rx,p.ry,p.rz);
  if(p.splash){if(p.splash>3)splash([p.x,p.y,world.water(p.x,p.y,s.time)],Math.min(5,p.splash|0),Math.min(5,p.splash*.4));p.splash=0;}}
 for(const m of r.group.children.slice())if(!r.parts.some(p=>p.mesh===m)&&!r.people.some(p=>p.m===m)&&!m.isPoints)r.group.remove(m);
 movePeople(dt,world,s.time);drawPuffs(dt,wind);
 follow(scene,air?air.model.group.position.clone():scene.boatRoot.position.clone().setY(Math.max(0,scene.boatRoot.position.y)),card.length||8,dt,world);
}

// R puts a damaged boat back as new (a flying craft has its own R).
global.addEventListener?.('keydown',e=>{
 if(e.code!=='KeyR'||e.repeat||global.TackAirMode?.active||!run?.d.stage||e.target?.closest?.('input,textarea,select'))return;
 e.stopImmediatePropagation();e.preventDefault();end();document.getElementById('restartButton')?.click();
},true);

// The switch in the settings.
function setting(){
 const near=document.getElementById('cameraResponse')?.closest('.setting');if(!near||document.getElementById('damageOn'))return;
 const row=document.createElement('div');row.className='setting';
 row.innerHTML='<label for="damageOn">Skader ved sammenstød <input type="checkbox" id="damageOn"></label><small>Slå fra, hvis båden altid skal være hel</small>';
 near.after(row);const box=row.querySelector('input');box.checked=D().enabled();box.onchange=()=>D().setEnabled(box.checked);
}
if(global.document)document.readyState==='loading'?document.addEventListener('DOMContentLoaded',setting):setting();

global.TackDamageView={frame,end,get run(){return run;}};
})(globalThis);
