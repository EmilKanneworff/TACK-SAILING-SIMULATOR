/* What the ferry's machinery does to water and air: the race from the
   propeller, the jet from the bow thruster and the exhaust. Three draw calls. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  // Two pictures side by side. Left: torn streaks of bubbles, long in the
  // direction of the flow, for the jet from the tunnel. Right: a round boil of
  // water full of air, milky in the middle under a net of foam, as propeller
  // water comes up behind a ship.
  function washTexture(T){
    const w=128,h=128,data=new Uint8Array(2*w*h*4);
    const hash=(x,y)=>{const n=Math.sin(x*127.1+y*311.7)*43758.5453;return n-Math.floor(n);};
    const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=u*u*(3-2*u),b=v*v*(3-2*v);
      return mix(mix(hash(i,j),hash(i+1,j),a),mix(hash(i,j+1),hash(i+1,j+1),a),b);};
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/w,v=y/h*2-1,edge=clamp(1-v*v,0,1)*clamp(Math.min(u*5,(1-u)*2.6),0,1);
      const n=.55*noise(x*.07,y*.30)+.30*noise(x*.16+9,y*.62)+.15*noise(x*.5,y*.9+4),bubbles=.55+.9*Math.max(0,noise(x*.62+31,y*.8)-.35),k=(y*2*w+x)*4;
      data[k]=data[k+1]=data[k+2]=255;data[k+3]=255*Math.min(1,edge*clamp((n-.40)*3.2,0,1)*bubbles);
    }
    // Distance to the two nearest of scattered points draws the walls between
    // the rising cells, where the foam collects.
    const cell=(x,y)=>{let a=9,b=9;const i=Math.floor(x),j=Math.floor(y);
      for(let p=-1;p<2;p++)for(let q=-1;q<2;q++){const d=Math.hypot(i+p+hash(i+p,j+q)-x,j+q+hash(i+p+57,j+q+13)-y);if(d<a){b=a;a=d;}else if(d<b)b=d;}
      return b-a;};
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const u=x/w*2-1,v=y/h*2-1,ragged=.24*(noise(x*.055+3,y*.055+8)-.5),edge=clamp((1-Math.hypot(u,v)+ragged)*2.1,0,1)*clamp((1-Math.max(Math.abs(u),Math.abs(v)))*9,0,1);
      const wx=x+9*noise(x*.05,y*.05+20),wy=y+9*noise(x*.05+40,y*.05),net=clamp(1-cell(wx*.075,wy*.075)*4.2,0,1),fine=clamp(1-cell(wx*.19+7,wy*.19)*3.4,0,1);
      const foam=clamp(net*(.45+.8*noise(x*.09+5,y*.09))+.42*fine*noise(x*.06+60,y*.06),0,1),milk=.36+.20*noise(x*.04+11,y*.04+30),k=(y*2*w+w+x)*4;
      const light=.70+.30*foam;
      data[k]=255*light*(.90+.10*foam);data[k+1]=255*light;data[k+2]=255*light*(.95+.05*foam);data[k+3]=255*edge*edge*Math.min(1,milk+.64*foam);
    }
    const map=new T.DataTexture(data,2*w,h);map.magFilter=map.minFilter=T.LinearFilter;map.needsUpdate=true;return map;
  }
  class Pool{
    constructor(size){this.items=Array.from({length:size},()=>({life:0}));this.next=0;}
    add(values){const p=this.items[this.next];this.next=(this.next+1)%this.items.length;Object.assign(p,values);p.age=0;}
  }
  class Effects{
    constructor(scene){
      const T=this.T=scene.T;this.parent=scene.scene;this.count=scene.isRemoteActor?110:340;
      this.water=new Pool(this.count);this.smoke=new Pool(scene.isRemoteActor?24:90);
      this.due={race:0,bow:0,smoke:0};this.turn=0;
      const n=this.count,g=this.sheet=new T.BufferGeometry(),uv=[],index=[];
      for(let i=0;i<n;i++){uv.push(0,0,.5,0,.5,1,0,1);const k=i*4;index.push(k,k+1,k+2,k,k+2,k+3);}
      this.position=new T.BufferAttribute(new Float32Array(n*12),3).setUsage(T.DynamicDrawUsage);this.color=new T.BufferAttribute(new Float32Array(n*16),4).setUsage(T.DynamicDrawUsage);
      g.setAttribute('position',this.position);g.setAttribute('color',this.color);this.uv=new T.Float32BufferAttribute(uv,2).setUsage(T.DynamicDrawUsage);g.setAttribute('uv',this.uv);g.setIndex(index);g.setDrawRange(0,0);
      this.waterMesh=new T.Mesh(g,new T.MeshBasicMaterial({map:washTexture(T),vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-6,polygonOffsetUnits:-6}));
      this.waterMesh.frustumCulled=false;this.waterMesh.renderOrder=3;this.waterMesh.name='ferry-wash';
      const c=this.smoke.items.length,sg=this.cloud=new T.BufferGeometry();
      this.smokePosition=new T.BufferAttribute(new Float32Array(c*3),3).setUsage(T.DynamicDrawUsage);this.smokeLook=new T.BufferAttribute(new Float32Array(c*3),3).setUsage(T.DynamicDrawUsage);
      sg.setAttribute('position',this.smokePosition);sg.setAttribute('look',this.smokeLook);sg.setDrawRange(0,0);
      this.smokeMesh=new T.Points(sg,new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixels:{value:700}},
        vertexShader:'attribute vec3 look;varying vec2 v;uniform float pixels;void main(){vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(256.,look.x*pixels*projectionMatrix[1][1]/max(.5,-p.z));v=look.yz;}',
        fragmentShader:'varying vec2 v;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=1.-r;a*=a*(.82+.18*sin(q.x*7.+v.y*40.)*sin(q.y*6.-v.y*31.));gl_FragColor=vec4(vec3(v.y),v.x*a);}'}));
      this.smokeMesh.frustumCulled=false;this.smokeMesh.renderOrder=4;this.smokeMesh.name='ferry-smoke';
      this.parent.add(this.waterMesh,this.smokeMesh);
    }
    random(){this.turn=(this.turn+.61803399)%1;return this.turn;}
    emitWater(scene,s,x,z,flowX,flowZ,size,life,strength,drag=.055,boil=false,swell=1){
      const at=scene.P.bodyPoint(s,{x,y:0,z}),a=scene.P.axes(s.theta),jitter=(Math.random()-.5)*.62;
      const f=flowX-flowZ*jitter,r=flowZ+flowX*jitter;
      this.water.add({run:0,boil,swell,spin:this.random()*6.283,x:at.x,y:at.y,vx:f*a.fx+r*a.rx,vy:f*a.fy+r*a.ry,drag,size:size*(.8+.5*this.random()),life:life*(.8+.4*this.random()),strength,ox:s.waterX||0,oy:s.waterY||0});
    }
    update(scene,s,dt,env){
      const m=s.motor||{},shaft=m.shaft||0,bow=m.bow||0,wash=Math.abs(m.wash||0),load=Math.min(1,Math.abs(m.thrust||0)/15000),half=scene.halfBeamAt(-5);
      if(dt>0){
        const detail=scene.graphicsProfile?.reflectionSize===0?.55:1;
        // Ahead: the race leaves under the stern, bent by the rudder.
        const power=Math.abs(shaft)*(.35+.65*Math.sqrt(load));
        this.due.race+=dt*detail*17*clamp(power*1.7,0,1)*(Math.abs(shaft)>.03);
        // Under way the ship runs out from over its race, which is drawn into a
        // lane no wider than the hull. Lying still it wells up all round.
        const running=clamp(Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0))/3.2,0,1);
        while(this.due.race>1){this.due.race--;
          const across=(Math.random()-.5)*2,drag=.05/Math.max(.3,Math.abs(shaft));
          if(shaft>0){const bend=.75*(s.rudder||0),v=(.7+wash*.85)*(1-.45*across*across);
            // Positive rudder sends the race to starboard of the wake. The
            // water wells up under the stern and boils outwards as it drifts aft.
            this.emitWater(scene,s,-6.5-1.3*Math.random(),across*(1.0+.5*power),-v*Math.cos(bend),v*Math.sin(bend)+across*(.35+.5*power)*(1-.75*running),(1.15+.75*power)*(1-.28*running),13,(.5+.5*power)*(1-.18*running),drag,true,1-.55*running);
          }else{const side=across<0?-1:1,v=.7+2.2*power,under=Math.random();
            // Astern: the water is thrown forward, wells up beside the stern and
            // rolls on along both sides of the hull and outwards.
            this.emitWater(scene,s,-6.1+3.4*under,side*(half*(.75+.25*under)+.45+.5*Math.random()),v*(.55+.45*under),side*(.45+.75*Math.random()),1.05+.75*power,9,.5+.5*power,drag,true);}
        }
        // The tunnel blows out on one side and draws in on the other.
        this.due.bow+=dt*detail*30*Math.abs(bow)*(m.bowForce?1:0);
        while(this.due.bow>1){this.due.bow--;
          const out=-Math.sign(bow),jet=scene.model.propulsion.bowPosition.x,reach=scene.halfBeamAt(jet),grip=.45+.55*clamp(Math.abs(m.bowForce||0)/(scene.model.propulsion.bowThrust||1),0,1);
          this.emitWater(scene,s,jet+(this.random()-.5)*.55,out*(reach+.25),(this.random()-.5)*.7,out*(3.4+1.2*this.random())*grip,.62,6,.8*Math.abs(bow),.16);
          // White water boils up against the hull before it spreads and calms.
          if(this.turn>.45)this.emitWater(scene,s,jet+(this.random()-.5)*1.1,out*(reach+.2+.6*this.random()),(this.random()-.5)*.9,out*(.5+.7*this.random())*grip,.8,1.3,1.5*Math.abs(bow),.5);
          if(this.turn<.3)this.emitWater(scene,s,jet+(this.random()-.5)*1.4,-out*(reach+1.5),0,out*.9,.38,1.3,.30);
        }
        // Diesel: a thin grey haze when steady, dark smoke when the engine
        // is asked for more than the turbo can follow, or reversed.
        const change=clamp(Math.abs((m.throttle||0)-shaft)*1.5,0,1)*(Math.abs(m.throttle||0)>Math.abs(shaft)||(m.throttle||0)*shaft<0?1:.15);
        this.labour=(this.labour||0)+(change-(this.labour||0))*(1-Math.exp(-dt/.45));
        // Under load it comes in puffs, not as an even ribbon.
        const puff=1+this.labour*1.4*Math.sin(s.time*7.5)*Math.sin(s.time*3.1+1);
        this.due.smoke+=dt*detail*(2.2+5*Math.abs(shaft)+17*this.labour*puff);
        while(this.due.smoke>1){this.due.smoke--;
          const at=scene.P.bodyPoint(s,{x:-2.22,y:4.56,z:-1.42}),a=scene.P.axes(s.theta),k=this.labour;
          this.smoke.add({x:at.x,y:at.y,h:at.z,vx:s.vx-a.fx*(1.2+1.5*k)+(Math.random()-.5)*.9*k,vy:s.vy-a.fy*(1.2+1.5*k)+(Math.random()-.5)*.9*k,vh:1.1+1.6*k,size:(.17+.24*k)*(.75+.6*Math.random()),life:1.7+2.6*k,strength:(.10+.10*Math.abs(shaft)+.55*k)*(.6+.6*Math.random()),shade:mix(.52,.10,k)});
        }
      }
      this.drawWater(scene,s,dt,env);this.drawSmoke(scene,s,dt);
    }
    drawWater(scene,s,dt,env){
      const P=scene.P,height=(P.waterForInstant?P.waterForInstant(s.time,env)?.height:null)||P.waveHeightAt;
      const p=this.position.array,c=this.color.array,uv=this.uv.array,foamed=scene.foamMap?.covers(scene);let n=0;
      for(const q of this.water.items){
        if(!(q.life>0))continue;q.age+=dt;if(q.age>=q.life){q.life=0;continue;}
        q.x+=(q.vx+q.ox)*dt;q.y+=(q.vy+q.oy)*dt;const before=Math.hypot(q.vx,q.vy)||1e-4,fade=1/Math.sqrt(1+2*q.drag*before*before*dt);q.vx*=fade;q.vy*=fade;
        // A free jet: speed falls as one over the distance it has run.
        const speed=before*fade,t=q.age/q.life;q.run=(q.run||0)+speed*dt;
        // It widens as it runs, and the white water thins out to a pale slick.
        let size=q.size*(1+.6*Math.sqrt(t))+.13*q.run,dx,dy,wx,wy;
        if(q.boil){
          size=q.size*(.55+.45*Math.min(1,q.age*1.4)+.9*q.swell*Math.sqrt(t))+.05*q.swell*q.run;
          const turn=q.spin+.25*q.age/(1+.3*q.age);dx=Math.cos(turn)*size;dy=Math.sin(turn)*size;wx=-dy;wy=dx;
        }else{const long=size*(.95+.16*speed);dx=q.vx/speed*long;dy=q.vy/speed*long;wx=-q.vy/speed*size*.62;wy=q.vx/speed*size*.62;}
        const alpha=q.boil?.52*q.strength*Math.min(1,q.age*2.2)*(1-t)**1.35:.48*q.strength*Math.min(1,q.age*5)*(1-t)**1.2/(1+.22*q.run),lift=scene.hullWater?.contactHeight?.(q.x,q.y)||0;
        let k=n*12;for(const [e,f] of [[-1,-1],[1,-1],[1,1],[-1,1]]){const x=q.x+dx*e+wx*f,y=q.y+dy*e+wy*f;p[k++]=x;p[k++]=height(x,y,s.time,env)+lift+.05;p[k++]=-y;}
        k=n*16;// White foam settles, and the air left in the water shows pale green.
        const old=q.boil?Math.min(1,t*2.3):0,red=mix(.90,.52,old),green=mix(.97,.74,old),blue=mix(.95,.67,old);
        for(let i=0;i<4;i++){c[k++]=red;c[k++]=green;c[k++]=blue;c[k++]=alpha;}
        k=n*8;const left=q.boil?.504:0,right=q.boil?1:.496;uv[k]=uv[k+6]=left;uv[k+2]=uv[k+4]=right;
        n++;
      }
      this.sheet.setDrawRange(0,n*6);this.waterMesh.visible=n>0&&!foamed;
      if(n){this.position.needsUpdate=this.color.needsUpdate=this.uv.needsUpdate=true;}
      this.live=n;
    }
    drawSmoke(scene,s,dt){
      const wind=s.wind||{},p=this.smokePosition.array,c=this.smokeLook.array,follow=1-Math.exp(-dt/.55);let n=0;
      for(const q of this.smoke.items){
        if(!(q.life>0))continue;q.age+=dt;if(q.age>=q.life){q.life=0;continue;}
        q.vx+=((wind.vx||0)-q.vx)*follow;q.vy+=((wind.vy||0)-q.vy)*follow;q.vh*=Math.exp(-dt/1.6);
        q.x+=q.vx*dt;q.y+=q.vy*dt;q.h+=q.vh*dt;const t=q.age/q.life;
        p[n*3]=q.x;p[n*3+1]=q.h;p[n*3+2]=-q.y;c[n*3]=q.size+2.1*t;c[n*3+1]=q.strength*Math.min(1,q.age*9)*(1-t)**1.5;c[n*3+2]=mix(q.shade,.45,t*.5);n++;
      }
      this.cloud.setDrawRange(0,n);this.smokeMesh.visible=n>0;
      if(n){this.smokePosition.needsUpdate=this.smokeLook.needsUpdate=true;const r=scene.renderer;if(r)this.smokeMesh.material.uniforms.pixels.value=r.domElement.height*.5;}
    }
    dispose(){for(const m of [this.waterMesh,this.smokeMesh]){this.parent.remove(m);m.geometry.dispose();m.material.map?.dispose();m.material.dispose();}}
  }
  global.TackFerryEffects=Effects;
})(globalThis);
