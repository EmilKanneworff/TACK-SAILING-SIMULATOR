/* Starting on land: the pickup backs the trailer down the slipway, the boat
   slides off, and the helm is handed over. Keys, words, panel, cameras and
   sound of that. What moves is worked out in simulation/tow.js. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
  const DEG=Math.PI/180,VIEWS=['Bag bilen','Oppefra','Bakkamera','Fra broen'];
  const has=id=>!!global.SailingTow?.TRAILERS[id];
  const metres=x=>(Math.max(0,x)).toFixed(1).replace('.',',')+' m';
  const STEPS=['Løsn surringer','Bak ned','Håndbremse','Løsn strop','Båden glider ud','Gå om bord'];
  const PANEL=`
<ol class="launch-steps">${STEPS.map(s=>'<li><span>'+s+'</span></li>').join('')}</ol>
<div class="launch-row">
  <svg class="launch-plan" viewBox="-11 -20 22 20" role="img" aria-label="Bil og trailer set fra oven, med vandet øverst">
    <g class="slip"></g>
    <g class="trailer"><path d="M0-7.6 1.1-1V2.4H-1.1V-1Z"/><path class="boat" d="M0-6.7Q1.3-4.4 1.3-2V2.6H-1.3V-2Q-1.3-4.4 0-6.7Z"/></g>
    <g class="car"><rect x="-.95" y="-4.14" width="1.9" height="5.35" rx=".5"/><path class="glass" d="M-.75-2.9H.75L.65-2H-.65Z"/></g>
  </svg>
  <div class="launch-now"><b></b><p></p>
    <button type="button" class="launch-act"><kbd>E</kbd> <span></span><i></i></button>
  </div>
  <div class="launch-depth" role="meter" aria-label="Hvor meget båden flyder" aria-valuemin="0" aria-valuemax="100"><div><i></i></div><span></span></div>
  <div class="launch-keys">
    <button type="button" data-do="brake" aria-pressed="true">Håndbremse <kbd>Mellemrum</kbd></button>
    <button type="button" data-do="view"><span></span> <kbd>C</kbd></button>
    <button type="button" data-do="again">Prøv igen <kbd>R</kbd></button>
    <button type="button" data-do="skip">Spring over</button>
  </div>
</div>
<div class="launch-drive"><button type="button" data-hold="ArrowLeft" aria-label="Styr til venstre. Hold nede">←</button><button type="button" data-hold="ArrowRight" aria-label="Styr til højre. Hold nede">→</button><button type="button" data-hold="ArrowDown">↓ Bak</button><button type="button" data-hold="ArrowUp">↑ Frem</button></div>`;

  class Launch{
    static has=has;
    constructor(api){
      this.api=api;this.view=0;this.past=false;this.fetched=null;this.ask={act:false};this.park=true;this.blend=0;
      const box=this.box=document.createElement('section');box.id='launchPanel';box.className='glass';box.hidden=true;box.setAttribute('aria-label','Søsætning');box.innerHTML=PANEL;document.getElementById('hud').append(box);
      const q=s=>box.querySelector(s);this.el={steps:[...box.querySelectorAll('.launch-steps li')],title:q('.launch-now b'),text:q('.launch-now p'),act:q('.launch-act'),actText:q('.launch-act span'),ring:q('.launch-act i'),
        car:q('.car'),trailer:q('.trailer'),boat:q('.boat'),slip:q('.slip'),depth:q('.launch-depth'),level:q('.launch-depth i'),load:q('.launch-depth span'),brake:q('[data-do=brake]'),view:q('[data-do=view] span')};
      for(const b of box.querySelectorAll('[data-hold]'))api.holdKey(b,b.dataset.hold);
      const does={brake:()=>this.brake(),view:()=>this.turnView(),again:()=>api.restart(),skip:()=>this.skip()};
      for(const b of box.querySelectorAll('[data-do]'))b.onclick=()=>{does[b.dataset.do]();api.focusSea();};
      this.el.act.onclick=()=>{this.act();api.focusSea();};
      this.choice();this.drawSlip();
    }
    // The choice on the start page, for the boats that have a trailer.
    choice(){
      const row=this.row=document.createElement('div');row.className='intro-difficulty intro-launch';row.hidden=true;
      row.innerHTML='<label for="introLaunch">Fri sejlads begynder</label><select id="introLaunch" aria-describedby="introLaunchHelp"><option value="water">På vandet</option><option value="land">På land med bil og trailer</option></select><small id="introLaunchHelp"></small>';
      document.querySelector('.intro-difficulty').after(row);this.select=row.querySelector('select');this.help=row.querySelector('small');
      this.select.onchange=()=>this.api.choose(this.select.value);
    }
    syncChoice(boat,value){
      this.row.hidden=!has(boat);if(this.select.value!==value)this.select.value=value;
      this.api.setText(this.help,value==='land'?'Du bakker traileren ned ad rampen i Faaborg og sætter båden i vandet. Du kan altid springe over.':'Båden ligger klar på vandet.');
    }
    get state(){return this.api.state();}
    // On land until the helm is taken over.
    get on(){const t=this.state?.tow;return !!t&&!t.aboard;}
    begin(state,difficulty){
      const start=has(state.boatId)&&(this.api.wanted()||this.fetched===state.boatId)&&!this.past;this.past=false;this.blend=0;this.park=true;this.ask.act=false;
      if(!start)return false;
      global.SailingTow.begin(state,state.boatId,{difficulty});return true;
    }
    brake(on=!this.park){
      if(on&&Math.abs(this.state.tow.car.speed)>.6){this.api.toast('Stop bilen først',2);return;}
      this.park=on;
    }
    act(){this.ask.act=true;this.api.wake();}
    turnView(){this.view=(this.view+1)%VIEWS.length;this.api.camera();}
    // Past the harbour, straight to the water.
    skip(){this.past=true;this.fetched=null;this.api.restart();}
    // From the water, by the button under Havn: the car comes with the trailer.
    // It lasts until this boat floats, and the choice on the start page stays.
    fromLand(){this.fetched=this.state.boatId;this.api.restart();}
    // Returns true when the key belongs to the driver.
    key(code){
      if(!this.on)return false;
      if(code==='Space')this.brake();else if(code==='KeyE')this.act();else if(code==='KeyC')this.turnView();
      else return /^(Digit|Numpad)[0123]$/.test(code)||['KeyQ','KeyX','KeyZ','KeyN','KeyM','KeyL','KeyO','KeyT','KeyF','KeyY','KeyU','KeyI','KeyP','KeyJ','KeyK'].includes(code);
      return true;
    }
    control(drive,steer){
      const t=this.state?.tow;if(!t)return undefined;
      // Pulling away lets the hand brake off.
      if(drive&&this.park&&!t.work)this.park=false;
      const ask={drive,steer,park:this.park,act:this.ask.act};this.ask.act=false;
      // At the helm the bow line comes off as soon as the lever is moved.
      if(t.aboard&&t.line.on&&Math.abs(this.state.motor?.order||0)>.1){ask.act=true;this.api.toast('Linen er kastet los. Bak ud med ↓',4);}
      return ask;
    }
    // What to do now: which step, what is asked for, and why.
    now(){
      const s=this.state,t=s.tow,n=global.SailingTow.next(s),easy=this.api.easy(),deep=t.share<(t.deep?.42:.32);t.deep=deep;
      if(t.work)return {lashings:[0,'Surringerne løsnes','De to stropper holder agterenden nede.'],strap:[3,'Stroppen løsnes','Linen er i hånden.'],board:[5,'Går om bord','Linen holder båden ved broen.']}[t.work.id];
      if(t.car.stalled)return [1,'Vand i motoren','Bilen er kørt for langt ud. Tryk Prøv igen.',1];
      if(t.lashed&&place(t).u<-4)return [0,'Løsn surringerne','Gør det, mens bilen står stille på det tørre.'];
      if(t.lashed)return [0,'Surringerne sidder på','Båden kan ikke flyde fri. Stop, og løsn dem.',1];
      if(t.strap.on){
        if(t.blocked==='jackknife')return [1,'Traileren har knækket','Kør frem med ↑, til den er lige igen.',1];
        if(t.blocked==='bump')return [1,'Traileren rører kanten','Kør lidt frem med ↑, og ret op.',1];
        if(!deep)return [1,'Bak ned ad rampen',this.park&&place(t).u>8?'For lidt vand. Båden hviler stadig på rullerne. Bak længere ud.':easy?'Hold ↓. Traileren holder sig selv lige. Ret med ← og →.':'Hold ↓. Traileren svinger modsat bilen. Små ryk med rattet.'];
        if(!this.park)return [2,'Dybt nok. Træk håndbremsen','Slip ↓, og tryk Mellemrum.'];
        return [3,'Løsn stroppen','Agterenden flyder. Bilen holder.'];
      }
      if(t.stage==='afloat')return [5,'Gå om bord','Båden ligger i line ved broen.'];
      if(n?.why==='shallow')return [4,'Båden hænger på rullerne','For lidt vand. Bak længere ud med ↓.',1];
      return [4,'Båden glider ud','Den bliver skubbet fri af traileren.'];
    }
    update(){
      const s=this.state,t=s?.tow,on=this.on,body=document.body.classList;body.toggle('on-land',on);if(this.box.hidden===on)this.box.hidden=!on;if(s&&!on)this.fetched=null;
      this.api.setText(this.el.view,VIEWS[this.view]);
      if(!on)return;
      const set=this.api.setText,e=this.el,[step,title,text,warn]=this.now(),n=global.SailingTow.next(s);
      set(e.title,title);set(e.text,text);e.title.classList.toggle('warn',!!warn);
      e.steps.forEach((li,i)=>{li.className=i<step?'done':i===step?'now':'';});
      const label={lashings:'Løsn surringer',strap:'Løsn strop',board:'Gå om bord'}[n?.id];
      e.act.hidden=!label;e.act.disabled=!n?.ok&&!t.work;set(e.actText,t.work?'Arbejder …':label||'');e.act.classList.toggle('ready',!!n?.ok&&!t.work&&(n.id!=='strap'||t.share<.42));
      e.ring.style.width=t.work?100*(1-t.work.left/t.work.whole)+'%':'0';
      e.brake.setAttribute('aria-pressed',String(this.park));
      const share=clamp(t.share,0,1);e.level.style.height=100*(1-share)+'%';e.depth.classList.toggle('deep',share<.32);e.depth.setAttribute('aria-valuenow',String(Math.round(100-share*100)));
      set(e.load,t.depth<=0?'På land':'Vand '+metres(t.depth));
      const put=(node,p,on)=>{const at=global.SailingSlipway.local(p.x,p.y),turn=(p.theta-global.SailingSlipway.heading)/DEG;node.setAttribute('transform',`translate(${at.v.toFixed(2)} ${(-at.u).toFixed(2)}) rotate(${(180-turn).toFixed(1)})`);};
      put(e.car,t.car);put(e.trailer,t.trailer);
      e.boat.style.visibility=t.strap.on?'':'hidden';
      const middle=-global.SailingSlipway.local(t.trailer.x,t.trailer.y).u;e.slip.parentNode.setAttribute('viewBox','-11 '+(middle-8).toFixed(1)+' 22 21');
    }
    drawSlip(){
      const S=global.SailingSlipway,w=S.wall,j=S.jetty;
      this.el.slip.innerHTML=`<path class="water" d="M-15-60H15V0H-15Z"/><path class="ground" d="M-15 0H15V60H-15Z"/><path class="ramp" d="M${-S.half} 0H${S.half}V${-S.waterline}H${-S.half}Z"/><path class="ramp under" d="M${-S.half} ${-S.waterline}H${S.half}V${-S.end}H${-S.half}Z"/><path class="wall" d="M${-w.at} 0V${-w.to}M${w.at} 0V${-w.to}"/><path class="jetty" d="M${j.at-j.half} ${-j.from}H${j.at+j.half}V${-j.to}H${j.at-j.half}Z"/>`;
    }
    // Words for the notice line at the top.
    advice(){const [,title,text,warn]=this.now();return [title,text,!!warn];}
    notices(){
      const t=this.state?.tow;if(!t?.notice||t.aboard)return;
      const words={moving:'Stop bilen først',brake:'Træk håndbremsen først med Mellemrum',bump:'Traileren ramte kanten',jackknife:'Traileren har knækket. Kør frem',stalled:'Der kom vand i motoren',shallow:'For lidt vand'}[t.notice];
      if(words)this.api.toast(words,3);
    }

    // The cameras of the driver. While the boat is handed over, the view glides
    // from the car to her own.
    frame(scene,s,dt,mode,fit){
      const t=s.tow;if(!t)return null;
      if(t.aboard){if(this.blend>=1)return null;this.blend=Math.min(1,this.blend+dt/2.6);}else this.blend=0;
      const land=this.look(scene,t,s,fit);if(!t.aboard)return land;
      const own=global.TackCraftCamera.frame(scene,s,dt,mode===4?0:mode,fit);if(!own)return null;
      // It looks at the boat first, and passes well above the car and the jetty.
      const k=smooth(0,1,this.blend),on=smooth(0,.55,this.blend),pos=land.pos.lerp(own.pos,k);pos.y+=3*Math.sin(Math.PI*k);return {pos,target:land.target.lerp(own.target,on),fov:mix(land.fov,own.fov,k),rigid:own.rigid&&k>.98};
    }
    look(scene,t,s,fit){
      const S=global.SailingSlipway,V=(x,y,z)=>scene.V(x,y,z),car=t.car,p=t.trailer,at=(q,x,z,up)=>V(q.x+x*Math.cos(q.theta)+z*Math.sin(q.theta),q.heave+up,-(q.y+x*Math.sin(q.theta)-z*Math.cos(q.theta)));
      const off=clamp(Math.hypot(s.x-p.x,s.y-p.y)-2,0,18),slip=(u,v,z)=>{const w=S.world(u,v);return V(w.x,z,-w.y);};
      if(this.view===1){const mid=at(p,2,0,0).lerp(V(s.x,0,-s.y),smooth(1,8,off)*.6),h=27*fit;return {pos:mid.clone().add(slip(-7,0,0)).sub(slip(0,0,0)).add(V(0,h,0)),target:mid.add(slip(-3.5,0,0)).sub(slip(0,0,0)),fov:48};}
      // Over the stern of the trailer, and from the roof of the car once the boat is loose.
      if(this.view===2)return t.strap.on?{pos:at(p,-4.6,0,2.5),target:at(p,-15,0,-1.6),fov:70}:{pos:at(car,-1.4,0,2.75),target:V(s.x,s.heave+.6,-s.y),fov:58};
      if(this.view===3){const b=slip(clamp(S.local(p.x,p.y).u,2,22)+1,0,0);return {pos:slip(16+off*.35,11.5*fit,3.1),target:b.lerp(V(s.x,0,-s.y),.5).add(V(0,-.6,0)),fov:52};}
      // Over the bonnet, looking down the ramp past the car and the boat.
      const eye=at(car,11.5*fit,3.4,6.4*fit),aim=at(p,4.2,0,-1.5).lerp(V(s.x,-1.2,-s.y),smooth(1,9,off)*.5);
      return {pos:eye,target:aim,fov:50};
    }

    // Car, trailer and slipway in the harbour.
    draw(scene,s){
      if(scene.craft?.person)scene.sailor.visible=!s?.tow||!!s.tow.aboard;
      const M=global.TackTow;if(!M)return;const T=scene.T;
      if(this.scene!==scene){this.scene=scene;const slip=M.slip(T);scene.scene.add(slip.group);this.models=null;}
      const t=s?.tow;if(!t){if(this.models)for(const m of Object.values(this.models))(m.group||m.mesh).visible=false;return;}
      if(!this.models||this.models.id!==t.id){
        const car=M.car(T),trailer=M.trailer(T,t.id),line=M.line(T);this.models={car,trailer,line};Object.defineProperty(this.models,'id',{value:t.id});
        for(const m of [car.group,trailer.group,line.mesh])scene.scene.add(m);
      }
      const {car,trailer,line}=this.models,put=(g,p)=>{g.visible=true;g.position.set(p.x,p.heave,-p.y);g.rotation.set(p.heel,p.theta,p.pitch,'YZX');};
      put(car.group,t.car);put(trailer.group,t.trailer);
      car.set({steer:t.car.steer,spin:[t.car.front,t.car.front,t.car.spin,t.car.spin],brake:t.car.brake,reverse:t.car.gear<0,lights:true,pitch:t.car.nod,roll:0,driver:true});
      const R=global.SailingTow.TRAILERS[t.id],eye=global.SailingTow.into(t.trailer,global.SailingTow.at(s,{...R.eye,z:0}));
      trailer.set({spin:t.trailer.roll,rollers:t.rollers,winch:t.winch,brake:t.car.brake,lights:true,lashed:t.lashed,strap:t.strap.on?{from:[R.winch.x,R.winch.y,0],to:[eye.x,eye.y,eye.z],slack:t.strap.pull<20?.04:0}:null,jockey:false});
      line.mesh.visible=t.line.on;if(t.line.on){const S=global.SailingSlipway,j=S.jetty,c=S.world(j.to-.35,j.at-j.half+.12),e=global.SailingTow.at(s,{...R.eye,z:0}),d=Math.hypot(c.x-e.x,c.y-e.y);line.set([c.x,j.deck+(t.aboard?.12:.95),-c.y],[e.x,e.z,-e.y],clamp((t.line.length-d)/Math.max(1,d),.01,.5));}
    }
    sound(ctx,master,volume){
      const t=this.state?.tow,running=t&&!t.parked;if(!running&&!this.diesel)return;
      this.diesel??=global.TackFerryAudio?.create(ctx,master);
      const v=this.voice??={boatId:'ferry',time:0,vx:0,vy:0,motor:{shaft:0,throttle:0,thrust:0,horn:0,ramp:0}};
      if(running){const share=clamp((t.car.rpm-650)/2600,0,1);v.time=this.state.time;v.motor.shaft=.10+.55*share;v.motor.throttle=t.car.load||0;v.motor.thrust=(t.car.load||0)*9000;}
      const near=t?.aboard?.18:.42;this.diesel?.update(running&&!t.car.stalled?v:{boatId:null},running?volume*near:0);
    }
  }
  const place=t=>global.SailingSlipway.local(t.trailer.x,t.trailer.y);
  global.TackLaunch=Launch;
})(globalThis);
