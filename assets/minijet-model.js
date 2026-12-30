/* Small parts that more than one motor boat is fitted with. They live here,
   in the first of those model files to load, and belong in craft-kit.js. */
(function(global){
  'use strict';
  const {loft,pipe,clamp}=global.TackCraftKit;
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
  global.TackBoatParts={skin,curve,cleat,discs,seat};
})(globalThis);
/* Minijet 22, drawn over the lines the simulation sails on: a small welded
   aluminium jet boat with flat panels and hard chines, a raked pointed stem,
   a flat foredeck with rails, an angular framed windscreen, two seats side by
   side and a long engine hatch over the pump. Below the water she is the hull the
   physics floats; her shapes above it follow photographs of a ten-foot boat of
   that kind. She carries no maker's marks. Nozzle,
   bucket, wheel and driver follow the simulation. */
(function(global){
  'use strict';
  const {soft,loft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit,{cleat,discs}=global.TackBoatParts;
  const STEEL='#c4ccce',DARK='#0d0f10';
  const lines=()=>global.PowerboatLines.LINES.minijet,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // A monotone line through a few points, as the simulation draws its own.
  const fair=points=>global.PowerboatLines.line(points);
  // The gunwale in plan and the sheer, which falls away over the stern.
  const GUNWALE=fair([[-1.469,.65],[-.76,.71],[0,.71],[.42,.675],[.85,.55],[1.22,.34],[1.581,.018]]);
  const SHEER=fair([[-1.469,.39],[-1.15,.52],[-.5,.535],[.35,.55],[1.0,.575],[1.581,.60]]);
  // The driver sits to starboard (+z) beside the other seat, wheel before him.
  const SEAT_X=-.30,SEAT_Z=.24,FEET=.41;
  const WELL={aft:-.70,fore:.42,half:.55,floor:.05},WHEEL={x:.12,y:.60,z:SEAT_Z,r:.16,tilt:.9},COLUMN=[.46,.52];
  const C={bottom:'#9aa1a4',chine:'#e6e9ea',side:'#b4babd',top:'#d9dddf',deck:'#a7adb0',floor:'#596064',face:'#2a2f32',
    frame:'#737b80',mat:'#655d52',groove:'#38332d',seat:'#23272a',seatEdge:'#3b4145'};
  // Strips between rows of points of the same length, on both sides.
  function surface(kit,rows,color,{flip=false,colors=null}={}){
    const T=kit.T,n=rows[0].length;
    for(const side of [-1,1])for(let j=0;j<n-1;j++){
      const position=[],index=[];
      rows.forEach(r=>{for(const q of [r[j],r[j+1]])position.push(q[0],q[1],q[2]*side);});
      for(let i=0;i<rows.length-1;i++){const a=i*2;if((side>0)!==flip)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,colors?colors(j):color);
    }
  }
  // Outside of the hull, a flat panel between each pair of points: V bottom,
  // chine flat, side, the angled top strake. The bottom is what the simulation
  // floats on; forward, above the water, it is cut to a raked straight stem.
  const RAKE=1.05;
  function section(x){
    const L=lines(),s=SHEER(x),w=L.chineZ(x),g=Math.max(w+.01,GUNWALE(x));
    const rise=x>RAKE?mix(L.keel(RAKE),SHEER(L.stem)-.02,(x-RAKE)/(L.stem-RAKE)):-1;
    const k=Math.min(s,Math.max(L.keel(x),rise)),c=Math.min(s,Math.max(L.chineY(x),k)),flat=Math.min(s,c+.025);
    return [[x,k,0],[x,c,w],[x,flat,Math.min(g,w+.026)],[x,Math.max(flat,s-.13),g],[x,s,Math.max(.012,g-.065)]];
  }
  // The inner edge of the gunwale, and the low ridge along the foredeck.
  const edge=x=>Math.max(.012,GUNWALE(x)-.065);
  const ridge=x=>SHEER(x)+.075*(1-smooth(1.12,1.58,x));
  const foreAt=(x,t)=>mix(ridge(x),SHEER(x),t);
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,1.05,34),...range(1.085,L.stem-.004,13)],rows=xs.map(section);
    surface(kit,rows,C.side,{colors:j=>[C.bottom,C.chine,C.side,C.top][j]});
    // The transom and the closed tip of the stem, one flat plate each.
    for(const [x,flip] of [[L.transom,true],[xs.at(-1),false]]){const e=section(x);
      for(const side of [-1,1])for(let j=0;j<e.length-1;j++){const a=e[j],b=e[j+1],q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];
        kit.quad(...((side>0)===flip?q.reverse():q),C.side);}}
    // The welded bead along the knuckle and the capping on the gunwale.
    for(const side of [-1,1]){
      pipe(kit,xs.map(x=>{const q=section(x)[3];return [q[0],q[1],q[2]*side];}),.010,C.chine,{round:.01,sides:6});
      pipe(kit,xs.map(x=>{const q=section(x)[4];return [q[0],q[1]+.003,q[2]*side];}),.016,C.top,{round:.01,sides:6});}
  }
  // Flat plates: the aft deck, the side decks, the ridged foredeck and the well.
  function deck(kit){
    const L=lines();
    const flat=(xs,z0,z1,y,color)=>surface(kit,xs.map(x=>[[x,y(x,0),z0(x)],[x,y(x,1),z1(x)]]),color,{flip:true});
    flat(range(L.transom,WELL.aft,8),()=>0,edge,x=>SHEER(x),C.deck);
    flat(range(WELL.aft,WELL.fore,10),()=>WELL.half,edge,x=>SHEER(x),C.deck);
    flat(range(WELL.fore,L.stem-.003,18),()=>0,edge,(x,t)=>foreAt(x,t),C.deck);
    // The engine hatch: a rounded lid on a dark gasket, with louvres either
    // side, two over-centre latches and the hinges aft.
    const x0=-1.36,x1=-.80,a=Math.atan2(SHEER(x1)-SHEER(x0),x1-x0),x=(x0+x1)/2,y=(SHEER(x0)+SHEER(x1))/2;
    const on=(u,up,z)=>[x+u*Math.cos(a)-up*Math.sin(a),y+u*Math.sin(a)+up*Math.cos(a),z];
    soft(kit,...on(0,.008,0),x1-x0+.035,.016,.915,C.face,{r:.007,rz:a});
    soft(kit,...on(0,.026,0),x1-x0,.040,.88,C.top,{r:.018,rz:a});
    for(const s of [-1,1]){
      for(let i=0;i<5;i++)kit.box(...on(-.04+i*.055,.047,s*.22),.022,.006,.24,C.face,0,0,a);
      soft(kit,...on(-.19,.052,s*.36),.075,.016,.038,C.frame,{r:.006,rz:a});
      kit.rod(on(.262,.048,s*.30-.05),on(.262,.048,s*.30+.05),.009,C.frame,6);
    }
    // The bulkheads at both ends of the well, and its sides and floor.
    const dash=WELL.fore,knee=dash+.14;
    for(const side of [-1,1]){
      const z=WELL.half*side,q=[[dash,ridge(dash),0],[knee,WELL.floor,0],[knee,WELL.floor,z],[dash,foreAt(dash,WELL.half/edge(dash)),z]];
      kit.quad(...(side>0?q.reverse():q),C.face);
      const b=[[WELL.aft,SHEER(WELL.aft),0],[WELL.aft,WELL.floor,0],[WELL.aft,WELL.floor,z],[WELL.aft,SHEER(WELL.aft),z]];
      kit.quad(...(side>0?b:b.reverse()),C.floor);
    }
    // The walls run on under the foredeck to where the slanted dash meets the floor.
    const xs=range(WELL.aft,knee,12);
    surface(kit,xs.map(x=>[[x,WELL.floor,WELL.half-.015],[x,SHEER(x),WELL.half]]),C.floor,{flip:true});
    surface(kit,range(WELL.aft,knee,12).map(x=>[[x,WELL.floor,0],[x,WELL.floor,WELL.half-.015]]),C.floor,{flip:true});
  }
  // The grooved non-slip mat on the foredeck, and the bow and stern rails.
  function trim(kit,metal){
    const at=(x,t,up=.004)=>[x,foreAt(x,t)+up,edge(x)*t];
    for(const side of [-1,1]){
      const xs=range(.76,1.40,12),t=side*.82;
      for(let i=0;i<xs.length-1;i++){const q=[at(xs[i],0),at(xs[i],t),at(xs[i+1],t),at(xs[i+1],0)];
        kit.quad(...(side>0?q:q.reverse()),C.mat);}
      for(const u of [.2,.4,.6])pipe(kit,xs.map(x=>at(x,side*u,.006)),.0022,C.groove,{round:.01,sides:4,caps:false});
      const rail=(x0,x1,y)=>pipe(metal,[[x0,y(x0),side*(edge(x0)-.018)],[x0+.04,y(x0)+.075,side*(edge(x0+.04)-.018)],
        [x1-.04,y(x1)+.075,side*(edge(x1-.04)-.018)],[x1,y(x1),side*(edge(x1)-.018)]],.015,STEEL,{round:.045,sides:6});
      rail(.74,1.24,SHEER);rail(-1.40,-1.0,SHEER);
    }
    // A bow eye on the stem and two lifting eyes on the transom.
    metal.box(1.43,SHEER(1.43)-.21,0,.06,.05,.04,STEEL);
    for(const s of [-1,1])metal.box(lines().transom-.016,.16,s*.41,.02,.09,.045,STEEL);
  }
  // The small things on her: the rubbing strake and a sweep of paint along the
  // side, cleats, lamps, the padded dash with its instruments, and on the
  // transom the drain plugs and the step up out of the water.
  function details(mats,metal){
    const L=lines(),t=L.transom,xs=range(t,L.stem-.05,22);
    for(const side of [-1,1]){
      pipe(mats,xs.map(x=>{const q=section(x)[3];return [q[0],q[1]-.028,q[2]*side+.006*side];}),.017,'#22272a',{round:.01,sides:6,caps:false});
      // Black along the side, wide aft and thinning to nothing at the stem, with a
      // red pin line over it.
      const band=(u0,u1,color,out)=>{const at=(x,u)=>{const q=section(x),p=q[2],r=q[3];return [x,mix(p[1],r[1],u),(mix(p[2],r[2],u)+out)*side];};
        for(let i=0;i<xs.length-1;i++){const a=xs[i],b=xs[i+1],f=x=>smooth(t,L.stem-.1,x),lo=x=>mix(u0,.55,f(x)),hi=x=>mix(u1,.55+(u1-u0)*.04,f(x)),
          q=[at(a,lo(a)),at(b,lo(b)),at(b,hi(b)),at(a,hi(a))];mats.quad(...(side>0?q:q.reverse()),color);}};
      band(.16,.66,'#171b1e',.004);band(.72,.80,'#b02a22',.005);
      const deckZ=(x,in_=.11)=>side*(edge(x)-in_);
      for(const [x,in_] of [[.60,.06],[-1.30,.10]])cleat(metal,x,SHEER(x),deckZ(x,in_),STEEL,{size:.7});
      // Side lights on the foredeck.
      const lx=1.28,lz=side*Math.max(.05,edge(lx)-.075),ly=foreAt(lx,Math.abs(lz)/edge(lx));
      soft(mats,lx,ly+.016,lz,.07,.03,.034,'#16191b',{r:.012});
      mats.ball(lx+.012,ly+.026,lz+side*.008,.018,.014,.014,side>0?'#1fbf6a':'#d8362b',8);
      // Speakers in the sides of the well.
      discs(mats,-.50,.30,side*(WELL.half-.022),[[.075,'#14171a'],[.05,'#3b4145',.004],[.016,C.frame,.008]],{axis:'z',way:-side});
      // Fuel cap and deck vent beside the hatch.
      metal.drum(-.90,SHEER(-.90)+.006,side*.55,.036,.014,STEEL);metal.drum(-.90,SHEER(-.90)+.015,side*.55,.022,.006,'#2b3033');
      // Drain plugs in the transom.
      metal.place(new metal.T.CylinderGeometry(.020,.020,.016,10),'#2b3033',t-.008,.14,side*.22,0,0,Math.PI/2);
    }
    // A padded roll round the top of the dash, and a grab handle for the passenger.
    const top=range(-1,1,10).map(u=>[WELL.fore-.008,foreAt(WELL.fore,Math.abs(u)*WELL.half/edge(WELL.fore))-.004,u*WELL.half]);
    pipe(mats,top,.026,'#15181a',{round:.04,sides:8});
    pipe(metal,[[.45,.49,-.36],[.39,.50,-.34],[.39,.50,-.14],[.45,.49,-.12]],.012,STEEL,{round:.03,sides:6});
    // The instrument panel before the driver: two dials, a plotter and switches,
    // on the slant of the dash.
    const lean=Math.atan(.14/(ridge(WELL.fore)-WELL.floor)),face=(y,out=0)=>WELL.fore+(ridge(WELL.fore)-y)*Math.tan(lean)-out;
    soft(mats,face(.45,.008),.45,WHEEL.z,.016,.17,.46,'#9aa3a8',{r:.008,rz:lean});
    for(const dz of [-.16,.16])discs(mats,face(.47),.47,WHEEL.z+dz,[[.052,STEEL,.020],[.042,'#101315',.024]],{lean,sides:16,thick:.008});
    for(const dz of [-.16,.16])mats.box(face(.485,.030),.485,WHEEL.z+dz+.008,.004,.040,.006,'#e2532f',.55,0,lean);
    soft(mats,face(.33,.018),.33,0,.03,.14,.24,'#15181a',{r:.012,rz:lean});mats.box(face(.33,.036),.33,0,.004,.11,.20,'#2b7ea6',0,0,lean);
    for(let i=0;i<5;i++)mats.box(face(.385,.022),.385,WHEEL.z-.12+i*.06,.014,.024,.022,i===4?'#b02a22':'#15181a',0,0,lean);
    // Folding step and stern handle.
    pipe(metal,[[t,.27,-.54],[t-.10,.24,-.52],[t-.10,.24,-.32],[t,.27,-.30]],.013,STEEL,{round:.03,sides:6});
    pipe(metal,[[t+.05,SHEER(t+.05),-.20],[t+.03,SHEER(t)+.07,-.16],[t+.03,SHEER(t)+.07,.16],[t+.05,SHEER(t+.05),.20]],.013,STEEL,{round:.04,sides:6});
    // A whip aerial with its lamp on the port quarter.
    metal.drum(-1.36,SHEER(-1.36)+.015,-.54,.022,.03,'#2b3033');
    metal.rod([-1.36,SHEER(-1.36),-.54],[-1.42,SHEER(-1.36)+.55,-.55],.006,STEEL,6);
    mats.ball(-1.421,SHEER(-1.36)+.565,-.55,.017,.022,.017,'#eef0ea',8);
    // Fairlead at the stem.
    for(const s of [-1,1])pipe(metal,[[1.48,foreAt(1.48,0),s*.035],[1.49,foreAt(1.49,0)+.028,s*.038],[1.53,foreAt(1.53,0)+.028,s*.026]],.008,STEEL,{round:.015,sides:6});
  }
  // The angular windscreen: a middle pane, two corner panes and a side window
  // each way that runs aft to a point on the side deck, all in grey frames.
  function screen(scene,frame){
    const T=scene.T,position=[];
    const base=x=>SHEER(x)+.008;
    for(const s of [-1,1]){
      const a=[.72,ridge(.72)+.008,0],b=[.72,foreAt(.72,.26/edge(.72))+.008,s*.26],c=[.50,base(.50)+.018,s*(WELL.half+.015)],d=[-.25,base(-.25),s*(WELL.half+.038)];
      const e=[.47,.95,0],f=[.47,.95,s*.235],g=[.32,.905,s*.44],h=[.11,base(.11),s*(WELL.half+.027)],i=[.17,.80,s*.482];
      for(const p of [[a,b,f],[a,f,e],[b,c,g],[b,g,f],[c,h,i],[c,i,g],[h,d,i]])position.push(...p.flat());
      for(const line of [[a,b,c,h,d],[e,f,g,i,d],[b,f],[c,g],[h,i]])pipe(frame,line,.017,C.frame,{round:.05,sides:6});
      for(const p of [b,c,h,f,g,i])frame.ball(p[0]-.006,p[1],p[2]+s*.014,.008,.008,.008,STEEL,6);
    }
    const glass=new T.BufferGeometry();glass.setAttribute('position',new T.Float32BufferAttribute(position,3));glass.computeVertexNormals();
    const m=new T.Mesh(glass,new T.MeshPhysicalMaterial({color:'#8fb4c4',roughness:.04,metalness:.1,transparent:true,opacity:.24,side:T.DoubleSide,depthWrite:false}));
    m.name='minijet-screen';m.renderOrder=2;scene.hull.add(m);
  }
  // Two seats side by side, each on its own pedestal on the floor of the well:
  // moulded buckets with side bolsters, a headrest, a grey panel and red piping.
  function seat(kit){
    const f=WELL.floor;
    for(const s of [-1,1]){const z=s*SEAT_Z;
      kit.drum(SEAT_X,f+.018,z,.11,.022,C.frame);kit.drum(SEAT_X,f+.06,z,.042,.09,C.frame);
      loft(kit,[[.10,.17,.16],[.115,.21,.195],[.17,.215,.20],[.20,.20,.185],[.207,.14,.13]].map(([h,a,b])=>({x:SEAT_X,y:f+h,z,a,b,p:4})),C.seat,{sides:16});
      // The back leans aft as it rises.
      const back=h=>SEAT_X-.20-(h-.18)*.22;
      loft(kit,[[.17,.045,.17],[.24,.062,.198],[.42,.058,.19],[.55,.050,.175],[.62,.038,.11],[.66,.048,.115],[.72,.046,.11],[.75,.025,.075]].map(([h,a,b])=>({x:back(h),y:f+h,z,a,b,p:3.6})),C.seat,{sides:16});
      for(const e of [-1,1]){
        pipe(kit,[[SEAT_X+.17,f+.20,z+e*.17],[SEAT_X-.12,f+.225,z+e*.19],[back(.34)+.04,f+.34,z+e*.185],[back(.56)+.035,f+.56,z+e*.155]],.032,C.seatEdge,{round:.09,sides:8});
        pipe(kit,[[SEAT_X+.20,f+.208,z+e*.09],[SEAT_X-.13,f+.212,z+e*.09],[back(.27)+.066,f+.27,z+e*.095],[back(.52)+.055,f+.52,z+e*.085]],.0055,'#b02a22',{round:.06,sides:4,caps:false});
      }
      // Stitched ribs across the panel.
      for(const h of [.30,.37,.44])kit.rod([back(h)+.061,f+h,z-.09],[back(h)+.061,f+h,z+.09],.004,C.frame,4);
      for(const x of [-.04,.05])kit.rod([SEAT_X+x,f+.209,z-.085],[SEAT_X+x,f+.209,z+.085],.004,C.frame,4);
    }
  }
  // Wheel on a column out of the dash.
  function wheel(scene,metal){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T),group=new T.Group(),turn=new T.Group();
    group.position.set(WHEEL.x+.10,WHEEL.y-.06,WHEEL.z);group.rotation.z=WHEEL.tilt-Math.PI/2;turn.position.set(0,.09,0);group.add(turn);
    k.place(new T.TorusGeometry(WHEEL.r,.016,8,32),DARK,0,0,0,Math.PI/2,0,0);
    for(const a of [0,Math.PI*2/3,Math.PI*4/3])k.rod([0,0,0],[Math.cos(a)*WHEEL.r*.92,0,Math.sin(a)*WHEEL.r*.92],.010,'#2a2f32',6);
    k.drum(0,0,0,.040,.036,'#2a2f32');k.drum(0,.021,0,.022,.008,STEEL);
    for(const a of [-.62,.62])k.place(new T.TorusGeometry(WHEEL.r,.023,8,8,.62),'#15181a',0,0,0,Math.PI/2,0,Math.PI/2-.31+a);
    const rim=k.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.55,envMapIntensity:.4}));turn.add(rim);
    metal.rod([COLUMN[0],COLUMN[1],WHEEL.z],[WHEEL.x+.10,WHEEL.y-.06,WHEEL.z],.022,'#2a2f32',8);
    scene.hull.add(group);return {group,turn};
  }
  /* The nozzle out of the transom: a ring on a ball, and the bucket over it. */
  function drive(scene,metal){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,p=scene.model.propulsion.nozzle,k=new Kit(T),b=new Kit(T);
    metal.drum(lines().transom-.03,p.y,0,.105,.06,'#2b3033');
    const steer=new T.Group();steer.position.set(p.x+.03,p.y,0);steer.scale.setScalar(1.6);
    k.place(new T.CylinderGeometry(.038,.050,.12,16,1,true),'#2b3033',-.06,0,0,0,0,Math.PI/2);k.place(new T.TorusGeometry(.038,.006,6,16),STEEL,-.12,0,0,0,Math.PI/2,0);
    const bucket=new T.Group();bucket.position.set(-.03,.06,0);
    b.place(new T.CylinderGeometry(.065,.065,.06,14,1,true,-1.3,2.6),'#2b3033',-.12,-.06,0,0,0,Math.PI/2);
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,metalness:.3,envMapIntensity:.6,side:T.DoubleSide});
    steer.add(k.build(paint),bucket);bucket.add(b.build(paint));scene.hull.add(steer);steer.name='minijet-nozzle';
    return {steer,bucket};
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    // Bare brushed aluminium; the mat is dull.
    const alloy=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.30,metalness:.88,clearcoat:.2,clearcoatRoughness:.3,envMapIntensity:1.25,side:T.DoubleSide});
    shell(kit);deck(kit);
    scene.deckMaterial=alloy;scene.hullMesh=kit.build(alloy);scene.hullMesh.name='minijet-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const metal=new Kit(T),mats=new Kit(T),bars=wheel(scene,metal),jet=drive(scene,metal);
    trim(mats,metal);details(mats,metal);screen(scene,metal);
    scene.hull.add(mats.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.9,side:T.DoubleSide})));
    const fixed=metal.build(new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.4,envMapIntensity:.6}));scene.hull.add(fixed);
    scene.rudder=jet.steer;
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const effects=new global.TackFastWater(scene);
    scene.craft={bars,jet,person,ride:new Ride(),effects,helm:0,time:null,bucket:null,top:.7,grips:grips(scene),lit:{motor:[jet.steer],bridge:[bars.turn]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(scene){
    const n=scene.model.propulsion.nozzle,list=[{part:'bridge',a:[WHEEL.x,WHEEL.y-.05,WHEEL.z-.13],b:[WHEEL.x,WHEEL.y+.05,WHEEL.z+.13],r:.14},{part:'motor',a:[n.x-.16,n.y-.06,0],b:[n.x+.05,n.y+.06,0],r:.16},{part:'moor',a:[1.40,.57,0],b:[1.581,.62,0],r:.14}];
    return ()=>list;
  }
  // Seated low, legs out under the cover, both hands on the wheel. Thrown out,
  // the driver treads water beside her, then climbs back over the side.
  function pose(scene,f,s,m){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.6),r=m.rider||{on:true};
    const sink=Math.min(0,ride.sink)*.25,pelvis={x:SEAT_X-.02+up.x*.12,y:WELL.floor+.25+sink,z:SEAT_Z+up.z*.05};
    f.bars.group.updateMatrix();f.bars.turn.updateMatrix();
    const at=(x,z)=>{const v=new T.Vector3(x,0,z).applyMatrix4(f.bars.turn.matrix).applyMatrix4(f.bars.group.matrix);return {x:v.x,y:v.y,z:v.z};};
    const hands=[at(.0,WHEEL.r*.92),at(.0,-WHEEL.r*.92)],feet=[{x:FEET,y:WELL.floor+.06,z:SEAT_Z+.12},{x:FEET,y:WELL.floor+.06,z:SEAT_Z-.12}];
    const glance=clamp((s.omega??0)*.4,-.4,.4);
    let q=body({pelvis,up:{x:up.x-.30,y:up.y,z:up.z},feet,hands,bow:.05,lookDown:.04,lookYaw:glance,knee:{x:.3,y:1,z:0},elbow:{x:-.3,y:-.7,z:0},spread:.16});
    if(!r.on){
      // Beside her in the water, upright in the life jacket.
      const away=r.away||0,side=r.side||1,back=global.SailingJet?.BACK??4.6,climb=smooth(back*.75,back,away),x=mix(-.3,SEAT_X,climb),z=mix(side*1.25,SEAT_Z,climb),y=mix(-.30,WELL.floor+.25,climb)+.02*Math.sin(s.time*3);
      q=body({pelvis:{x,y,z},up:{x:0,y:1,z:-side*.2*climb},feet:[{x:x+.05,y:y-.80*(1-climb)+(.0),z:z+.14},{x:x-.05,y:y-.78*(1-climb),z:z-.14}],hands:[{x:x+.25,y:y+.25,z:z+.35},{x:x+.25,y:y+.25,z:z-.35}],bow:0,lookDown:0,lookYaw:-side*.6*(1-climb)});
    }
    q.knuckles=[{x:0,y:1,z:0},{x:0,y:1,z:0}];f.pose=q;scene.posePerson(f.person,q);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.05)):helm;
    const bucket=m.bucket??1;f.bucket=dt&&f.bucket!=null?f.bucket+(bucket-f.bucket)*(1-Math.exp(-dt/.06)):bucket;
    // Two and a half turns lock to lock would hide the hands; half a turn reads.
    f.bars.turn.rotation.y=-f.helm*1.6;f.jet.steer.rotation.y=s.rudder||0;
    f.jet.bucket.rotation.z=-1.2*clamp((1-f.bucket)/2,0,1);
    global.TackShake.hull('minijet',scene,s,Math.abs(m.engines?.[0]?.rpm||0));
    pose(scene,f,s,m);
    // Seen from the seat, the camera is where the head is.
    const p=f.person,inside=scene.cameraMode===2&&m.rider?.on!==false;for(const part of [p.head,p.cap,p.brim,p.glasses])if(part)part.visible=!inside;
    f.effects.update(scene,s,dt,env);
  }
  function fittings(kit,metal,scene){
    seat(kit);
    return {vane:false,vaneAt:[-1,.5,0],vaneSize:.01};
  }
  global.TackMinijet={build,update,fittings,WHEEL,LOOK:'scout',LOOKS:['scout']};
  Object.assign(global.TackBoatViews??={},{minijet:global.TackMinijet});
})(globalThis);
