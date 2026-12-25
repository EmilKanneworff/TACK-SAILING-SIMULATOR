/* Starting on land: the pickup backs the trailer down the slipway, the boat
   slides off, and the helm is handed over. Keys, words, panel, cameras and
   sound of that. What moves is worked out in simulation/tow.js. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
  const DEG=Math.PI/180,VIEWS=['Følg bilen','Oppefra','Bakkamera','Fra broen'];
  const has=id=>!!global.SailingTow?.TRAILERS[id];
  const metres=x=>(Math.max(0,x)).toFixed(1).replace('.',',')+' m';
  // The steps in the order they come. A craft that does not lift her engines
  // has one less.
  const STEPS=['drive','stop','lashings','back','brake','strap','slide','board','lower','start','cast'],NAMES=['Kør til rampen','Stop før rampen','Løsn surringer','Bak ned','Træk håndbremse','Løsn strop og spil','Båden glider ud','Gå om bord','Sænk motorer','Start motor','Kast los og sejl'];
  const ACTS={drive:'Slip håndbremsen',stop:'Stop bilen',lashings:'Løsn surringer',back:'Slip håndbremsen',brake:'Træk håndbremsen',strap:'Løsn strop og spil',slide:'Vent',board:'Gå om bord',lower:'Sænk motorer',start:'Start motor',cast:'Kast los',again:'Prøv igen'};
  // Why a step cannot be done yet.
  const WHY={away:'Bak hen til rampen med ↓ først',moving:'Stop bilen først',shallow:'Bak længere ned med ↓',stuck:'Bak længere ned med ↓. Båden hænger på rullerne',sliding:'Vent. Båden glider af',hauling:'Vent, til båden ligger ved broen',
    lowering:'Vent, til motorerne er nede',dry:'Propellerne skal være under vand',held:'Slip håndbremsen med Mellemrum',far:'Båden er for langt fra broen',bump:'Traileren ramte kanten. Kør lidt frem',jackknife:'Traileren er knækket. Kør frem med ↑'};
  const PANEL=`
<ol class="launch-steps">${NAMES.map(s=>'<li title="'+s+'"></li>').join('')}</ol>
<div class="launch-row">
  <svg class="launch-plan" viewBox="-11 -20 22 20" role="img" aria-label="Bil og trailer set fra oven, med vandet øverst">
    <g class="slip"></g>
    <g class="trailer"><path d="M0-7.6 1.1-1V2.4H-1.1V-1Z"/><path class="boat" d="M0-6.7Q1.3-4.4 1.3-2V2.6H-1.3V-2Q-1.3-4.4 0-6.7Z"/></g>
    <g class="car"><rect x="-.95" y="-4.14" width="1.9" height="5.35" rx=".5"/><path class="glass" d="M-.75-2.9H.75L.65-2H-.65Z"/></g>
  </svg>
  <div class="launch-now" aria-live="polite"><small></small><b></b><p></p>
    <button type="button" class="launch-act"><kbd>E</kbd> <span></span><i></i></button>
  </div>
  <div class="launch-dash" aria-label="Bilens instrumenter">
    <div class="gear"><b>P</b><span><output>0</output> km/t</span></div>
    <div class="lamps"><span class="park" role="img" aria-label="Håndbremse"><svg viewBox="0 0 32 24"><circle cx="16" cy="12" r="7.6"/><path d="M6.2 3.6a12.4 12.4 0 0 0 0 16.8M25.8 3.6a12.4 12.4 0 0 1 0 16.8"/><path d="M14 16V8h2.7a2.4 2.4 0 0 1 0 4.8H14"/></svg></span><span class="four" title="Firehjulstræk">4×4</span><span class="bend" title="Vinkel mellem bil og trailer">0°</span></div>
  </div>
  <div class="launch-depth" role="meter" aria-label="Hvor meget båden flyder" aria-valuemin="0" aria-valuemax="100"><div><i></i></div><span></span></div>
  <div class="launch-keys">
    <button type="button" data-do="brake" aria-pressed="true">Håndbremse <kbd>Mellemrum</kbd></button>
    <button type="button" data-do="view"><span></span> <kbd>C</kbd></button>
    <button type="button" data-do="back">Til bilen <kbd>Q</kbd></button>
    <button type="button" data-do="again">Prøv igen <kbd>R</kbd></button>
    <button type="button" data-do="skip">Spring over</button>
  </div>
</div>
<div class="launch-drive"><button type="button" data-hold="ArrowLeft" aria-label="Styr til venstre. Hold nede">←</button><button type="button" data-hold="ArrowRight" aria-label="Styr til højre. Hold nede">→</button><button type="button" data-hold="ArrowDown">↓ Bak</button><button type="button" data-hold="ArrowUp">↑ Frem</button></div>
<p class="launch-boat">Bådens taster: <kbd>↑</kbd><kbd>↓</kbd> motor <kbd>←</kbd><kbd>→</kbd> rat <span class="twin"><kbd>Q</kbd><kbd>E</kbd> drej på stedet</span> <kbd>X</kbd> brems <kbd>C</kbd> kamera</p>`;
  // What the reversing camera shows on top of the picture.
  const GUIDE=`<svg><path class="far"/><path class="mid"/><path class="close"/><path class="marks"/></svg><p><b>Bakkamera</b><span class="bend"></span><span class="depth"></span></p>`;

  class Launch{
    static has=has;
    constructor(api){
      this.api=api;this.view=0;this.past=false;this.fetched=null;this.ask={};this.blend=0;this.facing=0;this.ahead=0;this.bye=null;
      const box=this.box=document.createElement('section');box.id='launchPanel';box.className='glass';box.hidden=true;box.setAttribute('aria-label','Søsætning');box.innerHTML=PANEL;document.getElementById('hud').append(box);
      const q=s=>box.querySelector(s);this.el={steps:[...box.querySelectorAll('.launch-steps li')],count:q('.launch-now small'),title:q('.launch-now b'),text:q('.launch-now p'),act:q('.launch-act'),actText:q('.launch-act span'),ring:q('.launch-act i'),
        car:q('.car'),trailer:q('.trailer'),boat:q('.boat'),slip:q('.slip'),depth:q('.launch-depth'),level:q('.launch-depth i'),load:q('.launch-depth span'),brake:q('[data-do=brake]'),view:q('[data-do=view] span'),gear:q('.gear b'),speed:q('.gear output'),park:q('.lamps .park'),four:q('.lamps .four'),bend:q('.lamps .bend')};
      const guide=this.guides=document.createElement('div');guide.id='launchGuide';guide.hidden=true;guide.innerHTML=GUIDE;document.getElementById('hud').prepend(guide);
      this.lines={svg:guide.querySelector('svg'),far:guide.querySelector('.far'),mid:guide.querySelector('.mid'),close:guide.querySelector('.close'),marks:guide.querySelector('.marks'),bend:guide.querySelector('.bend'),depth:guide.querySelector('.depth')};
      for(const b of box.querySelectorAll('[data-hold]'))api.holdKey(b,b.dataset.hold);
      const does={brake:()=>this.brake(),view:()=>this.turnView(),back:()=>this.back(),again:()=>api.restart(),skip:()=>this.skip()};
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
    // The steps go on aboard, until the bow line is off.
    get guide(){const t=this.state?.tow;return !!t&&(!t.aboard||t.line.on);}
    begin(state,difficulty){
      const start=has(state.boatId)&&(this.api.wanted()||this.fetched===state.boatId)&&!this.past;this.past=false;this.blend=this.facing=this.ahead=0;this.bye=null;this.ask={};
      if(!start)return false;
      global.SailingTow.begin(state,state.boatId,{difficulty});return true;
    }
    brake(on=!this.state.tow.car.park){this.ask.park=on;this.api.wake();}
    act(){this.api.wake();if(global.SailingTow.next(this.state)?.id==='again')return this.api.restart();this.ask.act=true;}
    back(){this.ask.back=true;this.api.wake();}
    turnView(){this.view=(this.view+1)%VIEWS.length;this.api.camera();}
    // Past the harbour, straight to the water.
    skip(){this.past=true;this.fetched=null;this.api.restart();}
    // From the water, by the button under Havn: the car comes with the trailer.
    // It lasts until this boat floats, and the choice on the start page stays.
    fromLand(){this.fetched=this.state.boatId;this.api.restart();}
    // Returns true when the key belongs to the launch.
    key(code,held){
      if(!this.guide)return false;
      if(code==='KeyE'){if(!held)this.act();return true;}
      if(!this.on){if(code==='KeyQ'){if(!held)this.back();return true;}return false;}
      if(code==='Space'){if(!held)this.brake();}else if(code==='KeyC'){if(!held)this.turnView();}
      else return /^(Digit|Numpad)[0123]$/.test(code)||['KeyQ','KeyX','KeyZ','KeyN','KeyM','KeyL','KeyO','KeyT','KeyF','KeyY','KeyU','KeyI','KeyP','KeyJ','KeyK'].includes(code);
      return true;
    }
    control(drive,steer){
      const t=this.state?.tow;if(!t)return undefined;
      const ask=this.ask;this.ask={};
      if(!t.aboard)return {drive,steer,...ask};
      // At the helm the lever stays in neutral until the engines run and the line is off.
      if(t.line.on){const pushed=drive||this.api.lever();if(pushed&&!this.pushed)this.api.toast({lower:'Sænk motorerne først med E',start:'Start motoren først med E',cast:'Kast linen los først med E'}[global.SailingTow.next(this.state)?.id]||'Kast linen los først med E',3);this.pushed=!!pushed;}
      return ask;
    }
    // What to do now: which step, what is asked for, and how.
    now(){
      const s=this.state,t=s.tow,n=global.SailingTow.next(s),easy=this.api.easy(),car=t.car;
      if(t.work)return {lashings:['lashings','Surringerne løsnes','De to stropper holder agterenden nede.'],strap:['strap','Stroppen løsnes','Spillet går, og linen er i hånden.'],board:['board','Går om bord','Linen holder båden ved broen.'],
        lower:['lower','Motorerne sænkes',''],start:['start','Motoren starter',''],cast:['cast','Linen kastes los','']}[t.work.id];
      if(!n)return ['cast','Sejl','Bak ud med ↓. Bilen kører selv væk fra rampen.'];
      const id=n.id,rolls=!car.park&&!car.gas&&car.speed<-.05&&place(t).u>0,held=car.held&&(id==='drive'||id==='back');
      if(id==='again')return ['back','Vand i motoren','Bilen er kørt for langt ud.',1];
      if(!t.aboard){
        if(held)return [id,'Slip håndbremsen','Den holder bilen. Tryk Mellemrum eller E.',1];
        if(t.blocked==='jackknife')return [id,'Traileren er knækket','Kør frem med ↑, til den er lige igen.',1];
        if(t.blocked==='bump')return [id,'Traileren rører kanten','Kør lidt frem med ↑, og ret op.',1];
        if(t.sharp&&!t.stage.startsWith('afl'))return [id,'Skarp vinkel','Kør lidt frem med ↑, før bil og trailer støder sammen.',1];
      }
      switch(id){
        case 'drive':return [id,'Kør til rampen',car.park?'Slip håndbremsen, og hold ↓.':easy?'Hold ↓. Traileren holder sig selv lige.':'Hold ↓. Traileren svinger modsat rattet.'];
        case 'stop':return [id,'Stop før rampen','Slip ↓, og brems med ↑ eller E.'];
        case 'lashings':return place(t).u>.2?[id,'Surringerne sidder på','Båden kan ikke flyde fri. Løsn dem nu.',1]:[id,'Løsn surringerne','Gør det her, mens bilen står på det tørre.'];
        case 'back':return n.why==='stuck'?[id,'Båden hænger på rullerne','For lidt vand. Hold ↓, og bak længere ned.',1]:[id,'Bak ned ad rampen',car.park?(place(t).u>8?'For lidt vand. ':'')+'Slip håndbremsen, og hold ↓.':rolls?'Bilen ruller langsomt ned af sig selv.':easy?'Hold ↓. Ret med ← og →.':'Hold ↓. Små ryk med ← og →.'];
        case 'brake':return t.lashed?[id,'Surringerne sidder på','Træk håndbremsen, og løsn dem.',1]:rolls?[id,'Bilen ruller','Træk håndbremsen med Mellemrum.',1]:[id,'Træk håndbremsen',t.stage==='afloat'?'Bilen skal stå fast, før du går fra den.':'Dybt nok. Slip ↓, og tryk Mellemrum.'];
        case 'strap':return [id,'Løsn strop og spil','Agterenden flyder. Bilen holder.'];
        case 'slide':return [id,'Båden glider ud','Den slipper rullerne af sig selv.'];
        case 'board':return n.ok?[id,'Gå om bord','Båden ligger i line ved broen.']:[id,'Båden hales ind','Linen trækker den hen til broen.'];
        case 'lower':return [id,'Sænk motorerne','De er vippet op efter turen på traileren.'];
        case 'start':return n.why==='lowering'?[id,'Motorerne sænkes','Vent, til propellerne er under vand.']:n.why?[id,'Propellerne er tørre','De skal være under vand, før motoren kan starte.',1]:[id,'Start motoren','Propellerne er under vand.'];
        default:return [id,'Kast linen los','Motoren går i tomgang.'];
      }
    }
    update(){
      const s=this.state,t=s?.tow,on=this.on,guide=this.guide,body=document.body.classList;
      // Once the line is off, the last words and the keys of the boat stay a moment.
      if(t?.aboard&&!t.line.on)this.bye??=s.time;else if(!t||guide)this.bye=null;
      const show=guide||this.bye!=null&&s.time-this.bye<9;body.toggle('on-land',on);if(this.box.hidden===show)this.box.hidden=!show;if(s&&!guide)this.fetched=null;
      this.api.setText(this.el.view,VIEWS[this.view]);if(!on||this.view!==2||!t.strap.on)this.guides.hidden=true;
      if(!show)return;
      const set=this.api.setText,e=this.el,[id,title,text,warn]=this.now(),n=global.SailingTow.next(s),tilts=global.SailingTow.TRAILERS[t.id].tilts,steps=STEPS.filter(x=>tilts||x!=='lower'),step=steps.indexOf(id);
      this.box.classList.toggle('aboard',!on);this.box.classList.toggle('away',!guide);this.box.classList.toggle('solo',s.boatId!=='rib');
      set(e.count,guide?`Trin ${step+1} af ${steps.length}`:'Klar');set(e.title,title);set(e.text,text);e.title.classList.toggle('warn',!!warn);
      e.steps.forEach((li,i)=>{const k=steps.indexOf(STEPS[i]);li.hidden=k<0;const name=k<step||!guide?'done':k===step?'now':'';if(li.className!==name)li.className=name;});
      e.act.hidden=!n;e.act.disabled=!!t.work;e.act.classList.toggle('ready',!!n?.ok&&!t.work);
      set(e.actText,t.work?'Arbejder …':n?(n.ok?ACTS[n.id]:({drive:'Bak med ↓',back:'Bak med ↓',start:ACTS.start,board:ACTS.board,strap:ACTS.strap}[n.id]||'Vent')):'');
      e.ring.style.width=t.work?100*(1-t.work.left/t.work.whole)+'%':'0';
      if(!on)return;
      const car=t.car,bend=Math.round(Math.abs(angle(t))/DEG);
      set(e.gear,car.park?'P':car.gear<0?'R':car.gear>0?'D':'N');set(e.speed,String(Math.round(Math.abs(car.speed)*3.6)));
      e.park.classList.toggle('on',car.park);e.park.classList.toggle('held',car.held);e.four.classList.toggle('on',car.four);e.bend.classList.toggle('on',t.sharp);set(e.bend,bend+'°');
      e.brake.setAttribute('aria-pressed',String(car.park));
      const share=clamp(t.share,0,1);e.level.style.height=100*(1-share)+'%';e.depth.classList.toggle('deep',t.deep||t.stage==='afloat');e.depth.setAttribute('aria-valuenow',String(Math.round(100-share*100)));
      set(e.load,t.depth<=0?'På land':'Vand '+metres(t.depth));
      const put=(node,p)=>{const at=global.SailingSlipway.local(p.x,p.y),turn=(p.theta-global.SailingSlipway.heading)/DEG;node.setAttribute('transform',`translate(${at.v.toFixed(2)} ${(-at.u).toFixed(2)}) rotate(${(180-turn).toFixed(1)})`);};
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
    notices(){const t=this.state?.tow,words=t?.notice&&WHY[t.notice];if(words)this.api.toast(words,3);}

    // The cameras of the driver. While the boat is handed over, the view glides
    // from the car to her own, and the other way when he goes back to the car.
    frame(scene,s,dt,mode,fit){
      const t=s.tow;if(!t)return null;
      this.blend=clamp(this.blend+(t.aboard?1:-1)*dt/2.4,0,1);if(this.blend>=1)return null;
      const land=this.look(scene,t,s,fit,dt);
      // Looking round turns about the rig, and about the boat once she is loose.
      const c=t.car,off=clamp(Math.hypot(s.x-t.trailer.x,s.y-t.trailer.y)-2,0,18),mid=scene.V((c.x+t.trailer.x)/2,c.heave+1.2,-(c.y+t.trailer.y)/2),centre=mid.lerp(scene.V(s.x,s.heave+1,-s.y),Math.max(smooth(1,9,off)*.6,smooth(0,.6,this.blend)));
      land.centre=centre;if(this.blend<=0)return land;
      const own=global.TackCraftCamera.frame(scene,s,dt,mode===4?0:mode,fit);if(!own)return t.aboard?null:land;
      // It looks at the boat first, and passes well above the car and the jetty.
      const k=smooth(0,1,this.blend),on=smooth(0,.55,this.blend),pos=land.pos.lerp(own.pos,k);pos.y+=3*Math.sin(Math.PI*k);return {pos,centre,target:land.target.lerp(own.target,on),fov:mix(land.fov,own.fov,k),rigid:own.rigid&&k>.98};
    }
    look(scene,t,s,fit,dt=0){
      const S=global.SailingSlipway,V=(x,y,z)=>scene.V(x,y,z),car=t.car,p=t.trailer,at=(q,x,z,up)=>V(q.x+x*Math.cos(q.theta)+z*Math.sin(q.theta),q.heave+up,-(q.y+x*Math.sin(q.theta)-z*Math.cos(q.theta)));
      const off=clamp(Math.hypot(s.x-p.x,s.y-p.y)-2,0,18),slip=(u,v,z)=>{const w=S.world(u,v);return V(w.x,z,-w.y);};
      if(this.view===1){const mid=at(p,2,0,0).lerp(V(s.x,0,-s.y),smooth(1,8,off)*.6),h=27*fit;return {pos:mid.clone().add(slip(-7,0,0)).sub(slip(0,0,0)).add(V(0,h,0)),target:mid.add(slip(-3.5,0,0)).sub(slip(0,0,0)),fov:48};}
      // High over the bow, down past the stern to where she is going, and from the roof of the car once the boat is loose.
      if(this.view===2)return t.strap.on?{pos:at(p,2,0,6.4*fit),target:at(p,-8,0,-1.4),fov:56}:{pos:at(car,-1.4,0,2.75),target:V(s.x,s.heave+.6,-s.y),fov:58};
      if(this.view===3){const b=slip(clamp(S.local(p.x,p.y).u,2,22)+1,0,0);return {pos:slip(16+off*.35,11.5*fit,3.1),target:b.lerp(V(s.x,0,-s.y),.5).add(V(0,-.6,0)),fov:52};}
      // Over the bonnet, looking down the ramp past the car and the boat. When she
      // is driven ahead for a while, it swings round behind the trailer.
      this.ahead=clamp(this.ahead+(car.speed>.5?dt:car.speed<-.05?-3*dt:-.15*dt),0,1.6);
      const behind=this.ahead>.9||this.facing>.5&&this.ahead>.1;this.facing=clamp(this.facing+(behind&&t.strap.on?1:-1)*dt/2.2,0,1);
      const k=smooth(0,1,this.facing),a=mix(.29,Math.PI-.16,k),reach=mix(11.9,17,k)*fit,front=at(p,4.2,0,-1.5).lerp(V(s.x,-1.2,-s.y),smooth(1,9,off)*.5);
      const eye=at(car,reach*Math.cos(a),reach*Math.sin(a)+Math.sin(Math.PI*k)*2,(6.4+k*2.9)*fit);
      return {pos:eye,target:front.lerp(at(car,3,0,-1),k),fov:50};
    }
    // The lines on the reversing camera: where the trailer goes if the angle to
    // the car is held, with marks one, three and six metres behind it.
    drawGuide(scene,s){
      const t=s?.tow,show=!!t&&this.on&&this.view===2&&t.strap.on&&this.blend<=0;if(this.guides.hidden===show)this.guides.hidden=!show;if(!show)return;
      const T=global.SailingTow.TRAILERS[t.id],p=t.trailer,{ground}=global.SailingTow,S=global.SailingSlipway,floor=(x,y)=>S.local(x,y).u>0&&!(S.height(x,y)>-9)?-9:ground(x,y),w=this.lines.svg.clientWidth||innerWidth,h=this.lines.svg.clientHeight||innerHeight,sea=s.hydro?.waterHeight??0,v=scene.V(0,0,0);
      const bend=angle(t),k=Math.sin(bend)/T.hitch.x,half=T.width/2+.12,start=-T.tail+.15,point=(d,z)=>{
        // Along the arc: straight back to the tail, and then as she turns.
        const run=d-start,turn=-k*run,th=p.theta+turn,x0=p.x-start*Math.cos(p.theta),y0=p.y-start*Math.sin(p.theta),m=p.theta+turn/2,x=x0-run*Math.cos(m)+z*Math.sin(th),y=y0-run*Math.sin(m)-z*Math.cos(th);
        v.set(x,Math.max(floor(x,y),sea)+.03,-y).project(scene.camera);return v.z<1&&v.z>-1?[(v.x+1)/2*w,(1-v.y)/2*h]:null;};
      const line=(a,b)=>[-half,half].map(z=>{const q=[];for(let i=0;i<=8;i++){const c=point(start+mix(a,b,i/8),z);if(c)q.push(c.map(n=>n.toFixed(1)).join(' '));}return q.length>1?'M'+q.join('L'):'';}).join(''),mark=d=>{const a=point(start+d,-half),b=point(start+d,half);return a&&b?`M${a.map(n=>n.toFixed(1)).join(' ')}L${b.map(n=>n.toFixed(1)).join(' ')}`:'';};
      const set=(node,d)=>node.setAttribute('d',d);set(this.lines.close,line(.2,1)+mark(1));set(this.lines.mid,line(1,3)+mark(3));set(this.lines.far,line(3,6)+mark(6));
      const deg=Math.round(Math.abs(bend)/DEG),text=this.api.setText;text(this.lines.bend,'Vinkel '+deg+'°'+(deg>1?bend>0?' →':' ←':''));this.lines.bend.classList.toggle('warn',!!t.sharp);
      text(this.lines.depth,t.depth<=0?'På land':'Dybde ved båden '+metres(t.depth));this.lines.depth.classList.toggle('good',!!t.deep);
    }

    // Car, trailer and slipway in the harbour.
    draw(scene,s){
      this.drawGuide(scene,s);
      // The figure of the boat is ashore first. She is posed after the boat is, see index.html.
      if(global.TackLaunchHand&&!scene.ashore){const hand=this.hand=new global.TackLaunchHand();scene.ashore=now=>hand.update(scene,now,now.tow?global.SailingTow.next(now)?.id:null);}
      const M=global.TackTow;if(!M)return;const T=scene.T;
      if(this.scene!==scene){this.scene=scene;const slip=M.slip(T);scene.scene.add(slip.group);this.models=null;}
      const t=s?.tow;if(!t){if(this.models)for(const m of Object.values(this.models))(m.group||m.mesh).visible=false;return;}
      if(!this.models||this.models.id!==t.id){
        const car=M.car(T),trailer=M.trailer(T,t.id),line=M.line(T);this.models={car,trailer,line};Object.defineProperty(this.models,'id',{value:t.id});
        for(const m of [car.group,trailer.group,line.mesh])scene.scene.add(m);
      }
      const {car,trailer,line}=this.models,put=(g,p)=>{g.visible=true;g.position.set(p.x,p.heave,-p.y);g.rotation.set(p.heel,p.theta,p.pitch,'YZX');};
      put(car.group,t.car);put(trailer.group,t.trailer);
      car.set({steer:t.car.steer,spin:t.car.spin,brake:t.car.brake,reverse:t.car.gear<0,lights:true,pitch:t.car.nod,roll:t.car.sway,driver:!t.parked});
      const R=global.SailingTow.TRAILERS[t.id],eye=global.SailingTow.into(t.trailer,global.SailingTow.at(s,{...R.eye,z:0}));
      trailer.set({spin:t.trailer.roll,rollers:t.rollers,winch:t.winch,brake:t.car.brake,lights:true,lashed:t.lashed,strap:t.strap.on?{from:[R.winch.x,R.winch.y,0],to:[eye.x,eye.y,eye.z],slack:t.strap.pull<20?.04:0}:null,jockey:false});
      line.mesh.visible=t.line.on;if(t.line.on){const S=global.SailingSlipway,j=S.jetty,c=S.world(j.to-.35,j.at-j.half+.12),e=global.SailingTow.at(s,{...R.eye,z:0}),d=Math.hypot(c.x-e.x,c.y-e.y);line.set(this.hand?.grip||[c.x,j.deck+.12,-c.y],[e.x,e.z,-e.y],clamp((t.line.length-d)/Math.max(1,d),.01,.5));}
    }
    sound(ctx,master,volume){
      const t=this.state?.tow,running=t&&!t.parked;if(!running&&!this.diesel)return;
      this.small??=global.TackLaunchAudio?.create(ctx,master);this.small?.update(running?t:null,volume*.5);
      this.diesel??=global.TackFerryAudio?.create(ctx,master);
      const v=this.voice??={boatId:'ferry',time:0,vx:0,vy:0,motor:{shaft:0,throttle:0,thrust:0,horn:0,ramp:0}};
      if(running){const share=clamp((t.car.rpm-700)/2300,0,1);v.time=this.state.time;v.motor.shaft=.10+.55*share;v.motor.throttle=t.car.load||0;v.motor.thrust=(t.car.load||0)*9000;}
      const near=t?.aboard?.18:.42;this.diesel?.update(running&&!t.car.stalled?v:{boatId:null},running?volume*near:0);
    }
  }
  const place=t=>global.SailingSlipway.local(t.trailer.x,t.trailer.y),angle=t=>Math.atan2(Math.sin(t.car.theta-t.trailer.theta),Math.cos(t.car.theta-t.trailer.theta));
  global.TackLaunch=Launch;
})(globalThis);
