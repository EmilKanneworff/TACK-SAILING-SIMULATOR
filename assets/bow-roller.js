/* The white roll of water along the side of a boat that is driven hard.
 *
 * Every station of the hull throws water up and out (SpraySheet.launch). The
 * boat runs on, so at a station further aft one sees the water that the ones
 * ahead of it threw a moment ago: it has risen, turned over and come down
 * again. The highest of those parcels is the crest of the roll, and how far
 * they have flown is how far it stands from the side. Nothing here is chosen
 * for a certain boat. A fine bow at walking pace has no roll at all. */
(function(root){
'use strict';
const G=9.81,ACROSS=9,SIDES=4;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q);};
// Seconds the water that has fallen back goes on boiling white beside the hull.
const BOIL=.8;

/* What stands beside each station, from the water thrown at those ahead of it.
   thrown: from the stern forward, {vh, out, strength} or null. gap: metres
   between stations. pace: how fast the water is left behind. */
function roll(thrown,gap,pace){
  return thrown.map((_,i)=>{
    let rise=0,away=0,white=0;
    for(let j=i;j<thrown.length;j++){
      const p=thrown[j];if(!p||p.strength<.02)continue;
      const t=(j-i)*gap/pace,air=2*p.vh/G,h=p.strength*(p.vh*t-.5*G*t*t);
      if(h>rise)rise=h;
      const left=p.strength*Math.exp(-Math.max(0,t-.6*air)/BOIL);
      if(left>white){white=left;away=p.out*Math.min(t,air);}
      rise=Math.max(rise,.055*left*Math.min(3,p.vh)*smooth(0,.12,t));
    }
    return {rise,away,white};
  });
}

