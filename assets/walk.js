/* Going ashore in Faaborg. When the boat lies made fast, the helm steps onto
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
  const BODY=.25,POST=.32,STEP=.75,REACH=2.2,PACE=1.8,BACK=1.0,TURN=2.4,STILL=.25,TAP=260;
  // Heights of what is built out over the water, as harbour-model.js draws it.
  const PLANKS=1.04,PLATFORM=1.05,MOLE=1.35;
  function near(px,py,ax,ay,bx,by){const dx=bx-ax,dy=by-ay,t=clamp(((px-ax)*dx+(py-ay)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(px-ax-t*dx,py-ay-t*dy);}
  function within(points,x,y){let is=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const [a,b]=points[i],[c,d]=points[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)is=!is;}return is;}

  function rules({town,slip,world,tow,landing}){
    // What stands under a foot, or nothing where there is only water or a wall.
    function ground(x,y){
      const port=town.port;if(!port||!town.inside(x,y))return null;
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
      if(town.shore(x,y)<-.15)return landing?.height(x,y)??town.height(x,y);
      for(const [,stone,path,width=stone?1.45:.85,closed] of port.docks){
        if(closed){if(within(path,x,y))return PLATFORM;}
        const half=stone?.65:width/2;
        for(let i=1;i<path.length;i++)if(near(x,y,...path[i-1],...path[i])<=half)return stone?MOLE:PLANKS;
      }
      return null;
    }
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
    return {ground,stand,move};
  }

  // What can be boarded: any boat, told by where she lies and how big she is.
  const hullOf=(s,model)=>({x:s.x,y:s.y,theta:s.theta,length:model.length,beam:model.hullOffsets?2*Math.max(...model.hullOffsets.map(Math.abs))+(model.hullBeam||1):model.beam});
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
      // A little inland of the edge is better than on it, and amidships than at an end.
      const cost=Math.abs(gap-.8)+.08*Math.abs(u);if(best&&cost>=best.cost)continue;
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

  // Hands on the joints while he stands or walks: the same as the one who
  // helps at the launch.
  function figure(){
    const hand=new global.TackLaunchHand(),line={line:{length:0}};
    return (scene,floor,at,turn,time,dt,pace,walked)=>{hand.floor=floor;hand.turn=turn;return hand.shape('stand',{time},dt,pace,walked,at,line);};
  }

  const HINT={board:'W/S går · A/D drejer · træk med musen for at se dig om',near:'Tryk E for at gå om bord'};
  const PANEL='<p class="walk-tip" aria-live="polite"></p><div class="walk-keys">'+
    [['KeyA','◀','Drej til venstre'],['KeyW','▲','Gå frem'],['KeyS','▼','Gå tilbage'],['KeyD','▶','Drej til højre']].map(([code,face,name])=>`<button type="button" data-walk="${code}" aria-label="${name}">${face}</button>`).join('')+
    '</div><button type="button" class="walk-act"><span></span> <kbd>E</kbd></button>';
  const CSS='#walkPanel{position:absolute;left:50%;bottom:calc(14px + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:10px;align-items:center;padding:8px 12px;border-radius:14px;pointer-events:auto;white-space:nowrap;z-index:4}'+
    '#walkPanel[hidden],#walkPanel .walk-keys[hidden],#walkPanel .walk-tip:empty{display:none}#walkPanel p{margin:0;font-size:13px}#walkPanel button{min-height:40px;min-width:40px;touch-action:none}'+
    'body.on-foot #hud>:not(#walkPanel):not(#toast):not(#pauseBadge):not(.topbar){display:none!important}'+
    // Above the dock while he is still aboard.
    'body:not(.on-foot) #walkPanel{bottom:auto;top:96px}@media(max-width:600px){#walkPanel{flex-wrap:wrap;justify-content:center;white-space:normal;width:92vw}}';
  const MOVES={KeyW:'on',ArrowUp:'on',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right'};
  // Keys that still do their work while he is ashore.
  const PASS=new Set(['Escape','Space','Tab','Digit7','Numpad7','Backquote']);

  class Walker{
    constructor(api){
      this.api=api;this.on=false;this.at=null;this.down=new Set();this.tap=null;this.hop=null;this.turn=0;this.look=0;this.tilt=0;this.pace=0;this.walked=0;this.spot=null;this.checked=0;
      this.walk=rules({town:global.SailingTown,slip:global.SailingSlipway,world:global.SailingWorld,tow:global.SailingTow,landing:global.TackFerryLanding});
      const style=document.createElement('style');style.textContent=CSS;document.head.append(style);
      const box=this.box=document.createElement('div');box.id='walkPanel';box.className='glass';box.hidden=true;box.innerHTML=PANEL;document.getElementById('hud').append(box);
      this.tip=box.querySelector('.walk-tip');this.keys=box.querySelector('.walk-keys');this.button=box.querySelector('.walk-act');
      this.button.onclick=()=>{this.act();api.focusSea();};
      for(const b of box.querySelectorAll('[data-walk]')){
        b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture?.(e.pointerId);this.down.add(b.dataset.walk);};
        b.onpointerup=b.onpointercancel=b.onlostpointercapture=()=>this.down.delete(b.dataset.walk);
      }
      // Ahead of the page's own keys, so that nothing aboard moves while he is out.
      global.addEventListener('keydown',e=>this.keyDown(e),true);
      global.addEventListener('keyup',e=>this.keyUp(e),true);
      global.addEventListener('blur',()=>{this.down.clear();this.tap=null;});
    }
    keyDown(e){
      if(e.metaKey||e.ctrlKey||e.altKey||!this.api.ready()||!this.api.keys())return;
      if(!this.on){
        // Aboard, E keeps its own work. Only a short tap takes him ashore.
        if(e.code==='KeyE'&&!e.repeat&&this.spot&&this.api.free())this.tap=performance.now();
        return;
      }
      if(PASS.has(e.code)||e.key==='?'||/^F\d/.test(e.code))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(e.code==='KeyE'){if(!e.repeat)this.act();}else if(MOVES[e.code])this.down.add(e.code);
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
      const boat=this.boat();
      if(canBoard(boat,this.at.x,this.at.y))this.board(boat);
      else this.api.toast('Gå hen til båden for at gå om bord',3);
    }
    helm(){const s=this.state,m=global.SailingBoats.get(s.boatId);return {x:s.x-Math.cos(s.theta)*m.length*.2,y:s.y-Math.sin(s.theta)*m.length*.2,h:(s.heave||0)+m.deckY};}
    stepAshore(spot){
      const s=this.state,from=this.helm();
      this.on=true;this.boatId=s.boatId;this.time=s.time;this.seat={x:s.x,y:s.y};this.down.clear();this.pace=this.walked=this.look=this.tilt=0;this.eye=null;
      this.at={x:spot.x,y:spot.y,h:spot.h};this.turn=Math.atan2(spot.y-s.y,spot.x-s.x);
      this.hop={from,to:{...this.at},k:0,ashore:true};
      this.api.leave();document.body.classList.add('on-foot');this.show();
    }
    // Aboard the boat that is given: today his own, later any that lies here.
    board(boat){
      if(!canBoard(boat,this.at.x,this.at.y))return false;
      this.down.clear();this.hop={from:{...this.at},to:this.helm(),k:0,ashore:false};this.turn=Math.atan2(boat.y-this.at.y,boat.x-this.at.x);return true;
    }
    reset(){
      if(this.group)this.group.visible=false;
      if(this.hidden){this.hidden.visible=true;this.hidden=null;}
      this.on=false;this.hop=null;this.down.clear();this.spot=null;this.tap=null;this.cameraOn=false;document.body.classList.remove('on-foot');this.box.hidden=true;
    }
    show(){
      const boat=this.on&&!this.hop,close=boat&&canBoard(this.boat(),this.at.x,this.at.y),text=this.api.setText;
      this.box.hidden=this.on?false:!this.spot;this.keys.hidden=!this.on;
      text(this.tip,!this.on?'':close?HINT.near:HINT.board);
      this.button.hidden=this.on&&!close;text(this.button.firstChild,this.on?'Gå om bord':'Gå i land');
    }
    // Once a picture, before the boat is drawn.
    frame(scene,s,dt,active,now=performance.now()){
      if(scene!==this.scene){this.scene=scene;this.group=null;this.hidden=null;}
      if(!this.on){
        // Whether one can get ashore is looked at a few times a second.
        if(now-this.checked<250)return;this.checked=now;
        const spot=this.api.ready()&&this.api.free()&&this.api.keys()&&moored(this.state)&&global.SailingTown.inside(s.x,s.y)?landingSpot(this.walk,this.boat(),this.state.tow):null;
        const fresh=spot&&!this.spot;this.spot=spot;
        if(fresh&&!this.told){this.told=true;this.api.toast('Båden er fortøjet. Tryk kort på E for at gå i land',4);}
        if(!spot)this.told&&=moored(this.state);
        this.show();return;
      }
      // A new voyage or another boat: he is at her helm again.
      const jumped=Math.hypot(s.x-this.seat.x,s.y-this.seat.y)>60;
      if(!this.api.ready()||s.boatId!==this.boatId||s.time<this.time-1||jumped){this.reset();return;}
      this.time=s.time;this.seat={x:s.x,y:s.y};
      if(!active)dt=0;
      let pace=0;
      if(this.hop){
        const h=this.hop;h.k=Math.min(1,h.k+dt/.9);if(!h.ashore)h.to=this.helm();
        if(h.k>=1){this.hop=null;if(!h.ashore){this.reset();this.api.toast('Du er om bord igen',2.5);return;}}
        pace=1.2;this.walked+=dt*pace;
      }else{
        const down=name=>[...this.down].some(code=>MOVES[code]===name);
        this.turn=wrap(this.turn+(down('left')-down('right'))*TURN*dt);
        const way=down('on')?PACE:down('back')?-BACK:0;
        if(way){
          const to=this.walk.move(this.at,Math.cos(this.turn)*way*dt,Math.sin(this.turn)*way*dt,this.state.tow),gone=Math.hypot(to.x-this.at.x,to.y-this.at.y);
          this.at=to;this.walked+=gone;pace=dt?gone/dt:0;
          // Walking on, the eyes come round behind him again.
          const keep=Math.exp(-dt*1.6);this.look*=keep;this.tilt*=keep;
        }
      }
      this.pace+=(pace-this.pace)*(1-Math.exp(-dt*9));
      this.draw(scene,s,dt);this.show();
    }
    // Where he is this instant, also on the way over the side.
    place(){
      const h=this.hop;if(!h)return this.at;
      const k=h.k*h.k*(3-2*h.k),mix=(a,b)=>a+(b-a)*k;
      return {x:mix(h.from.x,h.to.x),y:mix(h.from.y,h.to.y),h:mix(h.from.h,h.to.h)+.35*Math.sin(Math.PI*k)};
    }
    // His own figure, made as the crew of the boats are, standing in the world.
    build(scene){
      const keep=[scene.person,scene.sailor];scene.buildSailor();
      this.person=scene.person;this.group=scene.sailor;this.group.name='walker';[scene.person,scene.sailor]=keep;
      this.person.torso.material.color?.set('#e77948');scene.scene.add(this.group);this.shape=figure();this.built=scene.boatId;
    }
    draw(scene,s,dt){
      if(!this.group||this.built!==scene.boatId){this.group?.removeFromParent();this.build(scene);}
      const at=this.place(),floor=(x,y)=>this.hop?at.h:this.walk.ground(x,y)??at.h;
      this.group.visible=true;this.group.position.set(at.x,at.h,-at.y);this.group.rotation.set(0,this.turn,0);
      scene.posePerson(this.person,this.shape(scene,floor,at,this.turn,s.time,dt||.016,this.hop?0:this.pace,this.walked));
    }
    // After the boat is posed: nobody stands at her helm while he is ashore.
    hide(scene){
      if(!this.on)return;
      const person=[scene.helmPerson,scene.person].find(p=>p?.belt),group=person?.belt.parent;
      if(group&&group!==this.group){this.hidden=group;group.visible=false;}
    }
    // The eyes follow him, from behind and a little above. Nearer where a house
    // would come between.
    camera(scene,s,dt,look){
      if(!this.on)return false;
      // Dragging turns the eyes and they stay, until he walks on.
      if(look){
        if(look.held){this.look=wrap(this.look+look.yaw-(this.lookLast?.[0]??look.yaw));this.tilt=clamp(this.tilt+look.pitch-(this.lookLast?.[1]??look.pitch),-.45,.9);this.lookLast=[look.yaw,look.pitch];}
        else this.lookLast=null;
        look.settle(dt);
      }
      const at=this.place(),{camera}=scene,town=global.SailingTown,bearing=this.turn-this.look,rise=clamp(.33+this.tilt,-.05,1.25),reach=5.2;
      const head=scene.V(at.x,at.h+1.45,-at.y),back=k=>scene.V(at.x-Math.cos(bearing)*Math.cos(rise)*reach*k,at.h+1.45+Math.sin(rise)*reach*k,-(at.y-Math.sin(bearing)*Math.cos(rise)*reach*k));
      let free=1;for(let k=.15;k<=1.001;k+=.085){const p=back(k);if(town.roof(p.x,-p.z)>p.y-.2){free=Math.max(.12,k-.1);break;}}
      const eye=back(free);eye.y=Math.max(eye.y,.6,(this.walk.ground(eye.x,-eye.z)??-9)+.5);
      if(!this.eye){this.eye=camera.position.clone();this.aim=head.clone();}
      const ease=1-Math.exp(-dt*7);this.eye.lerp(eye,ease);this.aim.lerp(head,1-Math.exp(-dt*12));
      camera.position.copy(this.eye);camera.up.set(0,1,0);camera.lookAt(this.aim);
      if(camera.fov!==55){camera.fov=55;camera.updateProjectionMatrix();}
      // The boat's own camera starts afresh when he is back.
      scene.cameraMode=-1;scene.sky.position.copy(scene.boatRoot.position);return true;
    }
  }
  const api={rules,hullOf,hullGap,canBoard,landingSpot,moored,REACH,Walker};
  global.TackWalk=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
})(typeof globalThis!=='undefined'?globalThis:this);
