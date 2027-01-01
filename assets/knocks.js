/* What a knock against a quay, a pile or another boat does to the people on
   board and to the paint. The physics writes it down in state.touch and this
   file shows it: a short message, a jolt in the camera and the crew, and
   scratches in the topsides that stay until the boat starts again. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),KNOT=1.94384;
  const AGAINST={quay:'kajen',mole:'molen',pier:'broen',pile:'pælen',moored:'en fortøjet båd',boat:'en anden båd',beacon:'fyrpælen',buoy:'bøjen',stone:'en sten',car:'bilen',trailer:'traileren'};
  const WHO={mast:'Masten',boom:'Bommen',sprit:'Bovsprydet',keel:'Kølen',daggerboard:'Sværdet',rudder:'Roret',foil:'Foilen',beam:'Bjælken',arch:'Bøjlen',windscreen:'Ruden',console:'Pulten',tower:'Overbygningen'};
  const SPARS=new Set(['mast','boom','sprit']);
  const knots=speed=>(speed*KNOT).toFixed(1).replace('.',',')+' knob';

  // ---- Messages ------------------------------------------------------------
  // One line for one knock. What only leans or rubs is not worth a word, and a
  // boat that lies and bumps in the waves does not say the same again and again.
  class Teller{
    constructor(say){this.say=say;this.start(null);}
    start(s){this.time=s?s.time:0;this.boat=s?.boatId;this.seen=s?.touch?.n||0;this.marks=s?.touch?.marks.length||0;this.blow=null;this.soft=-99;this.told=-99;this.hardest=0;this.near=0;this.sounded=0;}
    // A knock is weighed against the hardest one told, which is forgotten little by little.
    memory(now){return this.hardest*Math.exp((this.told-now)/60);}
    said(now,speed){this.hardest=Math.max(speed,this.memory(now));this.told=now;}
    update(s,env){
      if(!s)return;
      if(s.boatId!==this.boat||s.time<this.time-.5||(s.touch?.n||0)<this.seen)this.start(s);
      this.time=s.time;
      const t=s.touch;
      if(t&&t.n>this.seen){
        this.seen=t.n;
        // The hull right after the fenders is the same blow, only worse.
        const after=this.blow||(s.time-this.soft<1.5?{speed:this.softSpeed,soft:true}:null),last=t.last;
        // A spar that swings against the quay is told as itself only when the
        // hull meets nothing: what the hull meets comes first, and a spar never
        // says the fenders went flat.
        const spar=SPARS.has(last.part),overHull=spar&&this.blow&&!SPARS.has(this.blow.part),overSpar=!spar&&this.blow&&SPARS.has(this.blow.part);
        if(!overHull&&(!this.blow||overSpar||last.energy>this.blow.energy||this.blow.soft&&!last.soft))
          this.blow={at:s.time,against:last.against,speed:Math.max(last.speed,after?.speed||0),energy:last.energy,soft:last.soft,part:last.part,flat:!spar&&!last.soft&&!!after?.soft};
      }
      // Wait for the blow to be over, so that the words tell how it went.
      if(this.blow&&s.time-this.blow.at>.45)this.tell(t);
      this.hint(s,env);
    }
    tell(t){
      const b=this.blow,now=this.time,what=AGAINST[b.against]||'noget',fresh=t.marks.length>this.marks||t.marks.some(m=>m.deep>this.deepest+.15);
      this.blow=null;this.marks=t.marks.length;this.deepest=Math.max(0,...t.marks.map(m=>m.deep));
      if(b.soft){
        this.soft=now;this.softSpeed=b.speed;
        if(b.speed>.25&&now-this.told>40){this.said(now,b.speed);this.say((b.part?'Dækkene tog stødet mod ':'Fenderne tog stødet mod ')+what+' · '+knots(b.speed),3);}
        return;
      }
      if(!fresh&&b.speed<.2||now-this.told<(fresh?12:40)&&b.speed<this.memory(now)*1.4)return;
      this.said(now,b.speed);
      this.say(b.flat?'Fenderne blev klemt flade. Siden ramte '+what+(fresh?' · skrammer i siden':'')
        :(WHO[b.part]?WHO[b.part]+' ramte '+what+(b.speed>.05?' · '+knots(b.speed):''):'Stødte mod '+what+(b.speed>.05?' med '+knots(b.speed):''))+(fresh?' · skrammer i siden':''),5);
    }
    // Said once, when she comes slowly in to a berth with her fenders still in.
    hint(s,env){
      const G=global.SailingGear;if(this.hinted===this.boat||s.time-this.sounded<.5)return;
      this.sounded=s.time;
      const speed=Math.hypot(s.vx,s.vy),way=G?.has(s.boatId,'fenders')&&!s.gear?.fenders&&!s.gear?.berth&&!s.touch&&speed>.25&&speed<2.2;
      const dock=way&&G.nearestDock(s,global.SailingBoats.get(s.boatId)),closer=dock&&dock.distance<9&&this.last-dock.distance>.02;
      this.last=dock?dock.distance:99;this.near=closer?this.near+1:0;
      if(this.near>3){this.hinted=this.boat;this.say('Du er tæt på '+(dock.id==='quay'?'kajen':'broen')+'. Fendere sættes ud under Havn.',4);}
    }
  }

  // ---- The jolt ------------------------------------------------------------
  // The boat stops and the people on board go on. The camera and the crew hang
  // on a stiff damped spring from her, and the real change of speed kicks it.
  const STIFF=42,DAMP=.3;
  class Jolt{
    constructor(){this.x=this.y=this.vx=this.vy=0;this.n=0;this.kick=0;this.calm=!!global.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}
    feel(s,dt,scene){
      const t=s.touch,last=t?.last;
      if(last){
        const push=t.n===this.n?last.kick-this.kick:t.n===this.n+1?last.kick:0;
        this.n=t.n;this.kick=last.kick;
        if(push>0){this.vx-=push*last.nx;this.vy-=push*last.ny;}
        if(push>.25&&last.at)this.splash(s,last,push,scene);
      }else this.n=this.kick=0;
      if(!this.x&&!this.y&&!this.vx&&!this.vy)return;
      for(let left=Math.min(dt,.1);left>1e-5;){
        const h=Math.min(left,1/240);left-=h;
        this.vx-=(STIFF*STIFF*this.x+2*DAMP*STIFF*this.vx)*h;this.vy-=(STIFF*STIFF*this.y+2*DAMP*STIFF*this.vy)*h;
        this.x+=this.vx*h;this.y+=this.vy*h;
      }
      if(Math.hypot(this.x,this.y)<2e-4&&Math.hypot(this.vx,this.vy)<5e-3)this.x=this.y=this.vx=this.vy=0;
      // The crew sways with it, a hand's width at the most.
      const crew=scene?.sailor;if(!crew)return;
      const c=Math.cos(s.theta),n=Math.sin(s.theta),far=clamp(9,0,.09/Math.max(1e-6,Math.hypot(this.x,this.y)));
      crew.position.set((this.x*c+this.y*n)*far,0,(this.x*n-this.y*c)*far);
    }
    // The water between the two is squeezed out, the more the harder she is hit.
    splash(s,last,push,scene){
      if(!scene?.shedDrops||last.part==='mast'||last.part==='boom'||last.at.z>2.5)return;
      const out=.4+.35*push,level=(s.heave||0)+.05;
      for(const side of [-1,1])scene.shedDrops(s,{x:last.at.x,y:last.at.y,h:clamp(last.at.z,level-.15,level+.25),vx:s.vx*.3+last.nx*out*.4-last.ny*side*out,vy:s.vy*.3+last.ny*out*.4+last.nx*side*out,
        vh:clamp(.8+.7*push,0,6),ax:0,ay:0,strength:clamp(.3+.15*push,0,1)},clamp(18*push,6,110),1);
    }
    // Laid on the camera for one picture and taken off again.
    shake(camera,centre){
      this.on=!this.calm&&(this.x||this.y);if(!this.on)return;
      const away=camera.position.distanceTo(centre),size=Math.hypot(this.x,this.y),k=Math.min(9*clamp(away/5,1,10),.03*Math.max(away,3)/size);
      this.at=this.at?.copy(camera.position)||camera.position.clone();
      camera.position.x+=this.x*k;camera.position.z-=this.y*k;camera.position.y-=size*k*.35;
    }
    still(camera){if(this.on)camera.position.copy(this.at);this.on=false;}
  }

  // ---- Scratches in the paint ----------------------------------------------
  let paint=null;
  // Three different scrapes in one picture: worn gelcoat, light and dark
  // streaks the way she slid, and a little bare glass in the middle.
  function scrapes(T){
    if(paint)return paint;
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=384;
    const c=canvas.getContext('2d');let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let k=0;k<3;k++){
      const mid=64+128*k;
      for(let i=0;i<150;i++){
        const off=(rnd()+rnd()+rnd()-1.5)/1.5,y=mid+off*50,reach=(1-off*off)*(.25+.75*rnd()),x=256+(rnd()-.5)*160*(1-Math.abs(off)*.5),half=reach*225;
        const light=rnd(),shade=c.createLinearGradient(x-half,0,x+half,0),tone=light>.42?'233,230,220':light>.18?'38,40,42':'170,176,146',a=.25+.65*rnd();
        shade.addColorStop(0,'rgba('+tone+',0)');shade.addColorStop(.15+.2*rnd(),'rgba('+tone+','+a+')');shade.addColorStop(.7+.2*rnd(),'rgba('+tone+','+a*.7+')');shade.addColorStop(1,'rgba('+tone+',0)');
        c.strokeStyle=shade;c.lineWidth=.6+2.6*rnd()*rnd();c.beginPath();c.moveTo(x-half,y+(rnd()-.5)*5);c.quadraticCurveTo(x,y+(rnd()-.5)*7,x+half,y+(rnd()-.5)*5);c.stroke();
      }
    }
    paint=new T.CanvasTexture(canvas);paint.colorSpace=T.SRGBColorSpace;paint.anisotropy=4;return paint;
  }
  const ROWS=4,SKIP=/lettering|fender|fittings|scratches|headsail|jib|sail/;
  class Scratches{
    constructor(scene){
      const T=scene.T;this.scene=scene;this.T=T;this.size='';this.drawn=-9;this.hulls=new Map();
      this.mesh=new T.Mesh(new T.BufferGeometry(),new T.MeshStandardMaterial({map:scrapes(T),vertexColors:true,transparent:true,depthWrite:false,roughness:.85,envMapIntensity:.2,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}));
      this.mesh.name='scratches';this.mesh.receiveShadow=true;scene.hull.add(this.mesh);
    }
    update(s){
      const marks=s.touch?.marks||[],size=marks.map(m=>m.x.toFixed(1)+m.length.toFixed(1)+m.deep.toFixed(1)+m.side+m.z).join();
      this.mesh.visible=marks.length>0;
      // A scratch that is being drawn out grows four times a second.
      if(size===this.size||!marks.length||Math.abs(s.time-this.drawn)<.25)return;
      this.size=size;this.drawn=s.time;this.build(marks);
    }
    // The mesh that is the outside of the hull here, looked up once.
    shell(x,y,z,side,far){
      const key=side+':'+z;if(this.hulls.has(key))return this.hulls.get(key);
      // Only the solid parts are asked. A name tag that hangs over another
      // sailor's boat turns to the eye and can't be met by a line like this.
      const solid=[];this.scene.hull.traverse(o=>{if(o.isMesh&&!o.isInstancedMesh&&o.visible&&!SKIP.test(o.name))solid.push(o);});
      const hit=this.cast(solid,x,y,side,far)[0];
      if(hit)this.hulls.set(key,hit.object);return hit?.object;
    }
    cast(objects,x,y,side,far){
      const T=this.T,ray=this.ray||=new T.Raycaster(),m=this.scene.hull.matrixWorld,from=this.from||=new T.Vector3(),way=this.way||=new T.Vector3();
      ray.set(from.set(x,y,far).applyMatrix4(m),way.set(0,0,-side).transformDirection(m));return ray.intersectObjects(objects,false);
    }
    build(marks){
      const {scene,T}=this,m=scene.model,hull=scene.hull,point=new T.Vector3(),place=[],uv=[],colour=[],index=[];
      hull.updateWorldMatrix(true,true);
      marks.forEach((mark,k)=>{
        const middle=m.deckY*(m.kind==='motor'?.62:.66),tall=(.07+.08*mark.deep)*Math.sqrt(m.length/10),columns=clamp(Math.ceil(mark.length/.12),4,28),far=mark.z+mark.side*(global.SailingBoats.sideBeamAt(m,mark.x)+1.2);
        const shell=this.shell(mark.x,middle,mark.z,mark.side,far),base=place.length/3;if(!shell)return;
        let z=null;const at=[];
        for(let i=0;i<=columns;i++)for(let j=0;j<=ROWS;j++){
          const x=clamp(mark.x+(i/columns-.5)*mark.length,m.hullSections[0][0]+.02,m.hullSections.at(-1)[0]-.05),y=middle+(j/ROWS-.5)*2*tall,hit=this.cast([shell],x,y,mark.side,far)[0];
          const own=hit?hull.worldToLocal(point.copy(hit.point)).z:null;if(own!=null)z??=own;at.push([x,y,own]);
        }
        if(z===null)return;
        at.forEach(([x,y,own],n)=>{
          z=own??z;place.push(x,y,z+mark.side*.006);
          uv.push(Math.floor(n/(ROWS+1))/columns,((k%3)+(n%(ROWS+1))/ROWS)/3);colour.push(1,1,1,.65+.35*mark.deep);
        });
        for(let i=0;i<columns;i++)for(let j=0;j<ROWS;j++){const a=base+i*(ROWS+1)+j,b=a+ROWS+1;index.push(...(mark.side>0?[a,b,a+1,b,b+1,a+1]:[a,a+1,b,b,a+1,b+1]));}
      });
      const old=this.mesh.geometry,shape=this.mesh.geometry=new T.BufferGeometry();old.dispose();
      shape.setAttribute('position',new T.Float32BufferAttribute(place,3));shape.setAttribute('uv',new T.Float32BufferAttribute(uv,2));shape.setAttribute('color',new T.Float32BufferAttribute(colour,4));
      shape.setIndex(index);shape.computeVertexNormals();
    }
  }
  global.TackKnocks={AGAINST,Teller,Jolt,Scratches};
})(globalThis);
