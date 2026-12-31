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
  // Parts first drawn for the new motor boats and sailing boats, shared by all.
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
  function hornCleat(kit,x,y,z,color,{size=1}={}){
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
  // A winch or a small capstan standing on (x,y,z): flared foot, waisted drum
  // and a cap. With a handle's bearing given, the handle lies in it.
  function sheetWinch(kit,x,y,z,r,h,color,{handle,grip='#1b1e20',sides=10}={}){
    loft(kit,[[0,1.18],[.16,.80],[.68,.84],[.80,1.08],[.94,.88],[1,.45],[1,.03]].map(([v,k])=>({x,y:y+v*h,z,a:r*k,b:r*k})),color,{sides,cap:false});
    if(handle==null)return;
    const end=[x+Math.cos(handle)*r*3,y+h*1.12,z+Math.sin(handle)*r*3];
    kit.rod([x,y+h,z],[x,y+h*1.12,z],r*.22,color,5);kit.rod([x,y+h*1.12,z],end,r*.14,color,5);
    kit.rod(end,[end[0],end[1]+h*.6,end[2]],r*.2,grip,6);
  }
  // A fairlead or pad eye: a closed loop standing on the deck, along x.
  function eye(kit,x,y,z,color,{size=.05,wire=.009}={}){
    pipe(kit,[[x-size,y,z],[x-size*.6,y+size*.8,z],[x+size*.6,y+size*.8,z],[x+size,y,z]],wire,color,{steps:0,sides:5,caps:false});
  }
  // A lifebuoy lying flat, open towards a bearing when it is a horseshoe.
  function lifebuoy(kit,x,y,z,r,color,{band='#f4f2ea',open=0,turn=0,rx=Math.PI/2}={}){
    const T=kit.T,arc=Math.PI*2-open;
    kit.place(new T.TorusGeometry(r,r*.27,6,18,arc),color,x,y,z,rx,0,turn);
    for(let i=0;i<3;i++)kit.place(new T.TorusGeometry(r,r*.29,6,2,.22),band,x,y,z,rx,0,turn+arc*(i+.5)/3-.11);
  }
  global.TackCraftKit={join,cleat,hatch,block,skin,curve,hornCleat,discs,seat,sheetWinch,eye,lifebuoy,soft,plank,dRing,valve,cap,frame,roundPlan,loft,extrude,pipe,bend,frames,Ride,upright,body,clamp,mix,smooth};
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
  /* An engine drawn to the size of the player's Motorkraft. `parts` of the
     engine: head (cowl), leg (the lower unit), and what rides on each: badge and
     outlets with the head, propeller with the leg. The head grows about its
     fore lower corner, so that it keeps clear of the transom; the leg grows
     about the pivot, and less downwards, as the shaft is made for the transom.
     Twins never grow into each other: `apart` is how far they hang apart. */
  global.TackCraftKit.sizeEngine=(T,model,engine,{head=[],badge=null,outlets=[],leg=[],propeller=null,apart=Infinity}={})=>{
    const B=global.SailingBoats,k=global.SailingPowerboat.powerOf(model);
    if(engine.sizedTo===k||!model.engine)return;
    engine.sizedTo=k;
    const size=B.engineSize(model,k),all=[...head,badge,...outlets,...leg,propeller].filter(Boolean);
    for(const o of all)o.userData.drawn??={position:o.position.clone(),scale:o.scale.clone()};
    const at={x:-Infinity,y:Infinity,wide:0};
    for(const o of head){o.geometry.computeBoundingBox();const {min,max}=o.geometry.boundingBox,d=o.userData.drawn;
      at.x=Math.max(at.x,max.x*d.scale.x+d.position.x);at.y=Math.min(at.y,min.y*d.scale.y+d.position.y);at.wide=Math.max(at.wide,(max.z-min.z)*d.scale.z);}
    const room=at.wide?Math.max(1,.98*apart/at.wide):Infinity;
    // The propeller turns, so it is scaled alike all round.
    const grow=(o,x,y,sx,sy,sz)=>{const d=o.userData.drawn;
      o.position.set(x+(d.position.x-x)*sx,y+(d.position.y-y)*sy,d.position.z*sz);
      if(o===propeller)o.scale.copy(d.scale).multiplyScalar(Math.max(sx,sy));else o.scale.set(d.scale.x*sx,d.scale.y*sy,d.scale.z*sz);};
    for(const o of [...head,badge,...outlets].filter(Boolean))grow(o,at.x,at.y,size,size,Math.min(size,room));
    // With the powerhead inside the boat only the leg shows, under her platform.
    // It grows wider and downwards from its top, never aft or up, so that tilted
    // it comes no higher than it did.
    const reach=1+(size-1)*.35;let top=0;
    if(!head.length){top=-Infinity;for(const o of leg){o.geometry.computeBoundingBox();const d=o.userData.drawn;top=Math.max(top,o.geometry.boundingBox.max.y*d.scale.y+d.position.y);}}
    for(const o of [...leg,propeller].filter(Boolean))grow(o,0,top,head.length?size:1,reach,Math.min(size,room));
    // The figures on the cowl say what hangs there.
    if(badge){
      const d=badge.userData.drawn;d.map??=badge.material.map;
      if(badge.material.map!==d.map){badge.material.map.dispose();badge.material.map=d.map;}
      if(Math.abs(k-1)>.005){const {width,height}=badge.geometry.parameters,fresh=global.SailingBoatDetails.badge(T,Math.round(model.engine.hp*k)+' hk',width,height);
        badge.material.map=fresh.material.map;fresh.geometry.dispose();fresh.material.dispose();}
      badge.material.needsUpdate=true;
    }
  };
  // A windscreen wiper lying on the glass: its pivot, the arm to the middle of
  // the blade, and the blade from one end to the other in front of a rubber.
  global.TackCraftKit.wiper=(kit,pivot,a,b,color,rubber='#14181a')=>{
    const mid=a.map((v,k)=>(v+b[k])/2);
    kit.ball(...pivot,.016,.016,.016,color,7);kit.rod(pivot,mid,.0048,color,5);
    kit.rod(a,b,.0075,rubber,5);kit.rod(a.map((v,k)=>v+(k<2?.006:0)),b.map((v,k)=>v+(k<2?.006:0)),.0032,color,4);
  };
})(globalThis);
