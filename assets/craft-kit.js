/* Shapes shared by the fast craft: soft boxes, lofted bodies, bent pipes and
   swept tubes for the fittings kit, and a person who stands or rides and
   gives in the knees when the craft does not. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

  // A box whose edges are rounded with radius r. taper narrows the top.
  // seg 3 gives a small part a third of the triangles.
  function soft(kit,x,y,z,sx,sy,sz,color,{r=.04,rx=0,ry=0,rz=0,taper=1,seg=5}={}){
    const T=kit.T,h=[sx/2,sy/2,sz/2],R=Math.min(r,...h),g=new T.BoxGeometry(2,2,2,seg,seg,seg),p=g.attributes.position,n=g.attributes.normal,q=[0,0,0];
    for(let i=0;i<p.count;i++){
      const at=[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>{const step=Math.round((Math.abs(v)*seg-1)/2)+(seg<5&&Math.abs(v)>.99?1:0),s=Math.sign(v);return s*[h[k]-R,h[k]-.42*R,h[k]][step];});
      const inner=at.map((v,k)=>clamp(v,R-h[k],h[k]-R)),d=at.map((v,k)=>v-inner[k]),l=Math.hypot(...d)||1;
      for(let k=0;k<3;k++)q[k]=inner[k]+d[k]/l*R;
      const t=mix(1,taper,(q[1]+h[1])/sy);
      p.setXYZ(i,q[0]*t,q[1],q[2]*t);n.setXYZ(i,d[0]/l,d[1]/l,d[2]/l);
    }
    kit.place(g,color,x,y,z,rx,ry,rz);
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
  // steps is how many pieces each bend is drawn with; a line already drawn
  // fair needs only one.
  function pipe(kit,points,r,color,{round=.1,sides=8,caps=true,steps=5}={}){
    const T=kit.T,list=frames(T,points.length>2?bend(points,round,steps):points),position=[],normal=[],index=[];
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
  global.TackCraftKit={soft,plank,dRing,valve,loft,extrude,pipe,bend,frames,Ride,upright,body,clamp,mix,smooth};
})(globalThis);
