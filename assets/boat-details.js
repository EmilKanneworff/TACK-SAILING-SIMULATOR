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
    rod(a,b,r,color,sides=6,end=r){
      const T=this.T,A=new T.Vector3(...a),B=new T.Vector3(...b),length=A.distanceTo(B);
      if(length<1e-5)return;
      this.add(new T.CylinderGeometry(end,r,length,sides),color,new T.Matrix4().compose(A.clone().add(B).multiplyScalar(.5),
        new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),B.sub(A).normalize()),new T.Vector3(1,1,1)));
    }
    tube(points,r,color,sides=6){for(let i=1;i<points.length;i++)this.rod(points[i-1],points[i],r,color,sides);}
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
      const T=this.T,g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(this.position,3));
      g.setAttribute('normal',new T.Float32BufferAttribute(this.normal,3));
      g.setAttribute('color',new T.Float32BufferAttribute(this.color,3));
      g.setIndex(this.index);const mesh=new T.Mesh(g,material);
      mesh.castShadow=mesh.receiveShadow=true;return mesh;
    }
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

  function cruiser(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),deck=m.deckY,cabin=scene.cabinShape,bow=m.hullSections.at(-1)[0]-.25,stern=m.hullSections[0][0]+.12;
    const teak='#b08a5c',{roof,aft,front,halfWidth}=cabin;
    grip(kit,scene,-1.0,bow-.35,x=>x<front+.12?halfWidth+.13:.10,.17,'#d9d5c4');
    grip(kit,scene,c.x0+.1,-1.05,()=>c.halfWidth+.34,.17,'#d9d5c4');
    rail(kit,scene,stern,bow+.15,.030,deck+.026,.026,teak);
    // Teak slats on the cockpit sole.
    for(let i=0;i<13;i++)kit.box((c.x0+c.x1)*.5,c.floorY+.008,(i-6)*.098,(c.x1-c.x0)*.93,.012,.086,i%2?teak:'#a98358');
    // Sprayhood: canvas over bows, with clear panels towards the sea.
    const hood=[[aft-.10,.80,.98],[aft+.22,.84,.97],[aft+.55,.79,.94],[aft+.96,.46,.86]],cloth=['#20384f','#22405a','#22405a'];
    // Three bows carry the cloth. Between them it is drawn in a smooth curve.
    const bend=(q,i)=>{const j=Math.min(2,Math.floor(q)),f=q-j,p=k=>hood[Math.max(0,Math.min(3,k))][i];
      return .5*(2*p(j)+(p(j+1)-p(j-1))*f+(2*p(j-1)-5*p(j)+4*p(j+1)-p(j+2))*f*f+(3*p(j)-p(j-1)-3*p(j+1)+p(j+2))*f*f*f);};
    const arch=([x,h,w],k)=>{const a=Math.PI*(1-k/12),s=Math.sin(a),co=Math.cos(a);
      return [x,deck+.02+(h-.02)*Math.pow(Math.max(0,s),.42),Math.sign(co)*Math.pow(Math.abs(co),.62)*w];};
    const over=(q,k)=>arch([bend(q,0),bend(q,1),bend(q,2)],k),down=12,round=32;
    for(let i=0;i<down;i++)for(let j=0;j<round;j++){
      const q0=i*3/down,q1=(i+1)*3/down,k0=j*12/round,k1=(j+1)*12/round,q=(q0+q1)/2,k=(k0+k1)/2;
      // Two clear panes forward with a seam between them, one on each side.
      const clear=q>2.1&&q<2.85&&Math.abs(k-6)>.5&&Math.abs(k-6)<3.6||q>1&&q<1.9&&Math.abs(k-6)>4.1&&Math.abs(k-6)<5.2;
      const p=[over(q0,k0),over(q0,k1),over(q1,k1),over(q1,k0)],bow=[1,2].some(b=>Math.abs(q-b)<.14);
      kit.quad(...p,clear?'#5d747e':bow?'#1b3146':'#21405a');
      // The inside is seen from the helm.
      kit.quad(...p.slice().reverse().map(v=>[v[0],v[1]-.012,v[2]*.988]),clear?'#8ea3a9':'#162a3c');
    }
    metal.tube(Array.from({length:13},(_,k)=>arch([aft-.10,.805,.985],k)),.013,STEEL,5);
    // Halyards run aft from the mast foot through clutches to two winches.
    const pitX=aft+1.42;
    for(const side of [-1,1]){
      clutches(kit,pitX,roof,side*.47,4);
      for(let i=0;i<4;i++){
        const z=side*.47+(i-1.5)*.062;
        kit.tube([[m.mastX-.06,roof+.05,side*(.12+.02*i)],[m.mastX-.34,roof+.022,z],[pitX,roof+.026,z]],.007,ROPE[(i+(side>0?1:0))%4],5);
      }
      metal.drum(pitX-.30,roof+.045,side*.47,.066,.09,'#3a4347',.058);metal.drum(pitX-.30,roof+.12,side*.47,.050,.07,STEEL,.055);
      // Cowl vents beside the mast.
      kit.box(m.mastX+.42,roof+.05,side*.42,.26,.10,.18,'#e9e8df');
      kit.drum(m.mastX+.46,roof+.15,side*.42,.045,.12,'#e9e8df');
      kit.place(new kit.T.SphereGeometry(.075,12,8,0,Math.PI*2,0,Math.PI*.6),'#e9e8df',m.mastX+.47,roof+.235,side*.42,0,0,-1.15);
      // Genoa track with its car on the side deck.
      const z=side*1.45,x0=-.75,x1=1.0;
      track(kit,metal,[[x0,deck+.022,z],[x1,deck+.022,z]],[.12,deck+.02,z]);
      // Canvas pockets for sheets, and the lines spilling out of them.
      kit.box(c.x1-.62,deck-.20,side*(c.halfWidth-.045),.42,.24,.05,NAVY);
      kit.coil(c.x1-.62,deck-.07,side*(c.halfWidth-.09),.085,side>0?ROPE[0]:ROPE[1]);
      // Chainplates and turnbuckles.
      const shroudZ=side*m.beam*.43;
      metal.rod([m.mastX-.60,deck,shroudZ],[m.mastX-.60,deck+.24,shroudZ*.985],.019,STEEL);
      metal.box(m.mastX-.60,deck+.02,shroudZ,.16,.03,.05,STEEL);
      // Navigation lights in the pulpit, red to port.
      kit.box(bow-.05,deck+.60,side*.17,.09,.07,.05,side<0?'#b52b26':'#1f8a55');
      metal.tube([[bow-1.15,deck+.68,side*(scene.halfBeamAt(bow-1.15)-.05)],[bow-.15,deck+.70,side*.20],[bow+.16,deck+.70,side*.10]],.015,STEEL,6);
      metal.rod([bow-.15,deck+.70,side*.20],[bow-.20,deck,side*.14],.014,STEEL);
    }
    metal.rod([bow+.16,deck+.70,-.10],[bow+.16,deck+.70,.10],.015,STEEL);
    // Anchor on the roller, chain to the windlass, locker lid behind it. The
    // anchor is a mesh of its own, so it can leave the roller.
    const anchor=new Kit(kit.T);
    anchor.rod([bow-.10,deck+.13,0],[bow+.55,deck+.12,0],.026,'#98a2a4');
    for(const side of [-1,1])anchor.quad([bow+.62,deck+.10,0],[bow+.18,deck-.02,side*.20],[bow+.12,deck-.10,side*.05],[bow+.50,deck-.10,0],'#98a2a4');
    for(const side of [1,-1])anchor.quad([bow+.50,deck-.10,0],[bow+.12,deck-.10,side*.05],[bow+.18,deck-.02,side*.20],[bow+.62,deck+.10,0],'#7f8a8d');
    metal.rod([bow-.10,deck+.12,0],[bow-.72,deck+.10,0],.012,'#8c9597');
    kit.drum(bow-.80,deck+.07,0,.10,.13,'#3b464b');metal.drum(bow-.80,deck+.16,0,.055,.05,STEEL);
    kit.box(bow-1.35,deck+.012,0,.66,.018,.52,'#f4f3ea');
    // Furling drum around the forestay.
    const tack=m.jibTackX??5.7;
    kit.drum(tack,deck+.15,0,.095,.03,BLACK);kit.drum(tack,deck+.21,0,.055,.10,ROPE[2]);kit.drum(tack,deck+.27,0,.095,.03,BLACK);
    kit.tube([[tack,deck+.20,-.05],[tack-1.3,deck+.09,-scene.halfBeamAt(tack-1.3)+.16],[2.6,deck+.09,-scene.halfBeamAt(2.6)+.16],[-.6,deck+.09,-scene.halfBeamAt(-.6)+.16],[c.x1,deck+.07,-c.halfWidth-.36]],.008,ROPE[2],5);
    // Radar on the mast, steaming light, and gear at the stern.
    const mast=m.mastX;
    metal.box(mast+.17,7.42,0,.34,.04,.10,STEEL);kit.ball(mast+.40,7.55,0,.28,.115,.28,'#f1f1ea',16);
    kit.box(mast+.10,9.2,0,.08,.13,.08,'#e9e8df');
    kit.box(stern+.10,deck+.45,.98,.22,.50,.36,'#f1f0e8');kit.box(stern+.10,deck+.45,.98,.225,.05,.365,'#b9422f');
    // Binnacle guard in front of the wheel, compass on top of it.
    const helm=scene.helmWheel.position;
    metal.tube([[helm.x+.26,c.floorY,-.20],[helm.x+.22,deck+.60,-.20],[helm.x+.22,deck+.60,.20],[helm.x+.26,c.floorY,.20]],.016,STEEL,6);
    kit.place(new kit.T.SphereGeometry(.075,14,8,0,Math.PI*2,0,Math.PI/2),'#1d2a30',helm.x+.10,deck+.60,0);
    // The mainsail stows in a canvas cradle on the boom.
    const boom=new Kit(kit.T),L=m.boomLength??5.7;
    for(const side of [-1,1])for(let i=0;i<9;i++){
      const x=u=>-.28-u*(L-.75),lift=u=>.21-.10*u,w=u=>.115-.035*u,a=i/9,b=(i+1)/9;
      const p=[[x(a),.02,side*.055],[x(b),.02,side*.055],[x(b),lift(b),side*w(b)],[x(a),lift(a),side*w(a)]];
      boom.quad(...(side>0?p:p.slice().reverse()),'#20384f');boom.quad(...(side>0?p.slice().reverse():p),'#1a2e41');
    }
    for(const x of [-1.7,-3.3,-5.2])boom.place(new kit.T.TorusGeometry(.092,.010,5,14),ROPE[2],x,0,0,0,Math.PI/2,0);
    boom.box(-L+.02,0,0,.10,.17,.12,'#d4d8d6');
    // Reefing pennants wait along the boom.
    boom.tube([[-L+.05,-.085,.03],[-L*.5,-.095,.03],[-.12,-.085,.03]],.007,ROPE[0],4);
    boom.tube([[-L+.05,-.085,-.03],[-L*.5,-.095,-.03],[-.12,-.085,-.03]],.007,ROPE[3],4);
    return {boom,anchor,staff:[stern+.05,deck+.55,.62],ropes:[['mainSheet',.013,ROPE[0]],['jibSheets',.011,ROPE[1]],['shrouds',.006,'#8d9a9d'],['backstay',.006,'#8d9a9d']],strut:.034};
  }

  function racer(kit,metal,scene){
    const m=scene.model,c=scene.cockpitFor(),deck=m.deckY,bow=m.hullSections.at(-1)[0]-.25,mast=m.mastX;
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
      clutches(kit,c.x1+.36,deck+.004,side*.33,4);
      for(let i=0;i<4;i++){
        const at=side*.33+(i-1.5)*.062;
        kit.tube([[mast-.06,deck+.05,side*(.07+.02*i)],[mast-.42,deck+.018,at],[c.x1+.34,deck+.022,at]],.006,ROPE[(i+(side>0?2:0))%4],5);
        kit.tube([[c.x1+.28,deck+.022,at],[c.x1+.06,deck+.018,at+side*.03],[c.x1-.03,c.floorY+.20,at+side*.05]],.006,ROPE[(i+(side>0?2:0))%4],5);
      }
      kit.coil(c.x1-.24,c.floorY+.035,side*.55,.10,side>0?ROPE[0]:ROPE[3],4);
      metal.box(mast-.60,deck+.02,side*m.beam*.43,.18,.03,.06,STEEL);
      metal.rod([mast-.60,deck,side*m.beam*.43],[mast-.60,deck+.20,side*m.beam*.42],.018,STEEL);
      // Pulpit low over the bow.
      metal.tube([[bow-1.3,deck,side*(scene.halfBeamAt(bow-1.3)-.05)],[bow-1.2,deck+.46,side*(scene.halfBeamAt(bow-1.2)-.05)],[bow-.18,deck+.50,side*.14]],.014,STEEL,6);
      metal.rod([bow-.18,deck+.50,side*.14],[bow-.22,deck,side*.10],.013,STEEL);
      // Foot braces moulded across the cockpit sole.
      kit.box(c.x0+2.35,c.floorY+.03,side*.46,.09,.08,.62,dark);
      kit.box(-4.62,deck-.21,side*.62,.02,.13,.34,dark);
    }
    metal.rod([bow-.18,deck+.50,-.14],[bow-.18,deck+.50,.14],.014,STEEL);
    // Forehatch and the long gennaker hatch, both flush.
    kit.box(mast+1.35,deck+.018,0,.58,.030,.56,'#1f2b31');kit.box(mast+1.35,deck+.035,0,.48,.010,.46,'#4f6771');
    kit.box(mast+2.50,deck+.012,0,1.05,.016,.42,dark);
    kit.drum(mast,deck+.035,0,.15,.07,dark,.13);
    // Numerals the afterguard steers by, on brackets behind the mast.
    for(let i=0;i<3;i++){
      const y=deck+.98+i*-.19;
      kit.box(mast-.13,y,0,.045,.165,.24,'#12181b');kit.box(mast-.156,y,0,.008,.10,.18,i===1?'#d9e6c8':'#c4d8d9');
    }
    kit.tube([[m.jibTackX??4.55,deck+.05,.03],[bow+.80,deck+.075,0]],.009,ROPE[0],5);
    return {ropes:[['mainSheet',.012,ROPE[0]],['jibSheets',.009,ROPE[3]],['shrouds',.006,'#2b3438'],['vang',.010,ROPE[2]]]};
  }

  function dinghy(kit,metal,scene){
    // Clip-on wind vane at eye height, the first thing an ILCA sailor looks at.
    const m=scene.model,x=m.mastX,y=m.boomY+.36;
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
      // Rounded fairings shelter the two crew trenches.
      const z=side*(c.halfWidth+.18),n=14;
      for(let i=0;i<n;i++){
        const p=u=>{const x=mix(c.x0-.7,c.x1+1.5,u),h=.36*Math.pow(Math.sin(Math.PI*Math.pow(u,.62)),.55),w=.27*Math.pow(Math.sin(Math.PI*u),.35);
          return Array.from({length:7},(_,k)=>{const a=Math.PI*k/6;return [x,deck+h*Math.sin(a),z+w*Math.cos(a)];});};
        const a=p((i+.02)/n),b=p((i+.98+.04*(i<n-1))/n);
        for(let k=0;k<6;k++)kit.quad(a[k],b[k],b[k+1],a[k+1],k===2||k===3?skin:'#142229');
      }
      // Jib track, shroud plate, hydraulic lines to the foil arm.
      metal.tube(Array.from({length:7},(_,i)=>{const a=(.10+.19*i/6)*side;return [mast+5.9-5.2*Math.cos(a*1.6),deck+.03,5.2*Math.sin(a*1.6)*.62];}),.022,STEEL,5);
      metal.box(mast-.5,deck+.03,side*2,.30,.05,.10,STEEL);
      kit.tube([[-1.0,deck+.02,side*.42],[-.1,deck+.02,side*.8],[.55,deck+.02,side*1.75]],.022,mint,5);
      kit.tube([[-1.0,deck+.02,side*.34],[-.05,deck+.02,side*.72],[.65,deck+.02,side*1.70]],.022,BLACK,5);
      kit.box(5.2,deck+.012,side*.62,.62,.018,.44,'#10191e');
    }
    kit.box((c.x0+c.x1)*.5,c.floorY+.010,0,(c.x1-c.x0)*.97,.012,c.halfWidth*1.9,'#26363d');
    // Curved mainsheet track across the stern and its carriage.
    metal.tube(Array.from({length:11},(_,i)=>{const a=(i/10-.5)*.42;return [-7.8+.5-.5*Math.cos(a*3),deck+.05,1.62*(i/5-1)];}),.030,STEEL,6);
    // Bulkhead between the crew and the rig, with a flight display each side.
    kit.ball(c.x1+.55,deck+.02,0,.95,.30,.62,skin,16);
    for(const side of [-1,1]){kit.box(c.x1-.05,deck+.30,side*.95,.05,.20,.34,'#0f1619',0,0,-.25);kit.box(c.x1-.08,deck+.30,side*.95,.012,.15,.28,'#5fb9b4',0,0,-.25);}
    // Umpire and broadcast masts aft, camera and wind wand on the bowsprit.
    for(const [x,z,h] of [[-9.15,.62,1.35],[-9.15,-.62,1.05]]){metal.rod([x,deck,z],[x-.12,deck+h,z],.028,'#59666b',6,.018);kit.ball(x-.12,deck+h+.05,z,.10,.075,.10,pale);}
    metal.rod([m.length*.5+1.55,deck+.18,0],[m.length*.5+1.62,deck+1.15,0],.016,STEEL,5,.009);
    kit.box(m.length*.5+.9,deck+.30,0,.16,.12,.12,BLACK);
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
    // Fairings where the beams enter the hulls, camera masts on the aft beam.
    for(const x of [beamX,aftX])for(const side of [-1,1])kit.ball(x,deck+.20,side*(half-.95),.62,.24,.55,'#1a262c',14);
    for(const side of [-1,1]){metal.rod([aftX,deck+.36,side*3.4],[aftX-.1,deck+1.55,side*3.4],.026,'#59666b',6,.018);kit.ball(aftX-.1,deck+1.6,side*3.4,.11,.08,.11,'#dfe3dc');}
    kit.ball(m.mastX,deck+.50,0,.42,.16,.42,'#0f171b',16);
    metal.rod([bow+1.5,deck+.30,0],[bow+1.56,deck+1.35,0],.018,STEEL,5,.010);
    return {cranks:true,vaneAt:[bow+1.56,deck+1.37,0],vaneSize:1.2,ropes:[['catRigLines',.022,'#79868a']],sheet:{x:aftX-.05,y:deck+.46,span:half-1.3}};
  }

  const BUILDERS={laser:dinghy,dinghy:racer,yacht:cruiser,ac75:foiler,ac72:catamaran,
    ferry:(kit,metal,scene)=>global.TackFerry.fittings(kit,metal,scene)};

  class Fittings{
    constructor(scene){
      const T=this.T=scene.T,m=scene.model;
      const kit=new Kit(T),metal=new Kit(T);
      this.spec=BUILDERS[m.id](kit,metal,scene)||{};
      this.paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.68,envMapIntensity:.28});
      this.metal=new T.MeshStandardMaterial({vertexColors:true,roughness:.30,metalness:.72,envMapIntensity:.75});
      const painted=kit.build(this.paint),steel=metal.build(this.metal);
      painted.name='boat-fittings';steel.name='boat-metalwork';scene.hull.add(painted,steel);
      if(this.spec.anchor){this.anchor=this.spec.anchor.build(this.metal);this.anchor.name='bow-anchor';scene.hull.add(this.anchor);}
      if(this.spec.boom){const cover=this.spec.boom.build(this.paint);cover.name='boom-cover';scene.boomPivot.add(cover);}
      this.haul=0;this.turn=0;this.grind=0;this.vaneAngle=0;this.vaneRate=0;this.flagAngle=0;
      this.buildVane(scene);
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
      this.flag.name='ensign';this.flag.frustumCulled=false;this.flagSize={cols,rows,length:.86,height:.65};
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
        const mesh=kit.build(this.metal);mesh.name='winch-handle';mesh.position.set(winch.x,deck+.285,winch.z);scene.hull.add(mesh);
        return {mesh,side:Math.sign(winch.z)};
      });
      scene.winchHandles=this.handles;
    }
    // Pedestals the grinders keep turning to hold hydraulic pressure.
    buildCranks(scene){
      this.cranks=[];
      for(const crew of scene.foilingCrew){
        if(crew.wheel)continue;
        const kit=new Kit(this.T),r=.125,w=.13;
        kit.rod([0,0,-w],[0,0,w],.016,STEEL,6);
        for(const side of [-1,1]){kit.rod([0,0,side*w],[side*r,0,side*w],.014,STEEL,5);kit.rod([side*r,0,side*(w-.02)],[side*r,0,side*(w+.12)],.021,BLACK,7);}
        const handles=kit.build(this.metal);handles.name='grinder-crank';scene.hull.add(handles);
        const post=this.stick(scene,.036,'#111a1e');
        crew.crank={mesh:handles,post,radius:r,width:w+.05,angle:0,x:0,y:0,z:0};this.cranks.push(crew);
      }
    }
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
      this.vane.rotation.y=this.vaneAngle+shiver;
      const sheet=s.sheet??0,rate=dt?(sheet-(this.sheet??sheet))/dt:0;this.sheet=sheet;
      // Only hauling in needs the handle; easing runs round the drum.
      this.haul+=(clamp(rate/.10,0,1)-this.haul)*(1-Math.exp(-dt*7));
      this.turn=(this.turn+dt*this.haul*8.5)%(Math.PI*2);
      if(this.handles)for(const handle of this.handles){handle.mesh.rotation.y=-this.turn*handle.side+.6;}
      scene.winchWork={haul:this.haul,turn:this.turn};
      if(this.cranks){
        const adrift=s.capsized||s.recovering;
        const speed=Math.hypot(s.vx||0,s.vy||0),effort=adrift?0:clamp(speed/9,0,1)*5.2+4.5*clamp(Math.abs(rate)/.12,0,1);
        this.effort=(this.effort??effort)+(effort-(this.effort??effort))*(1-Math.exp(-dt*3));
        this.grind=(this.grind+dt*this.effort)%(Math.PI*2);
        this.cranks.forEach((crew,i)=>{
          const crank=crew.crank,seat=crew.centre;if(!seat)return;
          crank.x=seat.x+.43;crank.y=seat.y+.23;crank.z=seat.z;crank.angle=this.grind+i*.7;
          crank.mesh.position.set(crank.x,crank.y,crank.z);crank.mesh.rotation.z=crank.angle;
          scene.rod(crank.post,[crank.x,crank.y,crank.z],[crank.x+.05,scene.cockpitFor().floorY,crank.z]);
        });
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
      p.needsUpdate=true;this.flag.geometry.computeVertexNormals();
    }
  }

  global.SailingBoatDetails={attach:scene=>new Fittings(scene),Kit};
})(globalThis);
