/* What one sees of a sailing boat's bow thruster. The cruiser has a tunnel
   through her fore foot: a dark opening in each side with a rounded lip, and a
   small propeller inside. The Racer has a leg that folds down through a hatch
   while the engine runs. The physics are in simulation/gear.js. */
(function(global){
  'use strict';
  const DARK='#0c1214',LIP='#c9ced0',METAL='#8f989b',TURN=Math.PI*2;
  // How far out the hull is at a height below the water.
  function sideAt(model,x,y){
    const B=global.SailingBoats;let near=0,far=B.halfBeamAt(model,x);
    for(let i=0;i<18;i++){const z=(near+far)/2;if(B.hullBottom(model,x,z)<y)near=z;else far=z;}
    return (near+far)/2;
  }
  class BowThruster{
    constructor(scene,thruster){
      const T=scene.T,{x,y}=thruster.position,r=thruster.diameter/2;
      this.root=new T.Group();this.root.name='bow-thruster';this.spin=[];scene.hull.add(this.root);
      const paint=(color,more)=>new T.MeshStandardMaterial({color,roughness:.55,metalness:.1,side:T.DoubleSide,...more});
      this.folds=thruster.folds;this.down=thruster.folds?0:1;
      const screw=paint(METAL,{metalness:.6,roughness:.35});
      const blades=(at,parent)=>{const g=new T.Group();for(let k=0;k<4;k++){const b=new T.Mesh(new T.PlaneGeometry(r*.46,r*.82),screw);b.position.set(-Math.sin(k*TURN/4)*r*.5,Math.cos(k*TURN/4)*r*.5,0);b.rotation.set(0,.5,k*TURN/4,'ZYX');g.add(b);}
        const hub=new T.Mesh(new T.CylinderGeometry(r*.24,r*.24,r*1.1,12).rotateX(Math.PI/2),screw);g.add(hub);g.position.copy(at);parent.add(g);this.spin.push(g);};
      if(this.folds){
        const leg=this.leg=new T.Group(),top=global.SailingBoats.hullBottom(scene.model,x,0);this.drop=top-y+r;
        const strut=new T.Mesh(new T.BoxGeometry(.05,top-y,.035),screw);strut.position.set(x,(top+y)/2,0);
        const ring=new T.Mesh(new T.CylinderGeometry(r*1.12,r*1.12,.11,28,1,true).rotateX(Math.PI/2),paint(DARK));ring.position.set(x,y,0);
        leg.add(strut,ring);blades(new T.Vector3(x,y,0),leg);this.root.add(leg);
        return;
      }
      // Rings of points that follow the hull, so the lip lies on her skin.
      const rings=[0,.72,1,1.02,1.16],n=36,lip=new T.Color(LIP),dark=new T.Color(DARK);
      for(const side of [-1,1]){
        const place=[],colour=[],index=[];
        rings.forEach((k,j)=>{for(let i=0;i<=n;i++){
          const a=i/n*TURN,u=x+r*k*Math.cos(a)*1.04,v=y+r*k*Math.sin(a),out=[.0045,.0045,.0045,.007,.001][j];
          place.push(u,v,side*(sideAt(scene.model,u,v)+out));const c=j>2?lip:dark;colour.push(c.r,c.g,c.b);
          if(j&&i<n){const p=j*(n+1)+i,q=p-n-1;index.push(q,p,q+1,p,p+1,q+1);}
        }});
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(place,3));g.setAttribute('color',new T.Float32BufferAttribute(colour,3));g.setIndex(index);g.computeVertexNormals();
        const mesh=new T.Mesh(g,paint('#ffffff',{vertexColors:true}));mesh.receiveShadow=true;this.root.add(mesh);
        blades(new T.Vector3(x,y,side*(sideAt(scene.model,x,y)+.006)),this.root);
      }
    }
    // `engine` is the state of the boat's engine, or nothing when it is off.
    update(engine,dt){
      if(this.folds){
        const goal=engine?1:0,by=dt/1.2;this.down+=Math.max(-by,Math.min(by,goal-this.down));
        this.leg.visible=this.down>.01;const k=this.down*this.down*(3-2*this.down);this.leg.position.y=(1-k)*this.drop;
      }
      const turn=(engine?.bow||0)*dt*34;if(turn)for(const s of this.spin)s.rotation.z-=turn;
    }
  }
  global.TackBowThruster=BowThruster;
})(globalThis);
