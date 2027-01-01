/* Short-lived foam patches emitted from steep or depth-limited wave crests. */
(function(root){
  'use strict';
  const LIMIT=80;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const smooth=x=>{const q=clamp(x,0,1);return q*q*(3-2*q);};
  function hash(x,y){const h=Math.sin(x*127.1+y*311.7)*43758.5453;return h-Math.floor(h);}
  class BreakingFoam{
    constructor(scene){
      this.scene=scene;
      const T=scene.T,geometry=new T.BufferGeometry();
      geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(LIMIT*18),3).setUsage(T.DynamicDrawUsage));
      geometry.setAttribute('shape',new T.BufferAttribute(new Float32Array(LIMIT*24),4).setUsage(T.DynamicDrawUsage));
      const material=new T.ShaderMaterial({uniforms:{...scene.waterUniforms,foamPattern:{value:scene.hullWater.texture}},side:T.DoubleSide,transparent:true,depthWrite:false,
        vertexShader:`uniform float time,sea;attribute vec4 shape;varying vec4 foamShape;varying vec3 foamWorld;varying float distanceToEye;${scene.waveShader}
          ${root.SailingHullWater.waveShader}
          void main(){foamShape=shape;vec4 p=modelMatrix*vec4(position,1.);p.y=wave(p.xz).x+contactWave(p.xz).x;foamWorld=p.xyz;p.y+=.033;
          distanceToEye=distance(cameraPosition,p.xyz);gl_Position=projectionMatrix*viewMatrix*p;}`,
        fragmentShader:`uniform float fogDensity;uniform sampler2D foamPattern;varying vec4 foamShape;varying vec3 foamWorld;varying float distanceToEye;
          ${scene.hullMask}
          // A crest that breaks against the side leaves no foam down in the cockpit.
          void main(){if(maskHull(foamWorld))discard;vec2 onWater=foamWorld.xz;vec3 lace=texture2D(foamPattern,onWater*.43+foamShape.w).rgb,fine=texture2D(foamPattern,onWater*1.31+lace.rg*.2).rgb;
            float specks=.42*lace.r+.30*fine.r+.28*fine.g;
            float edge=1.-smoothstep(.42,.96,length(foamShape.xy)+1.5*(specks-.5));
            float holes=smoothstep(.36,.62,specks);
            // A dinghy's streak (negative seed) is too narrow to be torn into holes.
            if(foamShape.w<0.){edge=1.-smoothstep(.45,1.,length(foamShape.xy)+.6*(specks-.5));holes=.3+.7*holes;
              // Drawn out along her: thin threads of white with water between.
              holes*=smoothstep(.34,.62,texture2D(foamPattern,vec2(foamShape.x*.22,foamShape.y*.9)+fract(foamShape.w*.137)).r);}
            float alpha=min(1.,edge*holes*foamShape.z)*exp(-pow(distanceToEye*fogDensity,2.));
            gl_FragColor=vec4(vec3(.68,.79,.73)*(.84+.16*specks),alpha);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`});
      this.mesh=scene.mesh(geometry,material);
      this.mesh.name='World-space breaking wave foam';
      this.mesh.frustumCulled=false;this.mesh.renderOrder=2;
      this.patches=[];this.recent=new Map();this.last=-Infinity;this.index=0;
      geometry.setDrawRange(0,0);
    }
    impact(hit,time,energy,shape){
      if(this.patches.length>=LIMIT)return;
      this.patches.push({x:hit.x,y:hit.y,time,life:1.1+Math.min(.8,energy),length:.28+energy*.52,width:.18+energy*.32,
        angle:Math.atan2(hit.dirX,hit.dirY),noise:time*21,strength:clamp(energy*.48,.13,.68),vx:hit.driftX,vy:hit.driftY,...shape});
    }
    update(state,env,reset){
      const time=state.time,scene=this.scene,P=scene.P;
      if(reset||time<this.last){this.patches.length=0;this.recent.clear();this.last=-Infinity;this.index=0;}
      this.patches=this.patches.filter(p=>time-p.time<p.life);
      const windSea=(env.chop??0)>.3&&(env.speed??0)>.15;
      if(scene.graphicsProfile.ambientFoam&&time-this.last>(.14+.13*scene.cpuDetail)&&(state.seaState>.14||windSea)){
        this.last=time;
        const step=3.8,ix=Math.round(state.x/step),iy=Math.round(state.y/step);
        const radius=scene.graphicsProfile.id==='balanced'?9:13;
        const lane=this.index++%3;
        for(const [key,t] of this.recent)if(time-t>5)this.recent.delete(key);
        for(let j=-radius;j<=radius;j++)for(let i=-radius;i<=radius;i++){
          if((i+j+3*radius)%3!==lane||i*i+j*j>radius*radius)continue;
          const u=ix+i,v=iy+j,random=hash(u,v);
          if(random>.58||this.patches.length>=LIMIT)continue;
          const key=u+','+v;
          if(time-(this.recent.get(key)??-100)<2.9)continue;
          const x=step*(u+random*.53),y=step*(v+hash(v,u)*.53),depth=root.SailingWaterDepth.sample(x,y).depth;
          if(depth<=.30)continue;
          const wave=P.waveAt(x,y,time,env);
          if(wave.height<.075||wave.curvature<.020)continue;
          const slope=Math.hypot(wave.dx,wave.dy);
          const coast=depth<2.8&&wave.height>.20*depth&&slope>.070;
          const crest=wave.height>.20&&wave.curvature>.036&&slope>.14;
          const smallCrest=windSea&&wave.curvature>.13&&slope>.13;
          if(!coast&&!crest&&!smallCrest)continue;
          const wind=P.windAt(x,y,time,env);
          const shortPatch=!coast&&!crest;
          if(!coast&&wind.speed<(shortPatch?10:7.5))continue;
          const strength=coast?.61:clamp((slope-.122)*3.7,.19,.72);
          const size=shortPatch?.55:1;
          this.recent.set(key,time);
          this.patches.push({x,y,time,life:(1.6+random*2.2)*(.65+.35*size),length:(1.05+random*.98+strength*.7)*size,width:(.23+random*.25)*size,
            angle:Math.atan2(wave.dx,wave.dy)+(random-.5)*.22,noise:random*81,strength,vx:.29*wave.waterVx+.010*wind.vx,vy:.29*wave.waterVy+.010*wind.vy});
        }
      }
      // The hulls' waves where they break on a shore or dash on a quay
      // (boat-water.js breakers()): the same for every boat's wake.
      const water=root.SailingWater?.current;
      if(water?.breakers&&scene.graphicsProfile.ambientFoam&&time-(this.lastBreak??-1)>.12){
        this.lastBreak=time;
        if(this.recent.size>300)for(const [key,t] of this.recent)if(time-t>5)this.recent.delete(key);
        for(const b of water.breakers(scene.graphicsProfile.id==='balanced'?12:18)){
          const key='b'+Math.round(b.x/1.5)+','+Math.round(b.y/1.5);
          if(time-(this.recent.get(key)??-100)<.9)continue;
          this.recent.set(key,time);
          // A line of white along the shore, across the way the water runs,
          // as a wake comes in on stones: two or three patches to a crest.
          for(let n=0;n<2+(b.strength>.5);n++){
            if(this.patches.length>=LIMIT)break;
            const random=hash(b.x+n*7.1,b.y),along=(n-.5-.5*(b.strength>.5))*1.6;
            this.patches.push({x:b.x+b.dirY*along,y:b.y-b.dirX*along,time:time+n*.07,life:1.8+b.strength*2,length:1.1+b.strength*1.6+random*.5,width:.4+b.strength*.55,
              angle:Math.atan2(b.dirX,b.dirY)+(random-.5)*.3,noise:random*81,strength:.42+.4*b.strength,vx:.3*b.dirX,vy:.3*b.dirY});
          }
          // On a wall the crest runs up to about twice its height and the top
          // is thrown off: sqrt(2 g 2a) upwards, some 2 m/s for a 10 cm wake.
          // The drops fall back seaward, off the face of the quay. Most of it
          // goes up as torn sheets, not single drops, whatever boat is sailed.
          if(b.wall&&scene.shedDrops&&state){
            const up=Math.sqrt(4*9.81*b.height),h=P.waveHeightAt(b.x,b.y,time,env)+(root.SailingWater?.current?.heightAt(b.x,b.y)||0);
            scene.shedDrops({...state,theta:Math.atan2(-b.dirX,b.dirY),vx:0,vy:0},{x:b.x-b.dirX*.2,y:b.y-b.dirY*.2,h,vx:-b.dirX*.6*up,vy:-b.dirY*.6*up,vh:up,
              ax:0,ay:0,strength:clamp(b.strength,.3,1),drops:false,puffs:.7,heft:1.1,fall:2.5,life:1.2},10+24*b.strength,1.6,.1);
          }
        }
      }
      const g=this.mesh.geometry,pos=g.attributes.position.array,shape=g.attributes.shape.array;
      let vertex=0;
      for(const p of this.patches){
        const age=time-p.time,progress=age/p.life;
        const alpha=p.strength*smooth(age/.17)*(1-smooth(progress));
        const x=p.x+age*p.vx,y=p.y+age*p.vy,w=p.width*(1+progress*.85),l=p.length*(1+progress*.43);
        const si=Math.sin(p.angle),co=Math.cos(p.angle),ox=co*l,oy=-si*l,tx=si*w,ty=co*w;
        for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]){
          pos[3*vertex]=x+u*ox+v*tx;pos[3*vertex+1]=0;pos[3*vertex+2]=-(y+u*oy+v*ty);
          shape[4*vertex]=u;shape[4*vertex+1]=v;shape[4*vertex+2]=alpha;shape[4*vertex+3]=p.noise;
          vertex++;
        }
      }
      g.setDrawRange(0,vertex);
      g.attributes.position.needsUpdate=g.attributes.shape.needsUpdate=true;
    }
  }
  root.SailingBreakingFoam=BreakingFoam;
})(globalThis);
