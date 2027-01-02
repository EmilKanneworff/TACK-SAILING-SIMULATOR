/* The Turbåd 43 above the waterline: fair topsides, a scooped stern, a low
   rounded coachroof, laid teak, a long cockpit and a lazy bag on the boom.
   Surfaces are lofted from one set of curves, so neighbouring parts share their
   edges. What never moves is merged by material. */
(function(global){
  'use strict';
  const TAU=Math.PI*2,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  const WHITE='#f1f3f2',GREY='#c9ced1',BLACK='#1a1d20',GRAPHITE='#3b3f44',STEEL='#c6cdcf',TEAK='#b88a55',YELLOW='#eadb1f',BAG='#1c66ee';
  const ROPE={main:'#c9493d',jib:'#2f6fa8',pale:'#e4e4de',green:'#3f8f62'};
  // How far the jib is set above its reference tack, clear of the raised bow.
  const JIB_LIFT=.30;
  // Main stations along the boat, forward positive.
  const ROOF_AFT=-1.13,ROOF_NOSE=3.2,BULKHEAD=-5.22,CUT=.92,STEP=.30,LIP=.04,SHEET_X=-.62,CAR_X=.12,CAR_Z=1.52;

  function shapeOf(m){
    const s=m.hullSections,D=m.deckY,stern=s[0][0],bow=s.at(-1)[0],power=m.chinePower,floor=m.cockpitFloorY;
    // A fair curve through the physical stations.
    const slope=s.map((p,i)=>{const a=s[Math.max(0,i-1)],b=s[Math.min(s.length-1,i+1)];return (b[1]-a[1])/(b[0]-a[0]);});
    const beam=x=>{
      x=clamp(x,stern,bow);let i=0;while(i<s.length-2&&x>s[i+1][0])i++;
      const h=s[i+1][0]-s[i][0],t=(x-s[i][0])/h,u=1-t;
      return (1+2*t)*u*u*s[i][1]+t*u*u*h*slope[i]+t*t*(3-2*t)*s[i+1][1]-t*t*u*h*slope[i+1];
    };
    const depth=x=>{const u=x/(m.length*.52);return (m.hullDepth-m.rocker*u*u)*(.58+.42*Math.min(1,beam(x)/(m.beam*.25)));};
    const sheer=x=>{const t=clamp((x-.4)/(bow-.4),0,1);return .22*t*t;};
    const deck=x=>D+sheer(x);
    // Below the waterline this is the physical hull. The topsides are a little
    // fuller, and rise with the sheer.
    const skin=(x,r)=>{
      const a=Math.abs(r),w=beam(x),y=Math.min(D,D-depth(x)*(1-a**power)+(m.hullLift||0)),t=clamp((y-.12)/(D-.12),0,1);
      return [x,y+sheer(x)*smooth(.12,D,y),w*(r+Math.sign(r)*.17*t*t*(1-t))];
    };
    const sternDepth=depth(stern),rowAt=y=>(1-(D-y)/sternDepth)**(1/power);
    // The after edge of the topsides leans forward from the step to the deck.
    const cut=r=>{const y=D-sternDepth*(1-Math.abs(r)**power),t=clamp((y-.20)/(D-.20),0,1);return stern+CUT*1.12*t*t/(t+.12);};
    const edge=r=>skin(cut(r),r);
    // Coachroof: outline in plan, height, and the points of one section.
    const plan=x=>{const u=clamp((x-ROOF_AFT)/(ROOF_NOSE-ROOF_AFT),0,1);return 1.28*(1-.05*u)*Math.max(0,1-u**2.6)**.4545;};
    const height=x=>mix(.47,.41,clamp((x-ROOF_AFT)/2.2,0,1))*(1-smooth(.9,ROOF_NOSE,x));
    const lean=x=>.36*height(x)*Math.min(1,plan(x)/.5);
    const swell=(x,f)=>.046*Math.sin(Math.PI*clamp(f,0,1))*Math.min(1,height(x)/.3,plan(x)/.5);
    const side=(x,f,out=0)=>[x,deck(x)+height(x)*f+out*.3,plan(x)-lean(x)*f+swell(x,f)+out*.95];
    const roof=(x,z)=>{const h=height(x),t=clamp(Math.abs(z)/Math.max(.02,plan(x)-lean(x)),0,1);return deck(x)+h*(1+.17*(1-t*t))-.02*h*t**6;};
    return {D,stern,bow,floor,beam,deck,skin,edge,cut,rowAt,plan,height,side,roof,lean,swell};
  }

  // A grid of points becomes a surface with averaged normals. Rows close to
  // each other along an edge make that edge look softly rounded.
  function loft(T,rows,{uv=null,coarse=false}={}){
    const n=rows[0].length,position=[],texture=[],index=[];
    rows.forEach((row,j)=>row.forEach((p,i)=>{position.push(...p);if(uv)texture.push(...uv(p,j,i));}));
    const strip=(dj,di,list)=>{for(let j=0;j<rows.length-1;j+=dj)for(let i=0;i<n-1;i+=di){
      const jj=Math.min(rows.length-1,j+dj),ii=Math.min(n-1,i+di),a=j*n+i,b=jj*n+i,c=j*n+ii,d=jj*n+ii;list.push(a,b,c,c,b,d);}};
    strip(1,1,index);
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(texture,2));
    g.setIndex(index);g.computeVertexNormals();
    if(coarse){const count=index.length;strip(2,2,index);g.setIndex(index);g.userData.levels=[[0,count],[count,index.length-count]];g.setDrawRange(0,count);}
    return g;
  }
  function rounded(points,radius){
    if(points.length<3||!radius)return points;
    const out=[points[0]],at=(a,b,d)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2]),t=Math.min(.45,d/l);return a.map((v,i)=>mix(v,b[i],t));};
    for(let i=1;i<points.length-1;i++){
      const p=points[i],a=at(p,points[i-1],radius),b=at(p,points[i+1],radius);
      for(const t of [0,.5,1])out.push(p.map((v,k)=>(1-t)*(1-t)*a[k]+2*t*(1-t)*v+t*t*b[k]));
    }
    out.push(points.at(-1));return out;
  }
  // One seamless tube along a path, with rounded corners and closed ends.
  function pipe(T,path,r,{sides=7,corner=0}={}){
    const points=rounded(path,corner).map(p=>new T.Vector3(...p)),n=points.length,position=[],normal=[],index=[];
    const along=new T.Vector3(),across=new T.Vector3(),up=new T.Vector3();
    for(let i=0;i<n;i++){
      along.copy(points[Math.min(n-1,i+1)]).sub(points[Math.max(0,i-1)]).normalize();
      if(!i)across.set(Math.abs(along.y)<.9?0:1,Math.abs(along.y)<.9?1:0,0);
      across.addScaledVector(along,-across.dot(along)).normalize();up.crossVectors(along,across);
      for(let j=0;j<=sides;j++){
        const a=j/sides*TAU,v=across.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a));
        position.push(points[i].x+v.x*r,points[i].y+v.y*r,points[i].z+v.z*r);normal.push(v.x,v.y,v.z);
        if(i<n-1&&j<sides){const p=i*(sides+1)+j,q=p+sides+1;index.push(p,p+1,q,p+1,q+1,q);}
      }
    }
    for(const [i,sign] of [[0,-1],[n-1,1]]){
      const base=position.length/3,ring=i*(sides+1);
      along.copy(points[Math.min(n-1,i+1)]).sub(points[Math.max(0,i-1)]).normalize().multiplyScalar(sign);
      position.push(...points[i].toArray());normal.push(...along.toArray());
      for(let j=0;j<=sides;j++){position.push(...position.slice((ring+j)*3,(ring+j)*3+3));normal.push(...along.toArray());}
      for(let j=0;j<sides;j++)index.push(base,...(sign>0?[base+1+j,base+2+j]:[base+2+j,base+1+j]));
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);return g;
  }
  // Turn a surface so that it faces the given way. Single-sided shells cast
  // their shadow from the far side and stay clean in the light.
  function facing(g,...dir){
    const n=g.attributes.normal,index=g.index;let sum=0;
    for(let i=0;i<n.count;i++)sum+=n.getX(i)*dir[0]+n.getY(i)*dir[1]+n.getZ(i)*dir[2];
    if(sum<0){for(let i=0;i<index.count;i+=3){const a=index.getX(i);index.setX(i,index.getX(i+1));index.setX(i+1,a);}for(let i=0;i<n.array.length;i++)n.array[i]*=-1;}
    return g;
  }
  const mirror=points=>points.map(([x,y,z])=>[x,y,-z]);
  const across=half=>[...mirror(half),...half.slice().reverse()];

  // Laid planks with caulked seams. One tile holds eight planks. All boats share it.
  let laid;
  function teakTexture(T){
    if(laid)return laid;
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=512;
    const q=canvas.getContext('2d');let seed=17;const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
    for(let i=0;i<8;i++){
      const y=i*64,tone=next();q.fillStyle=`rgb(${190+tone*22|0},${139+tone*20|0},${82+tone*17|0})`;q.fillRect(0,y,1024,64);
      for(let k=0;k<26;k++){
        q.strokeStyle=next()<.5?'rgba(116,70,30,.13)':'rgba(236,196,140,.13)';q.lineWidth=1+next()*2;
        const at=y+6+next()*52,bend=(next()-.5)*6;q.beginPath();q.moveTo(0,at);q.bezierCurveTo(340,at+bend,680,at-bend,1024,at);q.stroke();
      }
      q.fillStyle='#3b2c20';q.fillRect(0,y,1024,6);q.fillRect((i*389+140)%1024,y,5,64);
    }
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=8;map.userData.sharedGraphics=true;return laid=map;
  }

  function hull(scene){
    const T=scene.T,m=scene.model,shape=scene.yachtShape=shapeOf(m),{skin,cut,bow,D}=shape,Kit=global.SailingBoatDetails.Kit;
    // Rows from gunwale to gunwale, stations closest together at the stem.
    const rows=Array.from({length:29},(_,j)=>{const t=j/14-1;return Math.sign(t)*(.45*Math.abs(t)+.55*(1-(1-Math.abs(t))**2));});
    const stations=range(0,1,34).map(t=>.35*t+.65*(1-(1-t)**1.5));
    const grid=stations.map(t=>rows.map(r=>{const from=cut(r);return skin(mix(from,bow,t),r);}));
    grid.push(rows.map(r=>{const p=skin(bow,r);return [bow+.024,p[1],0];}));
    const side=facing(loft(T,grid,{coarse:true}),0,-1,0),paint=scene.mat('#ffffff',{envMapIntensity:.5});
    scene.finishTopsides(side,paint);
    const shell=scene.mesh(side,paint,scene.hull);shell.name='yacht-topsides';shell.castShadow=shell.receiveShadow=true;
    // The part of the transom under the step carries on the hull colour.
    const last=shape.rowAt(LIP),low=range(-last,last,20).map(r=>shape.edge(r));
    const face=facing(loft(T,[0,.5,1].map(t=>low.map(([x,y,z])=>[x,mix(y,LIP,t),z]))),-1,0,0);scene.finishTopsides(face,paint);
    scene.mesh(face,paint,scene.hull).name='yacht-transom';
    scene.hullMesh=shell;

    // White mouldings: step, deck, coachroof and cockpit in one mesh.
    const white=scene.materials.white;white.color.set('#ffffff');white.vertexColors=true;
    const mould=new Kit(T),teak=[];
    stern(T,shape,mould);coachroof(T,shape,mould,teak);cockpit(T,shape,mould,teak);companionway(mould,shape);
    const moulding=mould.build(white);moulding.name='yacht-moulding';scene.hull.add(moulding);scene.cabin=moulding;
    scene.deckMaterial=new T.MeshStandardMaterial({map:teakTexture(T),roughness:.72,envMapIntensity:.22,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const planks=scene.mesh(join(T,teak),scene.deckMaterial,scene.hull);planks.name='yacht-teak';planks.receiveShadow=true;
    const glass=windows(T,shape);
    const panes=glass.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.16,metalness:.25,envMapIntensity:.9,side:T.DoubleSide}));
    panes.name='yacht-windows';panes.castShadow=false;scene.hull.add(panes);
  }
  function join(T,parts){
    const out={position:[],normal:[],uv:[]},index=[];
    for(const g of parts){
      const base=out.position.length/3;for(const i of g.index.array)index.push(base+i);
      for(const key of Object.keys(out))for(const v of g.attributes[key].array)out[key].push(v);
      g.dispose();
    }
    const g=new T.BufferGeometry();for(const [key,size] of [['position',3],['normal',3],['uv',2]])g.setAttribute(key,new T.Float32BufferAttribute(out[key],size));
    g.setIndex(index);return g;
  }

  // Open stern: thick white edges around a bathing step, and the bulkhead
  // that closes the cockpit in front of it.
  function stern(T,shape,mould){
    const {D,edge,rowAt,beam,cut,skin}=shape,N=44,turn=.42,first=rowAt(LIP),inner=rowAt(STEP),wall=.10;
    const outline=q=>{const a=Math.abs(q),s=Math.sign(q);
      if(a<=turn)return [shape.stern,LIP,edge(first)[2]*q/turn];
      return edge(s*mix(first,1,(a-turn)/(1-turn)));};
    const forward=y=>mix(-5.44,BULKHEAD,clamp((y-STEP)/(D-STEP),0,1));
    const raw=(q,front)=>{const a=Math.abs(q),s=Math.sign(q)||1,r=mix(inner,1,Math.max(0,(a-turn)/(1-turn)));
      const x=front?forward(edge(r)[1]):cut(r),p=skin(x,r),y=a<=turn?STEP+(front?.025:0):edge(r)[1],z=(p[2]-wall)*Math.min(1,a/turn);
      return [x,y,s*z];};
    // A sliding average rounds the corner between floor and wall.
    const well=(q,front)=>{const w=Math.min(.10,1-Math.abs(q)),sum=[0,0,0];for(const k of [-1,-.5,0,.5,1])raw(q+k*w,front).forEach((v,i)=>sum[i]+=v/5);return sum;};
    const qs=range(-1,1,N),out=qs.map(outline),rim=qs.map(q=>well(q,false)),front=qs.map(q=>well(q,true));
    const between=(t,lift)=>out.map((p,i)=>[mix(p[0],rim[i][0],t)-lift,mix(p[1],rim[i][1],t)+lift*.5,mix(p[2],rim[i][2],t)]);
    const inside=[.03,.12,.55,.95,1].map(t=>rim.map((p,i)=>p.map((v,k)=>mix(v,front[i][k],t))));
    mould.add(facing(loft(T,[out,between(.10,.012),between(.5,.014),between(.89,.010),rim,...inside]),-.6,1,0),WHITE);
    // Bulkhead from the step to the deck.
    const half=qs.filter(q=>q>=turn-.10),rows=half.map(q=>{const p=well(q,true);return range(-1,1,8).map(t=>[p[0],p[1],p[2]*t]);});
    mould.add(facing(loft(T,rows),-1,0,0),GREY);
    // Top of the side walls, from the leaning edge to the bulkhead.
    for(const s of [-1,1]){
      const strip=[cut(1)-.016,...range(cut(1),BULKHEAD,3)].map(at=>{const x=Math.max(at,cut(1)),w=beam(x),q=rim[N];return [[x,D,s*w],[x,D+.006,s*(w-.02)],[x,D+.006,s*(mix(q[2],front[N][2],(x-cut(1))/(BULKHEAD-cut(1)))+.015)],[x,D-.01,s*mix(q[2],front[N][2],(x-cut(1))/(BULKHEAD-cut(1)))]].map(p=>[at,p[1]-(at<x?.012:0),p[2]]);});
      mould.add(facing(loft(T,strip),0,1,0),WHITE);
    }
  }

  const plank=.5;
  function planked(shape,rows){return (p)=>[p[0]/2.6,(shape.beam(p[0])-Math.abs(p[2]))/plank+.02];}
  function coachroof(T,shape,mould,teak){
    const {deck,plan,height,lean,swell,roof,beam,bow}=shape;
    const xs=[ROOF_AFT-.03,ROOF_AFT-.012,ROOF_AFT+.03,...range(ROOF_AFT+.2,2.2,11),...range(2.2,ROOF_NOSE,10).slice(1),...range(ROOF_NOSE,bow,6).slice(1)];
    const section=x=>{
      const y=deck(x),zc=plan(x),h=height(x),l=lean(x),top=zc-l,lip=x<ROOF_AFT-.02?.03:0,half=[[x,y,beam(x)-.004],[x,y,mix(beam(x),zc,.5)],[x,y,Math.min(beam(x)-.006,zc+.035)],[x,y+.012*Math.min(1,h/.1),zc+.004]];
      // The after corners draw in where the roof meets its end wall.
      const turn=Math.min(1,zc/.5,h/.2),tuck=.05*turn*(1-smooth(ROOF_AFT-.03,ROOF_AFT+.07,x))**2;
      for(const f of [.10,.28,.47,.66])half.push([x,y+h*f,zc-l*f+swell(x,f)-tuck]);
      half.push([x,y+h*.83,zc-l*.78-.004*turn+swell(x,.83)*.6-tuck],[x,y+h*.94-lip,top-.012*turn-tuck],[x,y+h*.995-lip,top-.080*turn-tuck]);
      for(const t of [.86,.6,.3,0])half.push([x,roof(x,top*t)-lip,top*t]);
      return across(half);
    };
    mould.add(facing(loft(T,xs.map(section)),0,1,0),WHITE);
    // The after face, with an open companionway in the middle.
    const door=.31,sill=.96;
    const faceTop=z=>roof(ROOF_AFT,z)-.02;
    for(const s of [-1,1])mould.add(facing(loft(T,range(door,1.135,5).map(z=>range(0,1,4).map(t=>[ROOF_AFT,mix(shape.floor-.02,z>1.1?deck(0)+.38:faceTop(z),t),s*z]))),-1,0,0),GREY);
    mould.add(facing(loft(T,[-door,door].map(z=>[[ROOF_AFT,shape.floor-.02,z],[ROOF_AFT,sill,z]])),-1,0,0),GREY);
    // Teak on the side decks and across the foredeck, planks along the sheer.
    for(const s of [-1,1]){
      const rows=[ROOF_AFT,...range(-.9,2.4,14),...range(2.4,ROOF_NOSE,9).slice(1),...range(ROOF_NOSE,bow-.34,9).slice(1)].map(x=>{
        const o=beam(x)-.055,i=Math.min(o-.01,Math.max(.035,plan(x)+.045));return range(0,1,3).map(t=>[x,deck(x)+.005,s*mix(o,i,t)]);});
      teak.push(loft(T,rows,{uv:planked(shape)}));
    }
  }

  function cockpit(T,shape,mould,teak){
    const {D,floor,beam}=shape,wall=BULKHEAD+.13;
    const xs=[BULKHEAD,BULKHEAD+.015,wall-.02,wall,wall+.02,wall+.05,...range(-4.9,-1.62,8),-1.5,-1.4,-1.32,-1.25,-1.19,ROOF_AFT];
    const section=x=>{
      const open=x>=wall+.02?1:x>=wall?.12:0,rise=smooth(-1.62,ROOF_AFT+.02,x),h=.13*smooth(BULKHEAD+.1,-4.4,x)+.33*rise,lip=x<BULKHEAD+.01?-.012:.004;
      const down=v=>D+(open?mix(lip,v,open):lip);
      return across([[x,D,beam(x)-.004],[x,D,1.36],[x,D+.004,1.318],[x,D+Math.min(h,.02),1.296],[x,D+h*.55,mix(1.283,1.215,rise)],[x,D+h*.88,mix(1.268,1.145,rise)],
        [x,D+h*.97,mix(1.242,1.11,rise)],[x,D+h,mix(1.212,1.085,rise)],[x,D+h,1.098],[x,D+h*.97,1.068],[x,D+h*.9,1.045],[x,D+h*.5,1.032],[x,down(-.018),1.018],[x,down(-.034),.985],
        [x,down(-.036),.70],[x,down(-.046),.665],[x,down(-.085),.648],[x,down(floor-D+.04),.655],[x,down(floor-D+.004),.635],[x,down(floor-D),.60],[x,down(floor-D),0]]);
    };
    mould.add(facing(loft(T,xs.map(section)),0,1,0),WHITE);
    for(const s of [-1,1])teak.push(loft(T,range(BULKHEAD+.02,ROOF_AFT,18).map(x=>range(0,1,2).map(t=>[x,D+.005,s*mix(beam(x)-.055,1.345,t)])),{uv:planked(shape)}));
    // Sole, and slats set into the seats.
    const flat=(x0,x1,z0,z1,y)=>loft(T,[x0,x1].map(x=>[[x,y,z0],[x,y,z1]]),{uv:p=>[p[0]/2.6+.3,p[2]/plank+.02]});
    teak.push(flat(wall+.07,ROOF_AFT-.02,-.592,.592,floor+.008));
    const uv=p=>[p[0]/2.6+.3,p[2]/plank+.02];
    for(const s of [-1,1]){
      for(const [a,b] of [[-4.86,-3.72],[-3.66,-2.52],[-2.46,-1.32]]){
        const rows=[[a,.075],[a+.018,.108],[a+.06,.125],[b-.06,.125],[b-.018,.108],[b,.075]].map(([x,w])=>
          [-1,-.84,0,.84,1].map(k=>[x,D-(Math.abs(k)===1||x===a||x===b?.034:.018),s*(.84+k*w)]));
        teak.push(loft(T,rows,{uv}));
      }
      mould.add(pipe(T,[[wall+.06,D-.050,s*.668],[-1.66,D-.050,s*.668]],.022,{sides:6}),WHITE);
    }
  }
  // What frames the companionway: a rounded white surround, the instruments
  // beside it, and the lid that slides over it.
  function companionway(kit,shape){
    const T=kit.T,Craft=global.TackCraftKit,{roof,floor}=shape,top=roof(ROOF_AFT,0)-.035;
    const outline=(w,y0,y1,r)=>Craft.roundPlan([[-w,y0],[w,y0],[w,y1],[-w,y1]],r,5);
    Craft.frame(kit,(z,y,inset)=>[ROOF_AFT+inset,y,z],outline(.285,.985,top-.025,.11),outline(.375,.91,top+.02,.15),TEAK,{proud:.035});
    for(const s of [-1,1]){
      Craft.soft(kit,ROOF_AFT-.014,top-.13,s*.56,.03,.135,.19,'#2a2e31',{r:.03,seg:3});
      kit.box(ROOF_AFT-.031,top-.127,s*.56,.004,.088,.138,'#31606c');
    }
  }

  // Tinted panes that follow the coachroof, each inside a slim raised frame.
  function windows(T,shape){
    const glass=new global.SailingBoatDetails.Kit(T);
    const pane=(point,n=5)=>{
      const ring=(k,out)=>Array.from({length:23},(_,i)=>{const a=i/22*TAU,c=Math.cos(a),s=Math.sin(a);return point(k*Math.sign(c)*Math.abs(c)**(2/n),k*Math.sign(s)*Math.abs(s)**(2/n),out);});
      glass.add(loft(T,[0,.93].map(k=>ring(k,.004))),'#16252d');
      glass.add(loft(T,[ring(.92,.003),ring(.96,.024),ring(1.06,.021),ring(1.12,-.004)]),'#8d969b');
    };
    for(const s of [-1,1])for(const [x,a,f,b] of [[-.12,.56,.50,.25],[1.10,.38,.49,.22]])
      pane((u,v,out)=>{const p=shape.side(x+a*u-.05*v,f+b*v,out);return [p[0],p[1],s*p[2]];});
    // Hatches lie flush in the roof and in the slope ahead of the mast.
    for(const [x,z,a,b] of [[.62,0,.26,.26],[2.22,0,.25,.25]])pane((u,v,out)=>[x+a*u,shape.roof(x+a*u,z+b*v)+out+.004,z+b*v],7);
    return glass;
  }

  const lathe=(T,profile,sides=10)=>new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),sides);
  function winch(kit,x,y,z,k=1){
    const T=kit.T;
    kit.place(lathe(T,[[.118,0],[.110,.030],[.074,.080],[.072,.130],[.094,.166],[.088,.182],[0,.196]]),BLACK,x,y,z,0,0,0,k,k,k);
  }

  // Static gear, drawn with the shared painted and metal fittings.
  function fittings(kit,metal,scene){
    const T=scene.T,shape=scene.yachtShape,m=scene.model,{D,deck,beam,roof,side,plan,bow}=shape,helm=scene.helmWheel.position;
    const tube=(to,path,r,color,corner=0,sides=6)=>to.add(pipe(T,path,r,{corner,sides}),color);
    const both=draw=>{for(const s of [-1,1])draw(s);};
    const rim=x=>beam(x)-.075,aft=BULKHEAD-.06;
    // Toe rail around the whole deck edge.
    both(s=>{const rows=[...range(BULKHEAD-.12,4.6,15),...range(4.6,bow+.01,8).slice(1)].map(x=>{const y=deck(x),w=Math.max(.012,beam(x));return [[x,y-.012,s*(w+.006)],[x,y+.022,s*(w+.004)],[x,y+.032,s*(w-.008)],[x,y+.032,s*Math.max(0,w-.036)],[x,y+.0,s*Math.max(0,w-.044)]];});
      rows.unshift(rows[0].map(([x,,z])=>[x-.02,D-.004,z]));
      kit.add(loft(T,s>0?rows:rows.map(r=>r.slice().reverse())),TEAK);});
    // Pushpit on each quarter, open over the step.
    both(s=>{
      const at=(x,h)=>[x,D+h,s*rim(x)],corner=h=>[at(-4.42,h),at(-4.9,h),[aft,D+h,s*(rim(aft)-.02)],[aft+.02,D+h,s*.66]];
      tube(metal,[[-4.42,D,s*rim(-4.42)],...corner(.60),[aft+.02,D,s*.66]],.0145,BLACK,.09,5);
      tube(metal,corner(.31),.011,BLACK,.10,5);
      metal.rod([aft+.03,D,s*(rim(aft)-.06)],[aft+.02,D+.60,s*(rim(aft)-.06)],.0125,BLACK,7);
    });
    // Pulpit, closed around the stem.
    const nose=bow-.12,loop=h=>[[4.95,deck(5)+h,-rim(4.95)],[5.9,deck(5.9)+h,-rim(5.9)-.03],[nose,deck(bow)+h,-.15],[nose,deck(bow)+h,.15],[5.9,deck(5.9)+h,rim(5.9)+.03],[4.95,deck(5)+h,rim(4.95)]];
    tube(metal,[[4.95,deck(5),-rim(4.95)],...loop(.62),[4.95,deck(5),rim(4.95)]],.0145,BLACK,.10,5);tube(metal,loop(.32),.011,BLACK,.10,5);
    both(s=>{metal.rod([5.9,deck(5.9),s*(rim(5.9)-.03)],[5.9,deck(5.9)+.62,s*(rim(5.9)+.03)],.0125,BLACK,7);metal.rod([bow-.22,deck(bow),s*.10],[nose,deck(bow)+.62,s*.14],.0125,BLACK,7);});
    // Thin stanchions with two wires.
    const posts=range(-4.42,4.95,6);
    both(s=>{
      for(const x of posts.slice(1,-1)){metal.rod([x,deck(x),s*rim(x)],[x,deck(x)+.61,s*(rim(x)+.012)],.0115,BLACK,5,.009);metal.drum(x,deck(x)+.03,s*rim(x),.022,.05,BLACK,.016,6);}
      for(const h of [.31,.60])tube(metal,range(posts[0],posts.at(-1),10).map(x=>[x,deck(x)+h,s*(rim(x)+.010)]),.0045,'#dfe4e4',0,4);
    });
    // Winches: four on the coamings, two on the roof.
    for(const w of scene.winches){kit.place(lathe(T,[[.165,0],[.150,.115],[.135,.135],[0,.137]]),WHITE,w.x,D,w.z);winch(kit,w.x,D+.135,w.z);}
    both(s=>winch(kit,-.72,roof(-.72,.62)-.012,s*.62,.82));
    // Handrail along the edge of the roof.
    both(s=>{
      const rail=range(-1.02,1.95,11).map(x=>{const p=side(x,1);return [x,p[1]+.030,s*(p[2]-.035)];});
      tube(kit,[[rail[0][0]-.04,rail[0][1]-.05,rail[0][2]],...rail,[rail.at(-1)[0]+.05,rail.at(-1)[1]-.05,rail.at(-1)[2]]],.0165,BLACK,0,6);
      for(let i=2;i<rail.length-1;i+=2)kit.box(rail[i][0],rail[i][1]-.028,rail[i][2],.06,.045,.022,BLACK);
    });
    // Sliding hatch over the companionway, and its frame and steps.
    const top=roof(ROOF_AFT,0);
    const lid=(a,b,w)=>[[a,-w],[b,-w],[b,w],[a,w]];global.TackCraftKit.cap(kit,lid(-1.20,-.41,.36),lid(-1.17,-.45,.33),top-.03,top+.052,'#2a3136',{r:.04,corner:.11});
    both(s=>{kit.add(loft(T,[[ROOF_AFT,s*.31],[-.25,s*.31]].map(([x,z])=>s>0?[[x,.45,z],[x,top-.02,z]]:[[x,top-.02,z],[x,.45,z]])),'#2b2620');});
    kit.box(-.27,1.0,0,.04,1.2,.66,'#14100d');kit.box(-.69,.44,0,.9,.03,.62,'#5a3f27');kit.box(-.92,.72,0,.22,.03,.56,'#8a623b');
    // Pedestal in front of the wheel with the compass on top.
    const px=helm.x+.17;
    kit.place(lathe(T,[[.19,0],[.18,.03],[.125,.09],[.098,.30],[.098,.70],[.120,.80],[.120,.86],[.10,.885],[0,.89]],14),'#dfe3e4',px,shape.floor,0,0,0,0,1,1,.86);
    kit.place(new T.SphereGeometry(.086,14,5,0,TAU,0,Math.PI/2),'#10181d',px,shape.floor+.888,0);
    kit.place(new T.TorusGeometry(.090,.012,4,16),BLACK,px,shape.floor+.89,0,Math.PI/2);
    kit.rod([helm.x-.02,helm.y,0],[px,helm.y,0],.030,BLACK,10);
    tube(metal,[[px+.16,shape.floor,-.17],[px+.13,D+.62,-.17],[px+.13,D+.62,.17],[px+.16,shape.floor,.17]],.0135,BLACK,.08,7);
    kit.box(px+.125,D+.52,0,.045,.17,.27,BLACK,0,0,-.18);kit.box(px+.099,D+.523,0,.008,.13,.22,'#2f5561',0,0,-.18);
    // Safety gear: horseshoe buoy, danbuoy and a floating light.
    kit.place(new T.TorusGeometry(.185,.070,7,18,Math.PI*1.52),YELLOW,aft-.085,D+.40,1.02,0,Math.PI/2,0);
    const buoy=kit;buoy.box(aft-.085,D+.40+.185,1.02,.150,.150,.030,'#d8dcda');
    for(const a of [.25,1.27])buoy.box(aft-.085,D+.40+.185*Math.sin(a*Math.PI),1.02-.185*Math.cos(a*Math.PI),.150,.035,.150,'#30343a',a*Math.PI);
    kit.place(new T.CapsuleGeometry(.055,.13,3,8),'#c8322a',aft-.075,D+.36,.80);kit.drum(aft-.075,D+.49,.80,.022,.05,'#e8ebe8');
    tube(kit,[[aft-.04,.52,.60],[aft-.04,D+2.05,.60]],.011,YELLOW,0,7);kit.ball(aft-.04,D+.24,.60,.05,.13,.05,YELLOW,12);kit.drum(aft-.04,D+2.09,.60,.020,.07,'#f2d9a0',.012,8);
    for(const h of [.31,.60])kit.box(aft-.012,D+h,.60,.075,.026,.045,BLACK);
    // Stern light on the bulkhead.
    kit.box(-5.275,D-.13,-.52,.065,.10,.15,BLACK);kit.box(-5.312,D-.13,-.52,.012,.065,.105,'#f4e9c9');
    both(s=>{kit.box(bow-.22,deck(bow)+.555,s*.195,.085,.085,.05,BLACK);kit.box(bow-.205,deck(bow)+.555,s*.213,.06,.055,.030,s<0?'#c02c26':'#1f9a5f');});

    // From here on: smaller things that the light version leaves out.
    const marks=[kit.index.length,metal.index.length];
    both(s=>{
      global.SailingBoatDetails.mark('berth',[kit],()=>{
      for(const {x} of m.cleats){const y=deck(x),z=s*(beam(x)-.17);kit.rod([x-.05,y,z],[x-.05,y+.05,z],.014,STEEL,6);kit.rod([x+.05,y,z],[x+.05,y+.05,z],.014,STEEL,6);tube(kit,[[x-.14,y+.058,z],[x,y+.052,z],[x+.14,y+.058,z]],.015,STEEL,0,7);}
      });
      // Jib track with its car on the side deck.
      metal.rod([-.75,D+.018,s*CAR_Z],[1.0,D+.018,s*CAR_Z],.013,BLACK,6);kit.box(CAR_X,D+.045,s*CAR_Z,.15,.05,.075,BLACK);kit.place(new T.CylinderGeometry(.038,.038,.024,14),STEEL,CAR_X,D+.09,s*CAR_Z,Math.PI/2);
      const foot=s*m.beam*.43,x=m.mastX-.60;metal.rod([x,deck(x),foot],[x,deck(x)+.26,foot*.985],.016,BLACK,7);metal.box(x,deck(x)+.012,foot,.15,.018,.05,STEEL);
      // Control lines from the mast through clutches to the roof winches.
      for(let i=0;i<3;i++){
        const z=s*(.52+i*.062),fore=m.mastX-.42;
        kit.box(-.40,roof(-.40,z)+.022,z,.16,.05,.046,BLACK);kit.box(-.37,roof(-.40,z)+.055,z,.10,.012,.028,'#d8dbd6',0,0,.12);
        kit.box(fore,roof(fore,z)+.016,z,.055,.030,.055,BLACK);
        tube(kit,[[m.mastX-.07,roof(m.mastX,.1)+.06,s*(.07+.02*i)],...range(m.mastX-.2,fore,2).map((x,k)=>{const at=mix(s*(.12+.02*i),z,(k+1)/3);return [x,roof(x,at)+.034,at];}),...range(.7,-.2,3).map(x=>[x,roof(x,z)+.018,z]),[-.40,roof(-.40,z)+.022,z],[-.66,roof(-.66,z)+.07,s*.60]],.0065,[ROPE.main,ROPE.jib,ROPE.pale][i],0,4);
      }
      for(let i=0;i<3;i++)kit.place(new T.TorusGeometry(.085*(1-.17*i),.011,4,14),s>0?ROPE.main:ROPE.jib,-1.55,D-.002+i*.014,s*.86,Math.PI/2);
      // Stowage pockets in the coaming.
      kit.box(-2.45,D+.055,s*1.029,.46,.055,.012,'#3a4146');kit.box(-4.05,D+.050,s*1.029,.46,.050,.012,'#3a4146');
      // A cowl vent on the roof, turned forward.
      const vy=roof(1.98,.46);kit.drum(1.98,vy+.012,s*.46,.082,.03,WHITE,.070,10);
      kit.add(pipe(T,[[1.98,vy,s*.46],[1.98,vy+.085,s*.46],[2.045,vy+.115,s*.46]],.040,{sides:7,corner:.05}),STEEL);
      kit.drum(1.98,vy+.004,s*.46,.050,.012,BLACK,.050,10);
      // Fairleads at the bow and on each quarter.
      for(const x of [bow-.55,-5.0]){const z=s*(beam(x)-.055),y=deck(x)+.030;metal.tube([[x-.085,y-.02,z],[x-.055,y+.035,z],[x+.055,y+.035,z],[x+.085,y-.02,z]],.012,STEEL,5);}
    });
    // Anchor locker lid, windlass and chain up to the anchor.
    const oval=(a,b,w,v)=>[[a,-w],[b,-v],[b,v],[a,w]],locker=deck(bow-1.4);
    global.TackCraftKit.cap(kit,oval(bow-1.66,bow-1.20,.25,.17),oval(bow-1.645,bow-1.215,.235,.158),locker,locker+.028,WHITE,{r:.018,corner:.09,steps:2});
    kit.box(bow-1.57,locker+.032,0,.075,.008,.03,STEEL);
    const wy=deck(bow-.68);global.TackCraftKit.soft(kit,bow-.68,wy+.045,0,.17,.075,.15,'#d5dbdd',{r:.03,seg:3});
    metal.place(new T.CylinderGeometry(.038,.038,.20,10),STEEL,bow-.68,wy+.082,0,Math.PI/2);
    for(let i=0;i<5;i++)metal.place(new T.TorusGeometry(.020,.0055,3,8),STEEL,bow-.585+i*.034,wy+.072+i*.004,0,i%2?0:Math.PI/2,0,0,1.25,1,1);
    // Throttle lever on the side of the pedestal.
    metal.rod([px,D+.36,.12],[px-.075,D+.50,.14],.011,STEEL);kit.ball(px-.08,D+.51,.142,.024,.024,.024,BLACK,8);
    // Traveller across the roof, on two feet clear of the hatch.
    const y=roof(SHEET_X,0)+.105;
    metal.tube([[SHEET_X,y,-.80],[SHEET_X,y,.80]],.018,BLACK,7);both(s=>kit.box(SHEET_X,y-.075,s*.76,.07,.14,.05,WHITE));
    // The car with its two sheaves is a part of its own, so it can be hauled along the track.
    scene.travellerAt={x:SHEET_X,y:y+.03,span:.42,car:own=>{own.box(0,0,0,.12,.05,.15,BLACK);both(s=>block(own,0,.055,s*.05));}};
    // Boarding ladder folded on the step; furling drum, bow roller and mast gear.
    both(s=>tube(metal,[[-6.22,STEP+.035,s*.17],[-5.62,STEP+.050,s*.17]],.014,STEEL,0,7));for(const x of [-6.14,-5.98,-5.82,-5.66])kit.box(x,STEP+.052,0,.055,.022,.36,'#30363a');
    const tack=m.jibTackX,ty=deck(tack);kit.drum(tack,ty+.09,0,.085,.022,BLACK);kit.drum(tack,ty+.14,0,.052,.08,ROPE.pale);kit.drum(tack,ty+.19,0,.085,.022,BLACK);metal.rod([tack,ty,0],[tack-.03,ty+.34,0],.014,BLACK,7);
    tube(kit,[[tack,ty+.13,-.05],...range(4.4,-4.0,10).map(x=>[x,deck(x)+.06,-(rim(x)-.045)])],.0055,ROPE.pale,0,4);
    metal.rod([bow-.17,deck(bow)+.045,-.04],[bow-.17,deck(bow)+.045,.04],.026,BLACK,10);both(s=>metal.box(bow-.20,deck(bow)+.03,s*.045,.20,.06,.010,STEEL));
    // The anchor rests on the roller as a mesh of its own, so it can leave it.
    const anchor=new global.SailingBoatDetails.Kit(T),ay=deck(bow)+.095,steel='#98a2a4';
    anchor.rod([bow-.62,ay,0],[bow+.10,ay-.01,0],.020,steel);
    both(s=>{const p=[[bow+.15,ay-.02,0],[bow-.12,ay-.13,s*.17],[bow-.17,ay-.20,s*.04],[bow+.06,ay-.20,0]];anchor.quad(...p,steel);anchor.quad(...p.slice().reverse(),'#7f8a8d');});
    metal.box(m.mastX+.17,7.42,0,.34,.04,.10,BLACK);kit.ball(m.mastX+.40,7.55,0,.28,.115,.28,'#f1f1ea',12);kit.box(m.mastX+.12,9.2,0,.08,.13,.08,'#2c3033');
    kit.place(lathe(T,[[.17,0],[.165,.05],[.13,.075],[0,.08]],18),BLACK,m.mastX,roof(m.mastX,0)-.012,0);

    // Below the boom hang the sheet and reefing blocks.
    const boom=new global.SailingBoatDetails.Kit(T),L=m.boomLength;
    for(const x of [-2.04,-2.24,-3.35,-4.45]){boom.box(x,-.080,0,.05,.03,.05,BLACK);block(boom,x,-.135,0);}
    boom.box(-L+.02,-.005,0,.09,.16,.10,'#22262a');boom.box(-.05,0,0,.12,.13,.11,'#22262a');
    boom.add(pipe(T,[[-L+.05,-.080,.035],[-L*.5,-.088,.035],[-.12,-.080,.035]],.006,{sides:4}),ROPE.main);
    boom.add(pipe(T,[[-L+.05,-.080,-.035],[-L*.5,-.088,-.035],[-.12,-.080,-.035]],.006,{sides:4}),ROPE.green);
    scene.yachtMarks=marks;
    return {boom,anchor,staff:[aft+.02,D+.50,1.30],flag:[.62,.47]};
  }
  // A small sheave between dark cheeks.
  function block(kit,x,y,z){
    for(const s of [-1,1])kit.place(new kit.T.CylinderGeometry(.050,.050,.010,10),'#2a2e31',x,y,z+s*.017,Math.PI/2,0,0,.8,1,1.15);
    kit.place(new kit.T.CylinderGeometry(.036,.036,.022,8),'#aeb6b9',x,y,z,Math.PI/2);
  }

  // Everything the rig needs beyond the common keelboat rig.
  function rig(scene){
    const T=scene.T,m=scene.model,shape=scene.yachtShape,Kit=global.SailingBoatDetails.Kit,c=scene.cockpitFor(),D=m.deckY;
    const wheel=new Kit(T),R=.60;
    wheel.place(new T.TorusGeometry(R,.0165,6,36),'#5b4a3c',0,0,0,0,Math.PI/2,0);
    for(let i=0;i<6;i++){const a=i*TAU/6;wheel.rod([.0,.05*Math.cos(a),.05*Math.sin(a)],[0,R*Math.cos(a),R*Math.sin(a)],.0075,STEEL,6);}
    wheel.place(new T.CylinderGeometry(.062,.062,.055,18),'#8d969a',0,0,0,0,0,Math.PI/2);
    wheel.place(new T.TorusGeometry(R,.021,7,5,.16),'#e6e2d6',0,0,0,0,Math.PI/2,Math.PI/2-.08);
    scene.helmWheel=wheel.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.45,envMapIntensity:.6}));
    scene.helmWheel.name='yacht-wheel';scene.helmWheel.userData.radius=R;scene.helmWheel.position.set(c.x0+.92,D+.47,0);scene.hull.add(scene.helmWheel);
    scene.winches=[];for(const side of [-1,1])for(const x of scene.model.winchX)scene.winches.push({x,z:side*(c.halfWidth+.16),y:D+.345,drum:{y:D+.178,top:D+.334}});
    // One tapered, oval mast that bends as a whole.
    const spar=new T.MeshStandardMaterial({color:GRAPHITE,roughness:.42,metalness:.35,envMapIntensity:.45});
    const foot=shape.roof(m.mastX,0)-.03,rows=range(0,1,16),sides=14;
    const mast=scene.mesh(loft(T,rows.map(t=>Array.from({length:sides+1},(_,j)=>{const a=-j/sides*TAU,r=mix(1,.55,t);return [Math.cos(a)*.115*r,t,Math.sin(a)*.078*r];}))),spar,scene.hull);
    mast.name='yacht-mast';mast.castShadow=true;mast.frustumCulled=false;
    scene.mast=[];scene.yacht={mast,foot,sides,rest:mast.geometry.attributes.position.array.slice()};
    for(const s of [-1,1]){const y=scene.rig.mastTop*.53,pole=scene.cylinder([m.mastX,y,0],[m.mastX-.18,y,s*m.beam*.36],.028,spar,scene.hull);pole.castShadow=true;}
    scene.sparMaterial=spar;
  }
  // Runs when the sails exist: bag, flaked cloth, lazy jacks and ropes.
  function sails(scene){
    const T=scene.T,y=scene.yacht,L=scene.model.boomLength;
    scene.sailMesh.material.color.set('#fbfcfb');scene.jibMesh.material.color.set('#fbfcfb');
    scene.boom.material=scene.sparMaterial;scene.boom.scale.z=.72;
    // Canvas bag: rows along the boom, points from one lip round to the other.
    y.bagRows=18;y.bagPoints=14;
    const flat=range(0,1,y.bagRows).map(()=>range(0,1,y.bagPoints).map(()=>[0,0,0]));
    const bag=y.bag=scene.mesh(loft(T,flat),new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.78,envMapIntensity:.25}),scene.boomPivot);
    const tint=new T.Color(BAG),seam=tint.clone().multiplyScalar(.72),lip=new T.Color('#123f9c'),colors=[];
    for(let i=0;i<=y.bagRows;i++)for(let j=0;j<=y.bagPoints;j++){const c=j===0||j===y.bagPoints?lip:i%6===0&&i&&i<y.bagRows?seam:tint;colors.push(c.r,c.g,c.b);}
    bag.geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));bag.name='lazy-bag';bag.castShadow=true;bag.frustumCulled=false;
    // The lowered sail lies in folds between the sides.
    const folds=range(0,1,26).map(t=>range(0,1,16).map(k=>{
      const a=Math.PI*k,rise=Math.sin(a)**.55,w=mix(.150,.080,t)*mix(.45,1,smooth(0,.12,t)),h=mix(.90,.40,t)*(1-.35*smooth(.9,1,t)),ripple=.030*Math.sin(k*31+t*5)+.018*Math.sin(t*37+k*9);
      return [-.26-t*(L-.80),h*(.55+.45*rise)+ripple*Math.sin(a),Math.cos(a)*(w+ripple*.4)];}));
    y.flakes=scene.mesh(loft(T,folds),new T.MeshStandardMaterial({color:'#f2f3f0',roughness:.8,side:T.DoubleSide,envMapIntensity:.25}),scene.boomPivot);
    y.flakes.name='flaked-mainsail';y.flakes.castShadow=y.flakes.receiveShadow=true;y.flakes.visible=false;
    // A furled jib is a long, tapering roll around the stay.
    y.roll=scene.mesh(new T.CylinderGeometry(.42,1,1,12,1),new T.MeshStandardMaterial({color:'#dfe3e3',roughness:.75,envMapIntensity:.25}),scene.hull);
    y.roll.name='furled-jib';y.roll.castShadow=true;y.roll.visible=false;
    // Lazy jacks: two legs on each side of the sail.
    const segments=2*2*6,g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(new Float32Array(segments*6),3));
    y.jacks=new T.LineSegments(g,new T.LineBasicMaterial({color:'#6d787c',transparent:true,opacity:.75}));y.jacks.name='lazy-jacks';y.jacks.frustumCulled=false;scene.hull.add(y.jacks);
    // Sheets and wires keep their guide lines; one instanced mesh gives them body.
    y.ropes=[];
    const add=(line,r,color)=>{for(let i=0;i<line.geometry.attributes.position.count-1;i++)y.ropes.push({line,i,r,color});};
    // From afar and on Low the sheets are plain, in the ground colour of their rope.
    const gear=scene.model.sheetGear;
    add(scene.mainSheet,.010,gear?.main[0]??ROPE.main);for(const l of scene.jibSheets)add(l,.009,gear?.jib[0]??ROPE.jib);for(const l of scene.shrouds)add(l,.0065,'#3f474b');add(scene.backstay,.0065,'#3f474b');add(scene.forestay,.021,'#26292c');add(scene.vang,.026,'#2c3135');
    y.wire=new T.InstancedMesh(new T.CylinderGeometry(1,1,1,6,1),new T.MeshStandardMaterial({roughness:.7,envMapIntensity:.3}),y.ropes.length);
    y.ropes.forEach((rope,i)=>y.wire.setColorAt(i,new T.Color(rope.color)));y.wire.name='yacht-ropes';y.wire.frustumCulled=false;y.wire.castShadow=true;scene.hull.add(y.wire);
    y.pose=new T.Object3D();y.a=new T.Vector3();y.b=new T.Vector3();y.up=new T.Vector3(0,1,0);y.dir=new T.Vector3();
  }

  function update(scene,s){
    const y=scene.yacht,m=scene.model,c=scene.cockpitFor(),shape=scene.yachtShape,D=m.deckY,V=scene.V;
    // The mast follows the same bend as the sail.
    const position=y.mast.geometry.attributes.position,rest=y.rest;
    for(let i=0,k=0;k<position.count;i++){
      const at=scene.foilerMastPoint(mix(y.foot,scene.rig.mastTop,i/16),s);
      for(let j=0;j<=y.sides;j++,k++)position.setXYZ(k,at.x+rest[k*3]-.05,at.y,at.z+rest[k*3+2]);
    }
    position.needsUpdate=true;
    // Mainsheet from the boom to the traveller and back.
    const cos=Math.cos(s.boom),sin=Math.sin(s.boom),boomY=scene.rig.boomY,cloth=scene.clothView(false),hang=d=>cloth?cloth.boomAt(d,.16):V(m.mastX-cos*d,boomY-.16,sin*d),car=shape.roof(SHEET_X,0)+.20,z=scene.travellerZ||0;
    scene.updateLine(scene.mainSheet,[hang(2.04),V(SHEET_X,car,z+.05),hang(2.24),V(SHEET_X,car,z-.05)]);
    scene.updateLine(scene.vang,[V(m.mastX-.10,y.foot+.10,0),cloth?cloth.boomAt(1.55,.06):V(m.mastX-cos*1.55,boomY-.06,sin*1.55)]);
    const top=scene.foilerMastPoint(scene.rig.mastTop,s),quarter=BULKHEAD+.06,out=shape.beam(quarter)-.12;
    scene.updateLine(scene.backstay,[V(quarter,D,-out),top,V(quarter,D,out)]);
    if(scene.jibSheets[0].visible){
      const clew=scene.jibFoilerPoint(1,0,s),lee=Math.sign(clew.z)||1,jib=scene.clothView(true)?.net;
      scene.jibSheets.forEach((line,i)=>{
        const side=i?1:-1,lead=V(CAR_X,D+.10,side*CAR_Z),winch=global.SailingBoats.jibWinch(m,side),end=V(winch.x,D+.245,winch.z);
        // The slack sheet goes round in front of the mast and over the roof.
        // While it is let go and hauled home in a tack the working sheet hangs.
        const middle=clew.clone().lerp(lead,.5);
        if(side===lee&&(jib?.tack?.phase==='slip'||jib?.tack?.phase==='hal')){
          const long=clew.distanceTo(V(jib.car,D+.10,lee*jib.wide));
          middle.y=Math.max(D+.05,middle.y-global.SailView.hang(long,jib.line-long));
        }
        scene.updateLine(line,side===lee?[clew,middle,lead,end]:[clew,V(m.mastX+.32,shape.roof(m.mastX+.32,0)+.06,side*.25),V(.75,shape.side(.75,1)[1]+.04,side*(shape.side(.75,1)[2]+.02)),end]);
      });
    }
    bag(scene,s);jacks(scene,s);
    const main=s.sail?.main?.luffScale??1,rolled=scene.jibMesh.visible?0:1;
    y.roll.visible=rolled>0;
    if(rolled){const a=scene.jibFoilerPoint(0,.012,s,true),b=scene.jibFoilerPoint(0,.985,s,true);scene.rod(y.roll,a,b);y.roll.scale.x=y.roll.scale.z=.078;}
    y.lowered=1-main;
    const compact=!!scene.graphicsProfile?.compactSails;
    if(y.compact!==compact){
      y.compact=compact;
      const hull=scene.hullMesh.geometry;hull.setDrawRange(...hull.userData.levels[compact?1:0]);
      ['boat-fittings','boat-metalwork'].forEach((name,i)=>scene.hull.getObjectByName(name)?.geometry.setDrawRange(0,compact?scene.yachtMarks[i]:Infinity));
      y.jacks.visible=!compact;
    }
  }
  // Runs last, when every line is in place.
  function follow(scene){
    const y=scene.yacht,{pose,a,b,dir,up}=y;
    y.ropes.forEach((rope,n)=>{
      const p=rope.line.geometry.attributes.position,shown=rope.line.visible&&!rope.line.userData.dressed&&rope.i<p.count-1;
      if(shown){a.fromBufferAttribute(p,rope.i);b.fromBufferAttribute(p,rope.i+1);}
      const length=shown?a.distanceTo(b):0;
      if(length<1e-3)pose.scale.setScalar(0);
      else{pose.position.copy(a).add(b).multiplyScalar(.5);pose.quaternion.setFromUnitVectors(up,dir.copy(b).sub(a).divideScalar(length));pose.scale.set(rope.r,length,rope.r);}
      pose.updateMatrix();y.wire.setMatrixAt(n,pose.matrix);
    });
    y.wire.instanceMatrix.needsUpdate=true;
  }
  // The lips of the bag above the boom, `t` from the mast to its end: low while the
  // sail is set, and deeper as more of it lies there.
  const bagHigh=(t,full)=>mix(.36-.18*t,.86-.52*t**.85,full);
  function bag(scene,s){
    const y=scene.yacht,m=scene.model,L=m.boomLength,position=y.bag.geometry.attributes.position,luff=s.sail?.main?.luffScale??1;
    // Cloth lies in the bag from the first reef, and all of it when lowered.
    const stowed=clamp((1-luff)/.97,0,1),row=scene.mainFoilerRow(.045/Math.max(.1,luff),s),full=smooth(.02,.5,stowed);
    y.flakes.visible=stowed>.05;
    if(y.flakes.visible){const h=mix(.50,1,smooth(0,.9,stowed));y.flakes.scale.set(1,h,mix(.55,1,stowed));}
    // The bag swings with the boom. Where the sail is a net of cloth, its foot is
    // asked for in the frame of the boom, so that the sides lie outside it.
    const cloth=scene.clothView(false),pivot=scene.boomPivot,back=cloth&&pivot.quaternion.clone().invert(),foot=scene.rig.foot,rise=scene.rig.luff;
    let index=0;
    for(let i=0;i<=y.bagRows;i++){
      const t=i/y.bagRows,x=-.17-t*(L-.42),h=bagHigh(t,full)*(1+.012*Math.sin(t*19)),drop=.055;
      const belly=cloth?0:scene.sailRowDepth(row,scene.sailColumn(clamp((-x)/Math.max(.5,row.width),0,1)),0),ease=1-full;
      // The lee side gives way to the foot of the sail.
      const spread=side=>Math.max(mix(.150,.175,full)*mix(1,.72,t),cloth?0:(side*belly+.055)*ease*(luff>.1?1:0));
      const nose=i===0?.55:i===1?.92:1;
      // How far to each side the cloth stands at this place, up to the lips.
      let out=0,in_=0;
      if(cloth&&luff>.1)for(let k=1;k<=4;k++){
        const height=h*k/4,v=height/rise,u=clamp(-x/(foot*Math.max(.2,1-v)),0,1);
        const p=cloth.at(Math.round(u*40)/40,Math.round(v*400)/400,scene.V(0,0,0)).sub(pivot.position).applyQuaternion(back);
        out=Math.max(out,p.z);in_=Math.min(in_,p.z);
      }
      for(let j=0;j<=y.bagPoints;j++){
        const k=j/y.bagPoints*2-1,side=k<0?-1:1,a=Math.abs(k),up=clamp((a-.22)/.78,0,1),round=Math.min(1,a/.22);
        const bulge=.055*Math.sin(Math.PI*up)*mix(.7,1.05,full)*mix(1,.7,t),crease=.006*Math.sin(t*41+up*7+side)*Math.sin(Math.PI*up);
        const clear=((side>0?out:-in_)+.035)*ease*(cloth&&luff>.1?1:0);
        const width=(Math.max(mix(.085,spread(side),up**.8),clear*Math.min(1,up*3))+bulge+crease)*(round<1?Math.sin(round*Math.PI/2):1)*nose;
        position.setXYZ(index++,x+(i===0?-.03*(1-up):0),-drop+(h+drop)*up**1.05+(1-round)*-.012,side*width);
      }
    }
    position.needsUpdate=true;global.SailingGraphics.smoothNormals(y.bag.geometry);y.bagTop=t=>[-.17-t*(L-.42),bagHigh(t,full)];
  }
  function jacks(scene,s){
    const y=scene.yacht,m=scene.model;if(!y.jacks.visible)return;
    const p=y.jacks.geometry.attributes.position,cos=Math.cos(s.boom),sin=Math.sin(s.boom),mastY=scene.rig.boomY+6.2,luff=(s.sail?.main?.luffScale??1)*scene.rig.luff;
    let n=0;
    for(const t of [.42,.80]){
      const [bx,by]=y.bagTop(t),points=range(0,1,6).map(k=>{
        const d=-bx*(1-k),height=scene.rig.boomY+mix(by,6.2,k),v=(height-scene.rig.boomY)/luff,row=v<1?scene.mainFoilerRow(v,s):null;
        const u=row&&d/Math.max(.2,row.width-row.takeUp),depth=row&&u<1?scene.sailRowDepth(row,scene.sailColumn(clamp(u,0,1)),0):null;
        return {d,height,depth,row,k};});
      for(const side of [-1,1]){
        const world=points.map(({d,height,depth,row,k})=>{
          // Lines on the lee side rest against the cloth.
          let off=side*mix(.17,.10,k),co=cos,si=sin;
          if(depth!==null){co=row.cos;si=row.sin;off=side>0?Math.max(off,depth+.03):Math.min(off,depth-.03);}
          const base=scene.foilerMastPoint(height,s);return [base.x-co*d+si*off,height,base.z+si*d+co*off];});
        for(let i=0;i<6;i++){p.setXYZ(n++,...world[i]);p.setXYZ(n++,...world[i+1]);}
      }
    }
    p.needsUpdate=true;
  }

  global.TackYacht={hull,rig,sails,fittings,update,follow,JIB_LIFT};
  Object.assign(global.TackBoatViews??={},{yacht:global.TackYacht});
})(globalThis);
