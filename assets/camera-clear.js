/* The cameras outside keep the boat in sight when a house, a quay, trees or a
 * moored boat come between. Two ways, chosen with ?kamera=a or ?kamera=b:
 * a) the eye draws in and swings round to the clearer side, and only rises as
 *    the last resort, never so high that the horizon leaves the picture;
 * b) the eye stays where it is, and what stands before the boat is thinned out
 *    in a round window about her.
 * What stands in the way is kept as a map of heights, two metres to a square,
 * made once from the meshes that are drawn, a little at a time. A look a dozen
 * times a second along a few lines through that map is all it costs; no rays are
 * cast against the meshes. */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t);
const SOLID=/^(Bygninger og kajer|Huse i .*|Pæle og fortøjede både|Udstyr, kviste og biler|Skov samlet|Skov og hegn|slip-works)$/,CROWNS='Trækroner i havnen';
const CELL=2,SIZE=32,NONE=-32768;
// How often the view is looked over, how long it must be free before the eye
// goes back, and how long a frame may be kept for the map.
const TICK=1/12,WAIT=.9,BUDGET=.7,NEAR=260;
// The steps of a): drawn in, swung aside (radians) and, at the very last, raised.
const WAYS=[];
for(const rise of [0,.5,1])for(const pull of [0,.2,.35,.45])for(const turn of [0,-.5,.5,-1,1,-1.5,1.5])
  WAYS.push({pull,turn,rise,cost:rise*10+pull*.8+Math.abs(turn)*.7});
WAYS.sort((a,b)=>a.cost-b.cost);
// How much of what stands in the window of b) is let through.
const KEPT=.3;
// Nearer to her than this nothing is in the way: a bridge over her head.
const SKIP=1.5;

