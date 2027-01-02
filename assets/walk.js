/* Going ashore in the harbours. When the boat lies made fast, the helm steps onto
 * the quay or jetty, walks about on foot and steps aboard again. Pure client
 * side: the boat stays where the simulation has her. SI units, world x east,
 * y north.
 *
 * The rules (where one can stand, how close one must be) come first and know
 * nothing of the page, so that they can be tried in node. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
  // How thick he is, how high he can step, and how far from a hull he can reach.
  const BODY=.25,POST=.32,STEP=.8,REACH=2.2,STILL=.25,TAP=260;
  // Metres a second on foot: about 5 km/h walking and 18 km/h running. Backing is slower.
  const WALK={on:1.4,back:1.0,side:1.4},RUN={on:5,back:2.5,side:4.2};
  // Heights of what is built out over the water, as harbour-model.js draws it.
  const PLANKS=1.04,FLOATING=.55,PLATFORM=1.05,MOLE=1.35;
  // The small island landings are drawn lower (harbours.js).
  const LOW_PLANKS=.75,LOW_MOLE=.72;
  // How far from its jetties a harbour still counts, and how steeply the ground
  // climbs to a jetty that stands above the shore it starts on.
  const AROUND=60,RAMP=1.5,SLOPE=.6,CELL=32;
  function near(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,t=clamp(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(px-ax-t*dx,py-ay-t*dy);}
  function within(points,x,y){let is=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)is=!is;}return is;}

  function rules({town,slip,world,tow,landing,ports,villages}){
    // Every harbour of the chart, by its own data. The page's lists are complete
    // only after its last script, so they are read when first asked for.
    let reaches=null,houses=null;
    function harbours(){
      return reaches||=(ports||global.SeaChart?.ports||[]).map(port=>{
        const x=port.cx??port.x,y=port.cy??port.y,r=port.radius||80;
        const xs=[x-r,x+r],ys=[y-r,y+r];
        for(const d of port.docks||[])for(const [u,v] of d[2]){xs.push(u-AROUND,u+AROUND);ys.push(v-AROUND,v+AROUND);}
        return {port,x,y,r,minX:Math.min(...xs),maxX:Math.max(...xs),minY:Math.min(...ys),maxY:Math.max(...ys)};
      });
    }
    // The harbour one is in here, or nothing out at sea and far along the coast.
    function harbour(x,y){
      if(town.port&&town.inside(x,y))return town.port;
      let best=null,least=Infinity;
      for(const h of harbours()){
        if(x<h.minX||x>h.maxX||y<h.minY||y>h.maxY)continue;
        let off=Math.hypot(x-h.x,y-h.y)-h.r;
        for(const [,,path] of h.port.docks||[])for(let i=1;i<path.length;i++)off=Math.min(off,near(x,y,...path[i-1],...path[i])-AROUND);
        if(off<=0&&off<least){least=off;best=h.port;}
      }
      return best;
    }
    // The land under a point, or nothing over water.
    function land(x,y){
      const p=town.port;
      // Within Faaborg's streets the town's own ground counts. Its rim is not a shore.
      if(p&&Math.hypot(x-p.cx,y-p.cy)<(town.REACH??300)-.5)return town.shore(x,y)<-.15?landing?.height(x,y)??town.height(x,y):null;
      // Only a land whose box holds the point can hold it. Asking every land of
      // the sea around, as the waves do, is far too slow for a foot.
      for(const i of world.ISLANDS){
        if(x<i.minX||x>i.maxX||y<i.minY||y>i.maxY)continue;
        const q=world.islandSample(i,x,y);
        if(q.distance<-.15)return landing?.height(x,y)??world.shownHeight(x,y,q.height);
      }
      return null;
    }
    // A harbour's jetties with the box each one fills, ramp and all.
    const boxes=new WeakMap();
    function jetties(port){
      let list=boxes.get(port);
      if(!list)boxes.set(port,list=port.docks.map(d=>{
        const xs=d[2].map(p=>p[0]),ys=d[2].map(p=>p[1]),by=RAMP+Math.max(1,(d[3]||1.45)/2);
        return {d,minX:Math.min(...xs)-by,maxX:Math.max(...xs)+by,minY:Math.min(...ys)-by,maxY:Math.max(...ys)+by};
      }));
      return list;
    }
    // What stands under a foot, or nothing where there is only water or a wall.
    function ground(x,y){
      const port=harbour(x,y);if(!port)return null;
      if(slip){
        const {u,v}=slip.local(x,y),j=slip.jetty;
        if(u>0&&u<slip.end&&Math.abs(v)<slip.wall.at+slip.wall.half+.1){
          // The ramp, down to where it goes under. The walls stand in the way.
          if(Math.abs(v)<slip.half-.1){const h=slip.height(x,y);return h>.15?h:null;}
          return null;
        }
        // The jetty along the ramp, with three steps down from the quay.
        if(u>0&&u<=j.to&&Math.abs(v-j.at)<=j.half-.05)return u>.62?j.deck:slip.top-(slip.top-j.deck)/3*(1+Math.floor(u/.62*2));
      }
      // The highest of the land and the jetties, and beside a jetty the shore
      // climbs up to it.
      const low=port.scale!==1;let deck=-Infinity,ramp=-Infinity;
      for(const {d,minX,maxX,minY,maxY} of jetties(port)){
        if(x<minX||x>maxX||y<minY||y>maxY)continue;
        const [,stone,path,width=stone?1.45:.85,closed,floating]=d;
        const high=stone?(low?LOW_MOLE:MOLE):low?LOW_PLANKS:floating?FLOATING:PLANKS;
        if(closed&&!low&&within(path,x,y))deck=Math.max(deck,PLATFORM);
        const half=stone?.65:width/2;
        for(let i=1;i<path.length;i++){
          const gap=near(x,y,...path[i-1],...path[i])-half;
          if(gap<=0)deck=Math.max(deck,high);else if(gap<RAMP)ramp=Math.max(ramp,high-gap*SLOPE);
        }
      }
      const on=land(x,y);
      if(deck>-Infinity)return Math.max(deck,on??deck);
      return on===null?null:Math.max(on,ramp);
    }
    // The houses of the other harbours and villages: the top of the one over a
    // point, or nothing. Faaborg's own are the town's to tell of.
    function house(x,y,margin){
      if(!houses){
        houses=new Map();
        const put=(list,cx,cy,base)=>{for(const [,,,eaves,angle,...parts] of list||[])for(let k=0;k<parts.length;k+=4){
          const q={x:cx+parts[k],y:cy+parts[k+1],c:Math.cos(angle),s:Math.sin(angle),l:parts[k+2]/2,w:parts[k+3]/2,top:base+eaves/10+.42*Math.min(parts[k+2],parts[k+3])};
          const r=Math.hypot(q.l,q.w)+1;
          for(let i=Math.floor((q.x-r)/CELL);i<=Math.floor((q.x+r)/CELL);i++)for(let j=Math.floor((q.y-r)/CELL);j<=Math.floor((q.y+r)/CELL);j++){
            const key=i*65536+j;if(!houses.has(key))houses.set(key,[]);houses.get(key).push(q);
          }
        }};
        for(const {port,x:cx,y:cy} of harbours())if(port!==town.port){put(port.buildings,cx,cy,port.deck??1.3);put(port.town,cx,cy,port.deck??1.3);}
        for(const village of villages||global.IslandTowns||[])put(village.houses,0,0,1.5);
      }
      let top=-Infinity;
      for(const q of houses.get(Math.floor(x/CELL)*65536+Math.floor(y/CELL))||[]){
        const dx=x-q.x,dy=y-q.y;
        if(Math.abs(dx*q.c+dy*q.s)<q.l+margin&&Math.abs(dy*q.c-dx*q.s)<q.w+margin)top=Math.max(top,q.top);
      }
      return top;
    }
    const roof=(x,y)=>Math.max(town.roof(x,y),house(x,y,.4));
    // Car and trailer, where the boat came by road.
    function vehicle(x,y,rig){
      const C=tow?.CAR;if(!rig||!C)return false;
      const box=(q,from,to,half)=>{if(!q)return false;const dx=x-q.x,dy=y-q.y,c=Math.cos(q.theta),s=Math.sin(q.theta),u=dx*c+dy*s,v=dy*c-dx*s;return u>from-BODY&&u<to+BODY&&Math.abs(v)<half+BODY;};
      return box(rig.car,-C.rear,C.wheelbase+C.front,C.width/2)||box(rig.trailer,-2.5,3.5,1.1);
    }
    // May he stand here? Returns the height under him, or null.
    function stand(x,y,rig){
      const h=ground(x,y);if(h===null)return null;
      // Both feet are on it, not just the middle of him.
      for(const [a,b] of [[.14,0],[-.14,0],[0,.14],[0,-.14]])if(ground(x+a,y+b)===null)return null;
      // Houses, parked cars, benches, poles, trunks and people.
      if(town.hit({p:{x,y,theta:0},from:-BODY,to:BODY,half:BODY})>0)return null;
      if(!(town.port&&town.inside(x,y))&&house(x,y,BODY)>-Infinity)return null;
      for(const q of world?.mooringsNear(x,y)||[])if(q.what==='bollard'&&Math.hypot(q.x-x,q.y-y)<POST-1e-6)return null;
      if(vehicle(x,y,rig))return null;
      return h;
    }
    // One move of his, in short steps. Against something he slides along it, and
    // round what is small, such as a bollard.
    function move(at,dx,dy,rig){
      const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.12));let {x,y,h}=at;
      for(let i=0;i<n;i++){
        let moved=false;
        for(const turn of [0,.5,-.5,1,-1,1.35,-1.35]){
          const k=Math.cos(turn),c=k*Math.cos(turn),q=k*Math.sin(turn);let tx=x+(dx*c-dy*q)/n,ty=y+(dx*q+dy*c)/n;
          // A bollard is round: he is let off to the side of it.
          for(const post of world?.mooringsNear(tx,ty)||[]){const d=Math.hypot(tx-post.x,ty-post.y);if(post.what==='bollard'&&d<POST&&d>.001){tx=post.x+(tx-post.x)/d*POST;ty=post.y+(ty-post.y)/d*POST;}}
          // Pushed straight back is no way on.
          if(Math.hypot(tx-x,ty-y)<.25*Math.hypot(dx,dy)/n)continue;
          const z=stand(tx,ty,rig);
          if(z===null||Math.abs(z-h)>STEP)continue;x=tx;y=ty;h=z;moved=true;break;
        }
        if(!moved)break;
      }
      return {x,y,h};
    }
    return {ground,stand,move,harbour,roof};
  }

  // What can be boarded: any boat, told by where she lies and how big she is.
  // Where along her he steps over the side: the middle of her open cockpit, from
  // the card. A guess a fifth aft of the middle put him in the Sportsfisker's
  // saloon, and he went ashore through its side.
  const stepX=model=>model.cockpit?(model.cockpit.minX+model.cockpit.maxX)/2:-model.length*.2;
  const hullOf=(s,model)=>({x:s.x,y:s.y,theta:s.theta,length:model.length,step:stepX(model),beam:model.hullOffsets?2*Math.max(...model.hullOffsets.map(Math.abs))+(model.hullBeam||1):model.beam});
  // Metres from a point to the side of a hull, seen from above.
  function hullGap(boat,x,y){
    const c=Math.cos(boat.theta),s=Math.sin(boat.theta),dx=x-boat.x,dy=y-boat.y,u=dx*c+dy*s,v=dy*c-dx*s,half=boat.length/2,beam=boat.beam/2;
    // The bow narrows to a point.
    const wide=beam*clamp((half-u)/(boat.length*.35),.15,1);
    return Math.hypot(Math.max(0,Math.abs(u)-half),Math.max(0,Math.abs(v)-wide));
  }
  const canBoard=(boat,x,y)=>hullGap(boat,x,y)<=REACH;
  // Where to step ashore from her: the nearest footing beside the hull.
  function landingSpot(walk,boat,rig){
    const c=Math.cos(boat.theta),s=Math.sin(boat.theta),half=boat.length/2;let best=null;
    for(let u=-half-1;u<=half+1;u+=.5)for(let v=-boat.beam/2-REACH;v<=boat.beam/2+REACH;v+=.25){
      const x=boat.x+u*c-v*s,y=boat.y+u*s+v*c,gap=hullGap(boat,x,y);if(gap<.3||gap>REACH-.2)continue;
      // A little inland of the edge is better than on it, and abreast of where he
      // steps over the side than further along.
      const cost=Math.abs(gap-.8)+.08*Math.abs(u-(boat.step??0));if(best&&cost>=best.cost)continue;
      const h=walk.stand(x,y,rig);if(h!==null)best={x,y,h,cost};
    }
    return best;
  }
  // Made fast, and lying still.
  function moored(s){
    if(!s||s.capsized||s.recovering||Math.hypot(s.vx||0,s.vy||0)>STILL)return false;
    if(s.motor?.moored)return true;const b=s.gear?.berth;
    return !!b&&b.off==null&&(b.phase==='fast'||b.lines?.length>=4&&b.time>20);
  }

  // The boat he can step into from where he stands: his own, or one asleep,
  // whichever hull is nearest. His own has no id and wins a draw.
  function boardable(own,others,x,y){
    let best=canBoard(own,x,y)?own:null;
    for(const boat of others)if(canBoard(boat,x,y)&&(!best||hullGap(boat,x,y)<hullGap(best,x,y)))best=boat;
    return best;
  }
  // The sleepers of the harbour, measured as his own boat is.
  const asleep=(sleepers,port,boats)=>port&&sleepers?sleepers.of(port).map(b=>({...hullOf(b,boats.get(b.id)),id:b.id,row:b.row,port})):[];
  // In multiplayer: harbours whose boats changed since the last picture, and how
  // long he may wait at a boat's side for the host's word.
  const stale=new Set(),ASK=6000;
  // His joints: standing, walking or running, forward, back or to the side.
  // `pace` is in m/s, `step` counts strides and `way` is where he is going, as an
  // angle left of where his body points.
  function gait({pace,step,way,time,under}){
    const {body,mix,smooth}=global.TackCraftKit,up={x:0,y:1,z:0},spot=(a,b,lift=0)=>({x:a,y:.06+under(a,b)+lift,z:b});
    let pelvis={x:0,y:.995+.004*Math.sin(time*1.7),z:0},feet=[spot(.05,.13),spot(-.04,-.13)],hands=[{x:.06,y:.84,z:.26},{x:.04,y:.84,z:-.26}],bow=.02,elbow={x:-.55,y:-.7,z:0},down=.05;
    if(pace>.2){
      const {stride,duty,run}=strideOf(pace,way),ahead=Math.cos(way),left=Math.sin(way),p=step%1,reach=duty*stride/2;
      // A foot stands while the body passes over it, and swings through in the air.
      feet=[0,.5].map((o,i)=>{const f=(p+o)%1,q=(f-duty)/(1-duty),[a,lift]=f<duty?[mix(reach,-reach,f/duty),0]:[mix(-reach,reach,smooth(0,1,q)),mix(.10,.34,run)*Math.sin(Math.PI*q)];
        return spot(a*ahead,(i?-1:1)*mix(.15,.10,Math.abs(ahead))-a*left,lift);});
      // Walking the hips are highest over the foot; running they are lowest there.
      pelvis={x:0,y:mix(.974+.024*Math.cos((p-.3)*4*Math.PI),.93+.06*Math.abs(Math.sin(2*Math.PI*(p-duty/2))),run),z:0};
      bow=mix(.05+.02*pace,.24,run);
      const swing=Math.cos(p*2*Math.PI)*Math.abs(ahead);
      hands=[-1,1].map((k,i)=>({x:mix(.05,.12,run)+k*swing*mix(.24,.32,run),y:mix(.85+.06*Math.abs(swing),1.14-.10*k*swing,run),z:(i?-1:1)*mix(.25,.23,run)}));
      elbow={x:mix(-.55,-1,run),y:mix(-.7,-.25,run),z:0};down=.05+.1*run;
    }
    const pose=body({pelvis,up,feet,hands,bow,lookDown:down,elbow,spread:.28});pose.side=0;pose.bootPitch=[0,0];return pose;
  }
  // How long a stride (two steps) is, and how much of it a foot is down.
  function strideOf(pace,way){
    const {clamp,mix,smooth}=global.TackCraftKit,run=smooth(2,3.6,pace);
    return {run,duty:mix(.6,.3,run),stride:mix(mix(.44,clamp(.75+.25*pace,.8,1.28),Math.abs(Math.cos(way))),clamp(1.5+.3*pace,2.2,3),run)};
  }
  // Over the side and up, `k` from 0 at the helm to 1 standing ashore; boarding
  // runs it backwards. Distances are metres along the way from the helm, and the
  // rail, the edge of the quay and the spot stand at sR, sE and sL on it. D is
  // the height of the deck and Q of the quay. Returns where he is and his joints.
  function climb(k,{D,Q,sR,sE,sL}){
    // His legs reach about LEG from the hips. From a low boat to a high quay he
    // cannot stand up onto it: he pushes up on his arms with his waist at the
    // edge and brings a knee up, as filmed; the foot left behind comes with him.
    const {body,mix,smooth}=global.TackCraftKit,rail=D+.25,top=Math.max(rail,Q),LEG=.9;
    // When, hips, right foot, left foot, hands and how far he bends.
    const keys=[
      [0,[0,D+.98],[0,D+.06],[0,D+.06],[.06,D+.84],.02],
      // To the rail.
      [.28,[sR-.25,D+.90],[sR-.10,D+.06],[sR-.38,D+.06],[sR-.10,D+.92],.14],
      // A foot up on the rail or tube, and the hands on the edge of the quay.
      [.45,[sR-.08,D+.93],[sR,rail+.06],[sR-.36,D+.06],[sE+.12,Q+.08],.55],
      // Pushing up.
      [.62,[sR+.12,Math.min(top+.68,rail+.06+LEG)],[sR,rail+.06],[sR-.08,D+.40],[sE+.16,Q+.06],.62],
      // The other foot onto the quay, and up after it.
      [.78,[sE-.02,Q+.66],[sR+.06,rail+.08],[sE+.18,Q+.06],[sE+.30,Q+.42],.52],
      [.90,[sE+.24,Q+.87],[sE+.30,Q+.06],[sE+.20,Q+.06],[sE+.34,Q+.82],.20],
      [1,[sL,Q+.995],[sL+.05,Q+.06],[sL-.04,Q+.06],[sL+.06,Q+.84],.02]];
    let i=1;while(i<keys.length-1&&k>keys[i][0])i++;
    const a=keys[i-1],b=keys[i],u=smooth(0,1,(k-a[0])/(b[0]-a[0])),at=n=>[mix(a[n][0],b[n][0],u),mix(a[n][1],b[n][1],u)];
    const [s,hips]=at(1),h=hips-.95,own=(point,z,lift=0)=>({x:point[0]-s,y:point[1]-h+lift,z});
    // A foot that moves is lifted over what lies between.
    const foot=(n,z)=>{const f=own(at(n),z,Math.hypot(b[n][0]-a[n][0],b[n][1]-a[n][1])>.08?.14*Math.sin(Math.PI*u):0),far=Math.hypot(f.x,f.y-.95);
      if(far>LEG){f.x*=LEG/far;f.y=.95+(f.y-.95)*LEG/far;}return f;};
    const bend=mix(a[5],b[5],u),hand=at(4);
    const pose=body({pelvis:{x:0,y:.95,z:0},up:{x:0,y:1,z:0},feet:[foot(2,.13),foot(3,-.13)],hands:[own(hand,.22),own(hand,-.22)],bow:bend,lookDown:.1+bend*.5,spread:.3});
    pose.side=0;pose.bootPitch=[0,0];return {s,h,pose};
  }
  // After a boat is posed: nobody sits at the helm while its helm is ashore.
  // That holds for one's own boat and for those of other players.
  function unmanned(scene,s){
    const person=[scene.helmPerson,scene.person].find(p=>p?.belt),group=person?.belt.parent;
    if(scene.unmanned&&(!s?.ashore||scene.unmanned!==group)){scene.unmanned.visible=true;scene.unmanned=null;}
    if(s?.ashore&&group&&group.name!=='walker'){scene.unmanned=group;group.visible=false;}
  }

  const HINT={board:'WASD går · Shift løber · træk med musen for at dreje',near:'Tryk E for at gå om bord'};
  const PANEL='<p class="walk-tip" aria-live="polite"></p><div class="walk-keys">'+
    [['KeyA','◀','Træd til venstre'],['KeyW','▲','Gå frem'],['KeyS','▼','Gå tilbage'],['KeyD','▶','Træd til højre']].map(([code,face,name])=>`<button type="button" data-walk="${code}" aria-label="${name}">${face}</button>`).join('')+
    '<button type="button" class="walk-run" aria-pressed="false">Løb</button></div><button type="button" class="walk-act"><span></span> <kbd>E</kbd></button>';
  const CSS='#walkPanel{position:absolute;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:14px;pointer-events:auto;white-space:nowrap;z-index:4}'+
    '#walkPanel[hidden],#walkPanel .walk-keys[hidden],#walkPanel .walk-tip:empty{display:none}#walkPanel p{margin:0;font-size:13px}#walkPanel kbd{margin-left:4px;padding:0 6px;border:1px solid #ffffff55;border-radius:5px;font:inherit;font-size:12px}#walkPanel button{background:#ffffff14;color:inherit;border:1px solid #ffffff33;border-radius:9px;padding:0 12px;font:inherit;cursor:pointer;min-height:40px;min-width:40px;touch-action:none}#walkPanel .walk-run[aria-pressed=true]{background:#e77948;color:#fff}'+
    'body.on-foot #hud>:not(#walkPanel):not(#toast):not(#pauseBadge):not(.topbar){display:none!important}'+
    // On foot what he is told stands above his keys, not behind them.
    'body.on-foot #hud .toast{bottom:calc(76px + env(safe-area-inset-bottom))!important}'+
    // Above the dock while he is still aboard.
    'body:not(.on-foot) #walkPanel{bottom:auto;top:96px}@media(max-width:600px){#walkPanel{flex-wrap:wrap;justify-content:center;white-space:normal;width:92vw}}';
  const MOVES={KeyW:'on',ArrowUp:'on',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
  // Keys that still do their work while he is ashore.
  const PASS=new Set(['Escape','Space','Tab','Digit7','Numpad7','Backquote']),SHIFT=new Set(['ShiftLeft','ShiftRight']);

  // A figure on foot, made as the crew of the boats are, standing in the world.
  // With a look chosen in multiplayer it is that person in that colour.
  function figure(scene,look){
    const keep=[scene.person,scene.sailor];scene.buildSailor();
    const person=scene.person,group=scene.sailor;group.name='walker';[scene.person,scene.sailor]=keep;
    if(look){const [who,tint]=look.split(':');global.TackCharacterView.dress(scene,person,who,+tint);}
    // The detailed Laser vest is a group of its own; it is orange already.
    else person.torso.material?.color?.set('#e77948');
    scene.scene.add(group);return {person,group,scene,look,built:scene.boatId,pace:0,step:0};
  }
  // `at` is where he stands, `under` the floor below each foot.
  function pose(fig,at,{face,pace,step,way=0,time},floor){
    const {scene,person,group}=fig;
    group.visible=true;group.position.set(at.x,at.h,-at.y);group.rotation.set(0,face,0);
    // The floor under each foot: his x is forward and z to the right.
    const c=Math.cos(face),q=Math.sin(face),under=(a,b)=>clamp(floor(at.x+a*c+b*q,at.y+a*q-b*c)-at.h,-.22,.22);
    let body=at.pose??gait({pace,step,way,time,under});
    if(person.build)body=global.TackCharacterView.fit(person,body);
    scene.posePerson(person,body);
  }
  // What other players are told of him: where, which way, how fast and the stride.
  const told=(at,face,pace,step)=>[at.x,at.y,at.h,face,pace,step%1].map(v=>Math.round(v*100)/100);
  // The other players' sailors who are ashore, drawn where they say they are.
  class Others{
    constructor(walk){this.walk=walk;this.figures=new Map();}
    draw(scene,fleet,dt){
      const seen=new Set();
      for(const [id,s] of fleet?.inWorld?fleet.boats:[]){
        const f=s.foot;if(id===fleet.id||!s.ashore||!f)continue;
        const [x,y,h,face,pace,step]=f;
        if(Math.hypot(x-scene.camera.position.x,y+scene.camera.position.z)>250)continue;
        const look=global.TackCharacterView.look(fleet.players.find(p=>p.id===id));
        let fig=this.figures.get(id);
        if(fig&&(fig.scene!==scene||fig.look!==look)){fig.group.removeFromParent();fig=null;}
        if(!fig){fig=figure(scene,look);fig.at={x,y,h};fig.face=face;fig.step=step;this.figures.set(id,fig);}
        // Twenty words a second arrive: he is let glide between them.
        const k=1-Math.exp(-dt*12),at=fig.at;at.x+=(x-at.x)*k;at.y+=(y-at.y)*k;at.h+=(h-at.h)*k;fig.face=wrap(fig.face+wrap(face-fig.face)*k);
        fig.pace+=(pace-fig.pace)*k;if(fig.pace>.2)fig.step+=fig.pace*dt/strideOf(fig.pace,0).stride;
        pose(fig,at,{face:fig.face,pace:fig.pace,step:fig.step,time:s.time},(px,py)=>this.walk.ground(px,py)??at.h);
        seen.add(id);
      }
      for(const [id,fig] of this.figures)if(!seen.has(id)){fig.group.removeFromParent();this.figures.delete(id);}
    }
  }

  // The walker's keys are heard before any other part of the page: this file is
  // loaded ahead of them, so that nothing aboard moves while he is out.
  let current=null;
  if(global.addEventListener){
    global.addEventListener('keydown',e=>current?.keyDown(e),true);
    global.addEventListener('keyup',e=>current?.keyUp(e),true);
    global.addEventListener('blur',()=>{if(current){current.down.clear();current.tap=null;}});
  }

  class Walker{
    constructor(api){
      this.api=api;this.on=false;this.at=null;this.down=new Set();this.tap=null;this.hop=null;this.turn=0;this.face=0;this.tilt=0;this.pace=0;this.step=0;this.way=0;this.ahead=0;this.side=0;this.running=false;this.spot=null;this.checked=0;
      this.walk=rules({town:global.SailingTown,slip:global.SailingSlipway,world:global.SailingWorld,tow:global.SailingTow,landing:global.TackFerryLanding});
      const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
      const box=this.box=document.createElement('div');box.id='walkPanel';box.className='glass';box.hidden=true;box.innerHTML=PANEL;document.getElementById('hud').append(box);
      this.tip=box.querySelector('.walk-tip');this.keys=box.querySelector('.walk-keys');this.button=box.querySelector('.walk-act');
      this.button.onclick=()=>{this.act();api.focusSea();};
      for(const b of box.querySelectorAll('[data-walk]')){
        b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);this.down.add(b.dataset.walk);};
        b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>this.down.delete(b.dataset.walk);
      }
      this.sprint=box.querySelector('.walk-run');
      this.sprint.onclick=()=>{this.running=!this.running;this.sprint.setAttribute('aria-pressed',this.running);api.focusSea();};
      this.others=new Others(this.walk);current=this;
    }
    keyDown(e){
      if(e.metaKey||e.ctrlKey||e.altKey||!this.api.ready()||!this.api.keys())return;
      if(!this.on){
        // With the harbour's tools open (H), E is the one for going ashore.
        if(e.code==='KeyE'&&this.spot&&(global.TackKeyGroups?.now?.letter==='H'||document.querySelector('#gearFold:not([hidden]) [data-tool="ashore"]'))){
          e.preventDefault();e.stopImmediatePropagation();this.tap=null;
          if(!e.repeat&&this.api.free())this.act();
          return;
        }
        // Aboard, E keeps its own work. Only a short tap takes him ashore.
        if(e.code==='KeyE'&&!e.repeat&&this.spot&&this.api.free())this.tap=performance.now();
        return;
      }
      if(PASS.has(e.code)||e.key==='?'||/^F\d/.test(e.code))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.code==='KeyE'){if(!e.repeat)this.act();}else if(MOVES[e.code]||SHIFT.has(e.code))this.down.add(e.code);
    }
    keyUp(e){
      this.down.delete(e.code);
      if(e.code!=='KeyE')return;
      const from=this.tap;this.tap=null;
      if(from!==null&&!this.on&&this.spot&&performance.now()-from<TAP&&this.api.ready()&&this.api.free())this.act();
    }
    get state(){return this.api.state();}
    boat(){const s=this.state;return hullOf(s,global.SailingBoats.get(s.boatId));}
    // The one key: ashore from the helm, or aboard when close.
    act(){
      if(this.hop)return;
      if(!this.on){if(this.spot)this.stepAshore(this.spot);return;}
      const boat=this.within();
      if(!boat)this.api.toast('Gå hen til båden for at gå om bord',3);
      else this.board(boat);
    }
    within(){return boardable(this.boat(),asleep(global.TackSleepers,this.walk.harbour(this.at.x,this.at.y),global.SailingBoats),this.at.x,this.at.y);}
    // The deck where he steps off or on: of the boat given, or of his own.
    helm(boat){const s=boat?.id?boat:this.state,m=global.SailingBoats.get(boat?.id||this.state.boatId),x=stepX(m);return {x:s.x+Math.cos(s.theta)*x,y:s.y+Math.sin(s.theta)*x,h:(s.heave||0)+m.deckY};}
    stepAshore(spot){
      const s=this.state,from=this.helm();
      this.on=true;this.boatId=s.boatId;this.time=s.time;this.seat={x:s.x,y:s.y};this.down.clear();this.pace=this.step=this.way=this.ahead=this.side=this.tilt=0;this.eye=this.lookLast=null;s.ashore=true;
      this.at={x:spot.x,y:spot.y,h:spot.h};this.turn=this.face=Math.atan2(spot.y-s.y,spot.x-s.x);
      this.hop={k:0,ashore:true};
      this.api.leave();document.body.classList.add('on-foot');this.show();
    }
    // Aboard the boat that is given: his own, or any that lies here asleep.
    board(boat){
      if(!canBoard(boat,this.at.x,this.at.y))return false;
      this.down.clear();this.hop={k:0,ashore:false,other:boat.id?boat:null};this.turn=this.face=Math.atan2(boat.y-this.at.y,boat.x-this.at.x);this.ahead=this.side=0;return true;
    }
    reset(){
      if(this.group)this.group.visible=false;
      delete this.state?.ashore;delete this.state?.foot;
      this.on=false;this.hop=null;this.down.clear();this.spot=null;this.tap=null;this.cameraOn=false;document.body.classList.remove('on-foot');this.box.hidden=true;
    }
    // Into a boat that lay asleep: she is his now, made fast where she lay, and
    // the one he came in stays where he left her, asleep in her place.
    take(boat){
      // With others, the host says who has her. Meanwhile he waits on her deck.
      const lobby=global.FriVindLobby;
      if(lobby?.fleet?.session){
        // Taken by another while he climbed: her place in the harbour holds another boat.
        if(!boat.port.boats?.includes(boat.row)){this.api.toast('En anden nåede at tage båden.',4);return;}
        if(!lobby.take?.(boat,global.TackSleepers.times(boat.port,boat.row))){this.api.toast('En anden båd kan kun tages under fri sejlads',3);return;}
        this.hop={k:1,ashore:false,other:boat,waiting:true,asked:performance.now()};
        return;
      }
      const s=this.state,port=boat.port,left={id:s.boatId,x:s.x,y:s.y,theta:s.theta};
      this.reset();
      global.TackSleepers.swap(port,boat.row,left);
      this.api.take(boat);
      const held=global.SailingGear.holdFast(this.state);if(held)global.TackGear.order('berth',true);
      this.scene?.harbourScene?.refresh(port);
      this.api.toast('Du er om bord i '+global.SailingBoats.get(boat.id).name+(held?'. Kast los, når du vil sejle':''),4);
    }
    // The host gave him the boat he asked for. His own comes with the next
    // picture from the host, and then he is at her helm (frame).
    granted(take){
      if(this.hop?.waiting){this.hop.waiting='granted';this.hop.take=take;}
      this.api.toast('Du er om bord i '+global.SailingBoats.get(take.id).name+'. Kast los, når du vil sejle',4);
    }
    // Someone else was quicker, or the host said no: he stands on the quay again.
    refused(text){
      if(this.hop?.waiting!==true)return false;
      this.hop=null;this.api.toast(text,4);return true;
    }
    show(){
      const afoot=this.on&&!this.hop,close=afoot?this.within():null,text=this.api.setText;
      const name=close?.id?' i '+global.SailingBoats.get(close.id).name:'';
      this.box.hidden=this.on?false:!this.spot;this.keys.hidden=!this.on;
      text(this.tip,!this.on?'':close?HINT.near+name:HINT.board);
      this.button.hidden=this.on&&!close;text(this.button.firstChild,this.on?'Gå om bord'+name:'Gå i land');
    }
    // Once a picture, before the boat is drawn.
    frame(scene,s,dt,active,now=performance.now()){
      this.others.draw(scene,global.FriVindLobby?.fleet,dt);
      if(scene!==this.scene){this.scene=scene;this.fig=null;this.group=null;}
      if(stale.size&&scene.harbourScene){for(const port of stale)scene.harbourScene.refresh(port);stale.clear();}
      // Told to the physics, and by way of the controls to other players. `s` is
      // the boat as drawn; the state itself may be replaced by the host's picture.
      const boats=[s,this.state].filter(Boolean);
      for(const boat of boats)if(this.on)boat.ashore=true;else if(boat.ashore){delete boat.ashore;delete boat.foot;}
      if(!this.on){
        // Whether one can get ashore is looked at a few times a second.
        if(now-this.checked<250)return;this.checked=now;
        const spot=this.api.ready()&&this.api.free()&&this.api.keys()&&moored(this.state)&&this.walk.harbour(s.x,s.y)?landingSpot(this.walk,this.boat(),this.state.tow):null;
        const fresh=spot&&!this.spot;this.spot=spot;
        if(fresh&&!this.told){this.told=true;this.api.toast('Båden er fortøjet. Gå i land: kort tryk på E, eller H og så E',4);}
        if(!spot)this.told&&=moored(this.state);
        this.show();return;
      }
      // A new voyage or another boat: he is at her helm again.
      const jumped=Math.hypot(s.x-this.seat.x,s.y-this.seat.y)>60;
      if(!this.api.ready()||s.boatId!==this.boatId||s.time<this.time-1||jumped){this.reset();return;}
      this.time=s.time;this.seat={x:s.x,y:s.y};
      if(!active)dt=0;
      let pace=0,gone=0,way=0;
      if(this.hop){
        const h=this.hop;h.k=Math.min(1,h.k+dt/(h.ashore?2.3:2));
        if(h.waiting){
          // The host was asked for her and has not answered: he steps back on the quay.
          if(h.waiting===true&&performance.now()-h.asked>ASK){this.hop=null;this.api.toast('Værten svarede ikke. Prøv igen',3);}
          // Given a boat of his own kind, only her place tells that she has come.
          else if(h.take&&(Math.hypot(s.x-h.take.x,s.y-h.take.y)<2||performance.now()-h.asked>2*ASK)){this.reset();return;}
        }else if(h.k>=1){
          this.hop=null;
          // The other boat is taken when this picture is done with the one he had.
          if(!h.ashore){if(h.other)queueMicrotask(()=>this.take(h.other));else{this.reset();this.api.toast('Du er om bord igen',2.5);}return;}
        }
        // He faces the quay on the way out, and keeps facing it on the way down.
        if(this.hop)this.face=this.climbing().face;
      }else{
        const down=name=>[...this.down].some(code=>MOVES[code]===name),run=this.running||[...this.down].some(code=>SHIFT.has(code)),speed=run?RUN:WALK;
        let on=down('on')-down('back'),left=down('left')-down('right');const length=Math.hypot(on,left)||1;on/=length;left/=length;
        const soon=1-Math.exp(-dt*9);this.ahead+=(on*(on>0?speed.on:speed.back)-this.ahead)*soon;this.side+=(left*speed.side-this.side)*soon;
        const fast=Math.hypot(this.ahead,this.side);let lean=0;
        if(fast>.05){
          const c=Math.cos(this.turn),q=Math.sin(this.turn),to=this.walk.move(this.at,(c*this.ahead-q*this.side)*dt,(q*this.ahead+c*this.side)*dt,this.state.tow);
          gone=Math.hypot(to.x-this.at.x,to.y-this.at.y);this.at=to;pace=dt?gone/dt:0;
          // Walking he sidesteps; running to the side, his body turns that way.
          if(this.ahead>-.1)lean=Math.atan2(this.side,Math.max(0,this.ahead))*global.TackCraftKit.smooth(2.2,3.4,fast);
        }
        this.face=wrap(this.face+wrap(this.turn+lean-this.face)*soon);
        way=fast>.05?wrap(this.turn+Math.atan2(this.side,this.ahead)-this.face):0;
      }
      if(gone){this.way=way;this.step+=gone/strideOf(pace,way).stride;}
      this.pace+=(pace-this.pace)*(1-Math.exp(-dt*9));
      this.draw(scene,s,dt);this.show();
      // On the way over the side others only see the helm gone.
      const foot=this.hop?null:told(this.at,this.face,this.pace,this.step);
      for(const boat of boats)if(foot)boat.foot=foot;else delete boat.foot;
    }
    // Where he is this instant, also on the way over the side.
    place(){
      return this.hop?this.climbing():this.at;
    }
    // The way over the side just now, as the boat lies: helm, rail, edge, spot.
    climbing(){
      const other=this.hop.other,from=this.helm(other),to=this.at,boat=other||this.boat(),dx=to.x-from.x,dy=to.y-from.y,sL=Math.hypot(dx,dy)||1,ux=dx/sL,uy=dy/sL;
      let sR=.3;while(sR<sL&&hullGap(boat,from.x+ux*sR,from.y+uy*sR)<=0)sR+=.1;
      let sE=sR;while(sE<sL&&this.walk.ground(from.x+ux*sE,from.y+uy*sE)===null)sE+=.1;
      const {s,h,pose}=climb(this.hop.ashore?this.hop.k:1-this.hop.k,{D:from.h,Q:to.h,sR,sE,sL});
      return {x:from.x+ux*s,y:from.y+uy*s,h,pose,face:Math.atan2(uy,ux)};
    }
    // His own figure.
    draw(scene,s,dt){
      const look=scene.look||null;
      if(!this.fig||this.fig.built!==scene.boatId||this.fig.look!==look){this.group?.removeFromParent();this.fig=figure(scene,look);this.group=this.fig.group;}
      const at=this.place();
      pose(this.fig,at,{face:this.face,pace:this.pace,step:this.step,way:this.way,time:s.time},(x,y)=>this.walk.ground(x,y)??at.h);
    }
    // Dragging turns him, and the eyes with him; up and down only the eyes.
    camera(scene,s,dt,look){
      if(!this.on)return false;
      if(look){
        if(look.held){
          if(this.lookLast&&!this.hop){this.turn=wrap(this.turn-wrap(look.yaw-this.lookLast[0]));this.tilt=clamp(this.tilt+look.pitch-this.lookLast[1],-.45,.9);}
          this.lookLast=[look.yaw,look.pitch];
        }else this.lookLast=null;
        look.settle(dt);
      }
      const at=this.place(),{camera}=scene,rise=clamp(.33+this.tilt,-.05,1.25),reach=5.2;
      const head=scene.V(at.x,at.h+1.45,-at.y);
      // Coming ashore the eyes glide over from the boat's camera.
      if(!this.eye){this.eye=camera.position.clone();this.aim=head.clone();this.glide=0;this.free=1;}
      this.aim.lerp(head,1-Math.exp(-dt*14));this.glide=Math.min(1,this.glide+dt/.8);
      // While he climbs, the eyes move to the side, where the step is seen.
      const bearing=this.turn+(this.hop?.9*Math.sin(Math.PI*this.hop.k):0);
      const back=k=>scene.V(this.aim.x-Math.cos(bearing)*Math.cos(rise)*reach*k,this.aim.y+Math.sin(rise)*reach*k,this.aim.z+Math.sin(bearing)*Math.cos(rise)*reach*k);
      let free=1;for(let k=.15;k<=1.001;k+=.085){const p=back(k);if(this.walk.roof(p.x,-p.z)>p.y-.2){free=Math.max(.12,k-.1);break;}}
      // In at once before a wall, out again gently.
      this.free=free<this.free?free:this.free+(free-this.free)*(1-Math.exp(-dt*5));
      const eye=back(this.free);eye.y=Math.max(eye.y,.6,(this.walk.ground(eye.x,-eye.z)??-9)+.5);
      const g=this.glide*this.glide*(3-2*this.glide);
      camera.position.copy(this.eye).lerp(eye,g);camera.up.set(0,1,0);camera.lookAt(this.aim);
      if(camera.fov!==55){camera.fov=55;camera.updateProjectionMatrix();}
      // The boat's own camera starts afresh when he is back.
      scene.cameraMode=-1;scene.sky.position.copy(scene.boatRoot.position);return true;
    }
  }
  // The room's takes of sleeping boats (live-rooms.js), done here too in turn.
  function follow(list,me){
    for(const {take,port} of global.TackSleepers?.follow(list)||[]){
      stale.add(port);
      if(take.by===me)current?.granted(take);
    }
  }
  const refused=text=>!!current?.refused(text);
  const api={follow,refused,Others,rules,hullOf,hullGap,canBoard,boardable,asleep,landingSpot,moored,unmanned,gait,climb,strideOf,REACH,WALK,RUN,Walker};
  global.TackWalk=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
