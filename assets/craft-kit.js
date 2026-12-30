/* Shapes shared by the boats: soft boxes, soft roofs, window surrounds, lofted
   bodies, bent pipes and swept tubes for the fittings kit, and a person who
   stands or rides and gives in the knees when the craft does not. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

  // A box whose edges are rounded with radius r. taper narrows the top. Small
  // boxes can do with seg 3: 108 triangles instead of 300.
  function soft(kit,x,y,z,sx,sy,sz,color,{r=.04,rx=0,ry=0,rz=0,taper=1,seg=5}={}){
    const T=kit.T,h=[sx/2,sy/2,sz/2],R=Math.min(r,...h),g=new T.BoxGeometry(2,2,2,seg,seg,seg),p=g.attributes.position,n=g.attributes.normal,q=[0,0,0];
    for(let i=0;i<p.count;i++){
      const at=[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>{const step=Math.round((Math.abs(v)*seg-1)/2),s=Math.sign(v);return s*(seg===3?[h[k]-R,h[k]]:[h[k]-R,h[k]-.42*R,h[k]])[step];});
      const inner=at.map((v,k)=>clamp(v,R-h[k],h[k]-R)),d=at.map((v,k)=>v-inner[k]),l=Math.hypot(...d)||1;
      for(let k=0;k<3;k++)q[k]=inner[k]+d[k]/l*R;
      const t=mix(1,taper,(q[1]+h[1])/sy);
      p.setXYZ(i,q[0]*t,q[1],q[2]*t);n.setXYZ(i,d[0]/l,d[1]/l,d[2]/l);
    }
    kit.place(g,color,x,y,z,rx,ry,rz);
  }
  // A flat plan with its corners rounded. No corner takes more than its edges give.
  function roundPlan(points,r,steps=4){
    const out=[];
    points.forEach((p,i)=>{
      const a=points.at(i-1),b=points[(i+1)%points.length],la=Math.hypot(a[0]-p[0],a[1]-p[1]),lb=Math.hypot(b[0]-p[0],b[1]-p[1]),cut=Math.min(r,la*.45,lb*.45);
      const from=[0,1].map(k=>p[k]+(a[k]-p[k])*cut/la),to=[0,1].map(k=>p[k]+(b[k]-p[k])*cut/lb);
      for(let j=0;j<=steps;j++){const t=j/steps;out.push([0,1].map(k=>(1-t)**2*from[k]+2*t*(1-t)*p[k]+t*t*to[k]));}
    });
    return out;
  }
  // A moulded roof or lid: from the plan lower at y0 to the plan upper at y1
  // (outlines of [x,z], point for point), with round corners and soft edges.
  function cap(kit,lower,upper,y0,y1,color,{under=color,r=.06,corner=.12,steps=3}={}){
    const T=kit.T,area=lower.reduce((q,p,i)=>{const n=lower[(i+1)%lower.length];return q+p[0]*n[1]-n[0]*p[1];},0);
    let low=roundPlan(lower,corner,steps),high=roundPlan(upper,corner,steps);
    if(area<0){low.reverse();high.reverse();}
    const n=low.length;
    // Each point of a plan drawn in by d, square to the outline.
    const inset=(plan,d)=>plan.map((p,i)=>{const a=plan[(i+n-1)%n],b=plan[(i+1)%n],x=b[0]-a[0],z=b[1]-a[1],l=Math.hypot(x,z)||1;return [p[0]-z/l*d,p[1]+x/l*d];});
    const lip=Math.min(r*.5,(y1-y0)*.3),foot=inset(low,lip),top=inset(high,r);
    const rings=[foot.map(p=>[p[0],y0,p[1]]),low.map(p=>[p[0],y0+lip,p[1]]),low.map(p=>[p[0],y0+2*lip,p[1]])];
    // Where the side meets the top it turns over in a quarter round.
    const edge=low.map((p,i)=>{const c=[high[i][0],y1,high[i][1]],d=[p[0]-c[0],y0+2*lip-y1,p[1]-c[2]],l=Math.hypot(...d)||1,cut=Math.min(r,l*.6);
      return [c.map((v,k)=>v+d[k]/l*cut),c,[top[i][0],y1,top[i][1]]];});
    for(let j=0;j<=2;j++){const t=j/2;rings.push(edge.map(([a,c,b])=>a.map((v,k)=>(1-t)**2*v+2*t*(1-t)*c[k]+t*t*b[k])));}
    const position=rings.flat(2),index=[];
    for(let j=0;j<rings.length-1;j++)for(let i=0;i<n;i++){const k=(i+1)%n,a=j*n+i,b=j*n+k;index.push(a,a+n,b+n,a,b+n,b);}
    const side=new T.BufferGeometry();side.setAttribute('position',new T.Float32BufferAttribute(position,3));side.setIndex(index);side.computeVertexNormals();kit.add(side,color);
    for(const [plan,y,c] of [[top,y1,color],[foot,y0,under]]){
      const g=new T.ShapeGeometry(new T.Shape(plan.map(p=>new T.Vector2(...p)))),p=g.attributes.position;
      for(let i=0;i<p.count;i++)p.setXYZ(i,p.getX(i),y,p.getY(i));
      if(y===y1){const q=g.index;for(let i=0;i<q.count;i+=3){const t=q.getX(i+1);q.setX(i+1,q.getX(i+2));q.setX(i+2,t);}}
      g.computeVertexNormals();kit.add(g,c);
    }
  }
  // A raised, rounded surround for a window or hatch on any wall. hole and rim
  // are matching outlines of [u,y]; at(u,y,inset) lays them on the boat, with
  // inset counted inwards. flip says that u runs the other way, seen from outside.
  function frame(kit,at,hole,rim,color,{proud=.022,flip=false}={}){
    const T=kit.T,n=hole.length,position=[],index=[];
    for(const [t,inset] of [[0,-.004],[.5,-proud],[1,-.008]])
      for(let i=0;i<n;i++)position.push(...at(mix(rim[i][0],hole[i][0],t),mix(rim[i][1],hole[i][1],t),inset));
    for(let j=0;j<2;j++)for(let i=0;i<n;i++){const k=(i+1)%n,a=(j+1)*n+i,b=(j+1)*n+k,c=j*n+k,d=j*n+i;
      if(flip)index.push(a,b,c,a,c,d);else index.push(d,c,b,d,b,a);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }
  // Rings {x,y,z,a,b,p,tilt}: half-axes along x and z, how square the ring is,
  // and how much its fore end lies above the aft end.
  // A ring given twice makes a sharp edge there.
  function loft(kit,rings,color,{sides=30,cap=true}={}){
    const T=kit.T,position=[],index=[],row=q=>{const base=position.length/3;
      for(let j=0;j<sides;j++){const a=j/sides*Math.PI*2,c=Math.cos(a),s=Math.sin(a),e=2/(q.p||2);
        position.push((q.x||0)+q.a*Math.sign(c)*Math.abs(c)**e*(q.nose&&c>0?q.nose:1),q.y+(q.tilt||0)*Math.sign(c)*Math.abs(c)**e,(q.z||0)+q.b*Math.sign(s)*Math.abs(s)**e);}
      return base;};
    const same=(a,b)=>a.y===b.y&&a.a===b.a&&a.b===b.b;let last=null;
    for(const [i,q] of rings.entries()){const base=row(q);
      if(last!=null&&!same(q,rings[i-1]))for(let j=0;j<sides;j++){const k=(j+1)%sides;index.push(last+j,base+j,last+k,last+k,base+j,base+k);}
      last=base;}
    if(cap)for(const [q,up] of [[rings[0],false],[rings.at(-1),true]]){const base=row(q),c=position.length/3;position.push(q.x||0,q.y,q.z||0);
      for(let j=0;j<sides;j++){const k=(j+1)%sides;if(up)index.push(base+j,c,base+k);else index.push(base+j,base+k,c);}}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }
  // A board lying flat: its corners round in plan (p, the lower the rounder)
  // and its edges rolled over with radius e.
  function plank(kit,x,y,z,sx,sy,sz,color,{p=6,e=.014,sides=28}={}){
    const h=sy/2,E=Math.min(e,h),ring=(up,in_)=>({x,y:y+up,z,a:sx/2-in_,b:sz/2-in_,p});
    loft(kit,[ring(-h,E),ring(-h+E*.3,E*.3),ring(-h+E,0),ring(h-E,0),ring(h-E*.3,E*.3),ring(h,E)],color,{sides});
  }
  // A frame on a skin: x along, z out of the skin, standing at a point.
  function onSkin(T,at,normal,along){
    const n=new T.Vector3(...normal).normalize(),t=new T.Vector3(...along);t.addScaledVector(n,-t.dot(n)).normalize();
    return new T.Matrix4().makeBasis(t,n.clone().cross(t),n).setPosition(...at);
  }
  // A steel D-ring lying on a skin, its flat bar along the line given.
  function dRing(kit,at,normal,along,color,r=.028){
    const T=kit.T,m=onSkin(T,at,normal,along),wire=r*.2,half=new T.TorusGeometry(r,wire,4,8,Math.PI),bar=new T.CylinderGeometry(wire,wire,r*2,5,1,true);
    bar.rotateZ(Math.PI/2);for(const g of [half,bar]){g.translate(0,0,wire);kit.add(g,color,m);}
  }
  // The valve of an air chamber: a round seat and its screw cap.
  function valve(kit,at,normal,seat,cap){
    const T=kit.T,m=onSkin(T,at,normal,[1,0,0]);
    for(const [r,top,h,color] of [[.038,.034,.012,seat],[.022,.019,.024,cap]]){const g=new T.CylinderGeometry(top,r,h,12);g.rotateX(Math.PI/2).translate(0,0,h/2);kit.add(g,color,m);}
  }
  // A flat outline of [x,y] drawn out across the craft, with soft edges.
  function extrude(kit,outline,width,color,{z=0,bevel=.025}={}){
    const T=kit.T,g=new T.ExtrudeGeometry(new T.Shape(outline.map(p=>new T.Vector2(...p))),{depth:Math.max(.001,width-2*bevel),bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelOffset:-bevel,bevelSegments:3});
    g.translate(0,0,z-width/2+bevel);kit.add(g,color);
  }
  // Points along a bent line whose corners are rounded.
  function bend(points,r=.1,steps=5){
    const out=[points[0]];
    for(let i=1;i<points.length-1;i++){
      const a=points[i-1],p=points[i],b=points[i+1],la=Math.hypot(...p.map((v,k)=>v-a[k])),lb=Math.hypot(...p.map((v,k)=>v-b[k])),cut=Math.min(r,la*.48,lb*.48);
      const from=p.map((v,k)=>v+(a[k]-v)*cut/la),to=p.map((v,k)=>v+(b[k]-v)*cut/lb);
      for(let j=0;j<=steps;j++){const t=j/steps;out.push(p.map((v,k)=>(1-t)**2*from[k]+2*t*(1-t)*v+t*t*to[k]));}
    }
    out.push(points.at(-1));return out;
  }
  // Rings round a path. Each ring is turned as little as possible from the last,
  // so nothing twists. Returns the frames too, for what is laid on the surface.
  function frames(T,points,up){
    const P=points.map(p=>new T.Vector3(...p)),out=[];let side=null;
    for(let i=0;i<P.length;i++){
      const t=P[Math.min(P.length-1,i+1)].clone().sub(P[Math.max(0,i-1)]).normalize();
      if(up)side=new T.Vector3(...up).cross(t).normalize();
      else{side=(side||new T.Vector3(Math.abs(t.y)>.9?1:0,Math.abs(t.y)>.9?0:1,0)).clone().addScaledVector(t,-(side||new T.Vector3(Math.abs(t.y)>.9?1:0,Math.abs(t.y)>.9?0:1,0)).dot(t)).normalize();}
      out.push({p:P[i],t,side:side.clone(),lift:t.clone().cross(side).normalize()});
    }
    return out;
  }
  // steps 0 takes the points as they are, for a line that is already curved.
  function pipe(kit,points,r,color,{round=.1,sides=8,caps=true,steps=5}={}){
    const T=kit.T,list=frames(T,steps&&points.length>2?bend(points,round,steps):points),position=[],normal=[],index=[];
    for(const f of list)for(let j=0;j<=sides;j++){const a=j/sides*Math.PI*2,n=f.side.clone().multiplyScalar(Math.cos(a)).addScaledVector(f.lift,Math.sin(a));
      position.push(f.p.x+n.x*r,f.p.y+n.y*r,f.p.z+n.z*r);normal.push(n.x,n.y,n.z);}
    for(let i=0;i<list.length-1;i++)for(let j=0;j<sides;j++){const a=i*(sides+1)+j,b=a+sides+1;index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);kit.add(g,color);
    if(caps)for(const f of [list[0],list.at(-1)])kit.ball(f.p.x,f.p.y,f.p.z,r,r,r,color,sides);
  }

  /* How a person on board is thrown about. The body hangs on the craft like a
     weight on a soft spring: it sinks when she slams, floats when she drops,
     and leans to where the ground would be felt to be. */
  class Ride{
    constructor(){this.time=null;}
    step(s,axes){
      const dt=this.time==null||s.time<this.time||s.time-this.time>.4?0:s.time-this.time,fresh=this.time==null||(!dt&&s.time!==this.time);this.time=s.time;
      const high=s.heave+(-1.0)*Math.sin(s.pitch||0);
      if(fresh){Object.assign(this,{vx:s.vx,vy:s.vy,high,rate:0,sink:0,speed:0,fore:0,side:0,load:0});return this;}
      if(!dt)return this;
      const k=1-Math.exp(-dt/.16),fx=(s.vx-this.vx)/dt,fy=(s.vy-this.vy)/dt,rate=(high-this.high)/dt,up=clamp((rate-this.rate)/dt,-14,60);
      this.vx=s.vx;this.vy=s.vy;this.high=high;this.rate=rate;
      this.fore+=(clamp(fx*axes.fx+fy*axes.fy,-12,12)-this.fore)*k;this.side+=(clamp(fx*axes.rx+fy*axes.ry,-14,14)-this.side)*k;
      this.load+=(up-this.load)*(1-Math.exp(-dt/.05));
      // Legs of about two hertz, well damped.
      const steps=Math.max(1,Math.ceil(dt/.012));
      for(let i=0;i<steps;i++){const h=dt/steps;this.speed+=(-150*this.sink-15*this.speed-this.load)*h;this.sink=clamp(this.sink+this.speed*h,-.30,.055);if(this.sink<=-.30||this.sink>=.055)this.speed*=.3;}
      return this;
    }
  }
  // Which way is down for those on board, in the axes of the hull.
  function upright(T,ride,hull,share=.8){
    const v=new T.Vector3((ride.fore||0)*share,9.81,(ride.side||0)*share).normalize();
    return v.applyQuaternion(hull.quaternion.clone().invert());
  }
  // A body from hips, a line to stand along, and where hands and feet hold on.
  // The right side comes first: that is the order of the figure's own bones.
  function body({pelvis,up,feet,hands,bow=.10,knee={x:1,y:.1,z:0},elbow={x:-.5,y:-.6,z:0},spread=.35,face=0,lookDown=0,lookYaw=0}){
    const joint=global.SailingBoats.jointBetween,at=(p,x,y,z)=>({x:p.x+x,y:p.y+y,z:p.z+z});
    // The chest leans a little into it from the hips.
    const l=Math.hypot(up.x+bow,up.y,up.z),d={x:(up.x+bow)/l,y:up.y/l,z:up.z/l},chest=at(pelvis,d.x*.49,d.y*.49,d.z*.49);
    const h={x:mix(d.x,up.x,.7),y:mix(d.y,up.y,.7),z:mix(d.z,up.z,.7)},head=at(chest,h.x*.245,h.y*.245,h.z*.245);
    const hips=[1,-1].map(k=>at(pelvis,0,-.02,k*.105)),shoulders=[1,-1].map(k=>at(chest,-.02,-.045,k*.19));
    const reach=(a,b,most)=>{const q=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);return q<=most?b:{x:a.x+(b.x-a.x)*most/q,y:a.y+(b.y-a.y)*most/q,z:a.z+(b.z-a.z)*most/q};};
    const grips=hands.map((p,i)=>reach(shoulders[i],p,.625)),soles=feet.map((p,i)=>reach(hips[i],p,.935));
    return {pelvis,chest,head,hips,feet:soles,shoulders,hands:grips,facing:face,lookDown,lookYaw:Math.PI/2+lookYaw,
      knees:hips.map((p,i)=>joint(p,soles[i],.47,.47,{...knee,z:knee.z+(i?-1:1)*spread*.4})),
      elbows:shoulders.map((p,i)=>joint(p,grips[i],.32,.31,{...elbow,z:elbow.z+(i?-1:1)*spread}))};
  }
  // Several finished surfaces of one material as one geometry, so that they are
  // drawn in one call. `colors` tints those that carry no colours of their own.
  function join(T,parts,colors=[]){
    const names=['position','normal','color','uv'].filter((n,k)=>k<2||parts.some((g,i)=>g.attributes[n]||(n==='color'&&colors[i]))),out={},index=[];
    for(const n of names)out[n]=[];
    parts.forEach((g,i)=>{const base=out.position.length/3,count=g.attributes.position.count,tint=colors[i]&&new T.Color(colors[i]);
      for(const n of names){const a=g.attributes[n];
        if(a&&!(n==='color'&&tint))for(let k=0;k<a.array.length;k++)out[n].push(a.array[k]);
        else for(let k=0;k<count;k++)out[n].push(...(n==='uv'?[0,0]:tint?[tint.r,tint.g,tint.b]:[1,1,1]));}
      const at=g.index;for(let k=0;k<(at?at.count:count);k++)index.push(base+(at?at.getX(k):k));
      g.dispose();});
    const g=new T.BufferGeometry();for(const n of names)g.setAttribute(n,new T.Float32BufferAttribute(out[n],n==='uv'?2:3));g.setIndex(index);return g;
  }
  // A cam cleat lying along x (turned by ry): a soft base, two jaws and the
  // fairlead bar the rope passes under.
  function cleat(kit,x,y,z,color,{ry=0,jaw='#8d979a',size=1}={}){
    const s=size,c=Math.cos(ry),n=Math.sin(ry),at=(u,v)=>[x+(u*c+v*n)*s,z+(v*c-u*n)*s];
    soft(kit,x,y+.008*s,z,.082*s,.018*s,.052*s,color,{r:.008*s,ry,seg:3});
    for(const v of [-.013,.013]){const [px,pz]=at(.008,v);kit.drum(px,y+.028*s,pz,.012*s,.024*s,jaw,.009*s,8);}
    const [px,pz]=at(-.028,0);soft(kit,px,y+.030*s,pz,.012*s,.012*s,.050*s,color,{r:.005*s,ry,seg:3});
  }
  // A screwed inspection hatch in any wall or deck: rim, sunk lid and grip bar.
  function hatch(kit,at,normal,color,{r=.08,lid=color}={}){
    const T=kit.T,m=onSkin(T,at,normal,Math.abs(normal[0])>.9?[0,0,1]:[1,0,0]);
    const disc=new T.CylinderGeometry(r*.82,r*.82,.006,18);disc.rotateX(Math.PI/2).translate(0,0,.004);kit.add(disc,lid,m);
    const rim=new T.TorusGeometry(r*.9,r*.11,6,18);rim.translate(0,0,.006);kit.add(rim,color,m);
    const bar=new T.BoxGeometry(r*1.25,r*.2,.010);bar.translate(0,0,.011);kit.add(bar,color,m);
  }
  // A pulley block standing on a swivel: two round cheeks, the sheave between
  // them and the spring that holds it up.
  function block(kit,x,y,z,cheek,sheave,{r=.036}={}){
    const T=kit.T,up=y+r*1.5;
    kit.drum(x,y+.006,z,r*.8,.012,cheek,r*.65,10);
    for(let i=0;i<3;i++)kit.place(new T.TorusGeometry(r*.36,r*.08,4,10),sheave,x,y+.015+i*r*.18,z,Math.PI/2);
    for(const k of [-1,1])kit.place(new T.CylinderGeometry(r,r,r*.16,14),cheek,x,up,z+k*r*.3,Math.PI/2);
    kit.place(new T.CylinderGeometry(r*.72,r*.72,r*.42,12),sheave,x,up,z,Math.PI/2);
  }
  global.TackCraftKit={join,cleat,hatch,block,soft,plank,dRing,valve,cap,frame,roundPlan,loft,extrude,pipe,bend,frames,Ride,upright,body,clamp,mix,smooth};
  // A timber or spar swept along points, its section an ellipse that may change
  // on the way: at(i) gives the half axes [across the line, along the other way].
  // With up given the first axis lies in the plane square to it.
  (function(kitOf){
    kitOf.sweep=function(kit,points,at,color,{sides=8,up,caps=true}={}){
      const T=kit.T,list=kitOf.frames(T,points,up),position=[],index=[],row=sides+1;
      list.forEach((f,i)=>{const [a,b]=at(i);for(let j=0;j<=sides;j++){const t=j/sides*Math.PI*2,p=f.p.clone().addScaledVector(f.side,Math.cos(t)*a).addScaledVector(f.lift,Math.sin(t)*b);position.push(p.x,p.y,p.z);}});
      for(let i=0;i<list.length-1;i++)for(let j=0;j<sides;j++){const a=i*row+j,b=a+row;index.push(a,a+1,b,a+1,b+1,b);}
      if(caps)for(const [i,end] of [[0,false],[list.length-1,true]]){const c=position.length/3;position.push(...list[i].p.toArray());for(let j=0;j<sides;j++){const a=i*row+j;if(end)index.push(a,a+1,c);else index.push(a+1,a,c);}}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
    };
  })(global.TackCraftKit);
  // An upright upholstered cushion or moulded stool: round in plan (p: how
  // square) with a domed top. waist draws the middle in, dome is how much of the
  // height turns over at the top, piping a colour for the welt round its edge.
  // About 10 x sides triangles, less than a soft() box.
  global.TackCraftKit.pad=(kit,x,y,z,sx,sy,sz,color,{p=4,sides=24,waist=1,dome=.35,piping}={})=>{
    const ring=(h,k)=>({x,z,y:y+(h-.5)*sy,a:sx/2*k,b:sz/2*k,p}),low=waist<1?[ring(0,1),ring(.4,waist),ring(1-dome,.96)]:[ring(0,.9),ring(.2,1),ring(1-dome,1)];
    loft(kit,[...low,ring(1-dome*.4,.94),ring(.99,.76),ring(1,.01)],color,{sides,cap:false});
    if(piping)loft(kit,[ring(1-dome-.07,1),ring(1-dome,1.035),ring(1-dome+.07,.995)],piping,{sides,cap:false});
  };
})(globalThis);
// Deck gear and a racing crew's clothes, for any boat. Keep new things here, at the end.
(function(global){
  'use strict';
  const kit_=global.TackCraftKit,TAU=Math.PI*2;
  // A hatch in the deck at y: a raised frame, the lid in it and two latches.
  kit_.deckHatch=(kit,x,y,z,sx,sz,color='#111a1f',{rim='#56666c',latch='#c3ccce'}={})=>{
    kit_.plank(kit,x,y+.010,z,sx,.020,sz,rim,{e:.008,sides:10});
    kit_.plank(kit,x,y+.022,z,sx-.09,.014,sz-.09,color,{e:.006,sides:10});
    for(const q of [-1,1])kit.box(x-sx*.5+.10,y+.032,z+q*sz*.22,.05,.010,.07,latch);
  };
  // A deck winch: flared base, waisted drum and a flat top.
  kit_.winch=(kit,x,y,z,r,{body='#c3ccce',base='#0f181d',sides=10}={})=>{
    const ring=(h,k)=>({x,z,y:y+h*r,a:r*k,b:r*k});
    kit_.loft(kit,[ring(0,1.3),ring(.28,1.3),ring(.28,1.05),ring(.34,1)],base,{sides,cap:false});
    kit_.loft(kit,[ring(.34,1),ring(.75,.72),ring(1.25,1.02),ring(1.33,.96),ring(1.34,.01)],body,{sides,cap:false});
    kit_.loft(kit,[ring(1.34,.45),ring(1.52,.40),ring(1.53,.01)],base,{sides:6,cap:false});
  };

  // ---- A racing sailor seen from a few metres: helmet, flotation vest,
  // gloves and boots, at under half the triangles of the plain sailor. ----
  let shapes=null;
  // Rings round an axis; point(row,angle) gives [position,shade].
  function rings(T,rows,sides,point){
    const position=[],color=[],uv=[],index=[];
    rows.forEach((row,j)=>{for(let i=0;i<=sides;i++){
      const [p,s]=point(row,i/sides*TAU);position.push(...p);color.push(s,s,s);uv.push(i/sides,j/(rows.length-1));
      if(j&&i){const a=(j-1)*(sides+1)+i-1,b=a+sides+1;index.push(a,b,a+1,a+1,b,b+1);}
    }});
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('color',new T.Float32BufferAttribute(color,3));
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);g.computeVertexNormals();return g;
  }
  // A shell that comes down over the ears and the neck and leaves the face
  // open. Its measures are those of the cap it replaces.
  function helmet(T){
    const sides=16,R=.098,position=[],normal=[],index=[];
    const rows=[[0,R],[.28,R],[.55,R],[.80,R],[1,R],[1,R*.93]];
    for(const [t,r] of rows)for(let i=0;i<=sides;i++){
      const az=i/sides*TAU,front=Math.max(0,Math.cos(az))**2,back=Math.max(0,-Math.cos(az));
      const phi=t*Math.PI*(.66-.19*front+.04*back),ridge=1+.04*Math.max(0,1-Math.abs(Math.sin(az))*4)*Math.sin(phi);
      const n=[Math.sin(phi)*Math.sin(az),Math.cos(phi),Math.sin(phi)*Math.cos(az)];
      position.push(...n.map(v=>v*r*ridge));normal.push(...n);
    }
    for(let j=0;j<rows.length-1;j++)for(let i=0;i<sides;i++){const a=j*(sides+1)+i,b=a+sides+1;if(j)index.push(a,b,a+1);index.push(a+1,b,b+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);return g;
  }
  kit_.raceShapes=T=>{
    if(shapes)return shapes;
    const human=global.SailingGraphics.crewGeometry(T);
    // The heights and widths of the vest in scene-resources.js, with its straps
    // and panels painted on: crew-close lays its own on the same surface.
    const vest=rings(T,[[-.49,.082,.06],[-.43,.147,.089],[-.28,.170,.106],[-.12,.170,.113],[.07,.186,.131],[.22,.200,.123],[.34,.182,.110],[.44,.130,.092],[.51,.070,.060]],12,([y,w,d],a)=>{
      const x=w*Math.cos(a),front=Math.max(0,Math.sin(a)),pad=front*Math.min(1,Math.abs(x)*24)*.032*Math.max(0,1-Math.abs(y-.06)*1.8);
      return [[x,y,d*Math.sin(a)+pad],(y<-.30?.30:y>.40?.45:1)*(.80+.20*front)];
    });
    const boot=rings(T,[[-.097,.002,.019],[-.072,.040,.050],[.010,.048,.058],[.090,.032,.052],[.125,.001,.003]],8,([x,rise,width],a)=>{
      const y=.006+rise*Math.cos(a);return [[x,Math.max(-.038,y),-width*Math.sin(a)],y<-.019?.35:.76+.15*Math.cos(a)];
    });
    shapes={head:human.headFar,headFar:human.headFar,grip:human.gripFar,gripFar:human.gripFar,vest,boot,helmet:helmet(T),belt:new T.SphereGeometry(.17,8,5)};
    for(const name of ['vest','boot','helmet','belt'])shapes[name].userData.sharedGraphics=true;
    return shapes;
  };
  // Dress a sailor that scene.buildSailor() has just made.
  kit_.raceCrew=(scene,person,{seated=false,limbs=8,gloves='#182126'}={})=>{
    const T=scene.T,g=kit_.raceShapes(T);
    person.shapes=g;
    const glove=scene.mat(gloves,{roughness:.82});
    person.head.geometry=g.head;
    for(const hand of person.hands){hand.geometry=g.grip;hand.material=glove;}
    for(const foot of person.feet)foot.geometry=g.boot;
    if(person.torso.isMesh)person.torso.geometry=g.vest;
    person.belt.geometry=g.belt;
    person.cap.geometry=g.helmet;person.brim.visible=false;
    // The visor stands a little out under the helmet's edge.
    person.glasses.scale.set(1.09,1.15,1.09);
    const old=person.rig.mesh,rig=new global.SailingCrewRig(T,old.material,seated,limbs);
    rig.mesh.castShadow=rig.mesh.receiveShadow=true;old.parent.add(rig.mesh);old.parent.remove(old);person.rig=rig;
  };
})(globalThis);