class CameraClear{
  constructor(){
    this.tiles=new Map();this.ground=new Map();this.seen=new WeakSet();this.queue=[];this.at=0;this.scan=0;this.tick=0;this.t=0;this.free=0;this.mode=null;
    this.sweep=0;this.variant=new URLSearchParams(global.location?.search||'').get('kamera')==='b'?'b':'a';
  }
  // ---- The map of what stands ------------------------------------------------
  tile(map,i,j){const k=(i+32768)*65536+j+32768;let t=map.get(k);if(!t)map.set(k,t=new Int16Array(SIZE*SIZE).fill(NONE));return t;}
  put(x,z,h){
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL),t=this.tile(this.tiles,i>>5,j>>5),n=(j&31)*SIZE+(i&31),d=Math.round(h*10);
    if(d>t[n])t[n]=d;
  }
  // The height of what stands at x, z of the scene: houses and the like, or the ground.
  height(x,z){
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL),n=(j&31)*SIZE+(i&31),key=((i>>5)+32768)*65536+(j>>5)+32768,built=this.tiles.get(key);
    const land=this.tile(this.ground,i>>5,j>>5);
    let h=land[n];if(h===NONE)h=land[n]=Math.round(global.SailingWorld.shownHeight(CELL*(i+.5),-CELL*(j+.5))*10);
    return (built&&built[n]>h?built[n]:h)/10;
  }
  // Only what is built or grown at x, z, not the ground: -Infinity where nothing stands.
  built(x,z){
    const i=Math.floor(x/CELL),j=Math.floor(z/CELL),key=((i>>5)+32768)*65536+(j>>5)+32768,t=this.tiles.get(key);
    const h=t?t[(j&31)*SIZE+(i&31)]:NONE;return h===NONE?-Infinity:h/10;
  }
  triangle(ax,ay,az,bx,by,bz,cx,cy,cz){
    const area=(bx-ax)*(cz-az)-(cx-ax)*(bz-az);if(Math.abs(area)<.1)return;
    const i0=Math.ceil(Math.min(ax,bx,cx)/CELL-.5),i1=Math.floor(Math.max(ax,bx,cx)/CELL-.5),j0=Math.ceil(Math.min(az,bz,cz)/CELL-.5),j1=Math.floor(Math.max(az,bz,cz)/CELL-.5);
    if(i1-i0>100||j1-j0>100)return;
    for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){
      const x=CELL*(i+.5),z=CELL*(j+.5),v=((x-ax)*(cz-az)-(cx-ax)*(z-az))/area,w=((bx-ax)*(z-az)-(x-ax)*(bz-az))/area;
      if(v>=-.001&&w>=-.001&&v+w<=1.001)this.put(x,z,ay+(by-ay)*v+(cy-ay)*w);
    }
  }
  // Crowns of the trees are round things, one for each instance.
  crowns(mesh){
    const e=mesh.instanceMatrix.array,w=mesh.matrixWorld.elements;
    for(let n=0;n<mesh.count;n++){
      const o=n*16,x=e[o+12]+w[12],y=e[o+13]+w[13],z=e[o+14]+w[14],wide=Math.hypot(e[o],e[o+1],e[o+2]),tall=Math.hypot(e[o+4],e[o+5],e[o+6]);
      if(!mesh.geometry.boundingSphere)mesh.geometry.computeBoundingSphere();
      const size=mesh.geometry.boundingSphere.radius,r=Math.max(1,.8*wide*size);
      for(let dx=-r;dx<=r;dx++)for(let dz=-r;dz<=r;dz++)if(dx*dx+dz*dz<=r*r)this.put(x+dx,z+dz,y+tall*size*.8);
    }
  }
  // New meshes near the boat are taken into the map, within a small share of each frame.
  learn(scene,x,z,dt,all){
    if((this.scan-=dt)<=0||all){
      this.scan=.5;
      for(const root of [scene.coast,scene.scene.getObjectByName('slipway')])root?.traverse(mesh=>{
        if(!mesh.isMesh||!mesh.geometry.attributes.position?.count||this.seen.has(mesh.geometry)||!(SOLID.test(mesh.name)||mesh.name===CROWNS))return;
        const g=mesh.geometry;if(!g.boundingSphere)g.computeBoundingSphere();
        mesh.updateWorldMatrix(true,false);const c=g.boundingSphere.center.clone().applyMatrix4(mesh.matrixWorld);
        if(mesh.name!==CROWNS&&Math.hypot(c.x-x,c.z-z)-g.boundingSphere.radius>NEAR)return;
        this.seen.add(mesh.geometry);if(mesh.name===CROWNS)this.crowns(mesh);else this.queue.push(mesh);
      });
    }
    if(!this.queue.length)return;
    const end=performance.now()+BUDGET;
    do{
      const mesh=this.queue[0],g=mesh.geometry,p=g.attributes.position,index=g.index,m=mesh.matrixWorld.elements,total=(index?index.count:p.count)/3;
      const world=this.corners??=new Float64Array(9);
      for(const stop=Math.min(total,this.at+400);this.at<stop;this.at++){
        for(let k=0;k<3;k++){
          const v=index?index.getX(this.at*3+k):this.at*3+k,px=p.getX(v),py=p.getY(v),pz=p.getZ(v);
          world[k*3]=m[0]*px+m[4]*py+m[8]*pz+m[12];world[k*3+1]=m[1]*px+m[5]*py+m[9]*pz+m[13];world[k*3+2]=m[2]*px+m[6]*py+m[10]*pz+m[14];
        }
        this.triangle(world[0],world[1],world[2],world[3],world[4],world[5],world[6],world[7],world[8]);
      }
      if(this.at>=total){this.queue.shift();this.at=0;}
    }while(this.queue.length&&performance.now()<end);
  }
  // ---- The view --------------------------------------------------------------
  // Whether anything stands on the line from the boat out to the eye. What she
  // is under or right against does not count.
  blocked(cx,cy,cz,ex,ey,ez,spare){
    const dx=ex-cx,dy=ey-cy,dz=ez-cz,long=Math.hypot(dx,dy,dz);
    if(long<SKIP+1)return false;
    const step=Math.max(1.2,(long-SKIP)/56);
    for(let d=SKIP;d<long;d+=step){const q=d/long;if(this.height(cx+dx*q,cz+dz*q)>cy+dy*q-spare)return true;}
    return this.height(ex,ez)>ey-spare-.4;
  }
  // How many of five looks from the eye are stopped: at her middle, her bow and
  // her stern, and from a little to each side, so that a corner is met before it
  // covers her.
  hidden(c,p,boat,spare){
    const dx=p.x-c.x,dz=p.z-c.z,flat=Math.hypot(dx,dz)||1,x=-dz/flat*1.3,z=dx/flat*1.3,y=c.y-boat.low,fx=boat.fx*boat.half,fz=boat.fz*boat.half;
    return +this.blocked(c.x,y,c.z,p.x,p.y,p.z,spare)+this.blocked(c.x+fx,y,c.z+fz,p.x,p.y,p.z,spare)+this.blocked(c.x-fx,y,c.z-fz,p.x,p.y,p.z,spare)
      +this.blocked(c.x,c.y,c.z,p.x+x,p.y,p.z+z,spare)+this.blocked(c.x,c.y,c.z,p.x-x,p.y,p.z-z,spare);
  }
  // The eye for one way of standing: written into out.
  place(c,arm,way,out){
    const e=arm.height+(Math.max(arm.height,arm.highest)-arm.height)*way.rise;
    const r=Math.max(Math.min(arm.long,arm.least),arm.long*(1-way.pull)),flat=Math.cos(e)*r,cos=Math.cos(way.turn),sin=Math.sin(way.turn);
    return out.set(c.x+(arm.x*cos-arm.z*sin)*flat,c.y+Math.sin(e)*r,c.z+(arm.z*cos+arm.x*sin)*flat);
  }
  // What a way costs: what it hides of her weighs far more than how far it moves.
  price(c,arm,boat,way,spare,out){return way.cost+8*this.hidden(c,this.place(c,arm,way,out),boat,spare);}
  // The best way, with a liking for the one we are on, so that the eye does not
  // hop from side to side. To go back towards the usual place it must be free
  // with room to spare.
  search(c,arm,boat,out){
    const now=this.goal;let best=null,score=Infinity;
    for(const way of WAYS){
      if(way.cost>=score)break;
      const sum=this.price(c,arm,boat,way,way.cost<now.cost-1e-6?.7:.2,out)+.35*Math.abs(way.turn-now.turn)+.3*Math.abs(way.pull-now.pull);
      if(sum<score){best=way;score=sum;}
    }
    return best;
  }
  // a) Moves the camera that has been set for this frame.
  move(scene,c,boat,dt,jump){
    const {camera}=scene,dx=camera.position.x-c.x,dy=camera.position.y-c.y,dz=camera.position.z-c.z,flat=Math.hypot(dx,dz),long=Math.hypot(flat,dy);
    if(flat<.5||long<2)return false;
    // The steepest the eye may look down and still have the horizon in the top
    // third, and how high it may then stand with the boat above the panel.
    const half=Math.tan(camera.fov*Math.PI/360),most=Math.atan(.8*half),fewest=Math.atan(.34*half);
    const arm=this.arm??={};arm.x=dx/flat;arm.z=dz/flat;arm.long=long;arm.height=Math.asin(clamp(dy/long,-1,1));
    arm.highest=most+Math.atan(.45*half);arm.least=Math.max(7,boat.size*2.4);
    const out=this.out??=c.clone(),state=this.state;
    if((this.tick-=dt)<=0){
      this.tick=TICK;const found=this.search(c,arm,boat,out);
      if(found===this.goal)this.free=0;
      else if(found.cost>this.goal.cost-1e-6){
        if(this.price(c,arm,boat,found,.2,out)<this.price(c,arm,boat,this.goal,.2,out)-.5){this.goal=found;this.free=0;}
      }else if((this.free+=TICK)>=WAIT){this.goal=found;this.free=0;}
      if(jump)Object.assign(state,{pull:this.goal.pull,turn:this.goal.turn,rise:this.goal.rise});
    }
    // Damped springs: they set off gently and settle without passing the mark.
    const goal=this.goal,back=goal.cost<state.pull*.8+Math.abs(state.turn)*.7+state.rise*10-.01,step=Math.min(dt,.05);
    for(const key of ['pull','turn','rise']){
      const w=back?1.5:key==='turn'?2.6:4,k=1+w*step+.48*w*w*step*step+.235*w*w*w*step*step*step,gap=state[key]-goal[key],push=(this.speed[key]+w*gap)*step;
      this.speed[key]=(this.speed[key]-w*push)/k;state[key]=goal[key]+(gap+push)/k;
    }
    const changed=clamp((state.pull+Math.abs(state.turn)+state.rise)*3,0,1);
    this.t=changed;
    if(changed<.01&&!goal.cost){this.t=state.pull=state.turn=state.rise=0;return false;}
    // Turn the look with the eye, lean it towards the boat, and keep it level
    // enough for the horizon.
    const ahead=camera.getWorldDirection(this.aim??=c.clone());
    let yaw=Math.atan2(ahead.z,ahead.x),pitch=-Math.asin(clamp(ahead.y,-1,1));
    this.place(c,arm,state,camera.position);
    const to=Math.atan2(c.z-camera.position.z,c.x-camera.position.x),lean=ease(changed);
    yaw+=state.turn;yaw+=Math.atan2(Math.sin(to-yaw),Math.cos(to-yaw))*lean;
    const down=Math.atan2(camera.position.y-c.y,Math.hypot(camera.position.x-c.x,camera.position.z-c.z));
    // A view from high above, as the overview, keeps its own pitch.
    if(pitch<=most)pitch=mix(pitch,clamp(down-.13,fewest,most),lean);
    const level=Math.cos(pitch);
    camera.lookAt(ahead.set(Math.cos(yaw)*level,-Math.sin(pitch),Math.sin(yaw)*level).add(camera.position));
    return true;
  }
  // b) The camera is left as it is; a window is opened in what stands before her.
  see(scene,c,boat,dt){
    const {camera}=scene,e=camera.position,u=this.uniforms??={clearEye:{value:e.clone()},clearBoat:{value:c.clone()},clearReach:{value:1},clearFloor:{value:0},clearOpen:{value:0}};
    u.clearEye.value.copy(e);u.clearBoat.value.copy(c);u.clearReach.value=clamp(boat.size*1.4,3.2,16);u.clearFloor.value=c.y-(boat.driven?.45:1.3);
    if((this.tick-=dt)<=0){
      this.tick=TICK;
      const hidden=this.hidden(c,e,boat,this.open?.5:.15)>0;
      if(hidden){this.open=true;this.free=0;}else if((this.free+=TICK)>=WAIT)this.open=false;
    }
    const step=Math.min(dt,.05),open=u.clearOpen.value=clamp(u.clearOpen.value+(this.open?step*4:-step*2),0,1);
    this.t=open;this.thin(scene,open>0,dt);
    return false;
  }
  // While the window is open the things of the shore are drawn with materials
  // that have it; otherwise with their own, at no cost at all.
  thin(scene,on,dt=0){
    const thinned=this.thinned??=new Map();
    if(!on){
      for(const [mesh,[own,cut]] of thinned)if(mesh.material===cut)mesh.material=own;
      thinned.clear();return;
    }
    // Looked through again twice a second: new things come, and the graphics
    // settings may hand a mesh another material.
    if((this.sweep-=dt)>0&&thinned.size)return;
    this.sweep=.5;
    for(const root of [scene.coast,scene.scene.getObjectByName('slipway')])root?.traverse(mesh=>{
      if(!mesh.isMesh||thinned.get(mesh)?.[1]===mesh.material)return;
      const own=mesh.material,cut=Array.isArray(own)?own.map(m=>this.cut(m)):this.cut(own);
      if(cut!==own){thinned.set(mesh,[own,cut]);mesh.material=cut;}
    });
  }
  cut(own){
    if(!own||!(own.isMeshStandardMaterial||own.isMeshLambertMaterial||own.isMeshPhongMaterial||own.isMeshBasicMaterial))return own;
    const cuts=this.cuts??=new WeakMap();let made=cuts.get(own);if(made)return made;
    made=own.clone();cuts.set(own,made);
    const uniforms=this.uniforms;
    made.onBeforeCompile=function(shader,renderer){
      own.onBeforeCompile.call(this,shader,renderer);
      Object.assign(shader.uniforms,uniforms);
      shader.vertexShader='varying vec3 clearAt;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
      vec4 clearWorld=vec4(transformed,1.0);
      #ifdef USE_INSTANCING
      clearWorld=instanceMatrix*clearWorld;
      #endif
      clearAt=(modelMatrix*clearWorld).xyz;`);
      shader.fragmentShader=`varying vec3 clearAt;
      uniform vec3 clearEye,clearBoat;uniform float clearReach,clearFloor,clearOpen;
      `+shader.fragmentShader.replace('void main() {',`void main() {
      {
        vec3 line=clearBoat-clearEye,from=clearAt-clearEye;
        float along=dot(from,line)/dot(line,line);
        if(along>0.0&&along<1.0-0.5*clearReach/length(line)&&clearAt.y>clearFloor){
          float wide=length(from-line*along)/(clearReach*along);
          float keep=mix(1.0,mix(${KEPT},1.0,smoothstep(0.75,1.15,wide)),clearOpen);
          vec2 pixel=floor(gl_FragCoord.xy);
          if(keep<1.0&&fract(52.9829189*fract(dot(pixel,vec2(0.06711056,0.00583715))))>keep)discard;
        }
      }`);
    };
    const key=own.customProgramCacheKey();made.customProgramCacheKey=()=>'clear:'+key;
    return made;
  }
  // Not wanted now, as from on board.
  off(){if(this.uniforms)this.uniforms.clearOpen.value=0;this.open=false;this.thin(null,false);this.t=0;this.mode=null;}
  // `centre` is what the camera must see, `skip` how far from there things may
  // stand without being in the way. True if the camera was moved.
  apply(scene,centre,size,dt,reset,mode,heading,driven){
    const boat=this.boat??={};boat.size=size;boat.fx=Math.cos(heading);boat.fz=-Math.sin(heading);boat.half=size*(driven?.8:.65);boat.low=driven?0:.5;boat.driven=driven;
    this.learn(scene,centre.x,centre.z,dt,false);
    const jump=reset||mode!==this.mode||!this.last||Math.hypot(centre.x-this.last.x,centre.z-this.last.z)>25;
    this.mode=mode;(this.last??=centre.clone()).copy(centre);
    if(jump){this.goal=WAYS[0];this.state={pull:0,turn:0,rise:0};this.speed={pull:0,turn:0,rise:0};this.free=0;this.tick=0;this.t=0;}
    return this.variant==='b'?this.see(scene,centre,boat,dt):this.move(scene,centre,boat,dt,jump);
  }
}
global.TackCameraClear=CameraClear;
})(globalThis);
