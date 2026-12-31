/* Local chart overlay and batched scene furniture. No tile or network requests. */
(function(g){
 'use strict';
 const {ports,routes,marks,hazards=[]}=g.SeaChart;
 // Beacons ashore go with the shore where an island has grown.
 const shoreMarks=(g.SeaChart.shoreMarks||[]).map(([id,x,y,look])=>{const p=g.ArchipelagoData.grown(x,y);return [id,p.x,p.y,look];});
 const colours={port:'#ff493d',starboard:'#36e59a',special:'#ffca36'};
 const cones={north:[1,1],south:[-1,-1],west:[-1,1],east:[1,-1]};
 const chartPoint=([x,y])=>({x,y});
 const lineStyle=['#d9b786','#a5aba3'];
 function draw(chart,rect){
  const c=chart.ctx,scale=chart.view.scale,screen=p=>chart.worldToScreen(chartPoint(p));
  c.save();
  c.lineCap='round';
  for(const [,name,kind,,points] of hazards){
   const path=points.map(([x,y])=>chart.worldToScreen({x,y}));
   const xs=path.map(q=>q.x),ys=path.map(q=>q.y),minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
   if(maxX<rect.left||minX>rect.right||maxY<rect.top||minY>rect.bottom)continue;
   const mid={x:(minX+maxX)/2,y:(minY+maxY)/2};
   c.beginPath();path.forEach((q,i)=>i?c.lineTo(q.x,q.y):c.moveTo(q.x,q.y));c.closePath();
   c.fillStyle='rgba(214,188,118,.34)';c.fill();
   c.setLineDash([3,3]);c.lineWidth=1;c.strokeStyle='#e4cc8c';c.stroke();c.setLineDash([]);
   // The cross of a rock or reef, at a size that can be seen.
   if(kind==='reef'&&!name&&scale>.22){
    c.beginPath();c.moveTo(mid.x-3.5,mid.y);c.lineTo(mid.x+3.5,mid.y);c.moveTo(mid.x,mid.y-3.5);c.lineTo(mid.x,mid.y+3.5);
    c.lineWidth=1.3;c.strokeStyle='#ffe3a3';c.stroke();
   }
   if(name&&scale>.12)chart._queueLabel(name,mid,'#ecd9a4',9);
  }
  for(const [,leading,pts] of routes){
   if(leading&&scale<.32)continue;
   const path=pts.map(screen);
   if(!leading&&scale>.2)chart._line(path,'rgba(61,205,222,.12)',Math.min(16,18*scale));
   chart._line(path,leading?'rgba(246,216,142,.80)':'rgba(144,232,245,.87)',leading?1:1.35,leading?[2,5]:[7,4]);
  }
  if(scale>.38)for(const port of ports){
   const centre=chart.worldToScreen(port),r=(port.scale===1?port.radius*1.5:185)*scale;
   if(centre.x<rect.left-r||centre.x>rect.right+r||centre.y<rect.top-r||centre.y>rect.bottom+r)continue;
   if(port.scale===1&&scale>.6){
    const {cx,cy}=port;
    c.fillStyle='#8f7b63';c.beginPath();
    for(const [,,,,a,...parts] of port.buildings)for(let k=0;k<parts.length;k+=4){
     const [x,y,w,d]=parts.slice(k,k+4),u=Math.cos(a)/2,v=Math.sin(a)/2;
     [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([i,j],n)=>{
      const q=screen([cx+x+i*w*u-j*d*v,cy+y+i*w*v+j*d*u]);
      if(n)c.lineTo(q.x,q.y);else c.moveTo(q.x,q.y);
     });
     c.closePath();
    }
    c.fill();
   }
   for(const [,stone,pts,width] of port.docks)chart._line(pts.map(screen),lineStyle[stone],Math.max(1,scale*(width||(stone?1.45:.85))));
  }
  // The landing places for helicopters.
  if(scale>.12)for(const pad of g.TackHelipads?.list()||[]){
   const p=chart.worldToScreen(pad);
   if(p.x<rect.left-6||p.x>rect.right+6||p.y<rect.top-6||p.y>rect.bottom+6)continue;
   c.save();c.beginPath();c.arc(p.x,p.y,6,0,7);c.fillStyle='rgba(9,36,50,.8)';c.fill();c.lineWidth=1;c.strokeStyle='#eceade';c.stroke();
   c.fillStyle='#eceade';c.font='bold 9px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('H',p.x,p.y+.5);c.restore();
  }
  for(const [,x,y,type] of marks){
   const p=chart.worldToScreen({x,y});
   if(p.x<rect.left-6||p.x>rect.right+6||p.y<rect.top-6||p.y>rect.bottom+6)continue;
   const r=scale<.12?1.65:scale<.34?2.45:3.5;
   c.save();c.translate(p.x,p.y);c.lineWidth=1.15;c.strokeStyle='#092432';
   c.fillStyle=colours[type]||'#ffdb54';c.beginPath();
   if(type==='port')c.rect(-r,-r,r*2,r*2);
   else if(type==='starboard'){c.moveTo(0,-1.38*r);c.lineTo(r*1.1,r);c.lineTo(-r*1.1,r);c.closePath();}
   else c.arc(0,0,r,0,Math.PI*2);
   c.fill();c.stroke();
   if(cones[type]&&scale>.22){
    c.fillStyle='#12202b';c.strokeStyle='#ffe792';c.lineWidth=.85;
    cones[type].forEach((sign,i)=>{
     const h=-r-7+i*4;
     c.beginPath();c.moveTo(0,h-2*sign);c.lineTo(2.4,h+1.6*sign);c.lineTo(-2.4,h+1.6*sign);
     c.closePath();c.fill();c.stroke();
    });
   }
   c.restore();
  }
  if(scale>.3)for(const [,x,y] of shoreMarks){
   const p=chart.worldToScreen({x,y});
   if(p.x<rect.left-6||p.x>rect.right+6||p.y<rect.top-6||p.y>rect.bottom+6)continue;
   c.beginPath();c.arc(p.x,p.y,2.2,0,Math.PI*2);c.fillStyle='#f2f0e4';c.fill();c.lineWidth=1;c.strokeStyle='#10202a';c.stroke();
  }
  c.restore();
 }
 function makeScene(scene){
  const T=scene.T,unit=new T.BoxGeometry(),material=new T.MeshLambertMaterial();
  const helper=new T.Object3D(),colour=new T.Color(),up=new T.Vector3(0,1,0);
  const batch=(parent,geometry,count,name)=>{
   const mesh=new T.InstancedMesh(geometry,material,count);
   mesh.name=name;mesh.count=0;parent.add(mesh);return mesh;
  };
  function put(mesh,tint,x,y,z,w,h,d,angle=0,roll=0,pitch=0){
   const i=mesh.count++;
   helper.position.set(x,y,z);helper.scale.set(w,h,d);helper.rotation.set(pitch,angle,roll,'YXZ');
   helper.updateMatrix();mesh.setMatrixAt(i,helper.matrix);mesh.setColorAt(i,colour.set(tint));
  }
  const landmarks=[];
  for(const port of ports){
   if(port.scale===1){
    const group=new T.Group();group.name=port.id;group.visible=false;scene.coast.add(group);
    landmarks.push({group,parts:[],port,select(){}});
    continue;
   }
   const list=[],details=[];
   // Raised quay faces follow the same shore vertices used for grounding.
   const quayRadius={'lyo-havn':15,'korshavn-bro':10,'fjellebroen-havn':20}[port.id];
   for(const island of g.ArchipelagoData.lands){
    const pts=island.points;
    for(let i=1;i<pts.length;i++){
     const a=pts[i-1],b=pts[i],dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
     if(len<1||len>quayRadius||Math.hypot(port.x-a.x,port.y-a.y)>quayRadius||Math.hypot(port.x-b.x,port.y-b.y)>quayRadius)continue;
     const x=a.x+dx/2,z=-a.y-dy/2,yaw=Math.atan2(dy,dx);
     list.push(['#756c5e',x,-.21,z,len+.18,2.1,1.15,yaw]);
     details.push(['#c6ba9f',x,.91,z,len,.16,1.23,yaw]);
     for(let j=2;j<len;j+=4.5){
      const px=a.x+dx*j/len,pz=-a.y-dy*j/len;
      details.push(['#383f42',px,.42,pz,.31,1.18,1.34,yaw],['#302f2b',px,1.08,pz,.42,.3,.36,yaw]);
     }
    }
   }
   // The car ferry's berth: a concrete way out along the pier, an apron at the
   // head with its ramp plate, and two fender piles to lie against.
   const berth=port.carBerth,ways=g.TackFerryPeople?.CAR_QUAYS?.[port.id];
   if(berth&&ways){
    const fx=Math.cos(berth.heading),fy=Math.sin(berth.heading),at=(back,off)=>[berth.quayX-fx*back+fy*off,berth.quayY-fy*back-fx*off];
    const slab=(a,b,width,top,tint)=>list.push([tint,(a[0]+b[0])/2,top-.55,-(a[1]+b[1])/2,Math.hypot(b[0]-a[0],b[1]-a[1])+width*.4,1.1,width,Math.atan2(b[1]-a[1],b[0]-a[0])]);
    ways.road.forEach((p,i)=>{if(i)slab(ways.road[i-1],p,3.2,.965-.002*(i%2),'#8f8d85');});
    slab(at(3.4,0),at(0,0),7,.975,'#a39f95');slab(at(.5,0),at(-.5,0),5,1.0,'#4d565a');
    for(const side of [-1,1]){const [x,y]=at(-.25,side*3.3);list.push(['#383f42',x,-.3,-y,.5,3.2,.5,0],['#d4a92c',x,1.36,-y,.56,.14,.56,0]);}
   }
   for(const [id,x,y,color,height] of port.beacons){
    const h=Math.min(height,5.6),tint=color==='green'?'#05934e':'#d43c2b';
    list.push(['#e4e6dc',x,(h-2)/2,-y,.38,h+2,.38,0],[tint,x,h-.39,-y,.7,.98,.7,0]);
    details.push(['#ffffde',x,h+.24,-y,.36,.33,.36,0],[tint,x,h+.47,-y,.55,.13,.55,0]);
   }
   for(const [id,stone,path] of port.docks){
    for(let i=1;i<path.length;i++){
     const [a,b]=path[i-1],[u,v]=path[i],length=Math.hypot(u-a,v-b);
     if(length<.1)continue;
     const x=(a+u)/2,z=-(b+v)/2,angle=Math.atan2(v-b,u-a);
     list.push([stone?'#776f62':'#947454',x,stone?-.35:.48,z,length+.12,stone?1.95:.34,stone?1.45:.85,angle]);
     if(length<1.6)continue;
     details.push([stone?'#b4b1a2':'#cfb793',x,stone?.66:.69,z,length,.13,stone?1.13:.92,angle]);
     if(stone)continue;
     const n=Math.ceil(length/4);
     for(let j=0;j<=n;j++){
      const px=a+(u-a)*j/n,py=b+(v-b)*j/n;
      for(const side of [-.47,.47])details.push(['#53483c',px-side*Math.sin(angle),-.42,-py-side*Math.cos(angle),.15,3,.15,angle]);
     }
     // Small moored boats are decorative. Keep the entrance free.
     if(length>5){
      const offset=1.4,xx=x-Math.sin(angle)*offset,zz=z-Math.cos(angle)*offset;
      if(g.SailingWorld.heightAt(xx,-zz)<-1&&g.SailingWorld.dockClear(xx,-zz,.61)){
       details.push(['#e4e6df',xx,.24,zz,3.8,.53,1.24,angle],['#466478',xx,.61,zz,1.8,.36,.83,angle],
        ['#c5ced1',xx,.85,zz,1.94,.13,.90,angle],['#c6c5bb',xx,3.4,zz,.07,6,.07,angle]);
      }
     }
    }
   }
   for(const [id,x,y,w,d,a] of port.houses){
    const base=g.SailingWorld.shownHeight(x,y);
    if(base<-.1)continue;
    const h=Math.min(4.5,1.65+w*.19),roof=id%3?'#954f36':'#414d54';
    list.push([[ '#dbcfb3','#9e4438','#d4bf93','#e4dfcd'][id%4],x,base+h*.5-.24,-y,w,h+.48,d,a]);
    for(const side of [-1,1]){
     const z=d*.25*side;
     list.push([roof,x+z*Math.sin(a),base+h+.12+d*.113,-y+z*Math.cos(a),w+.22,.22,d*.60+.10,a,0,side*.42]);
     for(let j=1;j<=3;j++){
      const dx=w*(j/4-.5),dz=(d*.5+.02)*side;
      details.push(['#405764',x+dx*Math.cos(a)+dz*Math.sin(a),base+h*.58,-y-dx*Math.sin(a)+dz*Math.cos(a),w*.135,h*.36,.05,a]);
     }
    }
   }
   const group=new T.Group();scene.coast.add(group);group.name=port.id;
   const main=batch(group,unit,list.length,'Havnekant og bygninger');
   for(const args of list)put(main,...args);
   main.computeBoundingSphere();
   const asleep=g.TackHarbourModel.sleeping(T,port);if(asleep)group.add(asleep);
   const trim=batch(group,unit,Math.min(460,details.length),'Pæle, vinduer og fortøjede både');
   trim.instanceMatrix.setUsage(T.DynamicDrawUsage);
   const nearby=[];
   // Only repack nearby details after a move. Keep distant sheds and
   // quay silhouettes in their immutable batch.
   function select(x,y,simple){
    nearby.length=0;
    const range=simple?50:115;
    for(const part of details){
     const dist=(x-part[1])**2+(y+part[3])**2;
     if(dist<range*range){part.distance=dist;nearby.push(part);}
    }
    const limit=simple?126:460;
    if(nearby.length>limit)nearby.sort((a,b)=>a.distance-b.distance);
    trim.count=0;
    for(let i=0;i<Math.min(limit,nearby.length);i++)put(trim,...nearby[i]);
    trim.visible=trim.count>0;
    if(trim.visible){
     trim.computeBoundingSphere();
     trim.instanceMatrix.needsUpdate=trim.instanceColor.needsUpdate=true;
    }
   }
   landmarks.push({group,parts:[main,trim],port,select});
  }
  // The towns behind the island harbours, built on the first approach.
  const villages=(g.IslandTowns||[]).map(town=>{
   const group=new T.Group();group.name=town.id;group.visible=false;scene.coast.add(group);
   const spots=town.houses.map(h=>[h[5],h[6]]),xs=spots.map(p=>p[0]),ys=spots.map(p=>p[1]);
   const x=(Math.min(...xs)+Math.max(...xs))/2,y=(Math.min(...ys)+Math.max(...ys))/2;
   return {town,group,x,y,radius:Math.max(...spots.map(p=>Math.hypot(p[0]-x,p[1]-y))),built:null,plain:town.houses.some(h=>g.HouseFactory?.[h[0]]||g.HouseDetails?.[h[0]])};
  });
  // Beacons ashore stand still: black posts with their topmarks.
  if(shoreMarks.length){
   const posts=batch(scene.coast,unit,shoreMarks.length*2,'Båker på land');
   const balls=batch(scene.coast,new T.SphereGeometry(.5,8,6),shoreMarks.length,'Båkernes kugler');
   const points=batch(scene.coast,new T.ConeGeometry(.5,1,3),shoreMarks.length,'Båkernes trekanter');
   for(const [,x,y,look] of shoreMarks){
    const leading=look.startsWith('lead'),height=look==='lead-rear'?7:leading?5:3.6,base=g.SailingWorld.shownHeight(x,y)-.3,top=base+height;
    put(posts,'#22282b',x,base+height/2,-y,.2,height,.2);
    if(leading){put(points,'#d8382c',x,top+.55,-y,1.5,1.2,.3,0,look==='lead-rear'?Math.PI:0);continue;}
    put(balls,'#f4f2e8',x,top+.3,-y,.6,.6,.6);
    if(look==='cable-rhombus')put(posts,'#f4f2e8',x,top-.45,-y,.55,.55,.12,0,Math.PI/4);
   }
   for(const mesh of [posts,balls,points])mesh.computeBoundingSphere();
  }
  const cylinders=batch(scene.coast,new T.CylinderGeometry(.5,.5,1,8),144,'Sømærker');
  const tops=batch(scene.coast,new T.ConeGeometry(.5,1,8),48,'Topbetegnelser');
  for(const mesh of [cylinders,tops]){
   mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  }
  const near=[],axis=new T.Vector3(),q=new T.Quaternion(),tilt=new T.Euler();
  let time=-Infinity,lastX=Infinity,lastY=Infinity,low=null,level=null;
  function update(s,env){
   const simple=scene.quality==='low'||scene.cpuDetail>0;
   const moved=(s.x-lastX)**2+(s.y-lastY)**2>64;
   if(moved||simple!==low||scene.quality!==level||s.time<time){
    low=simple;level=scene.quality;lastX=s.x;lastY=s.y;near.length=0;
    for(const {group,parts,port,select} of landmarks){
     if(port.scale===1){
      // Built on the first approach, then only switched on and off. Boats and
      // small fittings follow when they first come within sight.
      const away=Math.hypot(port.cx-s.x,port.cy-s.y)-port.radius;
      group.visible=away<(simple?520:900);
      if(!group.visible)continue;
      const add=mesh=>{group.add(mesh);return mesh;},built=parts[0]||=g.TackHarbourModel.build(T,port,scene.quality==='low'?0:scene.quality==='high'?2:1);
      if(built.trees.length)scene.plantHarbour(group,built.trees.splice(0));
      if(built.parts){built.parts.forEach(add);built.parts=null;}
      // Close detail on High and Ultra, square by square around the player.
      const detailed=scene.quality==='high'&&away<60;
      if(detailed&&g.TackHarbourClose)built.near||=g.TackHarbourClose.plan(built.close());
      built.near?.show(group,s.x,s.y,detailed);
      // Houses with a description of their own, near the player only.
      if(g.TackHouseParts)g.TackHouseParts.near(built.details,built.solid,group,s.x,s.y,!simple);
      // The driver of the car sees what stands in his way at any quality.
      const driven=!!s.tow&&!s.tow.aboard,wanted={middle:away<(simple?70:240),small:(!simple||driven)&&away<60};
      if((driven||!simple)&&away<20&&built.streetMesh===undefined){built.streetMesh=built.streets();if(built.streetMesh)add(built.streetMesh);}
      if(built.streetMesh)built.streetMesh.visible=away<(simple&&!driven?0:160);
      for(const name of ['middle','small']){
       if(wanted[name]&&(name==='middle'||built.middleMesh))built[name+'Mesh']||=add(built[name]());
       if(built[name+'Mesh'])built[name+'Mesh'].visible=wanted[name];
      }
      // Close to, the quays, houses and masts stand mirrored in the basin.
      const layer=g.SailingHullWater.reflectLayer,mirrored=away<130;
      if(built.mirrored!==mirrored||built.middleMesh&&built.middleMesh.layers.isEnabled(layer)!==mirrored){
       built.mirrored=mirrored;group.traverse(mesh=>{if(mesh.isMesh&&mesh!==built.smallMesh)mirrored?mesh.layers.enable(layer):mesh.layers.disable(layer);});
      }
      // Stone banks, mole stones, jetty fittings: never on Low (shore-parts in harbour-close.js).
      if(g.TackShoreParts){built.shore||=g.TackShoreParts.plan(T,port);built.shore.show(group,s.x,s.y,!simple&&(away<60||g.TackShoreParts.near(port,s.x,s.y)));}
      continue;
     }
     const distance=Math.hypot(port.x-s.x,port.y-s.y)-40;
     group.visible=distance<(simple?265:510);
     if(distance<(simple?75:140))select(s.x,s.y,simple);else parts[1].visible=false;
    }
    for(const village of villages){
     const away=Math.hypot(village.x-s.x,village.y-s.y)-village.radius,{group}=village;
     group.visible=away<(simple?520:900);
     if(!group.visible)continue;
     // The factory's villages have a plainer model for when they are far off.
     const far=village.plain&&away>(simple?160:260),which=far?'far':'built';
     // Built for Low or for the rest: houses kept from a finer level would
     // stay as heavy on Low, and the plain ones as plain after it.
     const lean=scene.quality==='low';
     if(village.lean!==lean){
      const {built,detail}=village;
      for(const mesh of [detail,built?.solid,village.far?.solid,built?.details.mesh])if(mesh){group.remove(mesh);mesh.geometry.dispose();}
      for(const house of built?.details||[])house.built?.geometry.dispose();
      village.built=village.far=village.detail=null;village.lean=lean;
     }
     if(!village[which]){village[which]=g.TackHarbourModel.village(T,village.town,far,lean);group.add(village[which].solid);}
     if(village.built)village.built.solid.visible=!far;
     if(village.far)village.far.solid.visible=far;
     const close=!simple&&away<90;
     if(close&&!village.detail)group.add(village.detail=village.built.small());
     if(village.detail)village.detail.visible=close;
     if(village.built&&g.TackHouseParts)g.TackHouseParts.near(village.built.details,village.built.solid,group,s.x,s.y,!simple&&!far);
    }
    for(const m of marks){
     const d=(s.x-m[1])**2+(s.y-m[2])**2;
     if(d<(simple?245:420)**2)near.push({m,d});
    }
    near.sort((a,b)=>a.d-b.d);near.length=Math.min(near.length,simple?12:24);
   }else if(s.time-time<(simple?1/30:1/60))return;
   time=s.time;cylinders.count=tops.count=0;
   for(const {m:[id,ax,ay,type],d} of near){
    // A boat that has run into it has pushed it aside and laid it over.
    const push=g.SailingContact?.adrift('m'+id,s,scene.others),x=ax+(push?.x||0),y=ay+(push?.y||0);
    const w=scene.P.waveAt(x,y,s.time,env),h=w.height-(push?.dip||0);
    axis.set(-w.dx*.6+(push?push.x*.25+push.u*.2:0),1,w.dy*.6-(push?push.y*.25+push.v*.2:0)).normalize();
    q.setFromUnitVectors(up,axis);tilt.setFromQuaternion(q,'YXZ');
    const part=(mesh,tint,level,width,height,invert=false)=>{
     put(mesh,tint,x+axis.x*level,h+axis.y*level,-y+axis.z*level,width,height,width,tilt.y,tilt.z+(invert?Math.PI:0),tilt.x);
    };
    const cardinal=cones[type],black='#1a2021',yellow='#ffbd00';
    const color=type==='port'?'#f52416':type==='starboard'?'#00ad57':yellow;
    const darkBase=type==='south'||type==='east';
    if(d>(simple?132:260)**2){
     part(cylinders,cardinal?yellow:color,.85,.53,2.4);
     part(type==='starboard'?tops:cylinders,cardinal?black:color,2.2,.73,.68);
     continue;
    }
    part(cylinders,cardinal&&darkBase?black:color,.10,.9,.70);
    part(cylinders,cardinal?(type==='west'?black:darkBase?black:yellow):color,.83,.31,.83);
    part(cylinders,cardinal?(type==='north'||type==='east'?black:yellow):color,1.55,.29,.69);
    if(cardinal){
     cardinal.forEach((sign,i)=>part(tops,black,2.78-i*.54,.64,.50,sign<0));
    }else{
     part(type==='starboard'?tops:cylinders,color,2.1,.69,.76);
     if(d<120**2)part(cylinders,'#f7f1cf',1.45,.31,.16);
    }
   }
   for(const mesh of [cylinders,tops]){
    mesh.visible=mesh.count>0;
    if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
   }
  }
  // A moored boat has changed places: her harbour's boats are made again.
  function refresh(port){
   for(const {group,parts,port:at} of landmarks){
    const built=at===port&&parts[0];if(!built?.middleMesh)continue;
    group.remove(built.middleMesh);built.middleMesh.geometry.dispose();built.middleMesh=undefined;
   }
   lastX=Infinity;
  }
  return {update,refresh,landmarks,villages,cylinders,tops,near};
 }
 g.TackHarbours={draw,makeScene};
})(globalThis);