class BowRoller{
  constructor(scene){
    this.scene=scene;this.state=new Map();
    const T=scene.T,rows=57*SIDES,n=rows*ACROSS,g=new T.BufferGeometry(),attribute=(name,size)=>
      g.setAttribute(name,new T.BufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage));
    attribute('position',3);attribute('water',4);attribute('lean',3);
    g.setIndex(new T.BufferAttribute(new Uint16Array(rows*(ACROSS-1)*6),1).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
    const foam=root.SailingFoamMap;
    this.mesh=scene.mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      uniforms:{...scene.waterUniforms},
      // position.y is the height above the sea. water: along the track, out from
      // the side, share of white, height of the crest. lean: slope out, and out.
      vertexShader:`uniform float time,sea;attribute vec4 water;attribute vec3 lean;uniform sampler2D foamTile;
        varying vec4 thread;varying vec3 tilt;varying float away;
        ${scene.waveShader}
        ${root.SailingHullWater.waveShader}
        void main(){vec3 p=position;
          // It heaves in lumps that go out and over.
          vec2 q=vec2(water.x,water.y-time*1.1);
          vec4 lumps=(textureLod(foamTile,q/4.2,3.2)*2.-1.)*3.2;
          p.y=max(p.y*(1.+.26*lumps.x),0.)+.02;p.xz+=lean.yz*lumps.y*.22*water.w;
          p.y+=wave(p.xz).x+contactWave(p.xz).x;
          thread=water;tilt=lean;vec4 seen=viewMatrix*vec4(p,1.);away=-seen.z;gl_Position=projectionMatrix*seen;}`,
      fragmentShader:`uniform float time,sunStrength,fogDensity;uniform vec3 sunDir;varying vec4 thread;varying vec3 tilt;varying float away;
        ${foam.shader}
        void main(){
          if(thread.z<.01)discard;
          vec2 q=vec2(thread.x,thread.y-time*1.1);
          vec4 lumps=tornWater(q,2.6,0.),grain=tornWater(vec2(q.y,-q.x)+.09*lumps.zw,.83,0.),drops=tornWater(q+.05*grain.zw,.31,.3);
          float level=foamLevel(clamp(thread.z,.002,.995)),clump=.62*lumps.x+.62*grain.x+.40*drops.x;
          float white=smoothstep(level-.10,level+.42,clump);
          white*=smoothstep(.2,.9,away)*exp(-pow(fogDensity*away,2.));
          if(white<.01)discard;
          // Every lump has its own light side and its own shade.
          vec2 slope=tilt.yz*tilt.x+vec2(.30*lumps.z+.36*grain.z+.20*drops.z,.30*lumps.w+.36*grain.w+.20*drops.w);
          float lit=dot(normalize(vec3(slope.x,1.,slope.y)),sunDir)/max(.25,sunDir.y);
          // What lies between the lumps sees less of the sky and is grey-blue.
          float light=clamp(.30+.26*lit+.15*lumps.x+.17*grain.x+.12*drops.x,0.,1.);
          gl_FragColor=vec4(mix(vec3(.17,.24,.27),vec3(.80,.85,.86),smoothstep(0.,1.,light))*(.42+.40*sunStrength),white);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    this.mesh.name='Bow roll';this.mesh.frustumCulled=false;this.mesh.renderOrder=2.5;this.mesh.visible=false;
  }
  clear(){this.state.clear();this.mesh.geometry.setDrawRange(0,0);this.mesh.visible=false;}
  // hulls: one entry for each hull, with the water thrown on its two sides.
  update(s,hulls,gap,way){
    const u=this.scene.waterUniforms,on=!!u.foamReady?.value&&way>1&&!s.recovering&&!s.capsized;
    const dt=clamp(s.time-(this.time??s.time),0,.2);this.time=s.time;
    let vertex=0,quads=0;
    const g=this.mesh.geometry,position=g.attributes.position.array,water=g.attributes.water.array,lean=g.attributes.lean.array,index=g.index.array;
    // Thrown higher than this the water comes apart into the drops and the sheets
    // that are drawn by themselves. A broad boat throws a thicker roll.
    const whole=.17*this.scene.model.beam/(hulls?.length>1?2:1);
    const cos=Math.cos(s.theta),sin=Math.sin(s.theta),pace=Math.max(.8,.9*way),ease=1-Math.exp(-dt/.10);
    if(on)for(const [h,sides] of hulls.slice(0,SIDES/2).entries())for(let side=0;side<2;side++){
      const {lanes,launch}=sides[side],id=h*2+side,n=lanes.length;
      const thrown=lanes.map((p,i)=>p&&launch[i]?{vh:launch[i].vh,out:Math.hypot(launch[i].vx,launch[i].vz),strength:p.strength}:null);
      let state=this.state.get(id);
      if(state?.length!==n)this.state.set(id,state=Array.from({length:n},()=>({rise:0,away:0,white:0})));
      roll(thrown,gap,pace).forEach((to,i)=>{for(const k of ['rise','away','white'])state[i][k]+=(to[k]-state[i][k])*ease;});
      if(!state.some(p=>p.white>.06&&p.rise>.03))continue;
      const ox=sin*(side*2-1),oz=cos*(side*2-1);let last=-1;
      // Twice as many rows as stations, so the crest is a curve.
      for(let r=0;r<=(n-1)*2;r++){
        const i=r>>1,j=Math.min(n-1,i+(r&1)),a=lanes[i],b=lanes[j];
        if(!a||!b){last=-1;continue;}
        const mean=k=>(state[i][k]+state[j][k])/2,rise=whole*-Math.expm1(-mean('rise')/whole),white=mean('white'),away=mean('away');
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2,width=.16+away+1.25*rise,crest=clamp((away*.75+.2*rise)/width,.16,.6),start=vertex;
        // The water lets go of the side as the crest runs out from it.
        const root=.78*Math.exp(-away/.55),along=x*cos+y*sin;
        for(let k=0;k<ACROSS;k++,vertex++){
          const c=k/(ACROSS-1),out=c*width-.05;
          const up=c<crest?root+(1-root)*smooth(0,1,c/crest):Math.max(0,1-((c-crest)/(1-crest))**1.7);
          const slope=c<crest?-(1-root)*rise/(crest*width):1.5*rise/((1-crest)*width);
          position[vertex*3]=x+ox*out;position[vertex*3+1]=rise*up;position[vertex*3+2]=-y+oz*out;
          water[vertex*4]=along;water[vertex*4+1]=out+id*5.3;water[vertex*4+3]=rise;
          water[vertex*4+2]=clamp(white*1.35*smooth(.02,.16,rise)*(c<crest?.72+.22*c/crest:.94-.70*((c-crest)/(1-crest))**1.6),0,.95);
          lean[vertex*3]=clamp(slope,-1.4,1.4);lean[vertex*3+1]=ox;lean[vertex*3+2]=oz;
        }
        if(last>=0)for(let k=0;k<ACROSS-1;k++){index.set([last+k,last+k+1,start+k,last+k+1,start+k+1,start+k],quads*6);quads++;}
        last=start;
      }
    }
    this.mesh.visible=quads>0;g.setDrawRange(0,quads*6);
    if(quads){for(const name of ['position','water','lean'])g.attributes[name].needsUpdate=true;g.index.needsUpdate=true;}
  }
}
BowRoller.roll=roll;
root.SailingBowRoller=BowRoller;
if(typeof module!=='undefined'&&module.exports)module.exports=BowRoller;
})(typeof window==='undefined'?globalThis:window);
