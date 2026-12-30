/* Shapes shared by the fast craft: soft boxes, lofted bodies, bent pipes and
   swept tubes for the fittings kit, and a person who stands or rides and
   gives in the knees when the craft does not. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

  // A box whose edges are rounded with radius r. taper narrows the top.
  function soft(kit,x,y,z,sx,sy,sz,color,{r=.04,rx=0,ry=0,rz=0,taper=1}={}){
    const T=kit.T,h=[sx/2,sy/2,sz/2],R=Math.min(r,...h),g=new T.BoxGeometry(2,2,2,5,5,5),p=g.attributes.position,n=g.attributes.normal,q=[0,0,0];
    for(let i=0;i<p.count;i++){
      const at=[p.getX(i),p.getY(i),p.getZ(i)].map((v,k)=>{const step=Math.round((Math.abs(v)*5-1)/2),s=Math.sign(v);return s*[h[k]-R,h[k]-.42*R,h[k]][step];});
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
  function pipe(kit,points,r,color,{round=.1,sides=8,caps=true}={}){
    const T=kit.T,list=frames(T,points.length>2?bend(points,round):points),position=[],normal=[],index=[];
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
  // Strips between rows of points of the same length, on both sides. The shading
  // runs smoothly from strip to strip, except across the columns named in folds.
  function skin(kit,rows,color,{flip=false,colors=null,folds=[]}={}){
    const T=kit.T,m=rows.length,ends=[0,...folds,rows[0].length-1];
    for(const side of [-1,1])for(let k=0;k<ends.length-1;k++){
      const from=ends[k],n=ends[k+1]-from+1,all=[],faces=[];
      rows.forEach(r=>{for(const q of r.slice(from,from+n))all.push(q[0],q[1],q[2]*side);});
      for(let i=0;i<m-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;if((side>0)!==flip)faces.push(a,b,a+1,a+1,b,b+1);else faces.push(a,a+1,b,a+1,b+1,b);}
      const whole=new T.BufferGeometry();whole.setAttribute('position',new T.Float32BufferAttribute(all,3));whole.setIndex(faces);whole.computeVertexNormals();
      const normals=whole.attributes.normal;
      for(let j=0;j<n-1;j++){
        const position=[],normal=[],index=[];
        for(let i=0;i<m;i++)for(const c of [j,j+1]){const v=i*n+c;position.push(all[v*3],all[v*3+1],all[v*3+2]);normal.push(normals.getX(v),normals.getY(v),normals.getZ(v));}
        for(let i=0;i<m-1;i++){const a=i*2;if((side>0)!==flip)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);kit.add(g,colors?colors(from+j):color);
      }
      whole.dispose();
    }
  }
  // A rounder run through the points of a line: `each` pieces between two of them.
  function curve(points,each=2){
    const at=i=>points[clamp(i,0,points.length-1)],out=[];
    for(let i=0;i<points.length-1;i++)for(let j=0;j<each;j++){const t=j/each,a=at(i-1),b=at(i),c=at(i+1),d=at(i+2);
      out.push(b.map((v,k)=>.5*(2*v+(c[k]-a[k])*t+(2*a[k]-5*v+4*c[k]-d[k])*t*t+(3*v-a[k]-3*c[k]+d[k])*t*t*t)));}
    out.push(points.at(-1));return out;
  }
  // A horn cleat standing on (x,y,z): two feet and the bar across them, fore and aft.
  function cleat(kit,x,y,z,color,{size=1}={}){
    const k=size;
    for(const e of [-.04,.04])kit.rod([x+e*k,y,z],[x+e*k,y+.038*k,z],.012*k,color,6);
    pipe(kit,[[x-.10*k,y+.052*k,z],[x-.04*k,y+.042*k,z],[x+.04*k,y+.042*k,z],[x+.10*k,y+.052*k,z]],.012*k,color,{round:.03*k,sides:6});
  }
  // Rings laid one on the next, for gauges, speakers and cup holders. Each of
  // `rings` is [radius, colour, how far it stands out]; axis (x, y or z) is the
  // way they face, towards `way`, and lean tips a disc that faces along x.
  function discs(kit,x,y,z,rings,{axis='x',way=-1,lean=0,sides=14,thick=.012}={}){
    for(const [r,color,out=0] of rings)kit.place(new kit.T.CylinderGeometry(r,r,thick,sides),color,
      x+(axis==='x'?way*out:0),y+(axis==='y'?way*out:0),z+(axis==='z'?way*out:0),axis==='z'?Math.PI/2:0,0,axis==='x'?Math.PI/2+lean:0);
  }
  // A moulded seat with its cushion at x and its floor at y: a back that leans
  // aft with a narrow waist and a headrest, side bolsters and a line of piping.
  function seat(kit,x,y,z,{color,bolster=color,piping,width=1,height=1,sides=16}={}){
    const w=width,h=v=>y+v*height,back=v=>x-.23-(v-.22)*.17;
    loft(kit,[[.09,.22,.22],[.13,.27,.26],[.21,.265,.255],[.245,.20,.20]].map(([v,a,b])=>({x,y:h(v),z,a,b:b*w,p:4})),color,{sides});
    loft(kit,[[.20,.06,.25],[.36,.085,.27],[.55,.07,.235],[.64,.05,.14],[.70,.065,.16],[.80,.06,.15],[.84,.03,.09]].map(([v,a,b])=>({x:back(v),y:h(v),z,a,b:b*w,p:3.6})),color,{sides});
    for(const s of [-1,1]){
      pipe(kit,[[x+.22,h(.24),z+s*.235*w],[x-.18,h(.28),z+s*.265*w],[back(.66)+.04,h(.66),z+s*.175*w]],.047,bolster,{round:.14,sides:7});
      if(piping)pipe(kit,[[x+.23,h(.252),z+s*.11*w],[back(.27)+.09,h(.255),z+s*.12*w],[back(.55)+.074,h(.55),z+s*.10*w]],.007,piping,{round:.07,sides:4,caps:false});
    }
    // Where the panels of a two-tone seat go: across the back at a height.
    return {front:v=>back(v),at:h};
  }
  global.TackCraftKit={soft,loft,extrude,pipe,bend,frames,skin,curve,cleat,discs,seat,Ride,upright,body,clamp,mix,smooth};
})(globalThis);
