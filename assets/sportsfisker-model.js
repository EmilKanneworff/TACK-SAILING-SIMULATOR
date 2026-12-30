/* Sportsfisker 54, drawn over the lines the simulation floats on: a white
   convertible with a sharp flared bow, a dark house window, a flybridge with
   the helm on top, a tower, outriggers, a teak cockpit with a fighting chair
   and rod holders, and a door in the transom. Proportions are read off
   photographs of boats of her kind; name and colours are her own. Everything
   fixed is merged into a few meshes; the wheel, the levers, the propellers, the
   rudders and the skipper follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const HULL='#f4f5f2',BOTTOM='#1c2733',BOOT='#c9ced0',RUB='#aab1b5',DECK='#eef0ec',TEAK='#a8763f',GROOVE='#3d2a1a',
    CUSHION='#e6dfcd',DARK='#101417',GLASS='#182229',CHROME='#d8dee0',STEEL='#cbd3d5',BRONZE='#b08a52',BLACK='#1a1d1f';
  const lines=()=>global.PowerboatLines.LINES.sportsfisker,range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n));
  // The cockpit, the house and the flybridge over it.
  const WELL={aft:-7.55,fore:-3.2,floor:.55,rim:.24};
  const HOUSE={aft:-3.2,fore:2.5,top:3.15};
  const BRIDGE={aft:-3.9,fore:1.0,floor:3.17,rim:3.95};
  // The skipper stands at the wheel in the middle of the flybridge.
  const HELM={x:-1.35,z:0,wheel:[-.90,4.02,0],lever:[-.98,4.02,.42]};
  const inner=x=>Math.max(.05,lines().sheer.z(x)-WELL.rim);
  // Half width of the house at x, and how the foredeck crowns.
  const house=x=>Math.max(.05,Math.min(1.92,lines().sheer.z(x)-.45));
  const crown=x=>mix(.20,.06,smooth(3,8.4,x));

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
  // Keel, V-bottom, chine with its flat, the flared side to the rubbing strake
  // and the deck edge. The bottom paint ends along one level line all round, so
  // each section is cut there.
  const PAINT_LINE=.14;
  function section(x){
    const L=lines(),k=L.keel(x),cy=L.chineY(x),cz=L.chineZ(x),sy=L.side.y(x),sz=Math.max(cz+.01,L.side.z(x)),hy=L.sheer.y(x),hz=L.sheer.z(x);
    const lip=Math.min(1,cz*3),hollow=smooth(2.5,7,x),face=u=>[x,mix(cy,sy,u),mix(cz+.06*lip,sz,mix(Math.sin(u*Math.PI/2),u*u,hollow))];
    const low=[[x,k,0],[x,mix(k,cy,.5),cz*.5],[x,cy,cz],...range(0,1,10).map(face)];
    // The point at a height on that line, as a place along it.
    const where=y=>{for(let i=1;i<low.length;i++)if(low[i][1]>=y){const a=low[i-1][1];return i-1+clamp((y-a)/Math.max(1e-6,low[i][1]-a),0,1);}return low.length-1;};
    const at=t=>{const i=Math.min(low.length-2,Math.floor(t)),f=t-i;return low[i].map((v,n)=>mix(v,low[i+1][n],f));};
    const cut=where(PAINT_LINE),boot=where(PAINT_LINE+.09),end=low.length-1;
    return [...range(0,cut,5).map(at),at(boot),...range(boot,end,7).slice(1).map(at),[x,sy+.05,sz+.035*Math.min(1,hz*3)],[x,sy+.10,sz],[x,mix(sy,hy,.6),mix(sz,hz,.6)],[x,hy,hz]];
  }
  const PAINT=[BOTTOM,BOTTOM,BOTTOM,BOTTOM,BOTTOM,BOOT,HULL,HULL,HULL,HULL,HULL,HULL,HULL,RUB,RUB,HULL,HULL];
  function shell(kit){
    const L=lines(),xs=[...range(L.transom,3,30),...range(3.2,L.stem-.01,26)],rows=xs.map(section);
    surface(kit,rows,HULL,{colors:j=>PAINT[j]});
    // The flat transom.
    const edge=section(L.transom),x=L.transom;
    for(const side of [-1,1])for(let j=0;j<edge.length-1;j++){
      const a=edge[j],b=edge[j+1],q=[[x,a[1],0],[x,b[1],0],[x,b[1],b[2]*side],[x,a[1],a[2]*side]];kit.quad(...(side>0?q.reverse():q),PAINT[j]);
    }
    // The door in the transom, to starboard, and its hinges.
    for(const [z,y,w,h] of [[1.05,.72,.03,.80],[1.95,.72,.03,.80],[1.50,.34,.92,.03],[1.50,1.11,.92,.03]])kit.box(x-.008,y,z,.01,h,w,'#8d9599');
    for(const y of [.50,.95])kit.box(x-.02,y,1.95,.03,.05,.09,CHROME);
  }
  // Foredeck, side decks, the coaming round the cockpit and its floor.
  function deck(kit){
    const L=lines(),xs=range(L.transom,HOUSE.aft,14);
    surface(kit,xs.map(x=>{const hz=L.sheer.z(x),hy=L.sheer.y(x),w=inner(x);return [[x,hy,hz],[x,hy+.04,mix(hz,w,.5)],[x,hy+.02,w]];}),DECK);
    const at=(x,t)=>L.sheer.y(x)+crown(x)*(1-t*t);
    const fx=range(HOUSE.aft,L.stem-.01,48);
    surface(kit,fx.map(x=>range(0,1,8).map(t=>[x,at(x,1-t),L.sheer.z(x)*(1-t)])),DECK,{flip:true});
    // Walls of the cockpit, its teak floor with dark seams, and the bulkhead.
    const wx=range(WELL.aft,WELL.fore,14);
    surface(kit,wx.map(x=>[[x,WELL.floor,inner(x)-.03],[x,L.sheer.y(x)+.02,inner(x)]]),DECK,{flip:true});
    surface(kit,wx.map(x=>[[x,WELL.floor,0],[x,WELL.floor,inner(x)-.03]]),TEAK,{flip:true});
    for(let i=-12;i<=12;i++)kit.box((WELL.aft+WELL.fore)/2,WELL.floor+.004,i*.16,WELL.fore-WELL.aft-.1,.002,.012,GROOVE);
    for(const [x,flip] of [[WELL.aft,false],[WELL.fore,true]]){const w=inner(x),h=L.sheer.y(x)+.02,q=[[x,WELL.floor,-w],[x,h,-w],[x,h,w],[x,WELL.floor,w]];kit.quad(...(flip?q.reverse():q),DECK);}
    // The transom's cap.
    soft(kit,(L.transom+WELL.aft)/2,L.sheer.y(L.transom)+.01,0,WELL.aft-L.transom+.04,.06,inner(WELL.aft)*2+.2,TEAK,{r:.02});
    // A narrow step behind the transom.
    soft(kit,L.transom-.28,.22,0,.56,.09,4.5,DECK,{r:.03});
    for(let i=-13;i<=13;i++)kit.box(L.transom-.28,.268,i*.16,.50,.004,.10,TEAK);
  }
  // A wall round a plan outline, from one height to another, leaning in.
  function wall(kit,outline,y0,y1,color,lean=0){
    for(const side of [-1,1])for(let i=0;i<outline.length-1;i++){
      const [ax,az]=outline[i],[bx,bz]=outline[i+1],at=(y,x)=>typeof y==='function'?y(x):y,al=at(y0,ax),bl=at(y0,bx),ah=at(y1,ax),bh=at(y1,bx),
        q=[[ax,al,az*side],[bx,bl,bz*side],[bx-lean*(bh-bl),bh,bz*side*(1-lean*.25)],[ax-lean*(ah-al),ah,az*side*(1-lean*.25)]];
      kit.quad(...(side>0?q:q.reverse()),color);
    }
  }
  // The house: white walls, a dark window band that sweeps round the front.
  function saloon(kit,metal){
    const L=lines(),xs=range(HOUSE.aft,HOUSE.fore,16),round=x=>house(x)*Math.sqrt(Math.max(.02,1-Math.max(0,(x-1.2)/(HOUSE.fore-1.15))**2));
    const plan=xs.map(x=>[x,round(x)]),base=Math.min(...xs.map(x=>L.sheer.y(x)))-.05;
    // The window sweeps down to a point aft.
    const brow=x=>2.30+.55*smooth(HOUSE.aft,-.9,x);
    wall(kit,plan,base,2.20,HULL);
    wall(kit,plan,2.20,brow,GLASS,.14);
    const upper=plan.map(([x,w])=>[x-.14*(brow(x)-2.20),w*.965]);
    wall(kit,upper,x=>brow(x+.08),HOUSE.top,HULL,.20);
    // The roof brow over the front windows, and the aft bulkhead with its door.
    const front=upper[upper.length-1][0]-.07,roof=[...upper.map(([x,w])=>[x-.07,w*.95]),[front+.02,0]];
    for(const side of [-1,1])for(let i=0;i<roof.length-1;i++){const [ax,az]=roof[i],[bx,bz]=roof[i+1],q=[[ax,HOUSE.top,0],[bx,HOUSE.top,0],[bx,HOUSE.top,bz*side],[ax,HOUSE.top,az*side]];kit.quad(...(side>0?q:q.reverse()),DECK);}
    const w=round(HOUSE.aft),x=HOUSE.aft;
    kit.quad([x,WELL.floor,-w],[x,WELL.floor,w],[x,HOUSE.top,w*.96],[x,HOUSE.top,-w*.96],HULL);
    kit.box(x-.012,1.62,.55,.01,2.05,.90,GLASS);kit.box(x-.02,1.60,.98,.02,.20,.04,CHROME);
    kit.box(x-.012,2.05,-.85,.01,.80,1.10,GLASS);
    for(const s of [-1,1])for(const px of [-1.4,.2])metal.rod([px,2.22,s*(round(px)+.012)],[px-.14*(brow(px)-2.22),brow(px)-.02,s*(round(px)*.968+.012)],.018,STEEL,6);
  }
  // The flybridge: its floor and overhang, the coaming, the console with the
  // wheel, the seats and a low screen.
  function flybridge(kit,metal,glass){
    const xs=range(BRIDGE.aft,BRIDGE.fore,14),wide=x=>mix(2.02,.95,smooth(-.6,BRIDGE.fore,x)**1.5),plan=xs.map(x=>[x,wide(x)]);
    surface(kit,plan.map(([x,w])=>[[x,BRIDGE.floor,0],[x,BRIDGE.floor,w]]),DECK,{flip:true});
    surface(kit,plan.map(([x,w])=>[[x,BRIDGE.floor-.10,0],[x,BRIDGE.floor-.10,w]]),HULL);
    const side=plan.filter(([x])=>x>=-2.6),low=plan.filter(([x])=>x<=-2.4);
    wall(kit,low,BRIDGE.floor-.10,BRIDGE.floor+.06,HULL);
    wall(kit,side,BRIDGE.floor-.10,BRIDGE.rim,HULL);wall(kit,side.map(([x,w])=>[x,w-.08]),BRIDGE.floor,BRIDGE.rim,DECK);
    const w=wide(BRIDGE.fore);kit.quad([BRIDGE.fore,BRIDGE.floor,-w],[BRIDGE.fore,BRIDGE.floor,w],[BRIDGE.fore,BRIDGE.rim,w],[BRIDGE.fore,BRIDGE.rim,-w],HULL);
    for(const s of [-1,1])metal.tube(side.map(([x,z])=>[x,BRIDGE.rim+.02,s*(z-.04)]),.028,CHROME,6);
    // The rail round the aft end.
    const rail=low.map(([x,z])=>[x,BRIDGE.floor+.95,z-.05]);
    for(const s of [-1,1]){metal.tube(rail.map(([x,y,z])=>[x,y,z*s]),.022,CHROME,8);for(const [x,y,z] of rail.filter((_,i)=>i%2===0))metal.rod([x,BRIDGE.floor,z*s],[x,y,z*s],.018,CHROME,8);}
    metal.rod([rail[0][0],BRIDGE.floor+.95,-rail[0][2]],[rail[0][0],BRIDGE.floor+.95,rail[0][2]],.022,CHROME,8);
    // The ladder down to the cockpit.
    for(const z of [-1.55,-1.05])metal.rod([-4.35,WELL.floor,z],[-3.88,BRIDGE.floor+.5,z],.024,CHROME,8);
    for(let i=1;i<10;i++){const t=i/10;soft(metal,mix(-4.35,-3.9,t),mix(WELL.floor,BRIDGE.floor,t),-1.3,.14,.03,.50,STEEL,{r:.008});}
    // Console and screen.
    soft(kit,-.62,3.60,0,.46,.86,1.55,DECK,{r:.08});soft(kit,-.80,4.00,0,.20,.20,1.45,DARK,{r:.05,rz:.45});
    const [px,py,pz]=HELM.wheel;metal.rod([px,py,pz],[-.70,3.97,pz],.03,STEEL,8);
    const screen=[[BRIDGE.fore-.45,1.20],[BRIDGE.fore-.12,.90],[BRIDGE.fore-.02,0]];
    for(const s of [-1,1])for(let i=0;i<screen.length-1;i++){const [ax,az]=screen[i],[bx,bz]=screen[i+1],q=[[ax,BRIDGE.rim,az*s],[bx,BRIDGE.rim,bz*s],[bx-.16,BRIDGE.rim+.36,bz*s],[ax-.16,BRIDGE.rim+.36,az*s]];glass.quad(...(s>0?q:q.reverse()),'#2e4049');metal.rod(q[3],q[2],.016,CHROME,6);}
    // A bench ahead of the console and one along each side aft of the wheel.
    soft(kit,.28,3.42,0,.60,.46,1.30,DECK,{r:.06});soft(kit,.30,3.69,0,.54,.10,1.24,CUSHION,{r:.045});
    for(const s of [-1,1]){soft(kit,-2.10,3.40,s*1.52,1.10,.42,.54,DECK,{r:.06});soft(kit,-2.10,3.66,s*1.52,1.06,.10,.50,CUSHION,{r:.045});}
  }
  // The tower with its platform, the hardtop, the mast and the antennas.
  function tower(kit,metal){
    const legs=[[-2.3,1.80],[.35,1.45]];
    for(const s of [-1,1]){
      for(const [x,z] of legs){metal.rod([x,BRIDGE.rim,s*z],[mix(x,-.9,.35),6.05,s*z*.72],.042,STEEL,10);metal.rod([mix(x,-.9,.35),6.05,s*z*.72],[mix(x,-.9,.8),7.35,s*.52],.032,STEEL,8);}
      metal.rod([-2.3,BRIDGE.rim,s*1.80],[mix(.35,-.9,.35),6.05,s*1.04],.022,STEEL,8);
      metal.tube([[-1.55,7.95,s*.52],[-.20,7.95,s*.52]],.022,CHROME,8);
      for(const x of [-1.55,-.20])metal.rod([x,7.35,s*.52],[x,7.95,s*.52],.022,CHROME,8);
      metal.rod([-2.6,5.8,s*.9],[-2.9,8.9,s*1.0],.012,DECK,6);
    }
    soft(kit,-.85,6.05,0,2.50,.10,2.50,HULL,{r:.04});
    soft(kit,-.85,7.35,0,1.45,.07,1.12,HULL,{r:.03});
    metal.rod([-1.55,7.95,-.52],[-1.55,7.95,.52],.022,CHROME,8);metal.rod([-.2,7.95,-.52],[-.2,7.95,.52],.022,CHROME,8);
    // A radar dome under the roof's aft end.
    kit.drum(-1.85,6.22,0,.34,.22,HULL,.30,20);
  }
  // Two long poles that are swung out aft and to each side, with their wires.
  function riggers(metal){
    for(const s of [-1,1]){
      const foot=[-.7,2.75,s*2.02],tip=[-6.6,8.4,s*5.6],mid=foot.map((v,k)=>mix(v,tip[k],.55));
      metal.rod(foot,mid,.040,STEEL,8,.028);metal.rod(mid,tip,.028,STEEL,6,.010);
      metal.rod([-.7,3.1,s*2.0],foot,.03,CHROME,8);metal.rod([-1.6,3.9,s*1.9],foot.map((v,k)=>mix(v,tip[k],.20)),.012,CHROME,6);
      for(const t of [.55,.99])metal.rod(foot.map((v,k)=>mix(v,tip[k],t)),[-8.0,1.4,s*2.3],.004,'#c9ced0',4);
    }
  }
  // The cockpit: the fighting chair, rod holders, rods, a bait station and lids.
  function cockpit(kit,metal){
    const L=lines(),f=WELL.floor,x=-5.7;
    metal.drum(x,f+.03,0,.34,.06,CHROME);metal.rod([x,f,0],[x,f+.52,0],.09,STEEL,16);
    soft(kit,x,f+.60,0,.56,.09,.62,TEAK,{r:.03});soft(kit,x+.29,f+.98,0,.08,.60,.60,TEAK,{r:.03,rz:-.14});
    soft(kit,x+.33,f+1.24,0,.07,.14,.50,CUSHION,{r:.03,rz:-.14});
    for(const s of [-1,1]){soft(kit,x+.02,f+.82,s*.36,.50,.06,.09,TEAK,{r:.02});metal.rod([x+.18,f+.6,s*.36],[x+.18,f+.82,s*.36],.022,CHROME,8);
      metal.rod([x-.10,f+.56,s*.20],[x-.72,f+.30,s*.20],.022,CHROME,8);}
    soft(kit,x-.74,f+.28,0,.10,.05,.52,TEAK,{r:.015});metal.drum(x-.22,f+.70,0,.06,.16,CHROME);
    // Rod holders set in the coaming, two with rods in them.
    for(const s of [-1,1]){
      for(const rx of [-7.2,-6.2,-5.2,-4.2]){const h=L.sheer.y(rx)+.04;metal.drum(rx,h,s*(inner(rx)+.12),.045,.025,CHROME);}
      for(const rx of [-7.2,-5.2]){const h=L.sheer.y(rx),z=s*(inner(rx)+.12),out=[rx-.55,h+1.75,z+s*.42];metal.rod([rx,h,z],[mix(rx,out[0],.2),mix(h,out[1],.2),mix(z,out[2],.2)],.020,BLACK,8);metal.rod([mix(rx,out[0],.2),mix(h,out[1],.2),mix(z,out[2],.2)],out,.010,'#2c3438',5,.003);metal.drum(rx-.13,h+.42,z+s*.10,.05,.07,'#c9a24a');}
    }
    // Rocket launcher on the flybridge's aft rail.
    for(let i=-3;i<=3;i++)metal.rod([BRIDGE.aft+.02,BRIDGE.floor+.85,i*.34],[BRIDGE.aft-.22,BRIDGE.floor+1.30,i*.34],.038,CHROME,8);
    // The bait station against the house and two lids in the floor.
    soft(kit,-3.50,f+.45,-.55,.50,.90,1.20,DECK,{r:.05});soft(kit,-3.50,f+.92,-.55,.54,.05,1.24,HULL,{r:.015});
    for(const z of [-1.1,1.1])kit.box(-6.6,f+.008,z,.9,.006,.8,'#d9dcd6');
  }
  // Bow rails, pulpit with anchor roller, cleats and hatches.
  function bow(kit,metal){
    const L=lines(),up=x=>L.sheer.y(x);
    for(const s of [-1,1]){
      const at=(x,h)=>[x,up(x)+h,s*Math.max(.09,L.sheer.z(x)-.10)];
      const xs=[1.0,2.2,3.4,4.6,5.8,6.8,7.7,8.45];
      metal.tube(xs.map((x,i)=>at(x,i?.72:.45)),.024,CHROME,8);
      for(const x of xs)metal.rod(at(x-.08,0),at(x,x===1.0?.45:.72),.018,CHROME,8);
      for(const x of [6.6,.9,-3.6,-7.4])metal.box(x,up(x)+.07,s*Math.max(.09,L.sheer.z(x)-.12),.22,.04,.05,CHROME);
    }
    soft(kit,8.55,up(8.5)+.04,0,.70,.09,.40,HULL,{r:.035});
    metal.drum(8.86,up(8.5),0,.06,.06,CHROME);metal.rod([8.3,up(8.5)+.10,0],[8.95,up(8.5)+.02,0],.035,STEEL,8);
    metal.box(9.02,up(8.5)-.16,0,.05,.34,.06,STEEL,0,0,.5);metal.box(9.05,up(8.5)-.30,0,.09,.05,.38,STEEL);
    soft(kit,7.3,up(7.3)+crown(7.3)+.05,0,.46,.14,.34,STEEL,{r:.04});
    for(const x of [3.9,5.5])soft(kit,x,up(x)+crown(x)+.02,0,.62,.05,.62,GLASS,{r:.012});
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
    mesh.position.set(lines().transom-.02,.72,-.55);mesh.rotation.y=-Math.PI/2;mesh.name='sportsfisker-name';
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
    const lamps=[lamp(.6,3.55,1.42,'#3dff8b'),lamp(.6,3.55,-1.42,'#ff4030'),lamp(-.85,8.15,0,'#fffbe0'),lamp(-7.95,1.0,-2.0,'#fffbe0',.05)];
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
    saloon(kit,metal);flybridge(kit,metal,glass);tower(kit,metal);riggers(metal);cockpit(kit,metal);bow(kit,metal);
    const panes=glass.build(new T.MeshStandardMaterial({color:'#25343c',transparent:true,opacity:.6,roughness:.05,metalness:.1,envMapIntensity:1.7,depthWrite:false,side:T.DoubleSide}));panes.castShadow=false;panes.name='sportsfisker-glass';scene.hull.add(panes);
    return {vane:false,vaneAt:[-.2,8.2,0],vaneSize:.01,staff:[-7.8,1.2,-2.0],flag:[.75,.5]};
  }
  global.TackSportsfisker={build,update,fittings,HELM};
})(globalThis);
