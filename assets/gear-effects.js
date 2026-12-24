/* Small water effects of the gear: the splash of an anchor and the rings that
   spread on the surface where it, or its line, goes through. One mesh for all
   rings and one cloud of drops, made the first time they are needed and
   skipped while the water is quiet. */
(function(global){
  'use strict';
  const RINGS=8,ARC=40,DROPS=170;
  class Splash{
    constructor(scene){
      const T=scene.T;this.parent=scene.scene;this.rings=[];this.drops=[];this.time=null;
      const n=RINGS*(ARC+1)*3,index=[];
      for(let r=0;r<RINGS;r++)for(let i=0;i<ARC;i++)for(let k=0;k<2;k++){const a=(r*(ARC+1)+i)*3+k,b=a+3;index.push(a,b,a+1,b,b+1,a+1);}
      const g=this.sheet=new T.BufferGeometry();
      this.at=new T.BufferAttribute(new Float32Array(n*3),3).setUsage(T.DynamicDrawUsage);this.tint=new T.BufferAttribute(new Float32Array(n*4),4).setUsage(T.DynamicDrawUsage);
      g.setAttribute('position',this.at);g.setAttribute('color',this.tint);g.setIndex(index);g.setDrawRange(0,0);
      this.ringMesh=new T.Mesh(g,new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));
      const d=this.cloud=new T.BufferGeometry();
      this.dropAt=new T.BufferAttribute(new Float32Array(DROPS*3),3).setUsage(T.DynamicDrawUsage);this.dropLook=new T.BufferAttribute(new Float32Array(DROPS*2),2).setUsage(T.DynamicDrawUsage);
      d.setAttribute('position',this.dropAt);d.setAttribute('look',this.dropLook);d.setDrawRange(0,0);
      this.dropMesh=new T.Points(d,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixels:{value:700}},
        vertexShader:'attribute vec2 look;varying float a;uniform float pixels;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(look.x*pixels*projectionMatrix[1][1]/max(.5,-p.z),1.2,24.);a=look.y;}',
        fragmentShader:'varying float a;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;gl_FragColor=vec4(.90,.96,.97,a*(1.-r*r));}'}));
      this.ringMesh.name='gear-rings';this.dropMesh.name='gear-drops';this.ringMesh.renderOrder=3;this.dropMesh.renderOrder=4;
      for(const mesh of [this.ringMesh,this.dropMesh]){mesh.frustumCulled=false;mesh.visible=false;this.parent.add(mesh);}
    }
    // A ring in the water. Capillary-gravity waves run out at a few tenths of a
    // metre a second; a heavy anchor makes a taller and longer lasting one.
    ring(x,y,strength,delay=0,speed=.55){if(this.rings.length>=RINGS)this.rings.shift();this.rings.push({x,y,strength,age:-delay,speed,life:1.6+2.2*strength});}
    // size is about the cube root of the mass: 1 for a 20 kg anchor.
    plunge(x,y,size,wind={}){
      for(let i=0;i<4;i++)this.ring(x,y,Math.min(1,size*(1-.18*i)),i*.28,.5+.35*size);
      const count=Math.round(50+70*size);
      for(let i=0;i<count&&this.drops.length<DROPS;i++){
        const angle=Math.random()*6.283,out=(.25+.9*Math.random())*Math.sqrt(size),up=(1.3+2.6*Math.random())*Math.sqrt(size);
        this.drops.push({x:x+.12*size*Math.cos(angle),y:y+.12*size*Math.sin(angle),h:.02,vx:out*Math.cos(angle)+(wind.vx||0)*.04,vy:out*Math.sin(angle)+(wind.vy||0)*.04,vh:up,size:(.012+.034*Math.random()**2)*Math.max(.6,size),age:0});
      }
    }
    update(scene,s,env){
      const dt=this.time===null?0:Math.max(0,Math.min(.1,s.time-this.time));this.time=s.time;
      if(!this.rings.length&&!this.drops.length){if(this.ringMesh.visible||this.dropMesh.visible)this.ringMesh.visible=this.dropMesh.visible=false;return;}
      const P=scene.P,height=(P.waterForInstant?P.waterForInstant(s.time,env)?.height:null)||P.waveHeightAt,p=this.at.array,c=this.tint.array;
      this.rings=this.rings.filter(r=>(r.age+=dt)<r.life);
      let n=0;
      for(const r of this.rings){
        if(r.age<=0)continue;
        const t=r.age/r.life,radius=.10+r.speed*r.age,width=.05+.10*r.strength+.10*radius,alpha=.62*r.strength*(1-t)**1.6*Math.min(1,r.age*6);
        for(let i=0;i<=ARC;i++){
          const a=i/ARC*6.28318,cos=Math.cos(a),sin=Math.sin(a),patchy=.72+.28*Math.sin(a*5+r.x*3+r.age);
          for(let k=0;k<3;k++){
            const q=Math.max(0,radius+(k-1)*width*.5),x=r.x+q*cos,y=r.y+q*sin,v=(n*(ARC+1)+i)*3+k;
            p[v*3]=x;p[v*3+1]=height(x,y,s.time,env)+.03;p[v*3+2]=-y;
            c[v*4]=.86;c[v*4+1]=.95;c[v*4+2]=.96;c[v*4+3]=k===1?alpha*patchy:0;
          }
        }
        n++;
      }
      this.sheet.setDrawRange(0,n*ARC*12);this.ringMesh.visible=n>0;this.at.needsUpdate=this.tint.needsUpdate=true;
      const q=this.dropAt.array,look=this.dropLook.array;let m=0;
      this.drops=this.drops.filter(d=>{
        d.age+=dt;d.vh-=9.81*dt;d.x+=d.vx*dt;d.y+=d.vy*dt;d.h+=d.vh*dt;
        if(d.h<-.05&&d.vh<0)return false;
        q[m*3]=d.x;q[m*3+1]=height(d.x,d.y,s.time,env)+d.h;q[m*3+2]=-d.y;look[m*2]=d.size*(1+.8*d.age);look[m*2+1]=.7*Math.min(1,d.age*14);m++;return true;
      });
      this.cloud.setDrawRange(0,m);this.dropMesh.visible=m>0;this.dropAt.needsUpdate=this.dropLook.needsUpdate=true;
      if(m&&scene.renderer)this.dropMesh.material.uniforms.pixels.value=scene.renderer.domElement.height*.5;
    }
    dispose(){for(const mesh of [this.ringMesh,this.dropMesh]){mesh.removeFromParent();mesh.geometry.dispose();mesh.material.dispose();}}
  }
  // What an anchor and its line do to the surface, from one picture to the next.
  class AnchorWater{
    constructor(scene){this.scene=scene;this.splash=null;this.under=null;this.due=0;this.time=null;this.size=Math.cbrt((global.SailingGear.ANCHOR[scene.model.id]?.mass||20)/20);}
    update(s,env,a,points){
      const dt=this.time===null?0:s.time-this.time,out=a.stage!=='stowed'&&points?.length>1;this.time=s.time;
      let under=null;
      if(out){
        // Where the line, or the anchor on it, goes through the surface.
        const low=points[0],sea=this.scene.P.waveHeightAt(low.x,low.y,s.time,env);
        under=low.height<sea;
        const water=()=>this.splash||=new Splash(this.scene);
        if(dt>0&&dt<.5&&this.under!==null&&under!==this.under){
          if(under)water().plunge(low.x,low.y,this.size,s.wind);
          else{water().ring(low.x,low.y,.7*this.size);water().ring(low.x,low.y,.45*this.size,.25);}
        }
        // The running line keeps the water moving where it goes down.
        if(under&&Math.abs(a.run)>.4){
          this.due+=Math.max(0,Math.min(dt,.2))*Math.abs(a.run)*.9;
          if(this.due>1){this.due%=1;let i=points.length-1;while(i>0&&points[i-1].height>sea)i--;
            const hi=points[i],lo=points[Math.max(0,i-1)],t=Math.min(1,Math.max(0,(hi.height-sea)/((hi.height-lo.height)||1)));water().ring(hi.x+(lo.x-hi.x)*t,hi.y+(lo.y-hi.y)*t,.34,0,.4);}
        }
      }
      this.under=under;
      if(this.splash)this.splash.update(this.scene,s,env);
    }
    dispose(){this.splash?.dispose();}
  }
  global.TackGearEffects={Splash,AnchorWater};
})(globalThis);
