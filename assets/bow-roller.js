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
const G=9.81,ACROSS=9,ROW=ACROSS+2,SIDES=4;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const smooth=(a,b,x)=>{const q=clamp((x-a)/(b-a),0,1);return q*q*(3-2*q);};
// Seconds the water that has fallen back goes on boiling white beside the hull.
const BOIL=.8;
// The water that hangs together beside the hull is a low roll that tumbles
// against her side: this share of the beam high, and out over this share of the
// way the water flies. What flies further is drops and torn sheets, and where
// they come down the sea turns white but stays flat.
const STANDS=.10,CLINGS=.30;

/* What stands beside each station, from the water thrown at those ahead of it.
   thrown: from the stern forward, {vh, out, strength} or null. gap: metres
   between stations. pace: how fast the water is left behind. */
function roll(thrown,gap,pace){
  return thrown.map((_,i)=>{
    let rise=0,away=0,white=0,reach=0,down=0;
    for(let j=i;j<thrown.length;j++){
      const p=thrown[j];if(!p||p.strength<.02)continue;
      const t=(j-i)*gap/pace,air=2*p.vh/G,h=p.strength*(p.vh*t-.5*G*t*t);
      if(h>rise)rise=h;
      const left=p.strength*Math.exp(-Math.max(0,t-.6*air)/BOIL);
      if(left>white){white=left;reach=p.out*air;away=p.out*Math.min(t,air);down=smooth(.65,1.15,t/air);}
      rise=Math.max(rise,.055*left*Math.min(3,p.vh)*smooth(0,.12,t));
    }
    return {rise,away,white,reach,down};
  });
}

/* How clearly a sailing hull shows that she is going fast, from 0 to 1. She
   raises a white wave when she nears the speed of the waves as long as her
   waterline, and any hull does at seven or eight knots. Only her speed and her
   waterline decide, so a new boat has it from the start. */
function drive(way,model){
  const froude=way/Math.sqrt(G*(model.referenceWaterline??model.length*.91));
  return smooth(2.6,3.9,way)*Math.max(smooth(.28,.50,froude),.6*smooth(3,5,way));
}
/* The wave at the stem, `back` metres aft of where the water first meets her:
   how high it stands, how white it is and how far out from the side it lies.
   It is up at once, runs aft at a slant and sinks again. */
function stemWave(back,strength,model){
  if(!(strength>0)||back<-.15)return {rise:0,white:0,out:0};
  const line=model.referenceWaterline??model.length*.91,beam=model.hullBeam??model.beam;
  const reach=.20*line,height=Math.min(.125,.085*Math.sqrt(beam))*strength,aft=Math.max(0,back);
  return {rise:height*(.6+.4*smooth(0,.35,aft))*Math.exp(-aft/reach),white:Math.min(1,1.25*strength)*Math.exp(-((aft/(1.9*reach))**2)),out:.06+.20*Math.min(aft,2*reach)};
}

