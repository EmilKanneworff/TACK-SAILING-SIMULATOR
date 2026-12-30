/* M/F Faaborg III, the Lyø ferry, drawn from photographs of her: single-ended
   with a flared bow and a big visor that lifts off the ramp, an enclosed car
   deck, the passenger house and wheelhouse forward and two exhaust casings
   aft. Fixed parts are merged; the visor, ramp, cars and people follow the
   simulation. Smoke and propeller water are not drawn here. */
(function(global){
  'use strict';
  const WHITE='#f1f2ee',BLUE='#1d4fa8',BOOT='#17387a',RED='#8c2a22',DECK='#5f7470',CAR_DECK='#585f62',INNER='#dcdbd2',GLASS='#152630',BLACK='#1b2023',STEEL='#c3ccce',GREY='#8f989b';
  const mix=(a,b,t)=>a+(b-a)*t,unit=t=>Math.max(0,Math.min(1,t)),smooth=(a,b,x)=>{const t=unit((x-a)/(b-a));return t*t*(3-2*t);};
  // Car deck, top of the hull and keel. The visor hangs from the top at HINGE
  // and the ramp stands on the car deck at RAMP.
  const FLOOR=1.5,TOP=6.2,RAIL=7.6,KEEL=-1.65,STERN=-19.95,BOW=19.95,HINGE=16.4;
  const RAMP={x:17.7,length:2.8,flap:1.7,half:2.4},HOUSE={x0:-5.7,x1:10.5,half:4.9,top:9.4},BRIDGE={x0:3.2,x1:9.8,half:7.15,floor:9.9,sill:11.0,head:12.3,roof:12.65};
  // The port in the bow is a U cut out of her front: its half width at a height,
  // and the frame where the side of the bow is that wide. Aft of the frame is
  // hull, forward of it the visor that fills the cut.
  const PORT={low:1.35,half:3.3},notch=y=>y<=PORT.low?0:PORT.half*Math.pow(unit((y-PORT.low)/(TOP-PORT.low)),.34);
  function cut(y){const w=notch(y);if(halfAt(BOW,y)>=w)return BOW;let a=HINGE-1.5,b=BOW;for(let i=0;i<24;i++){const c=(a+b)/2;if(halfAt(c,y)>w)a=c;else b=c;}return a;}
  const CUT=[PORT.low,1.5,1.75,2.15,2.9,3.6,4.4,5.3,TOP];
  // One strip of the bow's sides between two heights, from one curve to another.
  function strip(kit,u,v,from,to,color,steps=5){
    for(const side of [-1,1])for(let i=0;i<steps;i++){
      const p=(y,t)=>{const xb=mix(from(y),to(y),t);return [along(xb,y),y,side*halfAt(xb,y)];},q=[p(u,i/steps),p(u,(i+1)/steps),p(v,(i+1)/steps),p(v,i/steps)];
      kit.quad(...(side>0?q:q.reverse()),color);
    }
  }
  // Where the bridge wings end: the eye of whoever walks out there.
  const WING={x:7.4,z:8.3};
  // The bulwark rises towards the bow, up to the top of the visor.
  const sheer=x=>mix(TOP+.12,RAIL,smooth(7,15,x));
  // Parked cars: three lanes, filled from aft so that none drives through another.
  const LANES=[-3.1,0,3.1],ROWS=[-14,-9.6,-5.2,-.8,3.6,8];
  const slot=i=>({x:ROWS[Math.floor(i/3)%ROWS.length],z:LANES[[1,0,2][i%3]]});
  // Half beam at the top of the hull, from the stern to the tip of the bow.
  const PLAN=[[STERN,5.3],[-16,5.65],[-12,5.75],[8,5.75],[11,5.55],[14,4.9],[16.4,4.0],[18,3.2],[19.2,2.45],[BOW,1.7]];
  function planAt(x){let i=1;while(i<PLAN.length-1&&x>PLAN[i][0])i++;const [a,u]=PLAN[i-1],[b,v]=PLAN[i];return mix(u,v,unit((x-a)/(b-a)));}
  // The stem rakes from the water to the top. A frame is named by where it cuts
  // the top; lower down, forward of the shoulder, it stands further aft.
  const stem=y=>y<=0?17.2+y*1.2:17.2+(BOW-17.2)*unit(y/RAIL);
  const along=(xb,y)=>xb<=8?xb:8+(xb-8)*(stem(y)-8)/(BOW-8);
  function halfAt(xb,y){
    const bow=smooth(6,17,xb),flare=1-.42*bow*(1-unit(y/RAIL)),bilge=y<0?1-.55*Math.pow(y/KEEL,3):1;
    return planAt(xb)*flare*bilge;
  }
  const paint=y=>y<0?RED:y<1.4?BOOT:y<4.4?WHITE:y<TOP?BLUE:WHITE;
  // One part of the shell between two frames and two heights, on both sides,
  // shaded as one curved skin.
  function shell(kit,x0,x1,heights,steps){
    const rows=Array.from({length:steps+1},(_,i)=>{const xb=mix(x0,x1,i/steps);return heights.map(y=>[along(xb,y),y,halfAt(xb,y)]);});
    global.TackBoatParts.skin(kit,rows,WHITE,{colors:j=>paint((heights[j]+heights[j+1])/2)});
  }
  // A flat floor between the sides at one height.
  function floor(kit,x0,x1,y,color,steps=16,inset=0){
    for(let i=0;i<steps;i++){const a=mix(x0,x1,i/steps),b=mix(x0,x1,(i+1)/steps),w=x=>Math.max(.1,halfAt(x,y)-inset);
      kit.quad([along(a,y),y,w(a)],[along(b,y),y,w(b)],[along(b,y),y,-w(b)],[along(a,y),y,-w(a)],color);}
  }
  // A closed outline of [x,z] drawn up from y0 to another outline at y1.
  function house(kit,low,high,y0,y1,color,lid=color){
    for(let i=0;i<low.length;i++){const j=(i+1)%low.length;kit.quad([low[i][0],y0,low[i][1]],[low[j][0],y0,low[j][1]],[high[j][0],y1,high[j][1]],[high[i][0],y1,high[i][1]],color);}
    if(lid)for(let i=1;i<high.length-1;i++){const p=k=>[high[k][0],y1,high[k][1]];kit.quad(p(0),p(i),p(i+1),p(i+1),lid);}
  }
  const oct=(x0,x1,half,cut=0)=>[[x0,-half],[x1-cut,-half],[x1,-half+cut],[x1,half-cut],[x1-cut,half],[x0,half]];

  function fittings(kit,metal,scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,glass=new Kit(T),both=[-1,1];
    const heights=[KEEL,-1.3,-.7,0,1.4,1.5,2.9,4.4,TOP];
    shell(kit,STERN,HINGE,heights,48);
    shell(kit,HINGE,BOW,[KEEL,-1.3,-.7,0,PORT.low],8);
    // Her cheeks beside the port, the front face outside the cut, and the dark
    // rubber round its edge.
    for(let j=1;j<CUT.length;j++){const u=CUT[j-1],v=CUT[j],color=paint((u+v)/2);strip(kit,u,v,()=>HINGE,cut,color);
      for(const side of [-1,1]){const face=y=>{const w=halfAt(BOW,y);return [[along(BOW,y),y,side*Math.min(w,notch(y))],[along(BOW,y),y,side*w]];},[a,b]=face(u),[c,d]=face(v),q=[a,b,d,c];kit.quad(...(side>0?q:q.reverse()),color);}}
    for(const side of [-1,1])metal.tube(CUT.map(y=>[along(cut(y),y),y,side*Math.min(notch(y),halfAt(cut(y),y))]),.055,BLACK,4);
    // The posts on the forecastle that carry the visor's arms.
    for(const z of [-1.7,1.7]){kit.box(15.7,TOP+.75,z,.5,1.5,.3,WHITE,0,0,-.22);metal.rod([14.6,TOP,z],[15.8,TOP+1.3,z],.09,GREY,6);}
    // The bulwark over the hull side with its rounded capping, and the ledge
    // that takes the knocks.
    const along36=Array.from({length:37},(_,i)=>mix(STERN,HINGE,i/36)),at=(x,y,d=0)=>[along(x,y),y,halfAt(x,y)+d];
    global.TackBoatParts.skin(kit,along36.map(x=>[at(x,TOP),at(x,sheer(x))]),WHITE);
    global.TackBoatParts.skin(kit,along36.map(x=>[at(x,1.3,.2),at(x,1.45,.2),at(x,1.55)]),BOOT,{folds:[1]});
    for(const s of both)global.TackCraftKit.pipe(kit,along36.map(x=>[along(x,sheer(x)),sheer(x),s*halfAt(x,sheer(x))]),.07,BLUE,{steps:0,sides:5,caps:false});
    // The bulb: a big round stem under water, standing out ahead of the bow.
    kit.ball(17.2,-.9,0,2.5,.82,.9,RED,20);
    for(const [u,v] of [[KEEL,-1.3],[-1.3,-.7],[-.7,0],[0,PORT.low]]){const p=(y,s)=>[along(BOW,y),y,s*halfAt(BOW,y)];kit.quad(p(u,-1),p(u,1),p(v,1),p(v,-1),paint((u+v)/2));}
    // The bottom, and the transom with its small step.
    floor(kit,STERN,BOW,KEEL,RED,24);
    for(let j=1;j<heights.length;j++){const u=heights[j-1],v=heights[j],w=y=>halfAt(STERN,y);kit.quad([STERN,u,-w(u)],[STERN,u,w(u)],[STERN,v,w(v)],[STERN,v,-w(v)],paint((u+v)/2));}
    kit.box(STERN-.22,1.38,0,.45,.16,10.2,BOOT);
    // The enclosed car deck: floor, linings and the deck over it.
    floor(kit,STERN+.1,BOW,FLOOR,CAR_DECK,24,.06);
    for(const s of both)for(let i=0;i<24;i++){const a=mix(STERN+.1,HINGE,i/24),b=mix(STERN+.1,HINGE,(i+1)/24),w=(x,y)=>s*(halfAt(x,y)-.14);
      kit.quad([along(a,FLOOR),FLOOR,w(a,FLOOR)],[along(b,FLOOR),FLOOR,w(b,FLOOR)],[along(b,TOP-.1),TOP-.1,w(b,TOP-.1)],[along(a,TOP-.1),TOP-.1,w(a,TOP-.1)],INNER);}
    kit.quad([STERN+.1,FLOOR,-5.1],[STERN+.1,FLOOR,5.1],[STERN+.1,TOP-.1,5.1],[STERN+.1,TOP-.1,-5.1],INNER);
    floor(kit,STERN,HINGE,TOP-.1,INNER,24,.1);floor(kit,STERN,HINGE,TOP,DECK,24);
    // The lane marks stand clear of the deck, or the two fight for the same depth and flicker.
    for(const z of [-1.55,1.55])for(let x=-16;x<13;x+=2.4)kit.box(x,FLOOR+.03,z,1.4,.012,.09,'#d8d29a');
    for(let x=-16;x<15;x+=6)kit.box(x,TOP-.14,0,.5,.05,.2,'#fffbe0');
    // Fender marks low on the white and the boxed anchor at each bow.
    for(const s of both){
      for(const x of [-18.6,9.7,12.2]){const y=2.1,z=s*(halfAt(x,y)+.03),turn=Math.atan2(halfAt(x+.3,y)-halfAt(x-.3,y),.6)*-s;
        metal.place(new T.TorusGeometry(.3,.045,6,18),BLACK,along(x,y),y,z,0,turn,0);for(const a of [.78,-.78])metal.box(along(x,y),y,z,.55,.06,.03,BLACK,0,turn,a);}
      kit.box(13.7,5.0,s*(halfAt(14.2,5.0)+.02),1.5,.9,.12,BOOT,0,s*.3,0);kit.box(13.7,5.0,s*(halfAt(14.2,5.0)+.09),.7,.4,.06,GREY,0,s*.3,0);
    }

    // The passenger house, its front raked, with five square windows a side.
    const low=[[HOUSE.x0,-HOUSE.half],[9.2,-HOUSE.half],[HOUSE.x1,-3.2],[HOUSE.x1,3.2],[9.2,HOUSE.half],[HOUSE.x0,HOUSE.half]];
    const high=[[HOUSE.x0,-HOUSE.half],[8.4,-HOUSE.half],[9.3,-3.2],[9.3,3.2],[8.4,HOUSE.half],[HOUSE.x0,HOUSE.half]];
    const {cap,frame,roundPlan,pipe}=global.TackCraftKit,{discs}=global.TackBoatParts,{lifebuoy}=global.TackRigParts;
    const SEAL='#4a555b',box=(w,h,r)=>roundPlan([[-w/2,-h/2],[w/2,-h/2],[w/2,h/2],[-w/2,h/2]],r,3);
    cap(kit,low,high,TOP,HOUSE.top,WHITE,{r:.14,corner:.45});
    // Panes, door and ports stand a little proud of the wall: flush, the two fight
    // for the same depth and flicker.
    // Each window in a rounded frame.
    for(const s of both)for(let i=0;i<5;i++){const x=6.5-i*2.1;glass.box(x,7.95,s*(HOUSE.half+.035),1.5,1.35,.04,GLASS);
      frame(kit,(u,y,inset)=>[x+u,7.95+y,s*(HOUSE.half+.058-inset)],roundPlan([[-.67,-.595],[.67,-.595],[.67,.595],[-.67,.595]],.24,2),roundPlan([[-.82,-.745],[.82,-.745],[.82,.745],[-.82,.745]],.34,2),SEAL,{proud:.04,flip:s<0});}
    const rake=Math.atan2(1.2,HOUSE.top-TOP);
    for(const z of [-2.25,-.75,.75,2.25])glass.box(mix(HOUSE.x1,9.3,.55)+.03,8.15,z,.05,1.25,1.3,GLASS,0,0,rake);
    for(const s of both)glass.box(9.35,8.15,s*4.1,.05,1.15,1.35,GLASS,0,s*-.95,rake*.8);
    // The small deck house under the wheelhouse.
    cap(kit,oct(1.2,8.6,3.6,.8),oct(1.2,8.2,3.6,.8),HOUSE.top,BRIDGE.floor,WHITE,{r:.08,corner:.35});
    // A door and two ports low on each side of the passenger house, between the
    // door and the last window.
    for(const s of both){kit.box(-4.6,TOP+1.05,s*(HOUSE.half+.035),.9,2.1,.04,GREY);
      frame(kit,(u,y,inset)=>[-4.6+u,TOP+1.08+y,s*(HOUSE.half+.058-inset)],box(.86,2.04,.3),box(1.04,2.22,.38),SEAL,{proud:.03,flip:s<0});
      metal.rod([-4.33,TOP+1.0,s*(HOUSE.half+.09)],[-4.33,TOP+1.3,s*(HOUSE.half+.09)],.022,STEEL,5);
      for(const x of [-3.7,-3.05])discs(glass,x,TOP+1.5,s*(HOUSE.half+.04),[[.25,GLASS]],{axis:'z',way:s,sides:10});
      for(const x of [-3.7,-3.05])metal.place(new T.TorusGeometry(.27,.035,4,10),SEAL,x,TOP+1.5,s*(HOUSE.half+.075));}

    // The wheelhouse: floor, wall up to the sill, raked windows all round and
    // a blue edge on an overhanging roof.
    const {x0,x1,half,floor:base,sill,head,roof}=BRIDGE,wing=(d,f)=>oct(x0-d,x1+f,half+d,2.0);
    house(kit,oct(x0+.3,x1-.5,half-1.4,1.4),wing(-.15,-.25),base-.35,base,WHITE,CAR_DECK);
    house(kit,wing(-.15,-.25),wing(0,0),base,sill,WHITE,null);
    // The walkway's edge under the wings, and the tall windows at their ends.
    for(const s of both){kit.box((x0+x1)/2,base-.02,s*(half+.06),x1-x0-1.8,.08,.2,WHITE);
      for(const x of [6.9,8.0]){glass.box(x,(base+sill)/2+.12,s*(half-.02),.95,sill-base-.3,.1,'#2a4450');metal.box(x-.52,(base+sill)/2+.1,s*(half+.02),.07,sill-base,.07,WHITE);}}
    const a=wing(0,0),b=wing(.14,.28);
    for(let i=0;i<a.length;i++){const j=(i+1)%a.length,len=Math.hypot(a[j][0]-a[i][0],a[j][1]-a[i][1]),n=Math.max(1,Math.round(len/1.25));
      const at=(t,y,k)=>{const q=(y-sill)/(head-sill);return [mix(mix(a[i][0],a[j][0],t),mix(b[i][0],b[j][0],t),q),y,mix(mix(a[i][1],a[j][1],t),mix(b[i][1],b[j][1],t),q)];};
      for(let k=0;k<n;k++){glass.quad(at((k+.05)/n,sill,0),at((k+.95)/n,sill,0),at((k+.95)/n,head,0),at((k+.05)/n,head,0),'#2a4450');metal.rod(at(k/n,sill),at(k/n,head),.055,WHITE,4);}
    }
    house(kit,wing(.14,.28),wing(.3,.45),head,roof,WHITE,null);
    cap(kit,wing(.34,.5),wing(.34,.5),roof,roof+.27,BLUE,{r:.1,corner:.5});
    cap(kit,wing(.14,.3),wing(.14,.3),roof+.24,roof+.34,WHITE,{r:.07,corner:.45,steps:2});
    // The bridge inside: desk, screens, wheel and a chair.
    kit.box(8.75,base+.4,0,.8,.8,4.2,'#8d969a');kit.box(8.65,base+.82,0,1.0,.06,4.4,'#47545b',0,0,.16);
    for(const z of [-1.4,-.5,.5,1.4])kit.box(8.95,base+.98,z,.08,.26,.62,'#0d5a66',0,0,-.25);
    metal.place(new T.TorusGeometry(.2,.022,6,18),'#2b3236',8.2,base+.86,0,0,Math.PI/2,0);
    kit.box(6.9,base+.55,-.9,.55,.12,.55,BLACK);kit.box(6.65,base+.95,-.9,.1,.75,.55,BLACK);metal.drum(6.9,base+.27,-.9,.06,.55,STEEL);
    global.TackFerry.figure(kit,false);

    // Railings in two bars with their posts.
    const rail=(points,y,h=1.0)=>{for(const k of [h,h*.55])metal.tube(points.map(([x,z])=>[x,y+k,z]),.035,WHITE,4);
      for(let i=1;i<points.length;i++){const [p,q]=[points[i-1],points[i]],n=Math.max(1,Math.round(Math.hypot(q[0]-p[0],q[1]-p[1])/1.4));
        for(let k=0;k<=n;k++){const x=mix(p[0],q[0],k/n),z=mix(p[1],q[1],k/n);metal.rod([x,y,z],[x,y+h,z],.028,WHITE,4);}}};
    rail([[HOUSE.x0,-5.6],[-12,-5.6],[-19.7,-5.15],[-19.7,5.15],[-12,5.6],[HOUSE.x0,5.6]],TOP+.1);
    for(const s of both)rail([[14.6,s*4.4],[16.3,s*3.75]],RAIL,.6);
    rail([[HOUSE.x0,-HOUSE.half],[1.1,-HOUSE.half]],HOUSE.top);rail([[1.1,HOUSE.half],[HOUSE.x0,HOUSE.half],[HOUSE.x0,-HOUSE.half]],HOUSE.top);
    rail(wing(.1,.2).concat([wing(.1,.2)[0]]),roof+.32,.9);
    // Stairs up from the aft deck, life rafts and benches.
    for(const s of both){
      for(let k=0;k<12;k++)kit.box(-8.6+k*.25,TOP+.14+k*.265,s*3.9,.3,.06,1.0,GREY);
      metal.tube([[-8.6,TOP+1.1,s*4.42],[-5.7,HOUSE.top+1.0,s*4.42]],.035,WHITE,4);
      for(const x of [-9.6,-8.4])kit.place(new T.CapsuleGeometry(.36,.55,4,12),WHITE,x,TOP+.75,s*4.95,0,0,Math.PI/2);
      for(const x of [-16.5,-13.5,-10.5])kit.box(x,TOP+.45,s*1.2,1.8,.1,.45,'#8d6b45');
    }
    // Two exhaust casings aft: a blue box with louvres and a door, on top an
    // open white grating, and two tall pipes with black mouths.
    global.SailingBoatDetails.mark('motor',[kit,metal],()=>{
      for(const s of both){
        const z=s*4.25,ring=(x0,x1,w=.8)=>[[x0,z-w],[x1,z-w],[x1,z+w],[x0,z+w]],deck=TOP,lid=8.8,cage=10.0;
        cap(kit,ring(-17.2,-11.6),ring(-17.2,-13.4),deck,lid,BLUE,{r:.14,corner:.28});
        kit.box(-15.3,lid+.01,z,3.55,.03,1.3,GREY);
        house(kit,ring(-17.28,-11.5,.86),ring(-17.28,-11.62,.86),deck,deck+.28,WHITE);
        house(kit,ring(-17.22,-13.36,.84),ring(-17.22,-13.36,.84),lid-.12,lid+.02,WHITE);
        // Louvres on the outer side and aft, and a door with its handle.
        for(const d of [-1,1]){kit.box(-15.9,deck+1.45,z+d*.81,1.5,1.3,.03,GREY);for(let k=0;k<7;k++)kit.box(-15.9,deck+.9+k*.18,z+d*.84,1.38,.05,.03,'#5d686d');}
        kit.box(-17.23,deck+1.6,z,.04,1.6,1.0,GREY);for(let k=0;k<8;k++)kit.box(-17.26,deck+.95+k*.18,z,.03,.05,.9,'#5d686d');
        kit.box(-14.2,deck+.98,z+s*.82,.7,1.75,.03,WHITE);kit.box(-13.95,deck+1.0,z+s*.86,.06,.18,.05,BLACK);
        // The grating: posts, a frame and slats all round, a little open.
        const g=[-16.95,-13.65];
        for(const x of [g[0],(g[0]+g[1])/2,g[1]])for(const d of [-.72,.72])metal.rod([x,lid,z+d],[x,cage,z+d],.04,WHITE,5);
        for(let k=1;k<=6;k++){const y=lid+k*(cage-lid)/6;metal.tube([[g[0],y,z-.72],[g[1],y,z-.72],[g[1],y,z+.72],[g[0],y,z+.72],[g[0],y,z-.72]],.03,WHITE,4);}
        for(let k=0;k<6;k++)metal.rod([g[0]+k*.66,cage,z-.72],[g[0]+k*.66,cage,z+.72],.03,WHITE,4);
        // Two pipes up through it, clamped together and bent aft at the top.
        for(const d of [-.28,.28]){metal.rod([-15.3,lid,z+d],[-15.3,11.3,z+d],.15,'#b9c1c4',12);metal.rod([-15.3,11.2,z+d],[-15.3,11.55,z+d],.17,'#2c3235',12);metal.rod([-15.3,11.5,z+d],[-15.72,11.85,z+d],.16,'#1d2225',12);
          for(const y of [9.3,10.6])metal.place(new T.TorusGeometry(.17,.028,6,16),STEEL,-15.3,y,z+d,Math.PI/2);}
        metal.box(-15.3,10.6,z,.1,.08,.56,STEEL);
        // A ladder up the forward face and a mushroom vent beside it.
        for(const d of [-.22,.22])metal.rod([-11.6,deck,z+d],[-13.35,lid,z+d],.03,WHITE,4);
        for(let k=1;k<9;k++){const t=k/9;metal.rod([mix(-11.6,-13.35,t),mix(deck,lid,t),z-.22],[mix(-11.6,-13.35,t),mix(deck,lid,t),z+.22],.022,WHITE,4);}
        for(const x of [-18.3,-10.9]){kit.drum(x,deck+.28,z,.12,.56,WHITE);kit.ball(x,deck+.6,z,.24,.12,.24,WHITE,10);}
      }
    });
    // Lifebuoys on the rails and the wheelhouse front.
    for(const s of both){
      for(const x of [-11.2,-7.4])lifebuoy(kit,x,TOP+.72,s*5.68,.33,'#e2571e',{rx:0});
      // Twin bollards aft, amidships and on the forecastle.
      for(const [x,z] of [[-18.7,4.5],[-7.6,5.15],[14.9,2.9]]){
        for(const d of [-.22,.22]){metal.drum(x+d,TOP+.22,s*z,.11,.36,BLACK,.10,8);metal.drum(x+d,TOP+.42,s*z,.145,.07,BLACK,.12,8);}
        metal.box(x,TOP+.06,s*z,.78,.06,.34,BLACK);
      }
      // Freeing ports low in the bulwark, the mooring fairleads and the
      // load line and draught marks.
      const skinZ=(x,y,d)=>s*(halfAt(x,y)+d),lie=(x,y)=>Math.atan2(halfAt(x-.4,y)-halfAt(x+.4,y),.8)*s;
      for(const x of [-17,-13,-9,-5,-1,3,7])kit.box(x,TOP+.2,skinZ(x,TOP+.2,.012),.75,.16,.03,SEAL,0,lie(x,TOP+.2));
      for(const x of [-18.4,13.2]){const y=TOP+.55,w=along(x,y);metal.place(new T.TorusGeometry(.19,.05,4,10),SEAL,w,y,skinZ(x,y,.03),0,lie(x,y),0,1.5,1,1);}
      const mid=halfAt(0,.75)+.03;
      metal.place(new T.TorusGeometry(.24,.03,4,16),WHITE,0,.75,s*mid);metal.box(0,.75,s*mid,.66,.055,.02,WHITE);
      for(const x of [-17.6,14.6])for(let k=0;k<6;k++){const y=.15+k*.22;kit.box(along(x,y),y,skinZ(x,y,.02),k%2?.16:.28,.06,.02,WHITE,0,lie(x,y));}
      // The anchor in its pocket: shank and two flukes.
      const az=s*(halfAt(14.2,5.0)+.17);
      metal.rod([13.7,5.32,az],[13.7,4.72,az],.07,BLACK,6);
      for(const d of [-1,1])metal.rod([13.7,4.72,az],[13.7+d*.42,4.98,az],.065,BLACK,6,.025);
      // Backs and legs for the benches aft.
      for(const x of [-16.5,-13.5,-10.5]){kit.box(x,TOP+.82,s*.96,1.8,.34,.07,'#8d6b45',-s*.16);
        for(const d of [-.75,.75]){kit.box(x+d,TOP+.22,s*1.2,.07,.44,.38,SEAL);metal.rod([x+d,TOP+.45,s*.98],[x+d,TOP+.92,s*.93],.025,SEAL,4);}}
      // Aerials and a floodlight on each side of the wheelhouse roof.
      metal.rod([3.6,BRIDGE.roof+.32,s*4.6],[3.5,BRIDGE.roof+2.2,s*4.75],.028,WHITE,4,.012);
      metal.rod([9.2,BRIDGE.roof+.32,s*5.4],[9.2,BRIDGE.roof+.55,s*5.4],.05,SEAL,5);
      kit.box(9.24,BRIDGE.roof+.62,s*5.4,.2,.2,.3,WHITE,0,0,-.3);metal.box(9.36,BRIDGE.roof+.59,s*5.4,.03,.15,.24,'#fff6d0',0,0,-.3);
      kit.ball(4.6,BRIDGE.roof+.5,s*2.4,.2,.18,.2,WHITE,8);
    }
    // A door from the car deck house onto the fore deck, with its rounded sill.
    pipe(kit,[[HOUSE.x1+.02,TOP+.12,-3.1],[HOUSE.x1+.02,TOP+.12,3.1]],.09,SEAL,{steps:0,sides:6});
    // Mast: two legs with cross bars, a yard, the radar and two stays.
    const M=5.2,up=roof+.32;
    // The radar on its own white post, forward and to port.
    metal.rod([8.1,up,-2.9],[8.1,up+1.25,-2.9],.09,WHITE,8);for(const d of [-.35,.35])metal.rod([8.1+d,up,-2.9],[8.1,up+.9,-2.9],.04,WHITE,5);
    kit.drum(8.1,up+1.32,-2.9,.16,.14,WHITE);kit.box(8.1,up+1.48,-2.9,.2,.13,2.1,BLUE);
    for(const s of both){metal.rod([M,up,s*.35],[M,up+4.4,s*.1],.07,WHITE,6);metal.rod([M,up+3.6,0],[M+3.6,up,s*3.2],.015,GREY,3);}
    for(let k=1;k<8;k++)metal.box(M,up+k*.52,0,.06,.05,.62-k*.05,WHITE);
    metal.rod([M,up+3.6,-1.4],[M,up+3.6,1.4],.05,WHITE,6);metal.rod([M,up+4.4,0],[M,up+5.3,0],.03,WHITE,5);
    kit.drum(M,up+5.35,0,.14,.12,WHITE);metal.box(M+.45,up+1.7,0,.9,.08,.5,WHITE);kit.box(M+.75,up+1.9,0,.16,.14,2.0,WHITE);
    kit.ball(8.2,up+.4,2.6,.3,.34,.3,WHITE,10);
    global.SailingBoatDetails.mark('horn',[metal],()=>metal.place(new T.ConeGeometry(.16,.5,10,1,true),STEEL,M+.6,up+.9,.3,0,0,Math.PI/2));
    global.SailingBoatDetails.mark('searchlight',[metal,kit],()=>{metal.drum(9.0,up+.25,0,.06,.5,WHITE);kit.place(new T.CylinderGeometry(.22,.16,.3,14),WHITE,9.05,up+.62,0,0,0,-Math.PI/2);});
    const panes=glass.build(new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.72,roughness:.08,envMapIntensity:1.4,depthWrite:false,side:T.DoubleSide}));
    panes.castShadow=false;panes.name='faaborg-glass';scene.hull.add(panes);
    return {vane:false,staff:[-19.6,TOP+.9,0],ferry:true};
  }

  // Name, route, number and coat of arms on one canvas, laid on the sides.
  function lettering(scene){
    const T=scene.T,canvas=document.createElement('canvas');canvas.width=2048;canvas.height=512;
    const q=canvas.getContext('2d');q.fillStyle='#fbfcfa';q.textBaseline='middle';q.textAlign='center';
    q.font='700 150px Arial, sans-serif';q.fillText('Faaborg - Lyø - Avernakø',1024,96,2040);
    q.font='italic 700 130px Arial, sans-serif';q.fillText('Faaborg III',512,288,1000);
    q.font='700 90px Arial, sans-serif';q.fillText('IMO 9628647',1400,288,640);
    // The town's arms as a plain shield: a red castle over blue water.
    const shield=()=>{q.beginPath();q.moveTo(1820,200);q.lineTo(2040,200);q.lineTo(2040,370);q.quadraticCurveTo(2030,470,1930,508);q.quadraticCurveTo(1830,470,1820,370);q.closePath();};
    shield();q.fillStyle='#f6f6f2';q.fill();q.save();q.clip();
    q.fillStyle='#b52a28';q.fillRect(1855,290,150,100);for(const x of [1850,1905,1960])q.fillRect(x,240,50,60);
    q.fillStyle='#1d4fa8';for(const y of [405,445,485])q.fillRect(1810,y,240,22);q.restore();shield();q.lineWidth=10;q.strokeStyle='#8c2a22';q.stroke();
    const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
    const position=[],uv=[],index=[];
    // Reads from left to right seen from either side; z(x,y) is the surface.
    const decal=(side,x0,x1,y0,y1,[u0,v0,u1,v1],z)=>{
      const b=position.length/3,n=12;
      for(let i=0;i<=n;i++)for(const top of [0,1]){const t=i/n,x=side>0?mix(x0,x1,t):mix(x1,x0,t),y=top?y1:y0;
        position.push(x,y,side*(z(x,y)+.035));uv.push(mix(u0,u1,t)/2048,1-(top?v0:v1)/512);}
      for(let i=0;i<n;i++){const a=b+i*2;index.push(a,a+2,a+1,a+1,a+2,a+3);}
    };
    const hull=(x,y)=>{let a=STERN,b=BOW;for(let i=0;i<20;i++){const c=(a+b)/2;if(along(c,y)<x)a=c;else b=c;}return halfAt((a+b)/2,y);};
    for(const side of [-1,1]){
      decal(side,-14.4,-1.6,4.72,5.88,[0,0,2048,192],hull);
      decal(side,8.4,12.9,4.9,5.7,[20,200,1004,376],hull);
      decal(side,-19.5,-17.0,4.7,5.2,[1076,230,1724,346],hull);
      decal(side,-14.9,-13.7,7.25,8.65,[1810,190,2048,512],()=>5.06);
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const mesh=scene.mesh(g,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-4}),scene.hull);mesh.name='faaborg-name';
  }

  // The visor: the pointed front of the bow that fills the U, hooded on top.
  // It hangs from arms at its top and swings up and forward until it lies
  // level over the forecastle, its front face turned to the sky.
  const PIVOT={x:16.4,y:RAIL+.1};
  function visor(scene,material){
    const T=scene.T,kit=new global.SailingBoatDetails.Kit(T),front=()=>BOW;
    // A shade proud of the cheeks, so that its edge shows when it is shut.
    for(let j=1;j<CUT.length;j++){const u=CUT[j-1],v=CUT[j],color=paint((u+v)/2);strip(kit,u,v,cut,front,color);
      const p=(y,z)=>[along(BOW,y)+.012,y,z],w=y=>Math.min(notch(y),halfAt(BOW,y));kit.quad(p(u,-w(u)),p(u,w(u)),p(v,w(v)),p(v,-w(v)),color);}
    strip(kit,TOP,RAIL,cut,front,WHITE);
    kit.quad([along(BOW,TOP),TOP,-halfAt(BOW,TOP)],[along(BOW,TOP),TOP,halfAt(BOW,TOP)],[BOW,RAIL,halfAt(BOW,RAIL)],[BOW,RAIL,-halfAt(BOW,RAIL)],WHITE);
    // The hood: two sloping sides meeting in a ridge, with the blue band over it.
    const aft=cut(RAIL),eave=(t,side)=>{const xb=mix(aft,BOW,t);return [along(xb,RAIL),RAIL,side*halfAt(xb,RAIL)];},ridge=t=>[mix(along(aft,RAIL)-.5,BOW-.1,t),mix(RAIL+1.0,RAIL+.12,t),0];
    for(let i=0;i<6;i++){const a=i/6,b=(i+1)/6,color=i===2||i===3?BLUE:WHITE;
      kit.quad(eave(a,1),eave(b,1),ridge(b),ridge(a),color);kit.quad(eave(b,-1),eave(a,-1),ridge(a),ridge(b),color);}
    // Inside: the frames that stiffen it.
    for(const y of [2.6,4.2,5.9]){const x=along(cut(y),y)+.25,w=Math.min(notch(y),halfAt(cut(y),y))-.25;kit.box(x,y,0,.12,.18,w*2,INNER);}
    for(const z of [-1.1,1.1])kit.box(along(cut(5),5)+.3,4.6,z,.1,3.4,.1,INNER,0,0,-.3);
    // The arms.
    for(const z of [-1.7,1.7]){kit.box(17.0,RAIL-.35,z,1.7,.3,.26,WHITE);kit.box(17.75,RAIL-1.4,z,.24,2.2,.22,WHITE,0,0,-.1);}
    const group=new T.Group(),mesh=kit.build(material);mesh.position.set(-PIVOT.x,-PIVOT.y,0);group.position.set(PIVOT.x,PIVOT.y,0);group.add(mesh);group.name='faaborg-visor';scene.hull.add(group);
    return group;
  }
  // The visor at a share of its way up.
  function lifted(port,lift){port.rotation.z=lift*1.78;port.position.set(PIVOT.x-lift*.5,PIVOT.y+lift*.7,0);}
  // A small family car, 4.2 m, nose towards +x. White parts take the paint.
  function carShape(T){
    const kit=new global.SailingBoatDetails.Kit(T);
    const {soft}=global.TackCraftKit;
    soft(kit,0,.62,0,4.2,.58,1.74,'#ffffff',{r:.22,seg:3});soft(kit,-.3,1.12,0,2.3,.50,1.62,GLASS,{r:.18,taper:.82,seg:3});soft(kit,-.36,1.37,0,1.75,.11,1.38,'#ffffff',{r:.05,seg:3});
    for(const x of [-1.35,1.35])for(const z of [-.82,.82])kit.place(new T.CylinderGeometry(.33,.33,.22,12),'#121314',x,.33,z,Math.PI/2);
    for(const z of [-.6,.6]){kit.box(2.11,.68,z,.03,.14,.3,'#fff3c4');kit.box(-2.11,.7,z,.03,.14,.26,'#8e1712');}
    return kit.build(null).geometry;
  }
  const PAINTS=['#b8bfc4','#2b3137','#a32822','#2b568f','#e8e8e4','#4f6b4a'],JACKETS=['#b2503c','#33506b','#c39b45'];
  const CARS=40,PEOPLE=30;
  function instances(scene,geometry,count,name,material){
    const mesh=new scene.T.InstancedMesh(geometry,material,count);mesh.count=0;mesh.name=name;mesh.castShadow=true;mesh.frustumCulled=false;scene.scene.add(mesh);return mesh;
  }
  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit;
    // The hull itself is merged into the fittings; this mesh takes the visor.
    const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.45,envMapIntensity:.45,side:T.DoubleSide});
    scene.deckMaterial=material;
    lettering(scene);
    const port=visor(scene,material);scene.hullMesh=port.children[0];
    const plate=(length,half,color)=>{const k=new Kit(T);k.box(0,length/2,0,.1,length,half*2,color);k.box(.08,length/2,0,.02,length,.12,'#d4a92c');for(let y=.35;y<length;y+=.35)k.box(.065,y,0,.03,.05,half*2-.2,'#aab2b2');for(const s of [-1,1])k.box(.1,length/2,s*(half-.07),.14,length,.12,'#d4a92c');return k.build(material);};
    const ramp=new T.Group();ramp.position.set(RAMP.x,FLOOR,0);ramp.add(plate(RAMP.length,RAMP.half,'#2c4437'));ramp.name='faaborg-ramp';scene.hull.add(ramp);
    const flap=plate(RAMP.flap,RAMP.half-.1,'#2c4437');flap.position.y=RAMP.length;ramp.add(flap);
    // The two hydraulic cylinders, seen while the ramp still stands.
    const rams=(()=>{const k=new Kit(T);for(const z of [-.5,.5]){k.box(.3,.55,z,.22,1.1,.22,'#c9d0d2');k.box(.3,1.45,z,.13,.8,.13,STEEL);k.box(.2,1.85,z,.3,.18,.3,GREY);}k.box(.3,.05,0,.3,.2,1.5,DECK);return k.build(material);})();ramp.add(rams);
    const painted=new T.MeshStandardMaterial({vertexColors:true,roughness:.4,metalness:.2,envMapIntensity:.6});
    const cars=instances(scene,carShape(T),CARS,'faaborg-cars',painted);
    const kit=new Kit(T);global.TackFerry.figure(kit,false);const base=kit.build(null).geometry,cloth=new T.MeshStandardMaterial({vertexColors:true,roughness:.85});
    const folk=JACKETS.map((c,i)=>{const g=base.clone(),a=g.attributes.color,tint=new T.Color(c);for(let k=0;k<a.count;k++)if(a.getX(k)>.99&&a.getY(k)>.99&&a.getZ(k)>.99)a.setXYZ(k,tint.r,tint.g,tint.b);return instances(scene,g,PEOPLE,'faaborg-people-'+i,cloth);});
    base.dispose();
    for(let i=0;i<CARS;i++)cars.setColorAt(i,new T.Color('#fff'));
    const lamp=(x,y,z,color)=>{const mesh=scene.mesh(new T.SphereGeometry(.14,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(x,y,z);mesh.visible=false;return mesh;};
    const lamps=[lamp(8.6,BRIDGE.head+.45,BRIDGE.half+.4,'#3dff8b'),lamp(8.6,BRIDGE.head+.45,-BRIDGE.half-.4,'#ff4030'),lamp(5.2,18.3,0,'#fffbe0'),lamp(-19.8,7.5,2,'#fffbe0')];
    const beam=scene.mesh(new T.ConeGeometry(5,60,20,1,true),new T.MeshBasicMaterial({color:'#fff6d0',transparent:true,opacity:.07,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}),scene.hull);
    beam.rotation.z=Math.PI/2-.14;beam.position.set(39,9.4,0);beam.visible=false;
    // The skipper's eyes, for the camera in the wheelhouse.
    const head=new T.Object3D();head.position.set(7.2,BRIDGE.floor+1.85,0);head.rotation.y=Math.PI/2;scene.hull.add(head);scene.helmPerson={head,cap:new T.Object3D(),brim:new T.Object3D(),glasses:new T.Object3D()};
    const f={lit:{ramp:[ramp,port]},rams,ramp,flap,port,cars,folk,lamps,beam,
      // The race, the bow thrusters' jet and the smoke are the ferries' own, shared.
      effects:global.TackFerryEffects?new global.TackFerryEffects(scene):null,time:0,
      detach:()=>{for(const mesh of [cars,...folk]){scene.scene.remove(mesh);mesh.geometry.dispose();mesh.dispose();}painted.dispose();cloth.dispose();scene.ferry?.effects?.dispose();},
      grips:()=>grips(f),frame:(s,mode,fit)=>frame(scene,s,mode,fit),
      // 0 is inside the wheelhouse, -1 the port wing and 1 the starboard wing.
      wing:0,walk:()=>f.wing=f.wing===0?-1:f.wing<0?1:0,
      wingName:()=>f.wing<0?'Bagbords brovinge':f.wing>0?'Styrbords brovinge':null,
      wingView:(camera,s)=>wingView(scene,camera,s)};
    scene.ferry=f;scene.boatRoot.userData.ferry=f;
  }
  // Out on the end of a bridge wing, looking aft and down along her side, as
  // she is seen when she is laid alongside.
  function wingView(scene,camera,s){
    const side=scene.ferry.wing;if(!side)return false;
    const at=(x,y,z)=>scene.hull.localToWorld(scene.V(x,y,z));
    camera.position.copy(at(WING.x,BRIDGE.floor+1.75,side*WING.z));
    camera.up.copy(scene.V(0,1,0));camera.lookAt(at(WING.x-13,3.2,side*(WING.z-.9)));
    if(camera.fov!==68){camera.fov=68;camera.updateProjectionMatrix();}
    return true;
  }
  function grips(f){
    const list=[],add=(part,a,b,r)=>list.push({part,a,b,r});
    add('ramp',[19,3.5,-1.6],[19,3.5,1.6],1.4);
    add('bridge',[7,11.6,-3],[7,11.6,3],1.4);
    add('searchlight',[9,13.3,0],[9.3,13.6,0],.5);add('horn',[5.5,13.9,.3],[6,13.9,.3],.5);
    for(const lamp of f.lamps){const {x,y,z}=lamp.position;add('lights',[x,y-.1,z],[x,y+.1,z],.4);}
    add('motor',[-15.3,7.5,-4.2],[-15.3,11.2,-4.2],1);add('motor',[-15.3,7.5,4.2],[-15.3,11.2,4.2],1);
    add('thruster',[13.5,-.6,-3],[13.5,-.6,3],1);
    add('moor',[13,6.4,-5],[13,6.4,5],.6);
    return list;
  }
  // Her own views: from above, the port from the bow quarter and from the side.
  // Following her and the wheelhouse are the game's own.
  function frame(scene,s,mode,fit){
    if(mode<1||mode>3)return null;
    const V=(x,y,z)=>scene.V(x,y,z),f=V(Math.cos(s.theta),0,-Math.sin(s.theta)),r=V(Math.sin(s.theta),0,Math.cos(s.theta)),base=V(s.x,s.heave||0,-s.y);
    const at=(x,y,z)=>base.clone().addScaledVector(f,x).addScaledVector(r,z).add(V(0,y,0));
    if(mode===1)return {pos:at(-22*fit,95*fit,12),target:at(4,0,0)};
    if(mode===2)return {pos:at(38,13*fit,-19*fit),target:at(15,3.6,0),fov:52};
    return {pos:at(0,13*fit,70*fit),target:at(0,5.6,0)};
  }

  // ---- Cars and people -------------------------------------------------------
  // A point d metres along a row of points, straight on past its end.
  function follow(pts,d){let i=1;for(;i<pts.length-1;i++){const l=pts[i-1].distanceTo(pts[i]);if(d<=l)break;d-=l;}return pts[i-1].clone().lerp(pts[i],Math.max(0,d/(pts[i-1].distanceTo(pts[i])||1)));}
  const long=pts=>pts.slice(1).reduce((sum,p,i)=>sum+p.distanceTo(pts[i]),0);
  function update(scene,s,env){
    const f=scene.ferry,m=s.motor||{},T=scene.T,P=global.TackFerryPeople,F=global.SailingFerry,spec=scene.model.service;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    scene.hull.updateWorldMatrix(true,false);
    const dt=s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;f.effects?.update(scene,s,dt,env);
    const V=(x,y,z)=>new T.Vector3(x,y,z),world=(x,y,z)=>V(x,y,z).applyMatrix4(scene.hull.matrixWorld);
    const b=F.berths(s.boatId).map(b=>({...b,d:Math.hypot(b.x-s.x,b.y-s.y)})).sort((p,q)=>p.d-q.d)[0],near=!!b&&b.d<220,ways=b&&(global.TackFerryPeople.CAR_QUAYS[b.quays||b.id]||global.TackFerryPeople.CAR_QUAYS['faaborg-lyo']);
    const quay=b&&{...b,heading:b.quayHeading};
    const on=([x,y])=>V(x,P.ground(x,-y),-y);
    // The visor lifts first, then the ramp comes down on the quay.
    const open=m.ramp||0,lift=smooth(0,.55,open),lower=smooth(.4,1,open);
    lifted(f.port,lift);
    let down=Math.PI/2+.22;
    if(near&&b.d<12){const hinge=world(RAMP.x,FLOOR,0),reach=RAMP.length+RAMP.flap;let angle=-.2;
      for(let i=0;i<3;i++){const tip=world(RAMP.x+reach*Math.cos(angle),FLOOR,0);angle=Math.asin(Math.max(-.5,Math.min(.5,(P.ground(tip.x,tip.z)+.08-hinge.y)/reach)));}
      down=Math.PI/2-angle;}
    f.ramp.visible=open>.01;f.rams.visible=lower<.04;f.ramp.rotation.z=-lower*down;f.flap.rotation.z=(1-smooth(.6,.95,open))*Math.PI*.97;
    for(const lamp of f.lamps)lamp.visible=!!m.lights;f.beam.visible=!!m.searchlight;

    // Cars: those aboard in their places, the one that drives, and the queue.
    const cars=m.cars||0,trip=m.trips||0;
    const here=m.moored&&open>=.98,unloading=here&&cars>0&&m.lastPort!==m.moored,queue=!near?null:m.lastPort===b.id&&m.waiting?.[b.id]?m.waiting[b.id]:global.SailingAzimuth.crowd(b.id,trip+(m.lastPort&&m.lastPort!==b.id?1:0),scene.model);
    const loading=here&&!unloading&&m.lastPort===m.moored&&queue?.cars>0&&cars<spec.cars;
    const u=unloading||loading?unit((m.exchange||0)/spec.carSeconds):0;
    let n=0;const matrix=new T.Matrix4(),turn=new T.Quaternion(),euler=new T.Euler(),one=V(1,1,1),colours=f.colours||={},colour=c=>colours[c]||=new T.Color(c);
    const put=(at,yaw,pitch,paint,quaternion)=>{if(n>=CARS)return;matrix.compose(at,quaternion||turn.setFromEuler(euler.set(0,yaw,pitch,'YXZ')),one);f.cars.setMatrixAt(n,matrix);f.cars.setColorAt(n,colour(paint));n++;};
    // A car d metres along a way, standing on its two axles.
    const drive=(way,d,paint,back)=>{const p=follow(way,d+1.35),q=follow(way,d-1.35),at=p.clone().add(q).multiplyScalar(.5),v=back?q.sub(p):p.sub(q);v.normalize();put(at,Math.atan2(-v.z,v.x),Math.asin(v.y),paint);};
    const hullTurn=new T.Quaternion().setFromRotationMatrix(scene.hull.matrixWorld),astern=new T.Quaternion().setFromAxisAngle(V(0,1,0),Math.PI);
    // A car keeps one colour from the queue to her place on deck and off again:
    // it goes by the place on deck she takes, and by nothing that changes on the way.
    const paintOf=i=>PAINTS[(i*5)%6];
    const parked=i=>{const q=slot(i);put(world(q.x,FLOOR,q.z),0,0,paintOf(i),hullTurn.clone().multiply(astern));};
    // The way in: from the quay over the ramp, down the middle, into the lane.
    const inWay=(i,from)=>{const q=slot(i),a=f.ramp.rotation.z,reach=RAMP.length+RAMP.flap,tip=world(RAMP.x-Math.sin(a)*reach,FLOOR+Math.cos(a)*reach,0);
      return [...from,tip,world(RAMP.x,FLOOR+.06,0),world(15.6,FLOOR,0),world(11.4,FLOOR,q.z),world(q.x,FLOOR,q.z)];};
    const driven=unloading?cars-1:cars;
    for(let i=0;i<(unloading?cars-1:cars);i++)parked(i);
    if(near&&loading){const way=inWay(driven,[on(ways.road[1]),on(ways.road[0])]),total=long(way);drive(way,1.4+smooth(0,1,u)*(total-1.4),paintOf(driven));}
    if(near&&unloading){const way=inWay(driven,ways.out.map(on)),total=long(way);
      // Out the way it came, turning off the other way from the queue.
      drive(way,(1-smooth(0,1,u))*total,paintOf(driven));}
    else if(unloading)parked(driven);
    if(near&&queue){
      const way=ways.road.map(on),waiting=Math.min(queue.cars,17);
      // The deck is emptied before the queue drives on, so the first in the queue takes place 0.
      const from=ways.from,first=unloading?0:cars;
      for(let k=loading?1:0;k<waiting;k++){const d=from+5.4*(k-(loading?smooth(0,1,u):0)),p=follow(way,d+1.35),q=follow(way,d-1.35),v=q.clone().sub(p).normalize();
        const at=p.add(q).multiplyScalar(.5);at.y=P.ground(at.x,at.z);put(at,Math.atan2(-v.z,v.x),0,paintOf(first+k));}
    }
    f.cars.count=n;f.cars.instanceMatrix.needsUpdate=true;if(f.cars.instanceColor)f.cars.instanceColor.needsUpdate=true;

    // People: aboard on the open decks, and waiting on the quay.
    const count=[0,0,0],person=(at,yaw)=>{const k=(count[0]+count[1]+count[2])%3;if(count[k]>=PEOPLE)return;matrix.compose(at,turn.setFromEuler(euler.set(0,yaw,0)),one);f.folk[k].setMatrixAt(count[k]++,matrix);};
    for(let i=0;i<Math.min(m.passengers||0,48);i++){
      const x=-18.4+(i*3.7)%11.4,z=-3+((i*2.9)%6.0),top=i%6===5;
      person(world(top?-4.8+(i%4):x,top?HOUSE.top:TOP,top?-3+(i*1.3)%6:z),s.theta+i*2.1);
    }
    if(near&&queue){const [fx,fy,dx,dy]=ways.folk;for(let i=0;i<Math.min(queue.passengers,24);i++){const k=i%8,row=Math.floor(i/8)*.55+.1*Math.sin(i*3),at=on([fx+dx*k-dy*row,fy+dy*k+dx*row]);person(at,quay.heading+Math.PI+.4*Math.sin(i));}}
    f.folk.forEach((mesh,k)=>{mesh.count=count[k];mesh.instanceMatrix.needsUpdate=true;});
  }
  global.TackFaaborg3={build,update,fittings,slot,LANES,ROWS,follow};
  Object.assign(global.TackBoatViews??={},{faaborg3:global.TackFaaborg3});
})(globalThis);
