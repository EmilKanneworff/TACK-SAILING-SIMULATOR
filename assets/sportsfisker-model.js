/* Sportsfisker 54, drawn over the lines the simulation floats on: a white
   convertible with a sharp flared bow, a dark house window, a flybridge with
   the helm on top, a tower, outriggers, a teak cockpit with a fighting chair
   and rod holders, and a door in the transom. Proportions are read off
   photographs of boats of her kind; name and colours are her own. Everything
   fixed is merged into a few meshes; the wheel, the levers, the propellers, the
   rudders and the skipper follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit,{skin:surface,hornCleat:cleat,discs,seat}=global.TackCraftKit;
  const HULL='#c7cdd2',WHITE='#f4f5f2',BOTTOM='#11161c',DECK='#eef0ec',TEAK='#9c6730',GROOVE='#3d2a1a',
    CUSHION='#e6dfc4',BLUE='#35417a',RED='#b3211f',GOLD='#c9b13a',DARK='#101417',GLASS='#141b20',CHROME='#d8dee0',STEEL='#cbd3d5',BRONZE='#b08a52',BLACK='#1a1d1f';
  // As she is drawn: a straight raked stem and one unbroken sweep of the sheer,
  // a little inside the lines she floats and collides on, never outside them.
  let drawn=null;
  function lines(){
    if(drawn)return drawn;
    const L=global.PowerboatLines.LINES.sportsfisker,{line}=global.PowerboatLines;
    const sheer=line([[-7.9,1.20],[-5,1.30],[-2.4,1.46],[0,1.64],[2,1.83],[4,2.03],[6,2.23],[8.6,2.46]]);
    const fore=(f,pts)=>{const g=line(pts);return x=>x<=pts[0][0]?f(x):g(x);};
    const keel=fore(L.keel,[[5.6,-.55],[6.5,0],[7.5,1.10],[8.6,2.32]]),chineY=fore(L.chineY,[[5.6,.55],[7.0,1.00],[8.0,1.80],[8.6,2.33]]);
    const chineZ=line([[-7.9,1.71],[-3,1.80],[1,1.82],[3.6,1.55],[5.6,.90],[7.0,.36],[8.0,.09],[8.6,.01]]),sideZ=line([[-7.9,2.50],[-5,2.62],[-1,2.69],[2,2.58],[4,2.20],[5.6,1.62],[7.0,.92],[8.0,.34],[8.6,.03]]);
    return drawn={...L,keel,chineY,chineZ,side:{y:x=>Math.min(sheer(x)-.04,fore(L.side.y,[[5.6,1.80],[7.0,1.98],[8.6,2.38]])(x)),z:sideZ},sheer:{y:sheer,z:L.sheer.z}};
  }
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit, the house and the flybridge over it.
  const WELL={aft:-7.55,fore:-3.2,floor:.55,rim:.24};
  const HOUSE={aft:-3.2,fore:3.9,top:3.10};
  const BRIDGE={aft:-3.9,fore:1.15,floor:3.17,rim:3.92};
  // The skipper stands at the wheel in the middle of the flybridge.
  const HELM={x:-1.35,z:0,wheel:[-.90,4.02,0],lever:[-.98,4.02,.42]};
  const inner=x=>Math.max(.05,lines().sheer.z(x)-WELL.rim);
  // Half width of the house at x, and how the foredeck crowns.
  const house=x=>Math.min(1.98,lines().sheer.z(x)-.42)*Math.pow(Math.max(.0004,1-Math.max(0,(x-.6)/(HOUSE.fore-.6))**2.2),1/2.2);
  const crown=x=>mix(.20,.06,smooth(3,8.4,x));

  // Keel, V-bottom, chine with its flat, the flared side and the deck edge. The
  // bottom paint and the stripe over it end along level lines all round, so each
  // section is cut there.
  const PAINT_LINE=.32;
  // The height on a profile of points, as a place along it, and a point there.
  const where=(low,y)=>{for(let i=1;i<low.length;i++)if(low[i][1]>=y){const a=low[i-1][1];return i-1+clamp((y-a)/Math.max(1e-6,low[i][1]-a),0,1);}return low.length-1;};
  const along=(low,t)=>{const i=Math.min(low.length-2,Math.floor(t)),f=t-i;return low[i].map((v,n)=>mix(v,low[i+1][n],f));};
  function profile(x){
    const L=lines(),k=L.keel(x),cy=Math.max(k,L.chineY(x)),cz=L.chineZ(x),sy=Math.max(cy,L.side.y(x)),sz=Math.max(cz+.01,L.side.z(x)),hy=L.sheer.y(x),hz=L.sheer.z(x);
    const lip=Math.min(1,cz*3),hollow=smooth(2.5,7,x),face=u=>[x,mix(cy,sy,u),mix(cz+.04*lip,sz,mix(Math.sin(u*Math.PI/2),u*u,hollow))];
    return [[x,k,0],[x,mix(k,cy,.5),cz*.5],[x,cy,cz],...range(0,1,10).map(face),[x,mix(sy,hy,.5),mix(sz,hz,.5)],[x,hy,hz]];
  }
  // How far out the topside stands at a height.
  const skinAt=(x,y)=>{const low=profile(x);return along(low,where(low,y))[2];};
  function section(x){
    const low=profile(x),end=low.length-1,cut=where(low,PAINT_LINE),line=where(low,PAINT_LINE+.045),stripe=where(low,PAINT_LINE+.15);
    return [...range(0,cut,5).map(t=>along(low,t)),along(low,line),along(low,stripe),...range(stripe,end,10).slice(1).map(t=>along(low,t))];
  }
  const PAINT=[BOTTOM,BOTTOM,BOTTOM,BOTTOM,BOTTOM,WHITE,BOTTOM,HULL,HULL,HULL,HULL,HULL,HULL,HULL,HULL,HULL,HULL];
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,3,26),...range(3.2,L.stem-.005,28)],rows=xs.map(section);
    surface(kit,rows,HULL,{colors:j=>PAINT[j]});
    // The flat transom.
    const edge=section(L.transom),x=L.transom;
    for(const side of [-1,1])for(let j=0;j<edge.length-1;j++){
      const a=edge[j],b=edge[j+1],q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];kit.quad(...(side>0?q.reverse():q),PAINT[j]);
    }
    // The door in the transom, to starboard, and its hinges.
    for(const [z,y,w,h] of [[1.05,.82,.02,.66],[1.95,.82,.02,.66],[1.50,.49,.92,.02],[1.50,1.15,.92,.02]])kit.box(x-.006,y,z,.008,h,w,'#7e878c');
    for(const y of [.62,1.02])kit.box(x-.02,y,1.95,.03,.05,.09,CHROME);
    // The engines' air intake in each side: a long pointed recess with louvres.
    const from=-2.4,to=1.5,xi=range(from,to,16),half=u=>.21*Math.sin(Math.PI*clamp(u,.02,.98))**.6*(1-.35*u),mid=x=>.93+.075*(x-from);
    for(const s of [-1,1]){
      const strip=(dy0,dy1,out,color)=>{for(let i=0;i<xi.length-1;i++){const at=(x,d)=>{const u=(x-from)/(to-from),y=mid(x)+d(half(u));return [x,y,s*(skinAt(x,y)+out)];},q=[at(xi[i],dy0),at(xi[i+1],dy0),at(xi[i+1],dy1),at(xi[i],dy1)];kit.quad(...(s>0?q:q.reverse()),color);}};
      strip(h=>-h,h=>h,.014,'#69737b');
      for(const k of [-.62,-.14,.34])strip(h=>h*k,h=>h*(k+.24),.022,WHITE);
    }
  }
  // Foredeck, side decks, the teak capping round the cockpit and its floor.
  function deck(kit){
    const L=lines(),xs=range(L.transom,HOUSE.aft,14);
    surface(kit,xs.map(x=>{const hz=L.sheer.z(x),hy=L.sheer.y(x),w=inner(x);return [[x,hy,hz],[x,hy+.035,hz-.04],[x,hy+.035,w]];}),TEAK,{colors:j=>j?TEAK:WHITE});
    const at=(x,t)=>L.sheer.y(x)+crown(x)*(1-t*t);
    const fx=range(HOUSE.aft,L.stem-.005,48);
    surface(kit,fx.map(x=>range(0,1,8).map(t=>[x,at(x,1-t),L.sheer.z(x)*(1-t)])),DECK,{flip:true});
    // Walls of the cockpit, its teak floor with dark seams, and the bulkhead.
    const wx=range(WELL.aft,WELL.fore,14);
    surface(kit,wx.map(x=>[[x,WELL.floor,inner(x)-.03],[x,L.sheer.y(x)+.035,inner(x)]]),DECK,{flip:true});
    surface(kit,wx.map(x=>[[x,WELL.floor,0],[x,WELL.floor,inner(x)-.03]]),TEAK,{flip:true});
    for(let i=-19;i<=19;i++)kit.box((WELL.aft+WELL.fore)/2,WELL.floor+.004,i*.105,WELL.fore-WELL.aft-.14,.002,.008,GROOVE);
    for(const [x,flip] of [[WELL.aft,false],[WELL.fore,true]]){const w=inner(x),h=L.sheer.y(x)+.03,q=[[x,WELL.floor,-w],[x,h,-w],[x,h,w],[x,WELL.floor,w]];kit.quad(...(flip?q.reverse():q),DECK);}
    // The transom's cap, and the oval fairleads at its corners.
    soft(kit,(L.transom+WELL.aft)/2+.02,L.sheer.y(L.transom)+.022,0,WELL.aft-L.transom+.04,.04,inner(WELL.aft)*2+.12,TEAK,{r:.018});
    for(const s of [-1,1]){kit.box(L.transom-.01,L.sheer.y(L.transom)-.20,s*2.02,.04,.15,.34,CHROME);kit.box(L.transom-.032,L.sheer.y(L.transom)-.20,s*2.02,.012,.07,.22,DARK);}
  }
  // A wall round a plan outline, from one height to another, leaning in.
  function wall(kit,outline,y0,y1,color,lean=0){
    for(const side of [-1,1])for(let i=0;i<outline.length-1;i++){
      const [ax,az]=outline[i],[bx,bz]=outline[i+1],at=(y,x)=>typeof y==='function'?y(x):y,al=at(y0,ax),bl=at(y0,bx),ah=at(y1,ax),bh=at(y1,bx),
        q=[[ax,al,az*side],[bx,bl,bz*side],[bx-lean*(bh-bl),bh,bz*side*(1-lean*.25)],[ax-lean*(ah-al),ah,az*side*(1-lean*.25)]];
      kit.quad(...(side>0?q:q.reverse()),color);
    }
  }
  // The house: one rounded white moulding that runs out into the foredeck, with a
  // single dark window that sweeps up from a point aft and round the front.
  const roofAt=x=>x<=.5?HOUSE.top:mix(HOUSE.top,lines().sheer.y(x)+crown(x)+.04,clamp((x-.5)/(HOUSE.fore-.5),0,1)**1.12);
  const sill=x=>2.10+.035*(x+2.6)+.30*smooth(.7,2.5,x),brow=x=>Math.min(2.93,sill(x)+.86*Math.pow(clamp((x+2.55)/2.3,0,1),.55));
  function cabin(x){
    const L=lines(),w=house(x),base=L.sheer.y(x)-.02,top=Math.max(base+.05,roofAt(x)),rise=top-base;
    return [[x,base,w],[x,base+rise*.45,w*.975],[x,base+rise*.82,w*.93],[x,base+rise*.95,w*.87],[x,top+.015,w*.70],[x,top+.04,w*.45],[x,top+.055,w*.2],[x,top+.06,0]];
  }
  function saloon(kit,metal){
    const L=lines(),xs=[...range(HOUSE.aft,.4,20),...range(.55,HOUSE.fore,22)];
    const rows=xs.map(x=>{
      const low=cabin(x),end=low.length-1,a=where(low,Math.max(low[0][1],sill(x))),b=x<-2.55?a:where(low,Math.max(low[0][1],brow(x)));
      return [...range(0,a,3).map(t=>along(low,t)),...range(a,Math.max(a,b),5).slice(1).map(t=>along(low,t)),...range(Math.max(a,b),end,7).slice(1).map(t=>along(low,t))];
    });
    surface(kit,rows,WHITE,{colors:j=>j>=3&&j<8?GLASS:WHITE});
    // The frames that part the window.
    for(const s of [-1,1])for(const x of [-.55,1.05]){const low=cabin(x),p=y=>along(low,where(low,y));metal.tube(range(sill(x),Math.min(brow(x),roofAt(x)-.03),3).map(y=>{const q=p(y);return [x-(y-sill(x))*.25,y,s*(q[2]+.012)];}),.014,'#3a444b',5);}
    // The aft bulkhead: two big rounded windows and the door between them.
    const x=HOUSE.aft,edge=cabin(x),y0=WELL.floor;
    for(const s of [-1,1]){
      const out=[[x,y0,s*edge[0][2]],...edge.map(([,y,z])=>[x,y,z*s])];
      for(let i=1;i<out.length-1;i++){const q=[[x,y0,0],out[i],out[i+1],[x,y0,0]];kit.quad(...(s>0?[...q].reverse():q),WHITE);}
      kit.quad(...(s>0?[[x,y0,0],[x,edge[0][1],out[0][2]],out[0],[x,y0,0]]:[[x,y0,0],out[0],[x,edge[0][1],out[0][2]],[x,y0,0]]),WHITE);
    }
    const pane=(z,y,w,h)=>{const rim=i=>{const t=i/28*Math.PI*2,c=Math.cos(t),q=Math.sin(t);return [x-.012,y+h/2*Math.sign(q)*Math.abs(q)**.45,z+w/2*Math.sign(c)*Math.abs(c)**.45];};for(let i=0;i<28;i++)kit.quad([x-.012,y,z],rim(i),rim(i+1),[x-.012,y,z],GLASS);};
    pane(-.80,2.15,1.45,1.05);pane(1.42,2.15,.62,1.05);
    for(const [z,w] of [[-.80,1.55],[1.42,.72]])for(const y of [1.60,2.70])metal.rod([x-.02,y,z-w/2+.1],[x-.02,y,z+w/2-.1],.018,CHROME,6);
    kit.box(x-.014,1.72,.52,.012,2.30,.82,'#dfe2df');kit.box(x-.022,2.20,.52,.008,1.05,.60,GLASS);kit.box(x-.04,1.62,.82,.02,.22,.035,CHROME);
    // The sides run aft in a curve from the flybridge down to the coaming.
    for(const s of [-1,1]){
      const w=house(x)-.02,pts=range(0,1,10).map(t=>[x-1.25*t,mix(HOUSE.top,L.sheer.y(-4.45)+.03,Math.sin(t*Math.PI/2)**1.6),s*mix(w,inner(-4.45)+.14,t)]);
      for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1],q=[[a[0],L.sheer.y(a[0]),a[2]],[b[0],L.sheer.y(b[0]),b[2]],b,a];kit.quad(...(s>0?q.reverse():q),WHITE);kit.quad(...q.map(p=>[p[0],p[1],p[2]-s*.09]),WHITE);
        kit.quad(a,b,[b[0],b[1],b[2]-s*.09],[a[0],a[1],a[2]-s*.09],WHITE);}
    }
  }
  // The flybridge: its floor, a rounded coaming that closes round the front, the
  // console with the wheel, two helm chairs and the settees.
  const deckWide=x=>x<=-.6?2.02:2.02*Math.pow(Math.max(.0001,1-((x+.6)/(BRIDGE.fore+.6))**2.1),1/2.1);
  function flybridge(kit,metal,glass){
    const xs=[...range(BRIDGE.aft,-.6,10),...range(-.45,BRIDGE.fore,16)],plan=xs.map(x=>[x,deckWide(x)]);
    surface(kit,plan.map(([x,w])=>[[x,BRIDGE.floor,0],[x,BRIDGE.floor,w]]),DECK,{flip:true});
    surface(kit,plan.map(([x,w])=>[[x,BRIDGE.floor-.12,0],[x,BRIDGE.floor-.12,w]]),WHITE);
    // The coaming rises from the aft end in a curve.
    const high=x=>mix(BRIDGE.floor+.04,BRIDGE.rim,smooth(-3.5,-1.9,x));
    surface(kit,plan.map(([x,w])=>{const h=high(x),r=h-BRIDGE.floor;return [[x,BRIDGE.floor-.12,w],[x,BRIDGE.floor+.02,w+.035],[x,BRIDGE.floor+r*.6,w*.985],[x,h-.02,w*.95],[x,h,w*.92],[x,h-.04,w*.88],[x,BRIDGE.floor,w*.87]];}),WHITE);
    for(const s of [-1,1])metal.tube(plan.filter(([x])=>x>=-2).map(([x,w])=>[x,high(x)+.035,s*w*.91]),.022,CHROME,6);
    // The rail round the aft end.
    const low=plan.filter(([x])=>x<=-2.2),rail=low.map(([x,z])=>[x,BRIDGE.floor+.95,z-.08]);
    for(const s of [-1,1]){metal.tube(rail.map(([x,y,z])=>[x,y,z*s]),.024,CHROME,8);for(const [x,y,z] of rail.filter((_,i)=>i%2===0))metal.rod([x,BRIDGE.floor,z*s],[x,y,z*s],.018,CHROME,8);}
    // Console with its screens, and a low tinted screen on the front of the coaming.
    soft(kit,-.58,3.58,0,.50,.82,1.50,WHITE,{r:.16});soft(kit,-.78,3.99,0,.22,.24,1.30,WHITE,{r:.08,rz:.45});
    for(const z of [-.30,.30])kit.box(-.885,4.02,z,.012,.17,.46,'#1f5d86',0,0,-.45);
    const [px,py,pz]=HELM.wheel;metal.rod([px,py,pz],[-.70,3.97,pz],.03,STEEL,8);
    const front=plan.filter(([x])=>x>=-.2);
    for(const s of [-1,1])for(let i=0;i<front.length-1;i++){const p=([x,w],h)=>[x-h*.5,BRIDGE.rim+h,s*w*(.92-h*.2)],q=[p(front[i],0),p(front[i+1],0),p(front[i+1],.24),p(front[i],.24)];glass.quad(...(s>0?q:q.reverse()),'#2e4049');metal.rod(q[3],q[2],.012,CHROME,5);}
    // The bench ahead of the console and a settee along each side.
    soft(kit,.20,3.42,0,.55,.46,1.45,WHITE,{r:.10});soft(kit,.20,3.69,0,.50,.11,1.38,CUSHION,{r:.05});soft(kit,-.06,3.93,0,.14,.42,1.38,CUSHION,{r:.06});
    for(const s of [-1,1]){
      soft(kit,-.55,3.40,s*1.45,1.20,.42,.44,WHITE,{r:.08});soft(kit,-.55,3.66,s*1.45,1.16,.11,.40,CUSHION,{r:.05});
      // A helm chair on its pedestal behind the skipper.
      const x=-2.35,z=s*.55;metal.drum(x,BRIDGE.floor+.03,z,.18,.05,CHROME);metal.rod([x,BRIDGE.floor,z],[x,BRIDGE.floor+.62,z],.05,STEEL,10);
      seat(kit,x,BRIDGE.floor+.50,z,{color:CUSHION,piping:BLUE,sides:10});
      for(const k of [-1,1])kit.box(x-.02,BRIDGE.floor+.90,z+k*.29,.42,.05,.07,TEAK);
    }
    // Navigation lanterns on the coaming.
    for(const s of [-1,1]){kit.box(.55,3.60,s*(deckWide(.55)+.03),.22,.13,.06,BLACK);kit.box(.58,3.60,s*(deckWide(.55)+.066),.12,.08,.012,s>0?'#1f9e55':'#b8302a');}
  }
  // A thin rounded slab, pointed forward: the hardtop and the tower's platforms.
  function slab(kit,aft,fore,half,y,thick,color,{dome=0,under=color}={}){
    const mid=mix(aft,fore,.42),xs=range(aft,fore,20),w=x=>{const u=x>mid?(x-mid)/(fore-mid):(mid-x)/(mid-aft);return half*Math.pow(Math.max(.0001,1-Math.abs(u)**(x>mid?2.2:5)),1/(x>mid?2.2:5));};
    surface(kit,xs.map(x=>{const b=w(x);return [[x,y+thick+dome,0],[x,y+thick+dome*.7,b*.55],[x,y+thick,b*.93],[x,y+thick*.5,b],[x,y,b*.95]];}),color);
    surface(kit,xs.map(x=>[[x,y,0],[x,y,w(x)*.95]]),under);
  }
  // The tower: two legs a side that draw together on the way up, braced, with a
  // ladder, the hardtop over the flybridge, two platforms and the top station.
  const TOP_Y=8.85;
  function tower(kit,metal){
    const HARD=5.25,MID=7.15;
    for(const s of [-1,1]){
      const aft=[[-3.35,WELL.floor,s*2.02],[-3.05,BRIDGE.floor+.3,s*1.93],[-2.55,HARD,s*1.45],[-2.05,MID,s*.92],[-1.75,TOP_Y,s*.55]];
      const fore=[[.55,BRIDGE.rim,s*1.55],[-.20,HARD,s*1.30],[-.80,MID,s*.80],[-1.20,TOP_Y,s*.50]];
      metal.tube(aft,.045,STEEL,10);metal.tube(fore,.042,STEEL,10);
      metal.rod(fore[0],[.95,BRIDGE.floor+.45,s*1.70],.03,STEEL,8);
      metal.rod(aft[2],fore[2],.020,STEEL,6);metal.rod([-2.55,HARD,s*1.45],fore[2],.020,STEEL,6);metal.rod(aft[3],fore[1],.018,STEEL,6);metal.rod(fore[2],aft[4],.018,STEEL,6);
      // The top station's black pipe frame and its rail.
      metal.tube([[-1.75,TOP_Y,s*.55],[-1.85,9.55,s*.50],[-.95,9.55,s*.50],[-1.20,TOP_Y,s*.50]],.028,BLACK,8);
      metal.rod([-2.0,9.20,s*.55],[-1.0,9.20,s*.52],.022,BLACK,8);
      // Aerials.
      metal.rod([-1.75,9.6,s*.62],[-1.90,11.45,s*.70],.014,WHITE,6,.006);metal.rod([-2.45,7.2,s*.85],[-2.8,9.2,s*1.05],.012,WHITE,6,.005);
    }
    // Rungs up the port legs' inner side.
    const rail=[[-3.35,WELL.floor],[-3.05,BRIDGE.floor+.3],[-2.55,HARD],[-2.05,MID],[-1.75,TOP_Y]],zs=[2.02,1.93,1.45,.92,.55];
    metal.tube(rail.map(([x,y],i)=>[x,y,-(zs[i]-.36)]),.024,STEEL,8);
    for(let y=WELL.floor+.35;y<TOP_Y;y+=.34){const i=Math.max(1,rail.findIndex(p=>p[1]>=y)),u=(y-rail[i-1][1])/(rail[i][1]-rail[i-1][1]),x=mix(rail[i-1][0],rail[i][0],u),z=mix(zs[i-1],zs[i],u);metal.rod([x,y,-z],[x,y,-(z-.36)],.017,STEEL,6);}
    for(const [x,y] of [[-2.55,HARD],[-.20,HARD],[-2.05,MID],[-.80,MID],[-1.75,TOP_Y],[-1.20,TOP_Y]]){const z=y===HARD?(x<-1?1.45:1.30):y===MID?(x<-1?.92:.80):(x<-1.5?.55:.50);metal.rod([x,y,-z],[x,y,z],.024,STEEL,8);}
    slab(kit,-2.85,1.05,1.75,HARD,.12,WHITE,{dome:.10,under:'#dfe2e0'});
    slab(kit,-2.45,-.30,1.02,MID,.07,WHITE);
    slab(kit,-2.05,-.80,.66,TOP_Y,.07,WHITE);
    slab(kit,-2.05,-.75,.64,9.55,.06,BLACK);
    soft(kit,-.92,9.22,0,.28,.40,.86,WHITE,{r:.13});soft(kit,-1.70,9.22,0,.10,.36,.62,CUSHION,{r:.045});
    // Radar: the open array on the hardtop, the dome on the very top.
    kit.drum(-1.25,HARD+.38,0,.20,.34,WHITE,.13,16);soft(kit,-1.25,HARD+.64,0,.24,.15,1.90,BLACK,{r:.06});
    kit.drum(-1.55,9.72,0,.26,.20,WHITE,.26,18);kit.ball(-1.55,9.82,0,.26,.24,.26,WHITE,12);
    for(const x of [-.05,.45])kit.ball(x,HARD+.24,.75,.16,.10,.16,WHITE,8);
  }
  // Two long poles that are swung out aft and to each side, with their spreaders
  // and wires.
  function riggers(metal){
    for(const s of [-1,1]){
      const foot=[-.75,2.30,s*2.14],tip=[-9.1,11.0,s*4.7],at=t=>foot.map((v,k)=>mix(v,tip[k],t));
      metal.rod(foot,at(.4),.048,STEEL,10,.036);metal.rod(at(.4),at(.75),.034,STEEL,8,.022);metal.rod(at(.75),tip,.022,STEEL,6,.008);
      metal.drum(foot[0],foot[1],s*2.06,.09,.16,CHROME);metal.rod([-.75,2.30,s*1.80],foot,.04,CHROME,8);
      metal.rod([-.45,3.75,s*1.85],at(.22),.020,CHROME,8);
      for(const t of [.30,.55,.78]){const p=at(t);metal.rod([p[0],p[1],p[2]-s*.26],[p[0],p[1],p[2]+s*.26],.009,CHROME,5);metal.rod([p[0]-.19,p[1]-.18,p[2]],[p[0]+.19,p[1]+.18,p[2]],.009,CHROME,5);}
      for(const t of [.5,.99])metal.rod(at(t),[-6.9,1.35,s*2.35],.004,'#c9ced0',4);
    }
  }
  // A game rod with its reel, from the butt along a direction.
  function rod(kit,metal,butt,dir,length){
    const at=d=>butt.map((v,k)=>v+dir[k]*d);
    metal.rod(butt,at(.45),.022,BLACK,6);metal.rod(at(.45),at(length),.011,'#20282c',5,.003);
    metal.rod(at(-.12),at(.10),.034,CHROME,8);kit.drum(...at(.46),.075,.11,GOLD,.075,7);
  }
  // The cockpit: the fighting chair, the mezzanine with its settee, the bait
  // station, the red fish box, rod holders and rods.
  function cockpit(kit,metal){
    const L=lines(),f=WELL.floor,x=-5.85;
    // The raised teak step before the house, its settee and two cushions.
    soft(kit,-3.66,f+.19,0,.94,.38,3.70,WHITE,{r:.05});kit.box(-3.66,f+.385,0,.88,.012,3.62,TEAK);
    for(let i=-17;i<=17;i++)kit.box(-3.66,f+.392,i*.105,.86,.002,.008,GROOVE);
    soft(kit,-3.52,f+.60,-.78,.56,.40,1.80,WHITE,{r:.10});soft(kit,-3.55,f+.84,-.78,.50,.12,1.72,CUSHION,{r:.055});
    soft(kit,-3.34,f+1.12,-.78,.16,.46,1.72,CUSHION,{r:.07,rz:-.10});
    for(const z of [-1.45,-.12])soft(kit,-3.46,f+1.08,z,.12,.36,.40,BLUE,{r:.055,rz:-.22});
    // The red fish box with its white lid, and the bait station.
    soft(kit,-4.55,f+.24,-1.72,.90,.44,.52,RED,{r:.08});kit.box(-4.55,f+.49,-1.72,.94,.08,.56,WHITE);
    soft(kit,-3.55,f+.82,1.30,.62,.90,.78,WHITE,{r:.08});kit.box(-3.55,f+1.29,1.30,.66,.05,.82,TEAK);
    // Lids in the floor.
    for(const [z,lx] of [[-1.15,-6.7],[1.15,-6.7],[0,-7.0]]){kit.box(lx,f+.008,z,.62,.006,.72,GROOVE);kit.box(lx,f+.012,z,.58,.006,.68,TEAK);}
    // The fighting chair on its pedestal, with the footrest and its rod rack.
    metal.drum(x,f+.03,0,.36,.06,CHROME);metal.rod([x,f,0],[x,f+.50,0],.085,CHROME,16);metal.drum(x,f+.52,0,.19,.07,CHROME);
    soft(kit,x,f+.61,0,.60,.08,.64,TEAK,{r:.03});soft(kit,x,f+.68,0,.50,.07,.54,CUSHION,{r:.03});
    for(const z of [-.21,0,.21])kit.box(x+.33,f+1.02,z,.06,.62,.17,TEAK,0,0,-.16);
    kit.box(x+.40,f+1.34,0,.09,.14,.66,TEAK,0,0,-.16);
    for(const s of [-1,1]){
      soft(kit,x+.02,f+.90,s*.38,.56,.06,.11,TEAK,{r:.025});kit.box(x+.02,f+.945,s*.38,.40,.045,.10,CUSHION);
      for(const dx of [-.17,.22])metal.rod([x+dx,f+.62,s*.36],[x+dx,f+.88,s*.38],.020,CHROME,8);
      metal.rod([x-.16,f+.57,s*.20],[x-.86,f+.24,s*.20],.026,CHROME,8);
    }
    kit.box(x-.92,f+.24,0,.12,.07,.62,TEAK,0,0,.6);metal.drum(x-.27,f+.73,0,.055,.14,CHROME);
    kit.box(x+.50,f+1.20,0,.16,.07,.86,TEAK);
    for(let i=-2;i<=2;i++)rod(kit,metal,[x+.52,f+1.16,i*.17],[.22,.95,i*.11],1.9);
    // Rod holders set in the capping, two with rods in them.
    for(const s of [-1,1]){
      for(const rx of [-7.3,-6.3,-5.3,-4.7]){const h=L.sheer.y(rx)+.05;metal.drum(rx,h,s*(inner(rx)+.13),.048,.022,CHROME);kit.drum(rx,h+.014,s*(inner(rx)+.13),.028,.008,DARK);}
      for(const rx of [-7.3,-5.3])rod(kit,metal,[rx,L.sheer.y(rx)+.10,s*(inner(rx)+.13)],[-.28,.90,s*.28],2.3);
      // Cleats on the capping.
      for(const rx of [-6.8,-4.9])cleat(metal,rx,L.sheer.y(rx)+.04,s*(L.sheer.z(rx)-.09),CHROME,{size:1.3});
    }
    // The rod rack across the flybridge's aft end.
    for(const h of [.62,.98])metal.rod([BRIDGE.aft-.06-h*.10,BRIDGE.floor+h,-1.60],[BRIDGE.aft-.06-h*.10,BRIDGE.floor+h,1.60],.034,CHROME,8);
    for(const z of [-1.45,0,1.45])metal.rod([BRIDGE.aft+.02,BRIDGE.floor,z],[BRIDGE.aft-.16,BRIDGE.floor+.98,z],.026,CHROME,8);
    for(let i=-4;i<=4;i++)rod(kit,metal,[BRIDGE.aft-.06,BRIDGE.floor+.55,i*.34],[-.38,.92,i*.015],2.2);
  }
  // A low stainless rail round the bow, the anchor on its roller, cleats and
  // flush hatches.
  function bow(kit,metal){
    const L=lines(),up=x=>L.sheer.y(x);
    for(const s of [-1,1]){
      const at=(x,h)=>[x,up(x)+h,s*Math.max(.07,L.sheer.z(x)-.09)];
      // The bright capping along the whole deck edge.
      metal.tube(range(HOUSE.aft,8.55,24).map(x=>[x,up(x)+.012,s*Math.max(.04,L.sheer.z(x))]),.026,CHROME,6);
      const xs=[4.4,5.4,6.4,7.3,8.0,8.45];
      metal.tube(xs.map((x,i)=>at(x,i?.30:.05)),.020,CHROME,8);
      for(const x of xs.slice(1))metal.rod(at(x-.06,0),at(x,.30),.015,CHROME,8);
      cleat(metal,7.6,up(7.6)+.02,s*Math.max(.07,L.sheer.z(7.6)-.14),CHROME,{size:1.3});
      for(const x of [3.6,-.6])metal.box(x,up(x)+.055,s*Math.max(.07,L.sheer.z(x)-.14),.26,.038,.048,CHROME);
    }
    kit.box(8.45,up(8.45)+.035,0,.60,.07,.34,WHITE);
    metal.drum(8.80,up(8.5),0,.055,.06,CHROME);metal.rod([8.3,up(8.3)+.09,0],[8.85,up(8.6)+.02,0],.032,STEEL,8);
    metal.box(8.92,up(8.6)-.16,0,.05,.32,.055,STEEL,0,0,.5);metal.box(8.94,up(8.6)-.29,0,.085,.045,.34,STEEL);
    const top=x=>up(x)+crown(x);
    soft(kit,7.5,top(7.5)+.045,0,.40,.11,.30,CHROME,{r:.04});
    for(const x of [4.7,6.1]){kit.box(x,top(x)+.012,0,.66,.035,.66,'#d6d9d8');kit.box(x,top(x)+.03,0,.56,.016,.56,WHITE);}
  }
  // The small things: a fine line under the sheer, grab rails on the house,
  // instruments, speakers, the windlass, the horn and the tower's lamps.
  function details(kit,metal){
    const L=lines(),B=BRIDGE.floor;
    for(const s of [-1,1]){
      metal.tube(range(L.transom+.04,8.2,14).map(x=>{const y=L.sheer.y(x)-.16;return [x,y,s*(skinAt(x,y)+.028)];}),.012,BRONZE,4);
      // A grab rail along the house, above the side deck.
      const hold=x=>[x,L.sheer.y(x)+.34,s*(house(x)+.05)];
      metal.tube(range(-2.6,.6,6).map(hold),.017,CHROME,6);
      for(const x of [-2.6,-1.0,.6])metal.rod([x,hold(x)[1],s*(house(x)-.03)],hold(x),.014,CHROME,6);
      // Speakers in the coaming and drink holders at the helm chairs.
      discs(kit,-6.6,WELL.floor+.45,s*(inner(-6.6)-.035),[[.11,CHROME],[.085,DARK,.008]],{axis:'z',way:-s,sides:10});
      discs(metal,-1.10,B+.62,s*1.22,[[.05,CHROME],[.035,DARK,.006]],{axis:'y',way:1,sides:10});
      // Gauges either side of the screens, and the engine keys.
      for(const [z,y] of [[.62,4.05],[.62,3.92]])discs(kit,-.90+(y-3.99)*.45,y,s*z,[[.055,CHROME],[.043,DARK,.006]],{sides:10,lean:-.45});
      // Spreader lights under the hardtop.
      soft(metal,-.35,5.19,s*1.10,.14,.08,.18,CHROME,{r:.03});kit.box(-.425,5.18,s*1.10,.012,.05,.13,'#fff6d8');
      // Fairleads at the stem.
      pipe(metal,[[8.15,L.sheer.y(8.15)+.02,s*.20],[8.20,L.sheer.y(8.2)+.10,s*.20],[8.40,L.sheer.y(8.4)+.10,s*.12],[8.45,L.sheer.y(8.45)+.02,s*.11]],.018,CHROME,{round:.05,sides:6,caps:false});
    }
    // Buttons under the screens.
    for(let i=-4;i<=4;i++)kit.box(-.85,3.83,i*.075,.02,.03,.04,i?DARK:RED);
    // The windlass behind the anchor and the chain to it.
    metal.drum(7.95,L.sheer.y(7.95)+.14,0,.12,.14,CHROME);metal.drum(7.95,L.sheer.y(7.95)+.25,0,.07,.09,STEEL);
    metal.rod([8.02,L.sheer.y(7.95)+.16,0],[8.45,L.sheer.y(8.45)+.11,0],.014,STEEL,5);
    // Twin horn trumpets and a searchlight on the front of the hardtop.
    for(const z of [-.13,.13])metal.rod([.62,5.47,z],[.98,5.47,z],.028,CHROME,8,.070);
    metal.drum(.72,5.52,.55,.035,.12,CHROME);discs(metal,.74,5.66,.55,[[.10,CHROME]],{sides:12,thick:.13});discs(kit,.81,5.66,.55,[[.078,'#dfe9ee']],{way:1,sides:12});
  }
  // Screws, shafts, struts and rudders.
  function drive(scene,paint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,m=scene.model,{positions,diameter,slope}=m.propulsion;
    const fixed=new Kit(T);
    const drives=positions.map(({x,y,z},i)=>{
      const hand=z>0?1:-1,screw=new Kit(T);screw.place(new T.CylinderGeometry(.07,.09,.28,12),BRONZE,0,0,0,0,0,Math.PI/2);
      for(let b=0;b<4;b++){const a=b*Math.PI/2;screw.place(new T.SphereGeometry(1,10,6),BRONZE,0,Math.cos(a)*diameter*.29,Math.sin(a)*diameter*.29,a,.5*hand,0,.025,diameter*.22,diameter*.14);}
      const mount=new T.Group(),propeller=screw.build(paint);propeller.name='sportsfisker-propeller';mount.position.set(x,y,z);mount.rotation.z=slope;mount.add(propeller);scene.hull.add(mount);
      // Shaft from the hull down to the screw, and the strut ahead of it.
      fixed.rod([x,y,z],[x+2.6,y+2.6*Math.tan(slope),z],.055,STEEL,8);
      fixed.rod([x+.42,y+.07,z],[x+.52,y+.55,z],.045,BRONZE,8);
      const r=m.waterBlades.rudder,k=new Kit(T);soft(k,-.04,(r.tip-r.root)/2,0,r.chord,r.root-r.tip,.07,BRONZE,{r:.03,taper:1.15});k.drum(0,.06,0,.045,.16,BRONZE);
      const rudder=new T.Group(),blade=k.build(paint);blade.name='sportsfisker-rudder';rudder.position.set(r.x,r.root,z);rudder.add(blade);scene.hull.add(rudder);
      return {propeller,rudder,hand,spin:i*.9};
    });
    const struts=fixed.build(paint);struts.name='sportsfisker-shafts';scene.hull.add(struts);
    return drives;
  }
  function wheel(scene,paint){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,k=new Kit(T);
    k.place(new T.TorusGeometry(.25,.022,10,32),CHROME,0,0,0,0,Math.PI/2,0);
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;k.rod([0,0,0],[0,Math.cos(a)*.24,Math.sin(a)*.24],.011,CHROME,6);}
    k.ball(-.02,0,0,.03,.06,.06,DARK,12);
    const group=new T.Group(),rim=k.build(paint);group.add(rim);group.position.set(...HELM.wheel);group.rotation.z=.35;scene.hull.add(group);
    const levers=[0,1].map(i=>{const lk=new Kit(T);lk.rod([0,0,0],[0,.17,0],.012,CHROME,6);soft(lk,0,.19,0,.035,.05,.055,DARK,{r:.014});const l=lk.build(paint);l.position.set(HELM.lever[0],HELM.lever[1],HELM.lever[2]+i*.11);scene.hull.add(l);return l;});
    return {group,rim,levers};
  }
  // Her name across the transom.
  function lettering(scene,T){
    const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=160;const q=canvas.getContext('2d');
    q.fillStyle='#14263c';q.textAlign='center';q.textBaseline='middle';q.font='italic 700 104px Georgia,serif';q.fillText('Sportsfisker 54',512,84);
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
    const mesh=scene.mesh(new T.PlaneGeometry(2.6,.41),new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.4,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);
    mesh.position.set(lines().transom-.02,.78,-.45);mesh.rotation.y=-Math.PI/2;mesh.name='sportsfisker-name';
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,kit=new Kit(T);
    const gloss=new T.MeshPhysicalMaterial({vertexColors:true,roughness:.30,clearcoat:1,clearcoatRoughness:.06,envMapIntensity:.6,side:T.DoubleSide});
    const paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.55,envMapIntensity:.8});
    shell(kit);deck(kit);
    scene.deckMaterial=gloss;scene.hullMesh=kit.build(gloss);scene.hullMesh.name='sportsfisker-hull';scene.hullMesh.castShadow=scene.hullMesh.receiveShadow=true;scene.hull.add(scene.hullMesh);
    scene.laserHullSurfaces=[scene.hullMesh];
    const drives=drive(scene,paint);scene.rudder=drives[1].rudder;
    const helm=wheel(scene,paint);lettering(scene,T);
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;
    const lamp=(x,y,z,color,r=.07)=>{const mesh=scene.mesh(new T.SphereGeometry(r,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(.58,3.60,deckWide(.55)+.08,'#3dff8b'),lamp(.58,3.60,-deckWide(.55)-.08,'#ff4030'),lamp(-1.4,9.72,0,'#fffbe0'),lamp(-7.95,1.0,-2.0,'#fffbe0',.05)];
    const effects=new global.TackFastWater(scene);
    scene.craft={...helm,drives,lamps,person,ride:new Ride(),effects,helm:0,time:null,top:8,grips:grips(lamps),lit:{bridge:[helm.group,...helm.levers]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(lamps){
    const [x,y,z]=HELM.wheel,list=[{part:'bridge',a:[x,y-.3,z],b:[x,y+.3,z],r:.35},{part:'moor',a:[8.3,2.75,0],b:[8.8,2.75,0],r:.35}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.08,p.z],b:[p.x,p.y+.08,p.z],r:.25});
    return ()=>list;
  }
  // Standing at the wheel on the flybridge: left hand on it, right on the levers.
  function pose(scene,f,s){
    const ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(scene.T,ride,scene.hull,.6),deckY=BRIDGE.floor+.02;
    const sink=clamp(ride.sink*.3,-.06,.04),pelvis={x:HELM.x+up.x*.10,y:deckY+.93+sink,z:HELM.z+up.z*.06};
    const feet=[{x:HELM.x+.05,y:deckY,z:.16},{x:HELM.x-.05,y:deckY,z:-.16}];
    const w=f.group.position,tilt=f.group.rotation.z,rim=.25,a=-.95-clamp(f.helm,-.9,.9),c=Math.cos(a),q=Math.sin(a);
    const left={x:w.x-Math.sin(tilt)*c*rim-.03,y:w.y+Math.cos(tilt)*c*rim,z:w.z+q*rim};
    const l=f.levers[0],angle=l.rotation.z,right={x:l.position.x-Math.sin(angle)*.19-.03,y:l.position.y+Math.cos(angle)*.19,z:l.position.z};
    f.pose=body({pelvis,up:{x:up.x,y:up.y,z:up.z},feet,hands:[right,left],bow:.08,lookDown:.04,lookYaw:clamp((s.omega??0)*.8,-.5,.5),elbow:{x:-.45,y:-.75,z:0},spread:.3});
    f.pose.knuckles=[{x:0,y:.2,z:1},{x:0,y:c,z:q}];
    scene.posePerson(f.person,f.pose);
    const inside=!scene.isRemoteActor&&scene.cameraMode===2,own=f.person;own.head.visible=own.cap.visible=own.brim.visible=!inside;if(inside)own.glasses.visible=false;
  }
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;
    const helm=(s.rudder||0)/c.rudderMax;f.helm=dt?f.helm+(helm-f.helm)*(1-Math.exp(-dt/.08)):helm;f.rim.rotation.x=f.helm*Math.PI*1.6;
    for(const [i,d] of f.drives.entries()){
      const own=m.engines?.[i]||{},rpm=Math.abs(own.rpm||0),gear=own.gear||0;d.rudder.rotation.y=s.rudder||0;
      const turns=rpm/60/c.propulsion.gear*(gear?1:0);d.spin=(d.spin+(turns*dt>.31?.31+.05*Math.sin(s.time*37+i):turns*dt)*Math.PI*2*(gear<0?-1:1)*d.hand)%(Math.PI*2);d.propeller.rotation.x=d.spin;
      f.levers[i].rotation.z=-global.TackShake.notch(own.order??m.order??0,gear)*.6+.1;
    }
    global.TackShake.hull('sportsfisker',scene,s,Math.abs(m.engines?.[0]?.rpm||0));
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    pose(scene,f,s);
    f.effects.update(scene,s,dt,env);
    const x=c.propulsion.exhaust.x-.06,y=c.propulsion.exhaust.y;global.TackExhaust.inboard(scene,s,dt,env,[{x,y,z:-1.9},{x,y,z:-.6}]);
  }
  // Fixed gear, drawn through the shared fittings kit.
  function fittings(kit,metal,scene){
    const T=scene.T,glass=new global.SailingBoatDetails.Kit(T);
    saloon(kit,metal);flybridge(kit,metal,glass);tower(kit,metal);riggers(metal);cockpit(kit,metal);bow(kit,metal);details(kit,metal);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#25343c',transparent:true,opacity:.6,roughness:.05,metalness:.1,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='sportsfisker-glass';scene.hull.add(panes);
    return {vane:false,vaneAt:[-1.4,9.7,0],vaneSize:.01,staff:[-7.8,1.2,-2.0],flag:[.75,.5]};
  }
  global.TackSportsfisker={build,update,fittings,HELM};
  Object.assign(global.TackBoatViews??={},{sportsfisker:global.TackSportsfisker});
})(globalThis);