class BowRoller{
  constructor(scene){
    this.scene=scene;this.state=new Map();
    const T=scene.T,rows=57*SIDES,n=rows*ROW,g=new T.BufferGeometry(),attribute=(name,size)=>
      g.setAttribute(name,new T.BufferAttribute(new Float32Array(n*size),size).setUsage(T.DynamicDrawUsage));
    attribute('position',3);attribute('water',4);attribute('lean',3);
    g.setIndex(new T.BufferAttribute(new Uint16Array(rows*ACROSS*6),1).setUsage(T.DynamicDrawUsage));g.setDrawRange(0,0);
    this.entry=null;
    const foam=root.SailingFoamMap;
    this.mesh=scene.mesh(g,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
      uniforms:{...scene.waterUniforms},
      // position.y is the height above the sea. water: along the track, out from
      // the side, share of white, height of the crest. lean: slope out, and out.
      vertexShader:`uniform float time,sea;attribute vec4 water;attribute vec3 lean;uniform sampler2D foamTile;
        varying vec4 thread;varying vec3 tilt;varying float away;varying vec3 site;
        ${scene.waveShader}
        ${root.SailingHullWater.waveShader}
        void main(){vec3 p=position;
          // It heaves in lumps that go out and over.
          vec2 q=vec2(water.x,water.y-time*1.1);
          vec4 lumps=(textureLod(foamTile,q/4.2,4.2)*2.-1.)*4.6;
          p.y=max(p.y*(1.+.20*lumps.x),0.)+.02;p.xz+=lean.yz*lumps.y*.22*water.w;
          p.y+=wave(p.xz).x+contactWave(p.xz).x;
          thread=water;tilt=lean;site=p;vec4 seen=viewMatrix*vec4(p,1.);away=-seen.z;gl_Position=projectionMatrix*seen;}`,
      fragmentShader:`uniform float time,sunStrength,fogDensity;uniform vec3 sunDir;varying vec4 thread;varying vec3 tilt;varying float away;varying vec3 site;
        ${foam.shader}
        ${scene.hullMask}
        void main(){
          if(thread.z<.01||wingBox.w>0.&&maskHull(site))discard;
          vec2 q=vec2(thread.x,thread.y-time*1.1);
          vec4 lumps=tornWater(q,2.6,0.),grain=tornWater(vec2(q.y,-q.x)+.09*lumps.zw,.83,0.),drops=tornWater(q+.05*grain.zw,.31,.3);
          float level=foamLevel(clamp(thread.z,.002,.995)),clump=.50*lumps.x+.52*grain.x+.62*drops.x;
          // Whole where it is thick, and only then holes, strings and drops.
          float white=max(smoothstep(level-.10,level+.42,clump),smoothstep(.62,.95,thread.z)*(.90+.10*grain.x));
          white*=smoothstep(.2,.9,away)*exp(-pow(fogDensity*away,2.));
          if(white<.01)discard;
          // Every lump has its own light side and its own shade.
          vec2 slope=tilt.yz*tilt.x*.7+vec2(.22*lumps.z+.30*grain.z+.30*drops.z,.22*lumps.w+.30*grain.w+.30*drops.w);
          float lit=dot(normalize(vec3(slope.x,1.,slope.y)),sunDir)/max(.25,sunDir.y);
          // It is full of air, so light comes out of the shaded lumps too. They
          // are grey-blue, never dark.
          float light=clamp(.33+.24*lit+.15*lumps.x+.24*grain.x+.30*drops.x,0.,1.);
          gl_FragColor=vec4(mix(vec3(.38,.46,.51),vec3(.86,.91,.92),smoothstep(0.,1.,light))*(.42+.40*sunStrength),white);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}));
    this.mesh.name='Bow roll';this.mesh.frustumCulled=false;this.mesh.renderOrder=2.5;this.mesh.visible=false;
  }
  clear(){this.entry=null;this.state.clear();this.fallen=[];this.fell=NaN;this.mesh.geometry.setDrawRange(0,0);this.mesh.visible=false;}
  // hulls: one entry for each hull, with the water thrown on its two sides.
  update(s,hulls,gap,way){
    // Sailing hulls only. A boat under engine breaks her bow wave into the foam
    // on the water; the roll left over from a sailing boat stood as two flat,
    // white triangles at a ferry's sides.
    const u=this.scene.waterUniforms,on=this.scene.model.kind!=='motor'&&!!u.foamReady?.value&&way>1&&!s.recovering&&!s.capsized;
    const dt=clamp(s.time-(this.time??s.time),0,.2);this.time=s.time;
    let vertex=0,quads=0;this.fallen=[];
    const g=this.mesh.geometry,position=g.attributes.position.array,water=g.attributes.water.array,lean=g.attributes.lean.array,index=g.index.array;
    // Thrown higher than this the water comes apart into the drops and the sheets
    // that are drawn by themselves. A broad boat throws a thicker roll.
    const m=this.scene.model,wings=m.wings,whole=STANDS*(wings?m.hullBeam:m.beam)/(hulls?.length>1?2:1);
    // Under a wing it is struck flat, and comes out white behind it.
    const room=i=>{const x=wings?m.hullSections[0][0]+i*gap:0;return wings&&x>wings.from-.1&&x<wings.to+.2?Math.min(whole,.4*(wings.low-wings.thick)):whole;};
    // Where the water first meets her: the foremost station that is wet.
    const first=m.hullSections[0][0];let front=-1;
    for(const sides of hulls??[])for(const {lanes} of sides)for(let i=lanes.length-1;i>front;i--)if(lanes[i]){front=i;break;}
    this.entry=front<0?null:first+front*gap;
    const fast=drive(way,m);
    const cos=Math.cos(s.theta),sin=Math.sin(s.theta),pace=Math.max(.8,.9*way),ease=1-Math.exp(-dt/.10);
    if(on)for(const [h,sides] of hulls.slice(0,SIDES/2).entries())for(let side=0;side<2;side++){
      const {lanes,launch}=sides[side],id=h*2+side,n=lanes.length;
      const thrown=lanes.map((p,i)=>p&&launch[i]?{vh:launch[i].vh,out:Math.hypot(launch[i].vx,launch[i].vz),strength:p.strength}:null);
      let state=this.state.get(id);
      if(state?.length!==n)this.state.set(id,state=Array.from({length:n},()=>({rise:0,away:0,white:0,reach:0,down:0})));
      roll(thrown,gap,pace).forEach((to,i)=>{for(const k of ['rise','away','white','reach','down'])state[i][k]+=(to[k]-state[i][k])*ease;});
      const stem=lanes.map((p,i)=>p?stemWave(this.entry-(first+i*gap),fast,m):{rise:0,white:0,out:0});
      if(!state.some(p=>p.white>.06&&p.rise>.03)&&!stem.some(p=>p.rise>.03))continue;
      const ox=sin*(side*2-1),oz=cos*(side*2-1);let last=-1;
      // Where the side lifts clear, what was thrown further forward still
      // stands in the sea, straight aft of where it left her.
      const place=lanes.slice();
      for(let i=n-2;i>=0;i--)if(!place[i]&&place[i+1]&&state[i].rise>.02)place[i]={x:place[i+1].x-cos*gap,y:place[i+1].y-sin*gap};
      // Twice as many rows as stations, so the crest is a curve.
      const fallen=[];this.fallen.push(fallen);
      for(let r=0;r<=(n-1)*2;r++){
        const i=r>>1,j=Math.min(n-1,i+(r&1)),a=place[i],b=place[j];
        if(!a||!b){last=-1;continue;}
        const mean=k=>(state[i][k]+state[j][k])/2,tall=(room(i)+room(j))/2,thrownRise=tall*-Math.expm1(-mean('rise')/tall),away=CLINGS*mean('away');
        // At speed the wave at her stem stands over what the spray alone gives.
        const crestRise=(stem[i].rise+stem[j].rise)/2,rise=Math.max(thrownRise,crestRise),white=Math.max(mean('white'),(stem[i].white+stem[j].white)/2);
        const x=(a.x+b.x)/2,y=(a.y+b.y)/2,width=.16+Math.max(away,(stem[i].out+stem[j].out)/2)+1.25*rise,crest=clamp((away*.75+.2*rise)/width,.16,.6),start=vertex;
        // Where the drops come down: most of them at the end of their flight.
        const landed=mean('white')*mean('down');
        if(!(r&1)&&landed>.04)fallen.push({x,z:-y,ox,oz,reach:mean('reach'),white:landed});
        // The water lets go of the side as the crest runs out from it.
        const root=.78*Math.exp(-away/.55),along=x*cos+y*sin;
        for(let k=0;k<ACROSS;k++,vertex++){
          const c=k/(ACROSS-1),out=c*width-.05;
          const up=c<crest?root+(1-root)*smooth(0,1,c/crest):Math.max(0,1-((c-crest)/(1-crest))**1.7);
          const slope=c<crest?-(1-root)*rise/(crest*width):1.5*rise/((1-crest)*width);
          position[vertex*3]=x+ox*out;position[vertex*3+1]=rise*up;position[vertex*3+2]=-y+oz*out;
          water[vertex*4]=along;water[vertex*4+1]=out+id*5.3;water[vertex*4+3]=rise;
          water[vertex*4+2]=clamp(white*1.35*smooth(.02,.16,rise)*(c<crest?.80+.17*c/crest:.97-.72*((c-crest)/(1-crest))**2.6),0,.98);
          lean[vertex*3]=clamp(slope,-1.4,1.4);lean[vertex*3+1]=ox;lean[vertex*3+2]=oz;
        }
        // Loose drops stand over the crest and are thrown a little out from it.
        for(let k=0;k<2;k++,vertex++){
          const out=crest*width-.05+k*.35*rise;
          position[vertex*3]=x+ox*out;position[vertex*3+1]=rise*(k?1.42:.86);position[vertex*3+2]=-y+oz*out;
          water[vertex*4]=along*2.2;water[vertex*4+1]=(out+rise*k+id*5.3)*2.2;water[vertex*4+3]=rise;
          water[vertex*4+2]=k?.004:clamp(.8*white*smooth(.08,.30,rise),0,.7);
          lean[vertex*3]=0;lean[vertex*3+1]=ox;lean[vertex*3+2]=oz;
        }
        if(last>=0)for(let k=0;k<ROW-1;k++)if(k!==ACROSS-1){index.set([last+k,last+k+1,start+k,last+k+1,start+k+1,start+k],quads*6);quads++;}
        last=start;
      }
    }
    if(this.fallen.some(rows=>rows.length>1))this.fell=s.time;
    this.mesh.visible=quads>0;g.setDrawRange(0,quads*6);
    if(quads){for(const name of ['position','water','lean'])g.attributes[name].needsUpdate=true;g.index.needsUpdate=true;}
  }
}
BowRoller.roll=roll;BowRoller.drive=drive;BowRoller.stemWave=stemWave;
root.SailingBowRoller=BowRoller;
if(typeof module!=='undefined'&&module.exports)module.exports=BowRoller;
})(typeof window==='undefined'?globalThis:window);
