/* Small things on the people who sail, seen close to on High and Ultra: the
   straps, buckle and reflective band of the lifejacket, ears and the button
   of the cap, cuffs, knee and elbow patches, a watch and the soles of the boots.
   One instanced mesh for each kind, for everybody aboard: six draw calls, none
   when the camera is far off. */
(function(g){
'use strict';
const MOST=24,STRAP='#1c2226',BUCKLE='#b9c2c5',BAND='#dfe6da',PATCH='#46555d';
// Seen from here or closer, in metres, a boat this long shows them.
const reach=length=>12+2.6*length;

// The torso's own measure: x across, z forward, y along the back in halves of
// its length. These are the measures of the vest (scene-resources.js): height,
// half width and half depth.
const SHAPE=[[-.49,.08,.058],[-.43,.145,.087],[-.26,.167,.103],[-.12,.168,.111],[.07,.184,.129],[.22,.198,.12],[.34,.180,.108],[.44,.128,.090],[.51,.070,.060]];
// The vest's surface at a height and a side distance, lifted a few millimetres.
function skin(y,x,face,lift=.005){
  let i=1;while(i<SHAPE.length-1&&SHAPE[i][0]<y)i++;
  const [a,w,d]=SHAPE[i-1],[b,v,e]=SHAPE[i],t=Math.max(0,Math.min(1,(y-a)/(b-a))),width=w+(v-w)*t,depth=d+(e-d)*t;
  const front=Math.sqrt(Math.max(0,1-(x/width)**2)),pad=face>0?front*Math.min(1,Math.abs(x)*24)*.030*Math.max(0,1-Math.abs(y-.06)*1.8):0;
  return [x,y,face*(depth*front+pad+lift)];
}
// A flat band laid on the vest, up and down it.
function ribbon(kit,x,width,y0,y1,face,colour,lift){
  const n=Math.max(1,Math.ceil((y1-y0)/.08));
  for(let i=0;i<n;i++){
    const a=y0+(y1-y0)*i/n,b=y0+(y1-y0)*(i+1)/n,l=x-width/2,r=x+width/2;
    kit.quad(skin(a,l,face,lift),skin(a,r,face,lift),skin(b,r,face,lift),skin(b,l,face,lift),colour);
  }
}
// A band across the vest, from one side distance to another.
function across(kit,x0,x1,y0,y1,face,colour,lift){
  const n=6;
  for(let i=0;i<n;i++){
    const a=x0+(x1-x0)*i/n,b=x0+(x1-x0)*(i+1)/n;
    kit.quad(skin(y0,a,face,lift),skin(y0,b,face,lift),skin(y1,b,face,lift),skin(y1,a,face,lift),colour);
  }
}
function jacket(T,Kit){
  const kit=new Kit(T);
  for(const side of [-1,1]){
    for(const face of [-1,1])ribbon(kit,side*.072,.030,-.30,.44,face,STRAP);
    ribbon(kit,side*.082,.066,-.22,-.07,1,'#2b3438',.008);
    across(kit,side*.049,side*.115,-.082,-.055,1,STRAP,.011);
    across(kit,side*.052,side*.092,.19,.235,1,BUCKLE,.010);
    // The belt goes round under the arms.
    for(let i=0;i<4;i++)for(const face of [-1,1]){
      const at=(k,y)=>skin(y,side*.166*Math.sin(k/4*Math.PI/2),face,.006);
      kit.quad(at(i,-.33),at(i+1,-.33),at(i+1,-.27),at(i,-.27),STRAP);
    }
  }
  across(kit,-.033,.033,-.335,-.265,1,BUCKLE,.010);across(kit,-.015,.015,-.313,-.287,1,STRAP,.013);
  across(kit,-.11,.11,.14,.19,-1,BAND,.013);
  ribbon(kit,0,.012,.22,.34,1,BUCKLE,.009);
  kit.place(new T.CylinderGeometry(.062,.070,.11,14,1,true),STRAP,0,.50,0);
  return kit;
}
// Measured from the middle of the cap, the face towards +z.
function ears(T,Kit){
  const kit=new Kit(T);
  for(const side of [-1,1]){kit.ball(side*.079,-.048,-.012,.010,.026,.017,'#ffffff',8);kit.ball(side*.086,-.048,-.009,.004,.014,.008,'#c9b4ac',6);}
  return kit;
}
function button(T,Kit){
  const kit=new Kit(T);kit.ball(0,.092,0,.012,.007,.012,'#e8eae6',8);return kit;
}
function sole(T,Kit){
  const kit=new Kit(T);
  kit.box(.012,-.036,0,.205,.012,.106,'#aab3b4');kit.box(.012,-.027,0,.196,.008,.112,'#e4e6e1');
  return kit;
}
// A short open sleeve of unit radius and height, round a limb.
function band(T,Kit){
  const kit=new Kit(T);
  kit.place(new T.CylinderGeometry(1,1,1,14,1,true),'#ffffff',0,0,0);
  return kit;
}
class CrewClose{
  constructor(scene){this.scene=scene;this.on=false;this.meshes=null;this.people=[];this.hull=null;this.matrix=new scene.T.Matrix4();this.local=new scene.T.Matrix4();this.colour=new scene.T.Color();}
  set(on){
    this.on=on;
    if(!on&&this.meshes)for(const mesh of this.meshes)mesh.visible=false;
  }
  // Every sailor is noted when built. A new hull starts a new list.
  add(person){
    if(this.hull!==this.scene.hull){this.hull=this.scene.hull;this.people=[];}
    this.people.push(person);
  }
  build(){
    const scene=this.scene,T=scene.T,Kit=g.SailingBoatDetails.Kit;
    const paint=(more={})=>new T.MeshStandardMaterial({vertexColors:true,roughness:.7,envMapIntensity:.25,...more});
    const make=(kit,most,material=paint(),name)=>{
      const mesh=new T.InstancedMesh(kit.build(material).geometry,material,most);
      mesh.name=name;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=false;mesh.receiveShadow=true;scene.scene.add(mesh);return mesh;
    };
    this.jackets=make(jacket(T,Kit),MOST,paint({side:T.DoubleSide}),'crew-close-jacket');
    this.ears=make(ears(T,Kit),MOST,paint(),'crew-close-ears');
    this.buttons=make(button(T,Kit),MOST,paint(),'crew-close-buttons');
    this.soles=make(sole(T,Kit),MOST*2,paint(),'crew-close-soles');
    this.bands=make(band(T,Kit),MOST*9,paint({side:T.DoubleSide,roughness:.85}),'crew-close-bands');
    this.meshes=[this.jackets,this.ears,this.buttons,this.soles,this.bands];
  }
  // Drawn only while the part itself and everything holding it is.
  seen(part){for(let o=part;o;o=o.parent)if(!o.visible)return false;return true;}
  put(mesh,frame,colour,at,scale){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    if(at){this.local.makeScale(...scale).setPosition(...at);this.matrix.multiplyMatrices(frame,this.local);}
    else this.matrix.copy(frame);
    mesh.setMatrixAt(mesh.count,this.matrix);
    if(colour)mesh.setColorAt(mesh.count,this.colour.set(colour));
    mesh.count++;
  }
  // Called just before the frame is drawn, when everybody has moved.
  update(){
    const scene=this.scene;
    const near=this.on&&this.hull===scene.hull&&this.people.length>0&&scene.camera.position.distanceTo(scene.boatRoot.position)<reach(scene.model.length);
    if(!near){if(this.meshes)for(const mesh of this.meshes)mesh.visible=false;return;}
    if(!this.meshes)this.build();
    for(const mesh of this.meshes){mesh.count=0;mesh.visible=true;}
    scene.boatRoot.updateMatrixWorld(true);
    for(const p of this.people){
      // Costumes without the sailing suit keep their own looks.
      const suit=p.rig.mesh;if(!suit.material.visible||!p.head.material.visible||!this.seen(suit))continue;
      // Parts drawn in a shared batch are no longer meshes, but stay in place.
      if(!p.detailedVest&&p.torso.material?.visible&&this.seen(p.torso))this.put(this.jackets,p.torso.matrixWorld,'#ffffff');
      if(this.seen(p.cap)&&p.cap.material.visible){
        this.put(this.ears,p.cap.matrixWorld,p.head.material.color);
        this.put(this.buttons,p.cap.matrixWorld);
      }
      for(const foot of p.feet)if(this.seen(foot))this.put(this.soles,foot.matrixWorld);
      for(const {limb,side,middle,end} of p.rig.chain){
        if(limb.start==='hips'){
          // Reinforced patch below the knee and a strap at the ankle. Each
          // sits just outside the suit: its girth there, and a few millimetres.
          this.put(this.bands,middle.matrixWorld,PATCH,[0,-.085,0],[.0775,.075,.072]);
          this.put(this.bands,end.matrixWorld,STRAP,[0,.060,0],[.050,.030,.047]);
        }else{
          this.put(this.bands,middle.matrixWorld,PATCH,[0,-.055,0],[.0555,.060,.054]);
          this.put(this.bands,end.matrixWorld,STRAP,[0,.035,0],[.034,.035,.033]);
          if(side===0)this.put(this.bands,end.matrixWorld,BUCKLE,[0,.064,0],[.036,.016,.035]);
        }
      }
    }
    for(const mesh of this.meshes){mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;}
  }
}
g.SailingCrewClose=CrewClose;
})(globalThis);
