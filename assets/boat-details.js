/* Deck gear for the five boats, modelled on photographs of real ones.
   Everything that never moves is merged into two meshes per boat, one painted
   and one metal, so the extra gear costs two draw calls. The few parts that do
   move - vane, flag, winch handles, cranks, ropes - follow the simulation. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const mix=(a,b,t)=>a+(b-a)*t;

  // Collects coloured parts and turns them into one geometry.
  class Kit{
    constructor(T){this.T=T;this.position=[];this.normal=[];this.color=[];this.index=[];}
    add(geometry,color,matrix){
      const T=this.T,base=this.position.length/3,p=geometry.attributes.position,n=geometry.attributes.normal;
      const tint=new T.Color(color),v=new T.Vector3(),turn=matrix&&new T.Matrix3().getNormalMatrix(matrix);
      for(let i=0;i<p.count;i++){
        v.fromBufferAttribute(p,i);if(matrix)v.applyMatrix4(matrix);
        this.position.push(v.x,v.y,v.z);
        v.fromBufferAttribute(n,i);if(turn)v.applyMatrix3(turn).normalize();
        this.normal.push(v.x,v.y,v.z);this.color.push(tint.r,tint.g,tint.b);
      }
      const index=geometry.index;
      for(let i=0;i<(index?index.count:p.count);i++)this.index.push(base+(index?index.getX(i):i));
      geometry.dispose();
    }
    place(geometry,color,x,y,z,rx=0,ry=0,rz=0,sx=1,sy=1,sz=1){
      const T=this.T;
      this.add(geometry,color,new T.Matrix4().compose(new T.Vector3(x,y,z),
        new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),new T.Vector3(sx,sy,sz)));
    }
    box(x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0){this.place(new this.T.BoxGeometry(sx,sy,sz),color,x,y,z,rx,ry,rz);}
    ball(x,y,z,sx,sy,sz,color,sides=12){this.place(new this.T.SphereGeometry(1,sides,Math.ceil(sides*.6)),color,x,y,z,0,0,0,sx,sy,sz);}
    drum(x,y,z,r,h,color,top=r,sides=14){this.place(new this.T.CylinderGeometry(top,r,h,sides),color,x,y,z);}
    rod(a,b,r,color,sides=6,end=r,open=false){
      const T=this.T,A=new T.Vector3(...a),B=new T.Vector3(...b),length=A.distanceTo(B);
      if(length<1e-5)return;
      this.add(new T.CylinderGeometry(end,r,length,sides,1,open),color,new T.Matrix4().compose(A.clone().add(B).multiplyScalar(.5),
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize()),new T.Vector3(1,1,1)));
    }
    // Only the two ends of a bent tube are closed; nobody sees the joints inside.
    tube(points,r,color,sides=6){for(let i=1;i<points.length;i++)this.rod(points[i-1],points[i],r,color,sides,r,i>1&&i<points.length-1);}
    // Separate faces keep each quad's own colour and a crisp fold.
    quad(a,b,c,d,color){
      const T=this.T,g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...d],3));
      g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();this.add(g,color);
    }
    // A coiled line lying on deck.
    coil(x,y,z,r,color,turns=3){
      for(let i=0;i<turns;i++)this.place(new this.T.TorusGeometry(r*(1-.17*i),.011,5,18),color,x,y+i*.014,z,Math.PI/2,0,0);
    }
    build(material){
      const T=this.T,g=new T.BufferGeometry(),marks=this.marks;
      g.setAttribute('position',new T.Float32BufferAttribute(this.position,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));
      g.setIndex(this.index);const mesh=new T.Mesh(g,material);
      mesh.castShadow=mesh.receiveShadow=true;if(marks)mesh.userData.marks=marks;return mesh;
    }
  }
  // Notes which points in the kits belong to a part that can be pointed out.
  function mark(part,kits,draw){
    const from=kits.map(kit=>kit.position.length/3);draw();
    kits.forEach((kit,i)=>(kit.marks??=[]).push([part,from[i],kit.position.length/3]));
  }

  const STEEL='#c3ccce',BLACK='#1b2226',NAVY='#1f3550',ROPE=['#c9493d','#2f6fa8','#e4dfcf','#3f8f62'];

  // Rough paint underfoot, stopping short of the rail and the cockpit.
  function grip(kit,scene,x0,x1,inner,margin,color,y,offset=0,step=.55){
    const deck=y??scene.model.deckY+.007;
    for(const side of [-1,1])for(let x=x0;x<x1-.01;x+=step){
      const b=Math.min(x1,x+step-.045),i0=inner(x),i1=inner(b);
      const o0=scene.halfBeamAt(x)-margin,o1=scene.halfBeamAt(b)-margin;
      if(o0<=i0+.05||o1<=i1+.05)continue;
      const corners=[[x,deck,offset+side*i0],[x,deck,offset+side*o0],[b,deck,offset+side*o1],[b,deck,offset+side*i1]];
      kit.quad(...(side>0?corners:corners.reverse()),color);
    }
  }
  function rail(kit,scene,x0,x1,inset,y,r,color,offset=0,n=16){
    for(const side of [-1,1])kit.tube(Array.from({length:n+1},(_,i)=>{
      const x=mix(x0,x1,i/n);return [x,y,offset+side*Math.max(.01,scene.halfBeamAt(x)-inset)];
    }),r,color,5);
  }
  function clutches(kit,x,y,z,count){
    for(let i=0;i<count;i++){
      const at=z+(i-(count-1)/2)*.062;
      kit.box(x,y+.03,at,.15,.055,.046,BLACK);
      kit.box(x+.02,y+.066,at,.10,.014,.030,'#d8dbd6',0,0,.12);
    }
  }
  function track(kit,metal,points,car){
    metal.tube(points,.014,STEEL,5);
    kit.box(car[0],car[1]+.03,car[2],.13,.05,.07,BLACK);
    kit.place(new kit.T.TorusGeometry(.032,.012,6,14),'#d9dcd8',car[0],car[1]+.085,car[2]);
  }

  // The small things of a racing keelboat, in low-poly rounded shapes.
  // A moulded hatch: rounded lip, smoked lid and two hinges.
  function hatch(kit,metal,x,y,sx,sz,lid){
    const {cap}=global.TackCraftKit,plan=(a,b)=>[[x-a,-b],[x+a,-b],[x+a,b],[x-a,b]];
    cap(kit,plan(sx/2,sz/2),plan(sx/2-.02,sz/2-.02),y,y+.034,'#2a353b',{corner:.11,r:.018,steps:2});
    cap(kit,plan(sx/2-.055,sz/2-.055),plan(sx/2-.075,sz/2-.075),y+.030,y+.046,lid,{corner:.08,r:.012,steps:2});
    for(const side of [-1,1])metal.box(x-sx/2+.02,y+.040,side*sz*.24,.05,.014,.04,STEEL);
  }
  // Rope clutches: a rounded body for each line with its lever lying along it.
  function jammers(kit,x,y,z,count){
    const {loft}=global.TackCraftKit;
    for(let i=0;i<count;i++){
      const at=z+(i-(count-1)/2)*.062,ring=(h,k)=>({x,y:y+h,z:at,a:.082*k,b:.027*k,p:4,tilt:h*.12});
      loft(kit,[ring(0,1),ring(.040,1),ring(.060,.82)],BLACK,{sides:8});
      kit.rod([x+.055,y+.066,at],[x-.045,y+.080,at],.010,'#d8dbd6',5);
    }
  }
  function racer(kit,metal,scene){
    const {soft,loft,pipe}=global.TackCraftKit,m=scene.model,c=scene.cockpitFor(),deck=m.deckY,bow=m.hullSections.at(-1)[0]-.25,mast=m.mastX;
    const panel='#aeb3ad',dark='#2c363b';
    grip(kit,scene,c.x1+.10,bow-.55,x=>x<mast+.55?.52:.10,.13,panel);
    grip(kit,scene,c.x0+.05,c.x1+.04,()=>c.halfWidth+.10,.10,panel);
    // Toe rail forward of the shrouds and a hiking pad along the side.
    rail(kit,scene,mast-.2,bow,.03,deck+.018,.016,dark);
    for(const side of [-1,1]){
      const z=x=>side*(scene.halfBeamAt(x)-.055);
      kit.tube([[c.x0+.35,deck+.030,z(c.x0+.35)],[-2.4,deck+.030,z(-2.4)],[c.x1+.3,deck+.030,z(c.x1+.3)]],.032,'#22292d',6);
      track(kit,metal,[[.15,deck+.022,side*.80],[1.05,deck+.022,side*.62]],[.55,deck+.022,side*.715]);
      // Control lines led aft to a bank of clutches at the front of the cockpit.
      jammers(kit,c.x1+.36,deck+.004,side*.33,4);
      for(let i=0;i<4;i++){
        const at=side*.33+(i-1.5)*.062;
        kit.tube([[mast-.06,deck+.05,side*(.07+.02*i)],[mast-.42,deck+.018,at],[c.x1+.34,deck+.022,at]],.006,ROPE[(i+(side>0?2:0))%4],5);
        kit.tube([[c.x1+.28,deck+.022,at],[c.x1+.06,deck+.018,at+side*.03],[c.x1-.03,c.floorY+.20,at+side*.05]],.006,ROPE[(i+(side>0?2:0))%4],5);
      }
      for(let i=0;i<3;i++)kit.place(new kit.T.TorusGeometry(.10*(1-.17*i),.011,4,12),side>0?ROPE[0]:ROPE[3],c.x1-.24,c.floorY+.035+i*.014,side*.55,Math.PI/2);
      // Organiser blocks at the foot of the mast, where the halyards turn aft.
      for(let i=0;i<4;i++){const z=side*(.17+.05*i),x=mast-.10-.035*i;kit.drum(x,deck+.022,z,.028,.020,BLACK,.028,8);metal.drum(x,deck+.040,z,.012,.018,STEEL,.009,6);}
      // A lower lifeline between the forward stanchions.
      const post=[mast+.30,mast+1.34,bow-.18],rim=x=>side*(scene.halfBeamAt(x)-.045);
      for(let i=1;i<post.length;i++)metal.rod([post[i-1],deck+.11,rim(post[i-1])],[post[i],deck+.11,rim(post[i])],.005,STEEL,4,.005,true);
      // Pushpit on each quarter, its rail bent in one piece.
      const stern=m.hullSections[0][0],q=x=>side*(scene.halfBeamAt(x)-.07);
      pipe(metal,[[stern+.10,deck,q(stern+.10)],[stern+.10,deck+.48,q(stern+.10)],[stern+.62,deck+.46,q(stern+.62)],[stern+.95,deck+.02,q(stern+.95)]],.014,STEEL,{sides:5,caps:false,steps:4,round:.16});
      metal.rod([stern+.10,deck+.26,q(stern+.10)],[stern+.74,deck+.26,q(stern+.74)],.007,STEEL,4,.007,true);
      // Sheet bags hung on the cockpit walls.
      soft(kit,c.x0+1.45,deck-.17,side*(c.halfWidth-.045),.46,.19,.07,'#232d33',{r:.035,seg:3});
      kit.box(c.x0+1.45,deck-.078,side*(c.halfWidth-.082),.42,.014,.008,'#e4dfcf');
      // Steering compass in its pod, one on each side of the cockpit front.
      kit.drum(c.x1+.14,deck+.025,side*(c.halfWidth+.04),.075,.05,BLACK,.062,10);
      kit.ball(c.x1+.14,deck+.050,side*(c.halfWidth+.04),.052,.035,.052,'#b9d2d6',8);
      metal.box(mast-.60,deck+.02,side*m.beam*.43,.18,.03,.06,STEEL);
      metal.rod([mast-.60,deck,side*m.beam*.43],[mast-.60,deck+.20,side*m.beam*.42],.018,STEEL);
      // Pulpit low over the bow.
      pipe(metal,[[bow-1.3,deck,side*(scene.halfBeamAt(bow-1.3)-.05)],[bow-1.2,deck+.46,side*(scene.halfBeamAt(bow-1.2)-.05)],[bow-.18,deck+.50,side*.14]],.014,STEEL,{sides:6,caps:false,steps:5,round:.14});
      metal.rod([bow-.18,deck+.50,side*.14],[bow-.22,deck,side*.10],.013,STEEL);
      // Foot braces moulded across the cockpit sole.
      // Three foot braces a side, their tops rounded.
      for(const [x,z,half] of [[c.x0+.41,.50,.22],[c.x0+1.3,.50,.22],[c.x0+2.35,.46,.31]]){
        const brace=(y,k)=>({x,y,z:side*z,a:.050*k,b:half*k,p:6});
        loft(kit,[brace(c.floorY-.01,1),brace(c.floorY+.05,1),brace(c.floorY+.075,.74)],dark,{sides:12});
      }
      soft(kit,-4.62,deck-.21,side*.62,.03,.13,.34,dark,{r:.014,seg:3});
    }
    metal.rod([bow-.18,deck+.50,-.14],[bow-.18,deck+.50,.14],.014,STEEL);
    // Forehatch and the long gennaker hatch, both flush with rounded corners.
    hatch(kit,metal,mast+1.35,deck+.006,.58,.56,'#4f6771');
    hatch(kit,metal,mast+2.50,deck+.002,1.05,.42,'#46535a');
    kit.drum(mast,deck+.035,0,.15,.07,dark,.13);
    // The collar where the sprit leaves the bow, and the tack block ahead of it.
    kit.place(new kit.T.TorusGeometry(.046,.016,5,12),BLACK,bow-.20,deck+.048,0,0,Math.PI/2);
    kit.drum(bow-.02,deck+.018,.085,.030,.030,BLACK,.024,8);
    // Numerals the afterguard steers by, in rounded pods on a bracket behind the mast.
    metal.rod([mast-.11,deck+.52,0],[mast-.11,deck+1.04,0],.012,STEEL,5);
    for(let i=0;i<3;i++){
      const y=deck+.98+i*-.19;
      soft(kit,mast-.13,y,0,.05,.168,.25,'#12181b',{r:.022,seg:3});kit.box(mast-.157,y,0,.006,.10,.18,i===1?'#d9e6c8':'#c4d8d9');
      metal.box(mast-.092,y,0,.034,.025,.05,STEEL);
    }
    kit.tube([[m.jibTackX??4.55,deck+.05,.03],[bow+.80,deck+.075,0]],.009,ROPE[0],5);
    return {ropes:[['mainSheet',.012,ROPE[0]],['jibSheets',.009,ROPE[3]],['shrouds',.006,'#2b3438'],['vang',.010,ROPE[2]]]};
  }

  function dinghy(kit,metal,scene){
    // Clip-on wind vane at eye height, the first thing an ILCA sailor looks at.
    const m=scene.model,x=m.mastX,y=m.boomY+.36;
    global.TackLaser.fittings(kit,metal,scene);
    kit.drum(x,y,0,.041,.055,BLACK,.041);
    metal.rod([x+.02,y,0],[x+.33,y+.05,0],.0045,STEEL);
    metal.rod([x+.33,y+.03,0],[x+.33,y+.12,0],.0035,STEEL);
    return {vaneAt:[x+.33,y+.125,0],vaneSize:.55};
  }

  function foiler(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),deck=m.deckY,mast=m.mastX,bow=m.hullSections.at(-1)[0];
    const skin='#1a2f38',pale='#d9e0d9',mint='#6fcfbc';
    grip(kit,scene,c.x1+.55,bow-1.3,x=>x<mast+.7?.62:.16,.20,'#2b444d',undefined,0,.95);
    grip(kit,scene,c.x0-1.9,c.x0-.15,()=>.25,.20,'#2b444d',undefined,0,.95);
    for(const side of [-1,1]){
      // Jib track, shroud plate, hydraulic lines to the foil arm.
      metal.tube(Array.from({length:7},(_,i)=>{const a=(.10+.19*i/6)*side;return [mast+5.9-5.2*Math.cos(a*1.6),deck+.03,5.2*Math.sin(a*1.6)*.62];}),.022,STEEL,5);
      metal.box(mast-.5,deck+.03,side*2,.30,.05,.10,STEEL);
      kit.tube([[-1.0,deck+.02,side*.42],[-.1,deck+.02,side*.8],[.55,deck+.02,side*1.75]],.022,mint,5);
      kit.tube([[-1.0,deck+.02,side*.34],[-.05,deck+.02,side*.72],[.65,deck+.02,side*1.70]],.022,BLACK,5);
      kit.box(5.2,deck+.012,side*.62,.62,.018,.44,'#10191e');
    }
    // Curved mainsheet track across the stern and its carriage.
    metal.tube(Array.from({length:11},(_,i)=>{const a=(i/10-.5)*.42;return [-7.8+.5-.5*Math.cos(a*3),deck+.05,1.62*(i/5-1)];}),.030,STEEL,6);
    // A flight display at the fore end of each trench.
    for(const side of [-1,1]){kit.box(c.x1+.16,deck+.24,side*1.15,.05,.18,.34,'#0f1619',0,0,-.25);kit.box(c.x1+.13,deck+.24,side*1.15,.012,.13,.28,'#5fb9b4',0,0,-.25);}
    // Umpire and broadcast masts aft, camera and wind wand on the bowsprit.
    for(const [x,z,h] of [[-9.15,.62,1.35],[-9.15,-.62,1.05]]){metal.rod([x,deck,z],[x-.12,deck+h,z],.028,'#59666b',6,.018);kit.ball(x-.12,deck+h+.05,z,.10,.075,.10,pale);}
    metal.rod([m.length*.5+1.55,deck+.18,0],[m.length*.5+1.62,deck+1.15,0],.016,STEEL,5,.009);
    kit.box(m.length*.5+.9,deck+.19,0,.16,.12,.12,BLACK);
    kit.drum(mast,deck+.05,0,.44,.10,'#0f1a1f',.36,20);
    kit.tube([[mast+.45,deck+.03,.2],[bow-1.4,deck+.03,.12]],.012,ROPE[1],4);
    return {ropes:[['mainSheet',.030,'#c7d2cb'],['shrouds',.018,'#17242a'],['forestay',.018,'#17242a']],runners:{foot:[-8.7,deck+.05,1.15],height:23},cranks:true,vaneAt:[m.length*.5+1.62,deck+1.17,0],vaneSize:1.1};
  }

  function catamaran(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),deck=m.deckY,half=m.hullOffsets[1],[beamX,aftX]=m.crossbeamX||[2.35,-7];
    const bow=m.hullSections.at(-1)[0],red='#c93b30';
    for(const offset of m.hullOffsets){
      grip(kit,scene,c.x1+.9,bow-1.2,()=>.03,.10,'#2c3a40',undefined,offset,1.0);
      grip(kit,scene,-10.4,c.x0-.2,()=>.03,.08,'#2c3a40',undefined,offset,.9);
      // Foredeck hatches, mooring points and a cutwater strip.
      for(const x of [5.4,8.0]){kit.box(x,deck+.022,offset,.60,.022,.42,'#111a1f');metal.box(x-.24,deck+.036,offset,.05,.012,.10,STEEL);}
      metal.box(bow-.75,deck+.03,offset,.14,.04,.09,STEEL);
      // Backrests for the crew line the outboard edge.
      const out=Math.sign(offset);
      kit.tube([[c.x0+.1,deck+.24,offset+out*.60],[c.x0+.35,deck+.52,offset+out*.66],[c.x1-.4,deck+.52,offset+out*.66],[c.x1-.1,deck+.24,offset+out*.60]],.030,BLACK,6);
      for(let x=c.x0+.9;x<c.x1-.5;x+=1.15)metal.rod([x,deck+.20,offset+out*.59],[x,deck+.52,offset+out*.66],.018,'#6f7b7f');
      // Winch, clutches and hydraulic manifold where hull and beam meet.
      kit.drum(beamX+.05,deck+.47,offset*.86,.19,.18,BLACK,.15,18);metal.drum(beamX+.05,deck+.60,offset*.86,.13,.09,STEEL,.14,18);
      kit.box(aftX+1.15,deck+.36,offset*.80,.46,.30,.62,'#202c31');
      for(let i=0;i<4;i++)metal.rod([aftX+1.15,deck+.53,offset*.80+(i-1.5)*.13],[aftX+1.15,deck+.62,offset*.80+(i-1.5)*.13],.028,i%2?red:STEEL);
      kit.tube([[aftX+1.4,deck+.30,offset*.80],[-3,deck+.30,offset*.84],[.4,deck+.30,offset*.88]],.026,BLACK,5);
      kit.tube([[aftX+1.4,deck+.30,offset*.80-.07],[-3,deck+.30,offset*.84-.07],[.4,deck+.30,offset*.88-.07]],.018,red,5);
    }
    // Net lashings along both hulls.
    for(const side of [-1,1])for(let x=aftX+.7;x<beamX-.6;x+=.42)kit.rod([x,deck+.20,side*(half-.76)],[x+.12,deck+.10,side*(half-.62)],.010,'#d8d8cc',4);
    // Wing-sheet track on the aft beam, jib track on the forward one.
    metal.tube(Array.from({length:13},(_,i)=>[aftX-.05,deck+.40,(i/6-1)*(half-1.2)]),.034,STEEL,6);
    metal.tube(Array.from({length:9},(_,i)=>{const z=(i/4-1)*2.9;return [beamX+.18-.035*z*z*.35,deck+.42,z];}),.028,STEEL,6);
    // Camera masts on the aft beam.
    for(const side of [-1,1]){metal.rod([aftX,deck+.36,side*3.4],[aftX-.1,deck+1.55,side*3.4],.026,'#59666b',6,.018);kit.ball(aftX-.1,deck+1.6,side*3.4,.11,.08,.11,'#dfe3dc');}
    kit.ball(m.mastX,deck+.50,0,.42,.16,.42,'#0f171b',16);
    metal.rod([bow+1.5,deck+.30,0],[bow+1.56,deck+1.35,0],.018,STEEL,5,.010);
    return {cranks:true,vaneAt:[bow+1.56,deck+1.37,0],vaneSize:1.2,ropes:[['catRigLines',.022,'#79868a']],sheet:{x:aftX-.05,y:deck+.46,span:half-1.3}};
  }

  const BUILDERS={laser:dinghy,optimist:(kit,metal,scene)=>global.TackOptimist.fittings(kit,metal,scene),dinghy:racer,yacht:(kit,metal,scene)=>global.TackYacht.fittings(kit,metal,scene),folkboat:(kit,metal,scene)=>global.TackFolkboat.fittings(kit,metal,scene),'12metre':(kit,metal,scene)=>global.TackTolvMeter.fittings(kit,metal,scene),ac75:foiler,ac72:catamaran,
    faaborg3:(kit,metal,scene)=>global.TackFaaborg3.fittings(kit,metal,scene),
    ferry:(kit,metal,scene)=>global.TackFerry.fittings(kit,metal,scene),rib:(kit,metal,scene)=>global.TackRib.fittings(kit,metal,scene),jetski:(kit,metal,scene)=>global.TackJetski.fittings(kit,metal,scene),gummi:(kit,metal,scene)=>global.TackGummi.fittings(kit,metal,scene),speedboat:(kit,metal,scene)=>global.TackSpeedboat.fittings(kit,metal,scene),sportsfisker:(kit,metal,scene)=>global.TackSportsfisker.fittings(kit,metal,scene),wakeboard:(kit,metal,scene)=>global.TackWakeboard.fittings(kit,metal,scene),racerkat:(kit,metal,scene)=>global.TackRacerkat.fittings(kit,metal,scene),minijet:(kit,metal,scene)=>global.TackMinijet.fittings(kit,metal,scene),mahogni:(kit,metal,scene)=>global.TackMahogni.fittings(kit,metal,scene),
    windsurfer:(kit,metal,scene)=>global.TackWindsurf.fittings(kit,metal,scene),
    skiff:(kit,metal,scene)=>global.TackSkiff.fittings(kit,metal,scene),
    hobie16:(kit,metal,scene)=>global.TackBeachcat.fittings(kit,metal,scene),
    '29er':(kit,metal,scene)=>global.TackSkiff.fittings(kit,metal,scene),
    longship:(kit,metal,scene)=>global.TackLongship.fittings(kit,metal,scene)};

  class Fittings{
    constructor(scene){
      const T=this.T=scene.T,m=scene.model;
      const kit=new Kit(T),metal=new Kit(T);
      this.spec=BUILDERS[m.id](kit,metal,scene)||{};
      global.SailingDeckLife?.fittings(kit,scene);
      this.paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,envMapIntensity:.28,side:m.id==='yacht'||m.id==='ferry'||m.id==='speedboat'||m.id==='faaborg3'||m.id==='wakeboard'?T.DoubleSide:T.FrontSide});
      this.metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.30,metalness:.72,envMapIntensity:.75});
      const painted=kit.build(this.paint),steel=metal.build(this.metal);
      painted.name='boat-fittings';steel.name='boat-metalwork';scene.hull.add(painted,steel);
      if(this.spec.anchor){this.anchor=this.spec.anchor.build(this.metal);this.anchor.name='bow-anchor';scene.hull.add(this.anchor);}
      if(this.spec.boom){const cover=this.spec.boom.build(this.paint);cover.name='boom-cover';scene.boomPivot.add(cover);}
      this.haul=0;this.turn=0;this.grind=0;this.vaneAngle=0;this.vaneRate=0;this.flagAngle=0;
      if(this.spec.vane!==false)this.buildVane(scene);
      if(this.spec.staff)this.buildFlag(scene);
      this.buildRopes(scene);
      if(scene.winches)this.buildHandles(scene);
      if(this.spec.cranks)this.buildCranks(scene);
      if(this.spec.runners){this.runners=[-1,1].map(()=>scene.rod(this.stick(scene,.016,'#17242a'),[0,0,0],[0,1,0]));}
      if(this.spec.sheet){
        const car=new Kit(T);car.box(0,0,0,.34,.14,.30,'#1a2327');car.drum(0,.12,0,.08,.10,'#c93b30');
        this.wingCar=car.build(this.paint);this.wingSheet=this.stick(scene,.026,'#d9d3c2');scene.hull.add(this.wingCar);
      }
    }
    stick(scene,r,color,parent=scene.hull){
      const mesh=scene.mesh(new this.T.CylinderGeometry(r,r,1,6),new this.T.MeshStandardMaterial({color,roughness:.8,envMapIntensity:.2}),parent);
      return mesh;
    }
    // An arrow that points into the apparent wind, with a tail to see it by.
    buildVane(scene){
      const kit=new Kit(this.T),k=this.spec.vaneSize??1;
      kit.rod([-.21*k,0,0],[.20*k,0,0],.0065*k+.001,BLACK,5);
      kit.place(new this.T.ConeGeometry(.024*k,.09*k,6),'#d7402f',.235*k,0,0,0,0,-Math.PI/2);
      for(const [a,b] of [[1,0],[0,1]]){
        const p=[[-.10*k,.004,0],[-.27*k,.055*k,0],[-.27*k,-.055*k,0],[-.10*k,-.004,0]],q=a?p:p.slice().reverse();
        kit.quad(...q,'#d7402f');
      }
      this.vane=kit.build(this.paint);this.vane.name='wind-vane';this.vane.castShadow=false;scene.hull.add(this.vane);
      if(this.spec.vaneAt)this.vane.position.set(...this.spec.vaneAt);
      else{
        // Masthead unit: vane, cup anemometer on its arm, and a whip aerial.
        const top=new Kit(this.T);
        top.rod([0,0,0],[0,.24,0],.007,STEEL,5);top.rod([0,.02,0],[.42,.10,0],.008,STEEL,5);
        top.rod([.42,.10,0],[.42,.18,0],.009,BLACK,5);top.rod([-.09,0,.05],[-.12,.95,.05],.0055,'#e6e8e3',4,.0025);
        top.box(-.02,.01,0,.12,.06,.09,'#e6e8e3');
        this.masthead=top.build(this.paint);this.masthead.name='masthead-gear';this.masthead.castShadow=false;scene.hull.add(this.masthead);
        this.cups=new Kit(this.T);
        for(let i=0;i<3;i++){const a=i*Math.PI*2/3;this.cups.rod([0,0,0],[.07*Math.cos(a),0,.07*Math.sin(a)],.003,BLACK,4);this.cups.ball(.075*Math.cos(a),0,.075*Math.sin(a),.022,.022,.022,BLACK,6);}
        this.cups=this.cups.build(this.paint);this.cups.position.set(.42,.19,0);this.cups.castShadow=false;this.masthead.add(this.cups);
      }
    }
    buildFlag(scene){
      const T=this.T,[x,y,z]=this.spec.staff,cols=12,rows=6;
      this.staffTop=new T.Vector3(x-.52,y+1.16,z);this.staffFoot=new T.Vector3(x,y,z);
      scene.rod(this.stick(scene,.016,'#8a623b'),this.staffFoot,this.staffTop);
      const g=new T.PlaneGeometry(1,1,cols,rows),canvas=document.createElement('canvas');canvas.width=148;canvas.height=112;
      const q=canvas.getContext('2d');q.fillStyle='#b8152f';q.fillRect(0,0,148,112);q.fillStyle='#f4f1ea';q.fillRect(48,0,16,112);q.fillRect(0,48,148,16);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      this.flag=scene.mesh(g,new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.9,envMapIntensity:.15}),scene.hull);
      this.flag.name='ensign';this.flag.frustumCulled=false;const [length,height]=this.spec.flag||[.86,.65];this.flagSize={cols,rows,length,height};
    }
    // The rig draws sheets and wire as hairlines. Close up they need a body.
    buildRopes(scene){
      this.ropes=[];
      for(const [name,r,color] of this.spec.ropes||[]){
        const lines=[].concat(scene[name]||[]).map(item=>item.line||item);
        const material=new this.T.MeshStandardMaterial({color,roughness:.82,envMapIntensity:.22});
        for(const line of lines){
          const count=line.geometry.attributes.position.count-1;
          for(let i=0;i<count;i++)this.ropes.push({line,i,rod:scene.mesh(new this.T.CylinderGeometry(r,r,1,5),material,scene.hull)});
        }
      }
      if(this.spec.strut)this.strut=this.stick(scene,this.spec.strut,'#c3ccce');
    }
    buildHandles(scene){
      // A handle sits in the winch on each side that serves the mainsheet.
      const deck=scene.model.deckY;
      this.handles=scene.winches.filter((_,i)=>i%2===0).map(winch=>{
        const kit=new Kit(this.T);
        kit.rod([0,0,0],[.25,.012,0],.012,STEEL,6);kit.rod([.25,0,0],[.25,.12,0],.020,BLACK,8);kit.drum(0,.0,0,.035,.04,STEEL);
        const mesh=kit.build(this.metal);mesh.name='winch-handle';mesh.position.set(winch.x,winch.y??deck+.285,winch.z);scene.hull.add(mesh);
        return {mesh,side:Math.sign(winch.z)};
      });
      scene.winchHandles=this.handles;
    }
    // Pedestals the grinders turn to hold hydraulic pressure.
    buildCranks(scene){this.cranks=global.TackFoiler.pedestals(scene,this.metal);}
    update(scene,s){
      const T=this.T,time=s.time??0,dt=this.time===undefined||time<this.time||time-this.time>.5?0:time-this.time;
      this.time=time;
      const wind=s.wind||{},aws=wind.aws||0,awa=wind.awa||0;
      // Boat axes: x forward, z to starboard. The arrow turns about y.
      const target=-awa,gap=Math.atan2(Math.sin(target-this.vaneAngle),Math.cos(target-this.vaneAngle));
      if(!dt)this.vaneAngle=target;
      else{
        // A light vane overshoots a little; without wind it stays put.
        const stiffness=Math.min(90,5*aws*aws),step=Math.min(dt,.04);
        this.vaneRate+=(gap*stiffness-this.vaneRate*(2+1.1*Math.sqrt(stiffness)))*step;
        this.vaneAngle+=this.vaneRate*step;
      }
      const shiver=Math.sin(time*13)*.014*clamp(aws/9,0,1);
      if(this.masthead){
        const top=scene.foilerMastPoint(scene.rig.mastTop,s);
        this.masthead.position.copy(top);this.vane.position.copy(top);this.vane.position.y+=.25;
        this.cups.rotation.y-=dt*Math.min(26,aws*4.2);
      }
      if(this.vane)this.vane.rotation.y=this.vaneAngle+shiver;
      const sheet=s.sheet??0,rate=dt?(sheet-(this.sheet??sheet))/dt:0;this.sheet=sheet;
      // Only hauling in needs the handle; easing runs round the drum.
      // A sailor at the jib winch turns it too.
      this.haul+=(Math.max(clamp(rate/.10,0,1),scene.jibWork||0)-this.haul)*(1-Math.exp(-dt*7));
      this.turn=(this.turn+dt*this.haul*8.5)%(Math.PI*2);
      if(this.handles)for(const handle of this.handles){handle.mesh.rotation.y=-this.turn*handle.side+.6;}
      scene.winchWork={haul:this.haul,turn:this.turn};
      if(this.cranks){
        const effort=global.TackFoiler.demand(s,clamp(Math.abs(rate)/.12,0,1));
        this.effort=(this.effort??effort)+(effort-(this.effort??effort))*(1-Math.exp(-dt*2.2));
        this.grind=(this.grind+dt*this.effort*8.5)%(Math.PI*2);scene.grindWork=this.effort;
        for(const {crank} of this.cranks)crank.angle=this.grind+crank.phase;
      }
    }
    // Runs after the rig has moved, so ropes meet the sails they hold.
    follow(scene,s){
      const point=this.a||(this.a=new this.T.Vector3()),other=this.b||(this.b=new this.T.Vector3());
      for(const rope of this.ropes){
        const position=rope.line.geometry.attributes.position;
        rope.rod.visible=rope.line.visible&&rope.i<position.count-1;
        if(!rope.rod.visible)continue;
        point.fromBufferAttribute(position,rope.i);other.fromBufferAttribute(position,rope.i+1);
        if(point.distanceToSquared(other)<1e-6){rope.rod.visible=false;continue;}
        scene.rod(rope.rod,point,other);
      }
      if(this.strut&&scene.vang){
        const p=scene.vang.geometry.attributes.position;point.fromBufferAttribute(p,0);other.fromBufferAttribute(p,p.count-1);scene.rod(this.strut,point,other);
      }
      if(this.runners){
        const {foot,height}=this.spec.runners,top=scene.foilerMastPoint(height,s),lee=Math.sign(s.boom||1);
        // The windward backstay carries the load. The other is let go and
        // led forward clear of the sail.
        this.runners.forEach((rod,i)=>{const side=i?1:-1,slack=side===lee;
          scene.rod(rod,top,slack?[scene.mastX-1.1,scene.model.deckY+.05,side*2.05]:[foot[0],foot[1],side*foot[2]]);});
      }
      if(this.wingCar){
        const {x,y,span}=this.spec.sheet,angle=s.wing?.angle??s.boom??0,clew=scene.wingPoint(1,0,s);
        this.wingCar.position.set(x,y,clamp(Math.sin(angle)*(scene.mastX-x),-span,span));
        scene.rod(this.wingSheet,clew,[x,y+.12,this.wingCar.position.z]);
      }
      if(scene.yacht)global.TackYacht.follow(scene);
      if(this.flag)this.waveFlag(s);
    }
    waveFlag(s){
      const {cols,rows,length,height}=this.flagSize,p=this.flag.geometry.attributes.position,wind=s.wind||{};
      const aws=wind.aws||0,awa=wind.awa||0,lift=clamp((aws-1.2)/6,0,1),fall=1-lift*lift*(3-2*lift);
      // The cloth streams away from the apparent wind and droops as it dies.
      const dx=-Math.cos(awa),dz=-Math.sin(awa),top=this.staffTop,foot=this.staffFoot,share=height/top.distanceTo(foot);
      const time=s.time??0,pace=5+1.5*aws;
      for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
        const u=i/cols,v=j/rows,down=.04+v*share;
        const wave=Math.sin(time*pace-u*9+v*1.1)*.085*u*(.35+.65*lift)+Math.sin(time*pace*.63-u*15-v*2)*.028*u;
        const reach=u*length*(1-.82*fall),drop=u*length*(.10+.80*fall)*(1-.25*v);
        p.setXYZ(j*(cols+1)+i,
          top.x+(foot.x-top.x)*down+dx*reach-dz*wave,
          top.y+(foot.y-top.y)*down-drop+.025*Math.sin(time*pace*.8-u*7),
          top.z+(foot.z-top.z)*down+dz*reach+dx*wave+fall*.05*Math.sin(v*9)*u);
      }
      p.needsUpdate=true;global.SailingGraphics.smoothNormals(this.flag.geometry);
    }
  }

  // The power on the back of an engine cowl, such as "20 hk": broad, bold and
  // leaning figures in white with a dark edge, the unit small beside them. The
  // plate faces aft, so it reads the right way round from behind.
  function badge(T,text,width,height){
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=Math.round(512*height/width);
    const q=canvas.getContext('2d'),[figure,unit='']=text.split(' '),big=Math.round(canvas.height*.86),small=Math.round(big*.42);
    const face=size=>`italic 900 ${size}px "Arial Black", Helvetica, Arial, sans-serif`;
    q.font=face(big);const a=q.measureText(figure).width;q.font=face(small);const b=unit?q.measureText(unit).width+small*.25:0;
    let x=(canvas.width-a-b)/2;const y=canvas.height*.53;q.textBaseline='middle';q.lineJoin='round';
    // Leaning forward whatever fonts the machine has.
    q.setTransform(1,0,-.22,1,canvas.height*.11,0);
    for(const [part,size,at] of [[figure,big,x],[unit,small,x+a+small*.25]]){
      if(!part)continue;q.font=face(size);q.lineWidth=size*.12;q.strokeStyle='#1a1d1f';q.strokeText(part,at,part===figure?y:y+big*.2);
      q.fillStyle='#eef1f0';q.fillText(part,at,part===figure?y:y+big*.2);
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
    const mesh=new T.Mesh(new T.PlaneGeometry(width,height).rotateY(-Math.PI/2),new T.MeshStandardMaterial({map,transparent:true,roughness:.35,envMapIntensity:.5,polygonOffset:true,polygonOffsetFactor:-2,depthWrite:false}));
    mesh.name='engine-badge';mesh.castShadow=false;return mesh;
  }
  global.SailingBoatDetails={attach:scene=>{const f=scene.fittings=new Fittings(scene);scene.deckLife=global.SailingDeckLife&&new global.SailingDeckLife.DeckLife(scene);return f;},Kit,mark,badge};
})(globalThis);
