/* Daycruiser 21, drawn over the lines the simulation floats on. A white day
   cruiser with a broad navy band along the topsides: a cuddy under a rounded
   foredeck with a dark hatch and tall bow rails, a long low screen in a bright
   frame that sweeps round from beside the helm, two consoles with the
   companionway between them, shell seats on pedestals, a U-shaped sofa round
   the stern, two teak steps down aft and a sterndrive under the platform.
   Shapes and proportions are from photographs of Scandinavian day cruisers of
   this size; name and colours are her own. Wheel, lever, drive and driver
   follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const HULL='#f3f3ef',BOTTOM='#e4e6e2',BAND='#1a2740',PIN='#8e2f2c',RUB='#8b9297',DECK='#eff0ec',TEAK='#a0703f',GROOVE='#3d2a1a',INLAY='#d9d5c9',
    CUSHION='#ddd0b4',PIPING='#1f2a3e',DARK='#101315',DASH='#222a33',GLASS='#14191c',CHROME='#d5dcde',STEEL='#c9d1d3',DRIVE='#2a2f33';
  const lines=()=>global.PowerboatLines.LINES.speedboat,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit, the bulkhead of the cuddy, and how the foredeck domes.
  const WELL={aft:-2.45,fore:.60,floor:.26,rim:.14};
  const dome=x=>mix(.36,.05,smooth(1.0,3.35,x));
  // The driver sits to starboard, at the wheel on the pod.
  const HELM={x:-.30,z:.60,wheel:[.06,1.02,.60],lever:[.14,.96,.86]};
  const DRIVE_AT={x:-3.02,y:.02};
  const inner=x=>Math.max(.05,lines().sheer.z(x)-WELL.rim);
  // The deck rises in a coaming under the screen, towards the foredeck.
  const rise=x=>.09*smooth(-.9,WELL.fore,x);
  // The two teak steps at the stern: the upper one is cut into the aft deck.
  const STEP={fore:-2.66,y:.54,half:.86};
  // The foredeck from the deck edge (t 1) to the middle (t 0).
  const foreAt=(x,t)=>{const L=lines();return L.sheer.y(x)+dome(x)*(1-t*t);};

  // Strips between rows of points of the same length, on both sides. The shading
  // runs smoothly from strip to strip, except across the columns named in folds.
  function surface(kit,rows,color,{flip=false,colors=null,folds=[]}={}){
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
  // Outside of the hull: keel, V-bottom, the chine with its lip, the flared side
  // with its navy band and pin stripe, the grey rubbing strake where hull meets
  // deck, and the rounded shoulder of the deck moulding in to the deck edge.
  function section(x){
    const L=lines(),k=L.keel(x),cy=L.chineY(x),cz=L.chineZ(x),sy=L.side.y(x),sz=Math.max(cz+.01,L.side.z(x)),hy=L.sheer.y(x),hz=L.sheer.z(x);
    // The band starts low aft and narrows to nothing just short of the stem.
    const low=mix(.30,.48,smooth(1.2,3.35,x)),up=cy+.02,face=u=>[x,mix(up,sy-.045,u),mix(Math.min(cz+.04,sz),sz,Math.sin(u*Math.PI/2))];
    const lip=Math.min(1,hz*4);
    return [[x,k,0],[x,mix(k,cy,.5),cz*.5],[x,cy,cz],[x,up,cz+.04*Math.min(1,cz*3)],face(low-.07),face(low-.035),face(low),face(mix(low,.90,.5)),face(.90),[x,sy-.045,sz+.004*lip],[x,sy-.022,sz+.030*lip],[x,sy+.012,sz+.004*lip],[x,mix(sy,hy,.55),mix(sz,hz,.35)+.030*lip],[x,mix(sy,hy,.9),mix(sz,hz,.8)+.018*lip],[x,hy,hz]];
  }
  // Which colour each strip between those points takes.
  const PAINT=[BOTTOM,BOTTOM,HULL,HULL,PIN,HULL,BAND,BAND,HULL,RUB,RUB,HULL,HULL,HULL];
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,2.2,28),...range(2.26,L.stem-.004,14)],rows=xs.map(section);
    surface(kit,rows,HULL,{colors:j=>PAINT[j],folds:[2,3,9,11]});
    // The transom, flat from the keel to the upper step; beside the step it
    // goes on up to the deck, as two wings.
    const edge=section(L.transom),x=L.transom,flat=(a,b,z0,z1,color,side)=>{const q=[[x,a,z0*side],[x,b,z0*side],[x,b,z1*side],[x,a,z1*side]];kit.quad(...(side>0?q.reverse():q),color);};
    for(const side of [-1,1])for(let j=0;j<edge.length-1;j++){
      const a=edge[j],b=edge[j+1];
      if(b[1]<=STEP.y+.001){const q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];kit.quad(...(side>0?q.reverse():q),HULL);continue;}
      const low=Math.min(a[1],STEP.y),q=[[x,low,0],[x,STEP.y,0],[x,STEP.y,b[2]*side],[x,a[1],a[2]*side]];
      if(a[1]<STEP.y)kit.quad(...(side>0?q.reverse():q),HULL);
      const from=Math.max(a[1],STEP.y),za=mix(a[2],b[2],(from-a[1])/(b[1]-a[1])),w=[[x,from,STEP.half*side],[x,b[1],STEP.half*side],[x,b[1],b[2]*side],[x,from,za*side]];
      kit.quad(...(side>0?w.reverse():w),HULL);
    }
    // A round port into the cuddy and the outlets, in the white above the band.
    for(const side of [-1,1])for(const [px,r] of [[1.55,.045],[-.35,.022],[-1.9,.022]]){
      const s=section(px);kit.ball(px,s[12][1]-.03,(s[12][2])*side,r*1.5,r,.012,CHROME,14);kit.ball(px,s[12][1]-.03,(s[12][2]+.008)*side,r*1.1,r*.7,.008,GLASS,14);
    }
  }
  // The deck: the walkway and coaming round the cockpit, the rounded foredeck,
  // the aft deck with its step, the floor and walls of the cockpit, and the
  // bulkhead of the cuddy with the companionway in it.
  function deck(kit){
    const L=lines(),xs=range(L.transom,WELL.fore,36);
    surface(kit,xs.map(x=>{const hz=L.sheer.z(x),hy=L.sheer.y(x),w=inner(x),up=rise(x);return [[x,hy,hz],[x,hy+.02+up*.6,mix(hz,w,.3)],[x,hy+.02+up,mix(hz,w,.7)],[x,hy+up,w]];}),DECK);
    const fx=range(WELL.fore,L.stem-.004,30);
    surface(kit,fx.map(x=>{const hz=L.sheer.z(x),up=rise(x)*(1-smooth(WELL.fore,1.2,x));return range(0,1,8).map(t=>[x,Math.max(foreAt(x,1-t),L.sheer.y(x)+up*Math.min(1,t*4)),hz*(1-t)]);}),DECK,{flip:true});
    // Walls of the cockpit, down to its floor.
    const wx=range(WELL.aft,WELL.fore,30);
    surface(kit,wx.map(x=>[[x,WELL.floor,inner(x)-.02],[x,L.sheer.y(x)+rise(x),inner(x)]]),DECK,{flip:true});
    // Teak on the floor with dark seams and a pale inlay round the edge.
    surface(kit,wx.map(x=>[[x,WELL.floor,0],[x,WELL.floor,inner(x)-.02]]),TEAK,{flip:true});
    for(let i=-7;i<=7;i++)kit.box((WELL.aft+WELL.fore)/2,WELL.floor+.002,i*.12,WELL.fore-WELL.aft-.04,.002,.007,GROOVE);
    for(const s of [-1,1])kit.box(-1.0,WELL.floor+.004,s*.50,1.9,.002,.022,INLAY);
    for(const x of [-1.95,-.05])kit.box(x,WELL.floor+.004,0,.022,.002,1.02,INLAY);
    // The aft deck behind the sofa, the riser down to the upper step, the teak
    // step and the sides of the recess.
    const a=WELL.aft,f=STEP.fore,x0=L.transom,h=x=>L.sheer.y(x),half=STEP.half;
    kit.quad([f,h(f),-half],[f,h(f),half],[a,h(a),half],[a,h(a),-half],DECK);
    for(const s of [-1,1])kit.quad([x0,h(x0),s*half],[f,h(f),s*half],[f,h(f),s*inner(f)],[x0,h(x0),s*inner(x0)],DECK);
    kit.quad([f,STEP.y,-half],[f,h(f),-half],[f,h(f),half],[f,STEP.y,half],DECK);
    for(const s of [-1,1])kit.quad([x0,STEP.y,s*half],[f,STEP.y,s*half],[f,h(f),s*half],[x0,h(x0),s*half],DECK);
    kit.quad([x0,STEP.y,-half],[f,STEP.y,-half],[f,STEP.y,half],[x0,STEP.y,half],DECK);
    for(const s of [-1,1])kit.box((x0+f)/2,STEP.y+.006,s*.43,f-x0-.08,.008,.74,TEAK);
    for(let i=-6;i<=6;i++)if(i)kit.box((x0+f)/2,STEP.y+.011,i*.115,f-x0-.08,.002,.007,GROOVE);
    // The bulkhead at the forward end of the sofa's aft side.
    {const w=inner(a)-.02;kit.quad([a,WELL.floor,-w],[a,h(a),-w],[a,h(a),w],[a,WELL.floor,w],DECK);}
    // The bulkhead of the cuddy up to the foredeck.
    const bx=WELL.fore,w=inner(bx),top=range(-1,1,12).map(u=>[bx,foreAt(bx,Math.abs(u)*w/L.sheer.z(bx)),u*w]);
    for(let i=0;i<top.length-1;i++){const p=top[i],q=top[i+1];kit.quad([bx,WELL.floor,q[2]],[bx,WELL.floor,p[2]],p,q,DECK);}
    // The companionway between the consoles: open, with teak steps down.
    kit.box(bx-.006,.70,0,.012,.84,.56,'#161a1d');
    for(const s of [-1,1])kit.box(bx-.016,.70,s*.29,.02,.84,.025,CHROME);
    for(const [x,y,d] of [[.53,.40,.12],[.57,.56,.07]]){kit.box(x,y,0,d,.035,.48,TEAK);kit.box(x,y+.019,0,d*.8,.002,.008,GROOVE);}
    // The hatch in the foredeck, dark glass in a bright frame, and non-slip.
    const hx=1.90,tilt=Math.atan((foreAt(2.15,0)-foreAt(1.65,0))/.5),hy=foreAt(hx,0);
    soft(kit,hx,hy+.012,0,.54,.04,.54,CHROME,{r:.015,rz:tilt});soft(kit,hx,hy+.030,0,.48,.014,.48,GLASS,{r:.006,rz:tilt});
    // Grab rail mouldings and cleat plates on the foredeck.
    for(const s of [-1,1])kit.box(2.72,foreAt(2.72,.35)+.02,s*.20,.20,.022,.045,CHROME,0,0,-.14);
  }
  // The screen: long and low, from beside the helm forward and round to a
  // centre light that opens, in a bright frame, leaning aft.
  const SCREEN=[[-.78,.90,.02],[-.38,.93,.19],[.08,.93,.31],[.52,.88,.39],[.86,.73,.43],[1.04,.48,.44],[1.12,.22,.45],[1.14,0,.45]];
  // The same line with a rounder run through the points it passes.
  function curve(points,each=2){
    const at=i=>points[clamp(i,0,points.length-1)],out=[];
    for(let i=0;i<points.length-1;i++)for(let j=0;j<each;j++){const t=j/each,[a,b,c,d]=[at(i-1),at(i),at(i+1),at(i+2)];
      out.push(b.map((v,k)=>.5*(2*v+(c[k]-a[k])*t+(2*a[k]-5*v+4*c[k]-d[k])*t*t+(3*v-a[k]-3*c[k]+d[k])*t*t*t)));}
    out.push(points.at(-1));return out;
  }
  function screen(metal,glass){
    const L=lines(),deckAt=(x,z)=>x>WELL.fore?foreAt(x,Math.min(1,z/L.sheer.z(x))):L.sheer.y(x)+.015+rise(x);
    const base=([x,z])=>[x,deckAt(x,z),z],top=p=>{const [x,z,h]=p,b=base(p),lean=mix(.34,.08,clamp((z-.2)/.7,0,1));return [x-lean*h/.45,b[1]+h,z*.955];};
    for(const side of [-1,1]){
      const flip=p=>[p[0],p[1],p[2]*side],run=curve(SCREEN),B=run.map(p=>flip(base(p))),U=run.map(p=>flip(top(p)));
      for(let i=0;i<run.length-1;i++){const q=[B[i],B[i+1],U[i+1],U[i]];glass.quad(...(side>0?q:q.reverse()),'#2e4049');}
      metal.tube(U,.019,CHROME,8);metal.tube(B.map(p=>[p[0],p[1]+.008,p[2]]),.014,CHROME,6);
      for(const i of [4,8,12])metal.rod(B[i],U[i],i===12?.011:.013,CHROME,6);
      metal.ball(...U[0],.022,.022,.022,CHROME,8);
    }
    // A wiper parked on the pane before the helm.
    const foot=base(SCREEN[5]),mid=top(SCREEN[5]);
    metal.drum(foot[0]+.035,foot[1]+.02,foot[2],.022,.035,DARK);
    metal.rod([foot[0]+.03,foot[1]+.035,foot[2]],[mix(foot[0],mid[0],.75)+.035,mix(foot[1],mid[1],.75),foot[2]-.14],.006,DARK,5);
  }
  // A horn cleat: two feet and the bar across them.
  function cleat(metal,x,y,z){
    for(const k of [-.04,.04])metal.rod([x+k,y,z],[x+k,y+.038,z],.012,CHROME,6);
    pipe(metal,[[x-.10,y+.052,z],[x-.04,y+.042,z],[x+.04,y+.042,z],[x+.10,y+.052,z]],.012,CHROME,{round:.03,sides:6});
  }
  // The small things on her: a rounded rubbing strake with its bright insert, her
  // type on the quarters, lamps, the anchor on its roller, seams in the
  // upholstery, speakers, vents and what sits on the transom.
  function details(kit,metal){
    const L=lines(),f=WELL.floor,x0=L.transom;
    for(const s of [-1,1]){
      const at=(x,out,up=0)=>{const p=section(x)[10];return [x,p[1]+up,(p[2]+out)*s];},xs=[...range(x0,2.2,16),...range(2.45,L.stem-.02,9)];
      pipe(kit,xs.map(x=>at(x,-.004)),.030,'#565e64',{round:.02,sides:6,caps:false});
      metal.tube(xs.map(x=>at(x,.024)),.009,CHROME,4);
      // "DC 21" on each quarter, read from outside, each stroke laid on the side.
      const skin=(x,y)=>{const p=section(x);for(let j=8;j<14;j++)if(y<=p[j+1][1])return [x,y,(mix(p[j][2],p[j+1][2],clamp((y-p[j][1])/(p[j+1][1]-p[j][1]||1),0,1))+.007)*s];return [x,y,(p[9][2]+.006)*s];};
      const strokes={D:['0004','0414','1423','2321','2110','1000'],C:['2414','1403','0301','0110','1020'],2:['0424','2422','2202','0200','0020'],1:['0314','1410','0020']};
      const h=.026,w=.036,y0=section(-1.45)[10][1]+.085;let u=0;
      for(const c of 'DC 21'){
        for(const [a,b,d,e] of strokes[c]||[]){const p=i=>+i;
          const q=(i,j)=>skin(-1.45+s*(u+p(i)*w-.19),y0+p(j)*h);
          const A=q(a,b),B=q(d,e),dx=B[0]-A[0],dy=B[1]-A[1],l=Math.hypot(dx,dy)||1,nx=-dy/l*.008,ny=dx/l*.008;
          const v=[[A[0]-nx,A[1]-ny,A[2]],[B[0]-nx,B[1]-ny,B[2]],[B[0]+nx,B[1]+ny,B[2]],[A[0]+nx,A[1]+ny,A[2]]];
          kit.quad(...(s>0?v:v.reverse()),BAND);
        }
        u+=c===' '?.05:.105;
      }
      // Engine room vents on the quarter.
      for(let i=0;i<4;i++){const x=-2.25-i*.085,a=skin(x,y0-.01),b=skin(x-.045,y0+.06);kit.rod(a,b,.008,'#3a4248',5);}
      // Side lights on the bow.
      const lx=2.9,lz=s*(L.sheer.z(lx)-.02),ly=L.sheer.y(lx)+.035;
      soft(kit,lx-.035,ly,lz,.09,.045,.05,CHROME,{r:.018});kit.ball(lx+.012,ly+.004,lz,.02,.018,.022,s>0?'#1d9d58':'#c8342a',8);
      // Speakers in the coaming beside the sofa.
      for(const [r,c,d] of [[.085,CHROME,0],[.066,DARK,.006],[.020,STEEL,.012]])kit.place(new kit.T.CylinderGeometry(r,r,.012,16),c,-2.0,f+.20,s*(inner(-2.0)-.022-d),Math.PI/2);
      // A trim tab under the quarter and a drain in the transom.
      soft(metal,x0-.10,L.chineY(x0)-.01,s*.72,.24,.018,.34,STEEL,{r:.006,rz:.10});
      metal.rod([x0,.14,s*.72],[x0-.14,L.chineY(x0),s*.72],.016,CHROME,6);
      metal.place(new metal.T.CylinderGeometry(.028,.028,.014,10),CHROME,x0-.008,-.02,s*.20,0,0,Math.PI/2);
      // Non-slip on the foredeck beside the hatch.
      for(let i=0;i<3;i++){const z=s*(.36+i*.065);pipe(kit,range(1.35,2.45,3).map(x=>[x,foreAt(x,Math.abs(z)/L.sheer.z(x))+.003,z]),.006,'#c4c6c0',{round:.01,sides:4,caps:false});}
      // Filler caps on the side decks.
      metal.drum(-2.55,L.sheer.y(-2.55)+.012,s*(L.sheer.z(-2.55)-.16),.042,.016,CHROME);
    }
    // The anchor on its roller at the stem, and a mushroom vent by the hatch.
    const sx=L.stem,sy=L.sheer.y(sx-.1);
    metal.box(sx-.04,sy+.015,0,.20,.035,.10,CHROME);metal.drum(sx+.05,sy+.025,0,.028,.075,DARK);
    pipe(metal,[[sx-.22,sy+.055,0],[sx+.05,sy+.06,0],[sx+.13,sy-.10,0]],.018,STEEL,{round:.08,sides:6});
    for(const s of [-1,1])pipe(metal,[[sx+.13,sy-.10,0],[sx+.09,sy-.16,s*.07],[sx+.01,sy-.11,s*.12]],.015,STEEL,{round:.04,sides:6});
    metal.drum(2.55,foreAt(2.55,0)+.025,0,.035,.05,CHROME);metal.ball(2.55,foreAt(2.55,0)+.055,0,.07,.028,.07,CHROME,8);
    // Seams across the sofa back and seat.
    const path=sofaPath();
    for(let i=3;i<path.length-2;i+=5){
      const [ax,az]=path[i-1],[bx,bz]=path[i+1],[x,z]=path[i],l=Math.hypot(bx-ax,bz-az),nx=(bz-az)/l,nz=-(bx-ax)/l,at=(d,y)=>[x+nx*d,y,z+nz*d];
      pipe(kit,[at(.47,f+.525),at(.18,f+.527),at(.172,f+.562),at(.124,f+.765),at(.075,f+.805)],.004,'#a89a7c',{round:.03,sides:4,caps:false});
    }
    // A compass on the helm pod and the throttle's bright housing.
    metal.drum(.50,f+.90,HELM.z,.065,.03,CHROME);kit.ball(.50,f+.92,HELM.z,.05,.04,.05,GLASS,8);
    soft(metal,HELM.lever[0],HELM.lever[1]-.02,HELM.lever[2],.12,.06,.07,CHROME,{r:.025});
  }
  // A strip of upholstery or moulding swept along a U round the stern. The path
  // is the back of the sofa against the cockpit side; the profile is [inwards, up].
  function sweep(kit,path,profile,color){
    const T=kit.T,n=profile.length+1,position=[],index=[];
    path.forEach(([x,z],i)=>{
      const [ax,az]=path[Math.max(0,i-1)],[bx,bz]=path[Math.min(path.length-1,i+1)],l=Math.hypot(bx-ax,bz-az),nx=(bz-az)/l,nz=-(bx-ax)/l;
      for(let j=0;j<n;j++){const [d,y]=profile[j%profile.length];position.push(x+nx*d,y,z+nz*d);}
    });
    for(let i=0;i<path.length-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;index.push(a,a+1,b,a+1,b+1,b);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
    // Close the two ends.
    for(const i of [0,path.length-1])for(let j=1;j<profile.length-1;j++){const at=k=>{const o=(i*n+k)*3;return [position[o],position[o+1],position[o+2]];};kit.quad(at(0),at(j),at(j+1),at(0),color);}
  }
  // From the port arm aft round both corners to the short starboard arm.
  function sofaPath(){
    const a=WELL.aft+.02,R=.34,fore={port:-1.02,starboard:-1.68},w=x=>inner(x)-.04,out=[];
    for(const x of range(fore.port,a+R,8))out.push([x,-w(x)]);
    const corner=(side,from,to)=>{const cz=side*(w(a+R)-R);for(const t of range(from,to,8))out.push([a+R-R*Math.sin(t),cz+side*R*Math.cos(t)]);};
    corner(-1,0,Math.PI/2);
    for(const z of range(-(w(a+R)-R),w(a+R)-R,6).slice(1,-1))out.push([a,z]);
    corner(1,Math.PI/2,0);
    for(const x of range(a+R,fore.starboard,5).slice(1))out.push([x,w(x)]);
    return out;
  }
  // Two consoles, two shell seats, the U-sofa and the table.
  function furniture(kit,metal){
    const L=lines(),f=WELL.floor,bx=WELL.fore;
    for(const s of [-1,1]){
      const in0=.33,out=inner(.35)-.02,z=s*(in0+out)/2,wide=out-in0;
      soft(kit,.40,f+.34,z,.40,.68,wide,DECK,{r:.07});
      // The dark dash: a hood over a face that leans towards the seat.
      soft(kit,.40,f+.75,z,.34,.17,wide-.02,DASH,{r:.06,rz:.20});
      soft(kit,.50,f+.85,z,.20,.06,wide,DARK,{r:.025});
      if(s>0){
        kit.box(.232,f+.775,z-.03,.012,.12,.19,CHROME,0,0,.20);kit.box(.224,f+.776,z-.03,.008,.095,.16,'#24506a',0,0,.20);
        for(const dz of [-.19,.15]){kit.place(new kit.T.CylinderGeometry(.048,.048,.016,16),CHROME,.232,f+.775,z+dz,0,0,Math.PI/2+.20);kit.place(new kit.T.CylinderGeometry(.038,.038,.018,16),DARK,.230,f+.775,z+dz,0,0,Math.PI/2+.20);}
        for(let i=0;i<5;i++)kit.box(.215,f+.60,z-.14+i*.055,.012,.022,.028,DARK);
      }else{
        soft(kit,.20,f+.50,z,.02,.26,wide-.14,CUSHION,{r:.008});
        pipe(metal,[[.22,f+.66,z-.18],[.14,f+.69,z],[.22,f+.66,z+.18]],.013,CHROME,{round:.08,sides:8});
      }
      // A shell seat on a chrome pedestal, with arm bolsters.
      const sx=HELM.x-.08,sz=s*.60;
      metal.drum(sx,f+.015,sz,.13,.03,CHROME);metal.rod([sx,f,sz],[sx,f+.36,sz],.042,CHROME,12);
      soft(kit,sx,f+.37,sz,.36,.05,.38,DECK,{r:.02});
      soft(kit,sx+.01,f+.45,sz,.44,.11,.44,CUSHION,{r:.055});
      // The back wraps round behind the hips in one rounded shell, higher in
      // the middle, with a dark headroll.
      const bend=(r,from,to)=>range(from,to,14).map(a=>[sx+.02-Math.cos(a)*r,sz+Math.sin(a)*r]);
      sweep(kit,bend(.27,-1.75,1.75),[[0,f+.47],[.085,f+.47],[.10,f+.52],[.085,f+.63],[.02,f+.65],[0,f+.62]],CUSHION);
      sweep(kit,bend(.27,-1.0,1.0),[[0,f+.60],[.085,f+.60],[.095,f+.66],[.075,f+.90],[.035,f+.93],[0,f+.90]],CUSHION);
      sweep(kit,bend(.268,-.72,.72),[[.004,f+.90],[.07,f+.90],[.06,f+.945],[.014,f+.945]],PIPING);
    }
    const path=sofaPath();
    sweep(kit,path,[[0,f],[.46,f],[.46,f+.36],[0,f+.36]],DECK);
    sweep(kit,path,[[.466,f+.33],[.485,f+.345],[.485,f+.39],[.466,f+.405]],PIPING);
    sweep(kit,path,[[.10,f+.36],[.47,f+.36],[.50,f+.40],[.50,f+.49],[.46,f+.52],[.10,f+.52]],CUSHION);
    sweep(kit,path,[[0,f+.50],[.13,f+.50],[.17,f+.56],[.12,f+.76],[.07,f+.80],[0,f+.80]],CUSHION);
    sweep(kit,path,[[.005,f+.80],[.075,f+.80],[.065,f+.825],[.015,f+.825]],PIPING);
    // The table, a rounded teak triangle on its chrome leg.
    metal.drum(-1.55,f+.015,-.20,.12,.03,CHROME);metal.rod([-1.55,f,-.20],[-1.55,f+.62,-.20],.034,CHROME,12);
    // A top with three rounded corners, a pale inlay and two cup holders.
    const corners=r=>range(0,Math.PI*2,30).map(a=>{const k=r*(1+.24*Math.cos(3*a));return [-1.55+Math.cos(a)*k,-.20+Math.sin(a)*k];});
    const top=corners(.27),lay=corners(.225);
    for(let i=0;i<30;i++){const [a,b,c,d]=[top[i],top[i+1],lay[i],lay[i+1]];
      kit.quad([a[0],f+.662,a[1]],[c[0],f+.662,c[1]],[d[0],f+.662,d[1]],[b[0],f+.662,b[1]],TEAK);
      kit.quad([c[0],f+.662,c[1]],[-1.55,f+.662,-.20],[-1.55,f+.662,-.20],[d[0],f+.662,d[1]],INLAY);
      kit.quad([a[0],f+.628,a[1]],[a[0],f+.662,a[1]],[b[0],f+.662,b[1]],[b[0],f+.628,b[1]],TEAK);}
    for(const s of [-1,1]){metal.drum(-1.55,f+.666,-.20+s*.14,.042,.008,CHROME);kit.drum(-1.55,f+.671,-.20+s*.14,.031,.002,DARK);}
    kit.drum(-1.55,f+.668,-.20,.055,.012,CHROME);
  }
  // The lower step across the stern with rounded corners, its ladder, the tow
  // hoop, the rails and the cleats.
  function platform(kit,metal){
    const L=lines(),x0=L.transom,y=.21,w=1.10,R=.22,back=x0-.50;
    // Outline from the port side aft round to starboard.
    const edge=z=>{const d=Math.max(0,Math.abs(z)-(w-R));return back+R-Math.sqrt(Math.max(0,R*R-d*d));},zs=range(-w,w,44);
    for(let i=0;i<zs.length-1;i++){
      const a=zs[i],b=zs[i+1],xa=edge(a),xb=edge(b);
      kit.quad([xa,y,a],[xb,y,b],[x0,y,b],[x0,y,a],HULL);
      kit.quad([xa,y-.11,a],[x0,y-.11,a],[x0,y-.11,b],[xb,y-.11,b],HULL);
      kit.quad([xa,y-.11,a],[xb,y-.11,b],[xb,y,b],[xa,y,a],HULL);
      metal.rod([xa,y-.035,a],[xb,y-.035,b],.018,RUB,6);
      if(Math.abs(a+b)/2<w-.10){kit.quad([xa+.06,y+.006,a],[xb+.06,y+.006,b],[x0-.03,y+.006,b],[x0-.03,y+.006,a],TEAK);}
    }
    for(const s of [-1,1])kit.quad([edge(s*w),y-.11,s*w],[x0,y-.11,s*w],[x0,y,s*w],[edge(s*w),y,s*w],HULL);
    for(let i=-8;i<=8;i++)kit.box((edge(i*.115)+.06+x0-.03)/2,y+.009,i*.115,x0-.09-edge(i*.115),.002,.007,GROOVE);
    for(const dz of [-.11,.11])metal.rod([back+.08,y,.78+dz],[back-.01,-.45,.78+dz],.013,STEEL,8);
    for(let i=1;i<=3;i++){const yy=y-i*.18,xx=back+.08-.09*i*.18/.66;metal.rod([xx,yy,.67],[xx,yy,.89],.013,STEEL,8);}
    // The hoop the tow rope is made fast to.
    pipe(metal,[[x0+.02,STEP.y,-.22],[x0-.03,.80,-.14],[x0-.03,.80,.14],[x0+.02,STEP.y,.22]],.018,CHROME,{round:.1,sides:8});
    // Grab handles on the wings.
    for(const s of [-1,1]){const h=L.sheer.y(x0);pipe(metal,[[x0+.04,h,s*.98],[x0+.08,h+.09,s*.98],[x0+.34,h+.09,s*.98],[x0+.40,h,s*.98]],.013,CHROME,{round:.06,sides:6});}
    // Bow rails: two tall hoops from beside the screen out to the stem.
    for(const s of [-1,1]){
      const at=(x,h)=>[x,(x>WELL.fore?foreAt(x,.92):L.sheer.y(x))+h,s*Math.max(.07,L.sheer.z(x)-.08)];
      pipe(metal,[at(.62,.02),at(.95,.22),at(1.6,.27),at(2.3,.29),at(2.95,.32),at(3.20,.30),at(3.24,.01)],.017,CHROME,{round:.12,sides:8});
      for(const x of [1.6,2.35,2.95])metal.rod(at(x-.10,0),at(x,x<2?.27:x<2.6?.29:.32),.013,CHROME,8);
      // A rail on the coaming beside the sofa.
      const c=(x,h)=>[x,L.sheer.y(x)+h,s*(L.sheer.z(x)-.06)];
      pipe(metal,[c(-2.35,0),c(-2.22,.15),c(-1.25,.15),c(-1.10,0)],.013,CHROME,{round:.06,sides:6});
      for(const x of [-2.75,-.95,3.0])cleat(metal,x,(x>WELL.fore?foreAt(x,.9):L.sheer.y(x))+.012,s*Math.max(.07,L.sheer.z(x)-.09));
    }
    metal.box(3.30,L.sheer.y(3.3)+.04,0,.24,.05,.09,CHROME);
    metal.rod([-2.85,L.sheer.y(-2.85),-.98],[-2.87,L.sheer.y(-2.85)+.95,-.98],.012,STEEL,6);
  }
  // The drive: the gimbal housing on the transom, the leg, the cavitation
  // plate, the torpedo and the propeller. It trims and tilts about the ring,
  // and the whole leg swings to steer.
  function drive(scene,paint,steel){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T),pk=new Kit(T);
    const tilt=new T.Group(),steer=new T.Group(),propeller=new T.Group();
    tilt.position.set(DRIVE_AT.x,DRIVE_AT.y,0);tilt.add(steer);
    soft(k,-.10,.02,0,.24,.18,.24,DRIVE,{r:.05});
    soft(k,-.24,-.20,0,.20,.40,.11,DRIVE,{r:.04,taper:.8,rz:-.12});
    soft(k,-.30,-.36,0,.40,.012,.24,DRIVE,{r:.006});
    k.place(new T.CylinderGeometry(.06,.065,.30,14),DRIVE,-.38,-.52,0,0,0,Math.PI/2);
    soft(k,-.36,-.66,0,.16,.16,.025,DRIVE,{r:.01});
    k.place(new T.ConeGeometry(.06,.10,14),DRIVE,-.56,-.52,0,0,0,Math.PI/2);
    steer.add(k.build(paint));
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;pk.place(new T.BoxGeometry(.05,.17,.012),'#b8c0c2',0,Math.cos(a)*.10,Math.sin(a)*.10,a,0,.45);}
    propeller.add(pk.build(steel));propeller.position.set(-.53,-.52,0);steer.add(propeller);
    scene.hull.add(tilt);tilt.name='speedboat-drive';
    return {tilt,steer,propeller,spin:0};
  }
  function wheel(scene,paint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T);
    k.place(new T.TorusGeometry(.17,.016,10,32),DARK,0,0,0,0,Math.PI/2,0);
    for(let i=0;i<3;i++){const a=i*Math.PI*2/3;k.rod([0,0,0],[0,Math.cos(a)*.16,Math.sin(a)*.16],.009,'#aeb7b9',6);}
    k.ball(-.012,0,0,.022,.04,.04,DARK,12);k.ball(-.032,0,0,.008,.022,.022,'#d5dcde',8);
    k.place(new T.TorusGeometry(.17,.006,6,32),'#d5dcde',-.015,0,0,0,Math.PI/2,0);
    const group=new T.Group(),rim=k.build(paint);group.add(rim);group.position.set(...HELM.wheel);group.rotation.z=.55;scene.hull.add(group);
    const lk=new Kit(T);lk.rod([0,0,0],[0,.12,0],.008,'#b9c2c4',6);soft(lk,0,.135,0,.03,.04,.045,DARK,{r:.012});
    const lever=lk.build(paint);lever.position.set(...HELM.lever);scene.hull.add(lever);
    return {group,rim,lever};
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    const gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.32,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.6,side:T.DoubleSide});
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.6,envMapIntensity:.35}),steel=new T.MeshStandardMaterial({vertexColors:true,roughness:.24,metalness:.85,envMapIntensity:.9});
    shell(kit);deck(kit);
    scene.deckMaterial=gloss;scene.hullMesh=kit.build(gloss);scene.hullMesh.name='speedboat-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const leg=drive(scene,paint,steel);scene.rudder=leg.steer;
    const helm=wheel(scene,paint);
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.035,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const L=lines(),lamps=[lamp(2.9,L.sheer.y(2.9)+.06,L.sheer.z(2.9)-.02,'#3dff8b'),lamp(2.9,L.sheer.y(2.9)+.06,-L.sheer.z(2.9)+.02,'#ff4030'),lamp(-2.87,L.sheer.y(-2.85)+.99,-.98,'#fffbe0')];
    const effects=new global.TackFastWater(scene);
    scene.craft={engine:leg,wheel:helm,lamps,person,ride:new Ride(),effects,helm:0,time:null,trim:null,top:1.5,grips:grips(lamps),lit:{motor:[leg.tilt],bridge:[helm.group,helm.lever]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,d=DRIVE_AT,list=[{part:'bridge',a:[x,y-.2,z],b:[x,y+.2,z],r:.22},{part:'motor',a:[d.x-.30,d.y-.55,0],b:[d.x-.05,d.y+.1,0],r:.25},{part:'moor',a:[3.0,1.0,0],b:[3.3,1.05,0],r:.14}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.12});
    return ()=>list;
  }
  // Seated in the bucket to starboard: left hand on the wheel, right on the
  // lever, feet on the floor under the pod.
  function pose(scene,f,s){
    const T=scene.T,ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(T,ride,scene.hull,.7),deck=WELL.floor+.01;
    const feet=[{x:.02,y:deck,z:HELM.z-.12},{x:-.02,y:deck,z:HELM.z+.14}],sink=Math.min(0,ride.sink)*.3;
    const pelvis={x:HELM.x+up.x*.10,y:WELL.floor+.56+sink,z:HELM.z+up.z*.06};
    const w=f.wheel.group.position,tilt=f.wheel.group.rotation.z,rim=.17,a=-.95-clamp(f.helm,-.9,.9),c=Math.cos(a),q=Math.sin(a);
    const left={x:w.x-Math.sin(tilt)*c*rim-.02,y:w.y+Math.cos(tilt)*c*rim,z:w.z+q*rim};
    const l=f.wheel.lever,angle=l.rotation.z,right={x:l.position.x-Math.sin(angle)*.13-.03,y:l.position.y+Math.cos(angle)*.13,z:l.position.z-.02};
    const glance=clamp((s.omega??0)*.6,-.5,.5);
    f.pose=body({pelvis,up:{x:up.x-.12,y:up.y,z:up.z},feet,hands:[right,left],bow:.08,lookDown:.04,lookYaw:glance,knee:{x:.3,y:1,z:0},elbow:{x:-.45,y:-.75,z:0},spread:.26});
    f.pose.knuckles=[{x:0,y:.2,z:1},{x:0,y:c,z:q}];
    scene.posePerson(f.person,f.pose);
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.06)):helm;f.wheel.rim.rotation.x=f.helm*Math.PI*1.6;
    const trim=m.trim||0;f.trim=dt?mix(f.trim??trim,trim,1-Math.exp(-dt/.18)):trim;
    const e=f.engine,own=m.engines?.[0]||{},rpm=Math.abs(own.rpm||0),way=(own.gear||0)<0?-1:1;
    global.TackShake.outboard('speedboat',s,e,0,f.trim,rpm);e.steer.rotation.y=s.rudder||0;
    const turns=rpm/60/c.propulsion.gear*(own.gear?1:0);e.spin=(e.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37):turns*dt)*Math.PI*2*way)%(Math.PI*2);e.propeller.rotation.x=e.spin;
    f.wheel.lever.rotation.z=-global.TackShake.notch(own.order??m.order??0,own.gear||0)*.62+.12;
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T);
    furniture(kit,metal);platform(kit,metal);screen(metal,glass);details(kit,metal);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#25343c',transparent:true,opacity:.66,roughness:.05,metalness:.1,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='speedboat-glass';scene.hull.add(panes);
    return {vaneAt:[.80,foreAt(1.14,0)+.45,0],vaneSize:.34,staff:[-2.90,.80,-.62],flag:[.45,.32]};
  }
  global.TackSpeedboat={build,update,fittings,HELM};
})(globalThis);
