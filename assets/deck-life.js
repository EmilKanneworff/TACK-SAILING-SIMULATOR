/* What makes a deck look used: the loose ends of the ropes, water that comes
   aboard and dries again, and the light the sea throws up under the sheer.

   The rope ends are part of the boat's own fittings, so they cost no extra
   draw call. Wetness is one number per boat. Rain and the bow wave raise it,
   wind and sun take it away, and the shader spreads it in patches. */
(function(root){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const G=9.81;
  function random(seed){
    return ()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  }

  // A rope dropped on the floor: it runs on in loops and never leaves the
  // ground it was given, [x0,x1] by [z0,z1]. Returns points a hand apart.
  function heap(seed,area,length,y,radius){
    const next=random(seed),[x0,x1,z0,z1]=area,step=.045,points=[];
    let x=x0+(x1-x0)*(.3+.4*next()),z=z0+(z1-z0)*(.3+.4*next()),way=next()*6.28,curl=(next()<.5?-1:1)*(5+5*next());
    for(let run=0;run<length;run+=step){
      // Tight loops for a while, then a longer sweep the other way.
      if(next()<.05)curl=-Math.sign(curl)*(3+9*next());
      const mx=(x-(x0+x1)/2)/((x1-x0)/2),mz=(z-(z0+z1)/2)/((z1-z0)/2),edge=Math.max(Math.abs(mx),Math.abs(mz));
      way+=curl*step*(1+.3*Math.sin(run*7));
      if(edge>.72){
        const home=Math.atan2(-mz,-mx),turn=Math.atan2(Math.sin(home-way),Math.cos(home-way));
        way+=turn*Math.min(1,(edge-.72)*2.6);
      }
      x=clamp(x+Math.cos(way)*step,x0,x1);z=clamp(z+Math.sin(way)*step,z0,z1);
      // Where it crosses itself it lies on top.
      let over=0;for(let i=0;i<points.length-4;i++){const p=points[i],d=(p[0]-x)**2+(p[2]-z)**2;if(d<radius*radius*9)over=Math.max(over,p[1]-y+radius*1.7);}
      points.push([x,y+radius+Math.min(over,radius*7),z]);
    }
    return points;
  }
  function tail(kit,seed,area,length,y,radius,color,from,sides=4){
    const T=kit.T,points=heap(seed,area,length,y,radius);
    // The end that comes from its cleat or winch.
    if(from)points.unshift(from,[(from[0]*.4+points[0][0]*.6),Math.min(from[1],y+.05+(from[1]-y)*.35),(from[2]*.4+points[0][2]*.6)]);
    const curve=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)),false,'centripetal');
    // Four sides are round enough for a rope as thin as a finger.
    kit.add(new T.TubeGeometry(curve,Math.round(points.length*sides/4),radius*1.05,sides),color);
  }

  const RED='#c9493d',BLUE='#2f6fa8',CREAM='#e4dfcf',GREEN='#3f8f62',DARK='#39454c';
  const LEFT={
    // Halyard and reef ends under the clutches, the mainsheet amidships and
    // the sheet that was used last on the floor beside its winch.
    dinghy(kit,scene){
      const c=scene.cockpitFor(),deck=scene.model.deckY,y=c.floorY+.008,w=c.halfWidth;
      for(const side of [-1,1]){
        tail(kit,31+side,side>0?[c.x1-.62,c.x1-.10,.10,w-.08]:[c.x1-.62,c.x1-.10,-w+.08,-.10],5.2,y,.0062,side>0?RED:CREAM,[c.x1-.03,c.floorY+.20,side*.36],3);
        tail(kit,47+side,side>0?[c.x1-.72,c.x1-.16,.05,w-.14]:[c.x1-.72,c.x1-.16,-w+.14,-.05],3.6,y,.0056,side>0?BLUE:GREEN,[c.x1-.03,c.floorY+.20,side*.28],3);
        tail(kit,71+side,side>0?[c.x0+1.0,c.x0+1.8,w*.35,w-.06]:[c.x0+1.0,c.x0+1.8,-w+.06,-w*.35],4.6,y,.0075,side>0?GREEN:RED,[c.x0+1.7,deck+.06,side*(w+.02)],3);
      }
      tail(kit,90,[c.x0+1.7,c.x0+2.3,-.30,.30],6.5,y,.0082,CREAM,null,3);
    },
    yacht(kit,scene){
      // With sheets that run, their ends are drawn with them: SheetGear in sail-view.js.
      if(scene.model.sheetGear)return;
      const c=scene.cockpitFor(),y=c.floorY+.012,w=Math.min(c.halfWidth,.62);
      tail(kit,12,[c.x1-.85,c.x1-.22,.06,w-.10],4.6,y,.0078,BLUE,null,3);
      tail(kit,19,[c.x1-.80,c.x1-.18,-w+.10,-.06],4.0,y,.0078,RED,null,3);
    },
    laser(kit,scene){
      const c=scene.cockpitFor(),y=c.floorY+.004,w=c.halfWidth-.07;
      // The tail of the mainsheet moves: see SheetRope in sail-view.js.
      tail(kit,15,[c.x0+.40,c.x1-.12,-w,w],2.2,y,.0036,DARK);
    }
  };
  function fittings(kit,scene){LEFT[scene.model.id]?.(kit,scene);}

  /* How wet the deck is, 0 dry to 1 streaming. `thrown` is how fast the water
     leaves the bow in m/s: it rises v^2/2g, and what comes higher than the rail
     lands on deck. A wet deck dries in a few minutes, sooner in wind. */
  function wetness(wet,dt,{rain=0,thrown=0,rail=.5,wind=5,sun=.5}){
    const over=clamp((thrown*thrown/(2*G)-rail*.55)/(rail*.9),0,1.5);
    const comes=rain*.09+over*.16,goes=(1+.10*wind+.8*sun)/420;
    return clamp(wet+(comes*(1-wet)-goes*wet)*dt,0,1);
  }

  class DeckLife{
    constructor(scene){
      const T=this.T=scene.T;this.scene=scene;this.wet=0;
      this.uniforms={deckWet:{value:0},deckBow:{value:new T.Vector2(scene.model.length*-.2,scene.model.length*.55)},deckGrain:{value:scene.waterUniforms?.rippleNormals.value??null}};
      const materials=new Set([scene.deckMaterial,scene.fittings?.paint,scene.materials.white,scene.soleMaterial]);
      this.materials=[...materials].filter(m=>m?.isMeshStandardMaterial&&!m.transparent);
      for(const m of this.materials)this.soak(m);
    }
    soak(material){
      const u=this.uniforms;if(!u.deckGrain.value)return;
      material.onBeforeCompile=shader=>{
        Object.assign(shader.uniforms,u);
        shader.vertexShader='varying vec4 deckAt;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\ndeckAt=vec4(position,normal.y);');
        shader.fragmentShader='varying vec4 deckAt;uniform float deckWet;uniform vec2 deckBow;uniform sampler2D deckGrain;\n'+shader.fragmentShader
          .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
          vec4 patches=texture2D(deckGrain,deckAt.xz*vec2(.23,.31)+.17),drops=texture2D(deckGrain,deckAt.zx*1.9);
          // Never quite one colour: salt, shoes and old water marks.
          diffuseColor.rgb*=1.+(.09*patches.w-.045)*smoothstep(.1,.7,abs(deckAt.w));
          roughnessFactor*=.90+.20*drops.w;
          if(deckWet>.004){
            float dry=.62*patches.w+.38*drops.w;
            float here=deckWet*(1.+.5*smoothstep(deckBow.x,deckBow.y,deckAt.x))*smoothstep(.15,.75,deckAt.w);
            float soaked=smoothstep(dry-.10,dry+.05,here*1.2);
            float pale=dot(diffuseColor.rgb,vec3(.3,.6,.1));
            diffuseColor.rgb*=mix(1.,mix(.52,.86,pale),soaked);
            roughnessFactor=mix(roughnessFactor,.13,soaked*.88);
          }`);
      };
      material.customProgramCacheKey=()=>'deck-that-gets-wet';material.needsUpdate=true;
    }
    update(s,fx,env){
      const time=s.time??0,dt=this.time===undefined||time<this.time?0:Math.min(.5,time-this.time);this.time=time;
      if(!dt)return;
      let thrown=0;
      for(const hull of fx?.hullSpray??[])for(const side of hull??[])for(const jet of side?.launch??[])if(jet)thrown=Math.max(thrown,jet.vh*Math.min(1,1.5*jet.strength)||0);
      this.thrown=thrown;
      this.wet=wetness(this.wet,dt,{rain:env?.rain??0,thrown,rail:this.scene.model.deckY??.5,wind:s.wind?.tws??env?.speed??5,sun:1-(env?.clouds??.5)});
      this.uniforms.deckWet.value=this.wet;
    }
  }
  const api={heap,fittings,wetness,DeckLife};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.SailingDeckLife=api;
})(typeof window!=='undefined'?window:globalThis);
