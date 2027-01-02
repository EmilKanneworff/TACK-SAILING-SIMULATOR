/* Starting on land: the pickup backs the trailer down the slipway, the boat
   slides off, and the helm is handed over. Keys, words, panel, cameras and
   sound of that. What moves is worked out in simulation/tow.js. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x);};
  const DEG=Math.PI/180,VIEWS=['Følg bilen','Oppefra','Bakkamera','Fra broen'];
  // The ramp and the town are Faaborg's: on another map no boat begins ashore.
  const has=id=>!global.TackRegion?.world&&!!global.SailingTow?.TRAILERS[id],Drive=()=>global.TackTownDrive;
  const metres=x=>(Math.max(0,x)).toFixed(1).replace('.',',')+' m';
  // What the one key does right now, and what is written while it is done.
  const OFFER={free:'Slip båden',fasten:'Spænd fast',board:'Gå om bord',leave:'Gå til bilen',line:'Hent med line',hitch:'Kobl på',rescue:'Træk bilen op'};
  const DOING={free:'Løsner …',fasten:'Spænder fast …',lashings:'Surringer …',strap:'Stroppen …',line:'Linen …',hitch:'Traileren …'};
  // Why something out of reach did not happen.
  const WHY={held:'Håndbremsen er trukket. Mellemrum slipper den',jackknife:'Trækstangen rører bilen. Kør frem og ret op',bump:'Du ramte noget. Kør den anden vej',cast:'Linen er kastet los',fast:'Båden er spændt fast',home:'Båden er trukket helt op. H og 4 surrer den fast',lashed:'Surringerne holder båden. H og 4 løsner dem',floats:'Båden flyder fri, og krogen er af',shallow:'Båden flyder ikke endnu. Bak længere ud',loose:'Båden er allerede fri',
    strap:'Stroppen når ikke. Bak traileren hen til båden',place:'Båden ligger ikke på plads. Brug spillet',adrift:'Båden er for langt væk til en line',ball:'Bak trækkrogen hen til traileren',far:'For langt væk. Kom tættere på',dry:'Bilen er allerede oppe',stalled:'Der er vand i motoren. Træk bilen op først'};
  // Everything that can be used at any time: name, what it says when on and off, and its key.
  const GEAR=[['lashings','Surringer','På','Af',''],['strap','Strop','På','Af',''],['in','Spil ind','Kører','Hold',''],['out','Slæk spil','Kører','Hold',''],['line','Line','På','Af',''],['engines','Motorer','Oppe','Nede',''],['hitch','Trailer','Koblet','Koblet fra',''],['brake','Håndbremse','Trukket','Sluppet','␣']];
  // Why a dial is dim, in place of its state.
  const FAR={place:'Skæv',strap:'For langt',adrift:'For langt',ball:'For langt',lashed:'Surret',home:'Hjemme',shallow:'Flyder ikke',none:'Kan ikke'};
  // Drawn as the boats' dials are: 24 by 24, a line and a filled part.
  const DRUM='<rect x="3" y="7.5" width="7.5" height="10" rx="1.6"/><path d="M5.5 7.5v10M8 7.5v10M10.5 12.5H21"/>';
  const ICON={
    lashings:'<path d="M3 12.5h18c-1 4.5-4 6.5-9 6.5s-8-2-9-6.5z"/><path class="fill" style="fill:none" d="M8.5 5v14M15.5 5v14"/><path d="M6.5 5h4M13.5 5h4"/>',
    strap:'<path d="M12 3v9.5a3.8 3.8 0 1 1-3.8 3.8"/><path class="fill" d="M9.8 3h4.4v3.4H9.8z"/>',
    in:DRUM+'<path class="fill" d="M14.5 9.5l-3.2 3 3.2 3z"/>',
    out:DRUM+'<path class="fill" d="M17.8 9.5l3.2 3-3.2 3z"/>',
    line:'<circle cx="11" cy="10.5" r="6.3"/><circle cx="11" cy="10.5" r="3"/><path class="fill" style="fill:none" d="M17.3 10.5c0 5.5 2.5 8 4.2 9.5"/>',
    engines:'<path d="M9 3.5h6v8.5H9z"/><path d="M12 12v6.5"/><path class="fill" d="M12 17c-3-.5-4.5 1-4.5 2.5h9C16.5 18 15 16.5 12 17z"/><path d="M5 9l2-2 2 2M5 7v8" />',
    hitch:'<path d="M2.5 15.5h9.5v-4.3"/><circle class="fill" cx="12" cy="8.2" r="2.7"/><path d="M15.5 15.5H21.5M4 15.5v3"/>',
    brake:'<circle cx="12" cy="12" r="6.3"/><path d="M10.4 15.6V8.4h2.3a2.1 2.1 0 0 1 0 4.2h-2.3M4.2 5.6a10.4 10.4 0 0 0 0 12.8M19.8 5.6a10.4 10.4 0 0 1 0 12.8"/>',
    act:'<path d="M3 15h18c-1 3-4 4.5-9 4.5S4 18 3 15z"/><path class="fill" d="M12 3.5l4.5 5h-3v4h-3v-4h-3z"/>',
    swap:'<path d="M4 8.5h13M4 15.5h13" transform="translate(1.5 0)"/><path class="fill" d="M18 5l4 3.500-4 3.5zM6 12l-4 3.500 4 3.5z"/>'
  };
  const ARC='M14.4 45.6A22 22 0 1 1 45.6 45.6',RING='<svg viewBox="0 0 60 60" aria-hidden="true"><path class="track" pathLength="100" d="'+ARC+'"/><path class="arc" pathLength="100" d="'+ARC+'"/></svg>';
  const button=(attr,icon,name,key)=>`<button type="button" ${attr}><span class="dial-ring">${RING}<span class="dial-face"><svg class="dial-icon" viewBox="0 0 24 24" aria-hidden="true">${ICON[icon]}</svg></span></span><span class="dial-under"><span class="dial-name">${name}</span>${key?`<kbd aria-hidden="true">${key}</kbd>`:''}</span><em></em></button>`;
  // The one key stands first, and is there when nothing else does its work.
  // The rest of the gear has no keys of its own: it is in the group on H.
  const gearOf=id=>GEAR.find(g=>g[0]===id),dial=id=>{const [,name,,,key]=gearOf(id);return button(`class="gear-dial" data-gear="${id}"`,id,name,key);};
  const DIALS=[button('class="gear-dial launch-act"','act','Handling','E'),...['out','in','hitch','brake'].map(dial),button('class="gear-dial launch-swap" data-do="swap"','swap','Til båden','B'),dial('line')].join('');
  // What is seldom wanted waits under Mere.
  const SELDOM=['lashings','strap','line','engines'].map(id=>{const [,name]=gearOf(id);return `<button type="button" data-gear="${id}">${name} <em></em></button>`;}).join('');
  const PANEL=`
<div class="launch-row">
  <div class="launch-read">
  <div class="launch-dash" aria-label="Bilens instrumenter">
    <div class="speed"><small>Fart</small><span><output>0</output><i>km/t</i></span></div>
    <div class="gear"><small>Gear</small><b>P</b></div>
    <div class="lamps"><span class="park" role="img" aria-label="Håndbremse"><svg viewBox="0 0 32 24"><circle cx="16" cy="12" r="7.6"/><path d="M6.2 3.6a12.4 12.4 0 0 0 0 16.8M25.8 3.6a12.4 12.4 0 0 1 0 16.8"/><path d="M14 16V8h2.7a2.4 2.4 0 0 1 0 4.8H14"/></svg></span><span class="four" title="Firehjulstræk">4×4</span><span class="bend" title="Vinkel mellem bil og trailer">0°</span><span class="motor" role="img">Motor <i class="engine-light"></i></span></div>
  </div>
  <div class="launch-depth" role="meter" aria-label="Hvor meget båden flyder" aria-valuemin="0" aria-valuemax="100"><div><i></i></div><span></span></div>
  </div>
  <div class="launch-mid">
  <svg class="launch-plan" viewBox="-11 -20 22 20" role="img" aria-label="Bil, trailer og båd set fra oven, med vandet øverst">
    <g class="turn"><g class="town"></g><g class="slip"></g>
    <g class="trailer"><path d="M0-7.6 1.1-1V2.4H-1.1V-1Z"/></g>
    <path class="boat" d="M0-4.7Q1.3-2.4 1.3 0V4.4H-1.3V0Q-1.3-2.4 0-4.7Z"/>
    <g class="car"><rect x="-.95" y="-4.14" width="1.9" height="5.35" rx=".5"/><path class="glass" d="M-.75-2.9H.75L.65-2H-.65Z"/></g></g>
  </svg>
  <div class="launch-now">
    <p class="launch-way" aria-live="polite" hidden><b></b><span></span></p>
    <p class="launch-tip" aria-live="polite"></p>
  </div>
  <div class="launch-drive helm-keys" role="group" aria-label="Styr og kør">
    <button type="button" class="keycap hold-control key-up" data-hold="ArrowUp" aria-label="Kør frem. Hold nede" title="Hold for at køre frem (↑)">↑<span class="touch-action">Frem</span></button>
    <button type="button" class="keycap hold-control key-left" data-hold="ArrowLeft" aria-label="Styr til venstre. Hold nede" title="Hold for at styre til venstre (←)">←<span class="touch-action">Drej</span></button>
    <button type="button" class="keycap hold-control key-down" data-hold="ArrowDown" aria-label="Bak. Hold nede" title="Hold for at bakke (↓)">↓<span class="touch-action">Bak</span></button>
    <button type="button" class="keycap hold-control key-right" data-hold="ArrowRight" aria-label="Styr til højre. Hold nede" title="Hold for at styre til højre (→)">→<span class="touch-action">Drej</span></button>
  </div>
  </div>
  <div class="launch-gear gear-dials" role="group" aria-label="Udstyr"><div class="dial-row">${DIALS}</div></div>
</div>
<div class="launch-foot"><button type="button" data-do="view"><span></span> <kbd>C</kbd></button><button type="button" data-do="park">Parkér bilen <kbd>P</kbd></button><button type="button" data-do="brake">Håndbremse</button><button type="button" class="launch-board" data-do="swap">Til båden <kbd>B</kbd></button><details class="launch-more"><summary>Mere</summary><div>${SELDOM}<button type="button" data-do="lines">Hjælpelinjer</button><button type="button" data-do="tips">Tip</button><button type="button" data-do="again">Start forfra</button><button type="button" data-do="skip">Direkte i vandet</button></div></details></div>`;
  // What the reversing camera shows on top of the picture.
  const GUIDE=`<svg><path class="far"/><path class="mid"/><path class="close"/><path class="marks"/></svg><p><b>Bakkamera</b><span class="bend"></span><span class="depth"></span></p>`;

  // ms after the first picture of a scene, and ms of the processor per picture.
  const PREPARE={after:4000,slice:8};

  class Launch{
    static has=has;
    constructor(api){
      this.api=api;this.view=0;this.past=false;this.fetched=null;this.ask={};this.blend=0;this.facing=0;this.ahead=0;this.calm=0;this.wind=0;this.down={};this.seen={};this.tip={id:null,since:0,until:0};
      const box=this.box=document.createElement('section');box.id='launchPanel';box.className='glass';box.hidden=true;box.setAttribute('aria-label','Bil og trailer');box.innerHTML=PANEL;document.getElementById('hud').append(box);
      const q=s=>box.querySelector(s);this.el={act:q('.launch-act'),actText:q('.launch-act .dial-name'),ring:q('.launch-act .dial-ring'),swap:q('.launch-swap'),swapText:q('.launch-swap .dial-name'),swapWhy:q('.launch-swap em'),tip:q('.launch-tip'),
        car:q('.car'),trailer:q('.trailer'),boat:q('.boat'),slip:q('.slip'),town:q('.town'),way:q('.launch-way'),turn:q('.launch-plan .turn'),plan:q('.launch-plan'),depth:q('.launch-depth'),level:q('.launch-depth i'),load:q('.launch-depth span'),view:q('[data-do=view] span'),lines:q('[data-do=lines]'),tips:q('[data-do=tips]'),park:q('[data-do=park]'),stop:q('[data-do=brake]'),
        gear:q('.gear b'),speed:q('.launch-dash output'),lamp:q('.lamps .park'),four:q('.lamps .four'),bend:q('.lamps .bend'),motor:q('.lamps .engine-light')};
      this.gear=[...box.querySelectorAll('[data-gear]')].map(b=>{const [id,,on,off]=gearOf(b.dataset.gear);return {id,on,off,button:b,word:b.querySelector('em')};});
      const guide=this.guides=document.createElement('div');guide.id='launchGuide';guide.hidden=true;guide.innerHTML=GUIDE;document.getElementById('hud').prepend(guide);
      this.lines={svg:guide.querySelector('svg'),far:guide.querySelector('.far'),mid:guide.querySelector('.mid'),close:guide.querySelector('.close'),marks:guide.querySelector('.marks'),bend:guide.querySelector('.bend'),depth:guide.querySelector('.depth')};
      this.holds=[...box.querySelectorAll('[data-hold]')];for(const b of this.holds)api.holdKey(b,b.dataset.hold);
      const does={swap:()=>this.swap(),view:()=>this.turnView(),lines:()=>api.keep('launchLines',!api.kept('launchLines')),tips:()=>api.keep('launchTips',!api.kept('launchTips')),park:()=>this.do('park'),brake:()=>this.use('brake'),again:()=>api.restart(),skip:()=>this.skip()};
      const more=q('.launch-more');for(const b of box.querySelectorAll('[data-do]'))b.onclick=()=>{does[b.dataset.do]();more.open=false;api.focusSea();};
      // The fold-out shuts when something else is pressed, and never keeps the keys.
      more.firstElementChild.onclick=()=>setTimeout(api.focusSea);global.addEventListener?.('pointerdown',e=>{if(more.open&&!more.contains(e.target))more.open=false;});
      for(const {id,button} of this.gear){
        if(id!=='in'&&id!=='out'){button.onclick=()=>{this.use(id);q('.launch-more').open=false;api.focusSea();};continue;}
        // The winch runs while the button is held.
        const way=id==='in'?1:-1;button.onpointerdown=e=>{e.preventDefault();button.setPointerCapture?.(e.pointerId);this.turnWinch(way);};
        button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>{this.turnWinch(0);api.focusSea();};
        button.onkeydown=e=>{if(!e.repeat&&(e.code==='Enter'||e.code==='Space')){e.preventDefault();e.stopPropagation();this.turnWinch(way);}};button.onkeyup=button.onblur=()=>this.turnWinch(0);
      }
      this.el.act.onclick=()=>{this.act();api.focusSea();};
      // Letting go: a short press on E at the helm, and the winch.
      global.addEventListener?.('keyup',e=>{
        const at=this.down[e.code];delete this.down[e.code];if(at==null)return;
        if(e.code==='KeyE'&&this.near&&performance.now()-at<260)this.act();
      });
      global.addEventListener?.('blur',()=>{this.down={};this.turnWinch(0);});
      this.choice();this.drawSlip();
    }
    // The arrows light while their keys are down, as the boats' do.
    lit(pressed){for(const b of this.holds)b.classList.toggle('input-active',pressed(b.dataset.hold));}
    // The choice on the start page, for the boats that have a trailer.
    choice(){
      const row=this.row=document.createElement('div');row.className='intro-difficulty intro-launch';row.hidden=true;
      row.innerHTML='<label for="introLaunch">Fri sejlads begynder</label><select id="introLaunch" aria-describedby="introLaunchHelp"><option value="water">På vandet</option><option value="land">Ved rampen med bil og trailer</option><option value="town">Oppe i byen med bil og trailer</option></select><small id="introLaunchHelp"></small>';
      document.querySelector('.intro-difficulty').after(row);this.select=row.querySelector('select');this.help=row.querySelector('small');
      this.select.onchange=()=>this.api.choose(this.select.value);
    }
    syncChoice(boat,value){
      this.row.hidden=!has(boat);if(this.select.value!==value)this.select.value=value;
      this.api.setText(this.help,value==='town'?'Kør ned gennem Faaborg med båden på traileren, og sæt den i vandet fra rampen.':value==='land'?'Båden står på traileren bag bilen i Faaborg. Bak ned ad rampen, slæk spillet, og sejl. Eller leg med det hele.':'Båden ligger klar på vandet.');
    }
    get state(){return this.api.state();}
    // The keys drive the car.
    get on(){const t=this.state?.tow;return !!t&&!t.aboard;}
    // Aboard, and he can still go back to the car: the car's button and keys are there.
    get near(){const s=this.state,t=s?.tow;return !!t&&t.aboard&&!global.SailingTow.ACTS.leave.why(t,s);}
    begin(state,difficulty){
      const start=has(state.boatId)&&(this.api.wanted()||this.fetched===state.boatId)&&!this.past;this.past=false;this.blend=this.facing=this.ahead=this.calm=0;this.ask={};this.aboard=false;this.stale=false;this.tip={id:null,since:0,until:0};
      if(!start)return false;
      const place=this.api.wanted()==='town'&&this.fetched!==state.boatId?global.SailingTown.start():undefined;this.away=undefined;if(place)this.facing=1;
      global.SailingTow.begin(state,state.boatId,{difficulty,place});return true;
    }
    do(id){this.ask.do=id;this.api.wake();}
    act(){this.ask.act=true;this.api.wake();}
    swap(){this.do(this.on?'board':'leave');}
    use(id){if(id==='brake')this.ask.park=!(this.ask.park??this.state.tow.car.park);else this.ask.do=id;this.api.wake();}
    // With no strap on her the winch hooks it on first.
    // However short the tap, the drum turns a quarter of a second.
    turnWinch(way){if(way===(this.ending?0:this.wind))return;if(!way&&this.turns>0){this.ending=true;return;}this.ending=false;this.wind=way;this.turns=way?15:0;if(way&&this.state?.tow&&!this.state.tow.strap.on)this.do('strap');this.api.wake();}
    turnView(){this.view=(this.view+1)%VIEWS.length;this.api.camera();}
    // Past the harbour, straight to the water.
    skip(){this.past=true;this.fetched=null;this.api.restart();}
    // From the water, by the button under Havn: the car comes with the trailer.
    // It lasts until she is out of the harbour, and the choice on the start page stays.
    fromLand(){this.fetched=this.state.boatId;this.api.restart();}
    // Returns true when the key belongs to the car and the trailer.
    key(code,held){
      const near=this.near,number=/^(?:Digit|Numpad)([1-7])$/.exec(code)?.[1];if(!this.on&&!near)return false;
      if(!held)this.down[code]=performance.now();
      if(code==='KeyB'){if(!held)this.swap();return true;}
      if(code==='KeyP'){if(!held)this.do('park');return true;}
      // At the helm E also turns her on the spot while it is held down. There 1, 2
      // and 3 move the weight, and the line is in the harbour group on H.
      if(near)return false;
      if(code==='KeyE'){delete this.down.KeyE;if(!held)this.act();return true;}
      // The car's gear is in the group on H. Down here there is no weight to move.
      if(number)return true;
      if(code==='Space'){if(!held)this.use('brake');}else if(code==='KeyC'){if(!held)this.turnView();}
      else return /^(Digit|Numpad)[089]$/.test(code)||['KeyQ','KeyX','KeyZ','KeyN','KeyM','KeyL','KeyO','KeyT','KeyF','KeyY','KeyU','KeyI','KeyJ','KeyK'].includes(code);
      return true;
    }
    // An arrow that was held while the helm changed hands does nothing until it
    // is let go, so it never works on both the car and the boat.
    helm(drive,steer){
      const t=this.state?.tow;if(!t){this.stale=false;return drive;}
      if(this.aboard!==t.aboard){this.aboard=t.aboard;this.stale=true;this.down={};if(!t.aboard)this.api.neutral();}
      // Made fast to the trailer, the lever goes back to neutral.
      if(t.strap.lash&&!this.home&&t.aboard){this.stale=true;this.down={};this.api.neutral();}this.home=t.strap.lash;
      if(this.stale&&!drive&&!steer)this.stale=false;
      return this.stale||!t.aboard?0:drive;
    }
    control(drive,steer){
      const t=this.state?.tow;if(!t)return undefined;
      if(this.turns>0&&!--this.turns&&this.ending){this.ending=false;this.wind=0;}
      const ask=this.ask;this.ask={};ask.auto=true;if(this.wind!==t.strap.way&&(t.strap.on&&this.wind||!this.wind&&this.wound))ask.wind=this.wind;this.wound=!!this.wind;
      if(!t.aboard)return this.stale?ask:{drive,steer,...ask};
      // Any use of the engine starts it.
      const twist=this.down.KeyQ!=null||this.down.KeyE!=null&&performance.now()-this.down.KeyE>260;
      if(!this.stale&&(drive||twist||this.api.lever()))ask.start=true;
      return ask;
    }
    // A short word on what is going on, and whether it is a warning.
    advice(){
      const t=this.state.tow,car=t.car;
      if(t.rescue)return [t.rescue.trailer?'Traileren trækkes op':'Bilen trækkes op','',false];
      if(car.stalled)return ['Bilen er gået i stå',car.flood>=1?'Kabinen er fuld af vand':'Der er vand i motoren',true];
      if(car.flood>.12)return ['Vandet løber ind','Kør op igen',true];
      if(t.blocked==='jackknife'||t.sharp&&!(car.speed>.3&&Drive().out(t)))return ['Skarp vinkel','Kør lidt frem',true];
      if(!car.park&&!car.gas&&car.speed<-.05&&global.SailingSlipway.local(car.x,car.y).u>-6)return ['Bilen ruller','Mellemrum holder den',false];
      if(Drive().out(t))return Drive().advice(t);
      return [t.hitched?'I bilen med trailer':'I bilen','↑ gas · ↓ bak · Mellemrum håndbremse',false];
    }
    // The hint that fits right now. Each goes away by itself and comes at most twice.
    hint(){
      const s=this.state,t=s.tow,car=t.car,W=global.SailingTow,offer=W.offer(s)?.id,u=global.SailingSlipway.local(t.trailer.x,t.trailer.y).u,tied=W.fast(t),still=Math.abs(car.speed)<.05;
      if(t.aboard){
        if(offer==='fasten')return ['home','E spænder båden fast, og spillet trækker den på plads.'];
        // Aboard while she is still held: let her go, or back further down first.
        if(offer==='free')return t.deep?['slip','E slipper båden, så den glider af traileren.']:['high','Båden står på traileren. B går til bilen, så du kan bakke i vandet.'];
        if(!t.started)return ['engine',t.tilted?'U sænker motoren. ↑ og ↓ starter den.':'↑ og ↓ starter motoren.'];
        return t.homeward&&!t.parked&&this.near?['return','Vil du op igen? Sejl stævnen ind mellem trailerens ruller.']:null;
      }
      if(t.rescue)return null;
      if(car.stalled)return ['drowned','E trækker bilen op ad rampen.'];
      if(offer==='rescue'&&!t.hitched)return ['lost','Traileren er rullet ud. E trækker den op til bilen.'];
      if(!t.hitched)return t.parted?['ball','Bak trækkrogen hen til traileren. E kobler den på.']:['apart','Traileren står selv nu. Kør væk, eller kobl på igen under H.'];
      if(Drive().out(t))return Drive().hint(t);
      if(car.flood>.05||W.at(car,{x:0,y:0,z:0}).z<-.45)return ['deep','Her når vandet dørene. Kør frem, før bilen flyder.'];
      if(!tied){
        if(t.off&&s.ground?.contact&&t.depth<=0)return ['stranded','Båden ligger på land. Bak hen til den, og hal den op med spillet (3).'];
        if(!t.off&&t.share>.6&&still&&t.waited>2)return u>0?['sticks','Rul lidt ned og brems, så glider båden af.']:['loose','Kør frem med et ryk, og båden glider af. Eller bak ned ad rampen.'];
        return offer==='board'&&t.off?['aboard','B skifter mellem bil og båd. Husk håndbremsen, eller lad være.']:null;
      }
      if(t.strap.way)return null;
      if(t.deep)return ['floats','Her er dybt nok. Hold Slæk spil (4), så flyder båden fri.'];
      if(u>1)return car.speed<-.4?['ramp','Bak videre, til der er dybt nok til båden.']:null;
      return car.park&&still?['start','Mellemrum slipper håndbremsen. ↓ bakker mod vandet.']:['back',this.api.easy()?'Traileren holder sig næsten selv lige.':'Traileren svinger modsat rattet, når du bakker.'];
    }
    showHint(){
      const now=performance.now(),tip=this.tip,e=this.el.tip,on=this.api.kept('launchTips'),next=on?this.hint():null,id=next?.[0]??null;
      if(id!==tip.next){tip.next=id;tip.since=now;if(id!==tip.id)tip.until=Math.min(tip.until,now+900);}
      if(id&&id!==tip.id&&now-tip.since>450&&(now>tip.until||tip.id===null)){tip.id=id;if((this.seen[id]||0)<2){this.seen[id]=(this.seen[id]||0)+1;tip.until=now+7000;this.api.setText(e,next[1]);}}
      e.classList.toggle('shown',on&&now<tip.until);
    }
    update(){
      const s=this.state,t=s?.tow,on=this.on,near=this.near,show=on||near;document.body.classList.toggle('on-land',on);if(this.box.hidden===show)this.box.hidden=!show;if(s&&!show)this.fetched=null;
      this.api.setText(this.el.view,this.view===3&&on&&Drive().out(t)?'Forfra':VIEWS[this.view]);if(!on||this.view!==2)this.guides.hidden=true;
      if(!show)return;
      const set=this.api.setText,e=this.el,W=global.SailingTow,offer=W.offer(s),reach=!W.ACTS[on?'board':'leave'].why(t,s),flag=(b,name,v)=>b.classList.toggle(name,!!v);
      flag(this.box,'aboard',!on);this.showHint();
      // Nothing moves: what cannot be used now is dim where it always stands.
      // On land the winch, the trailer and B do its work, all but the pulling up.
      const spare=on&&offer?.id!=='rescue'&&t.work?.id!=='rescue';if(e.act.hidden!==spare)e.act.hidden=spare;
      flag(e.act,'far',!offer&&!t.work);flag(e.act,'ready',offer&&!t.work);
      set(e.actText,t.work?DOING[t.work.id]||'':offer?offer.id==='rescue'&&!t.car.stalled&&!t.hitched?'Træk trailer op':offer.id==='free'&&t.strap.lash?'Slip båden igen':OFFER[offer.id]:'Handling');
      e.ring.style.setProperty('--arc',t.work?String(Math.round(100*(1-t.work.left/t.work.whole))):'0');
      set(e.swapText,on?'Til båden':'Til bilen');flag(e.swap,'same',!t.work&&offer?.id===(on?'board':'leave'));set(e.swapWhy,reach?'':'For langt');flag(e.swap,'far',!reach);
      e.lines.setAttribute('aria-pressed',String(this.api.kept('launchLines')));
      // The lines are drawn on the reversing camera only.
      flag(e.lines,'far',this.view!==2);e.tips.setAttribute('aria-pressed',String(this.api.kept('launchTips')));flag(e.park,'far',W.ACTS.park.why(t,s));e.park.disabled=!!t.home;e.stop.setAttribute('aria-pressed',String(t.car.park));
      const states={lashings:t.lashed,strap:t.strap.on,in:t.strap.way>0,out:t.strap.way<0,line:t.line.on,engines:t.tilted,hitch:t.hitched,brake:t.car.park};
      // The winch needs a strap on her, or her near enough to hook it on, and no lashings.
      const winch=t.lashed?'lashed':t.strap.on?null:W.ACTS.strap.why(t,s);
      // Lashed down, letting out takes the lashings off first, and there is nothing to haul in.
      // The winch does not let out before she floats. Aboard, the line is at hand.
      for(const g of this.gear){const v=states[g.id],b=g.button;if(b.getAttribute('aria-pressed')!==String(v))b.setAttribute('aria-pressed',String(v));
        if(g.id==='line'&&b.parentNode.classList.contains('dial-row')&&b.hidden!==on)b.hidden=on;
        const way=g.id==='in'?1:g.id==='out'?-1:0;
        const why=way<0&&W.aground(t)?'shallow':way?(t.lashed?way>0?'home':null:winch):W.ACTS[g.id]?.why(t,s);
        set(g.word,why?FAR[why]||'':way?t.strap.way===way?'Kører':'Hold':g.id==='engines'&&!v&&t.started?'Kører':v?g.on:g.off);flag(b,'far',why);}
      // Out in the streets the panel is the map's, but not from the helm.
      const street=on&&Drive().out(t);flag(this.box,'driving',street);
      if(e.way.hidden===street)e.way.hidden=!street;
      if(!on)return;
      const car=t.car,bend=Math.round(Math.abs(angle(t))/DEG),S=global.SailingSlipway;
      global.TackEngineLamp?.paint(e.motor,global.TackEngineLamp.ofCar(car));
      set(e.gear,car.park?'P':car.gear<0?'R':car.gear>0?'D':'N');set(e.speed,String(Math.round(Math.abs(car.speed)*3.6)));
      flag(e.lamp,'on',car.park);flag(e.lamp,'held',car.held);flag(e.four,'on',car.four);flag(e.bend,'on',t.sharp);set(e.bend,t.hitched?bend+'°':'–');
      const share=t.depth>0?clamp(t.share,0,1):1;e.level.style.height=100*(1-share)+'%';flag(e.depth,'deep',t.deep&&t.depth>0);e.depth.setAttribute('aria-valuenow',String(Math.round(100-share*100)));
      set(e.load,t.depth<=0?'På land':'Vand '+metres(t.depth));
      const put=(node,p)=>{const at=S.local(p.x,p.y),turn=(p.theta-S.heading)/DEG;node.setAttribute('transform',`translate(${at.v.toFixed(2)} ${(-at.u).toFixed(2)}) rotate(${(180-turn).toFixed(1)})`);};
      put(e.car,t.car);put(e.trailer,t.trailer);put(e.boat,s);flag(e.boat,'small',t.id==='jetski');
      const c=S.local(car.x,car.y),p=S.local(t.trailer.x,t.trailer.y),middle=t.hitched?p:{u:c.u+4,v:clamp(c.v,-28,28)};const w=Drive().span;flag(e.plan,'street',street);
      // Out in the streets the map turns with the car, so left is left.
      const swing=street?`rotate(${((t.car.theta-S.heading)/DEG-180).toFixed(1)} ${c.v.toFixed(1)} ${(-c.u).toFixed(1)})`:'';if(e.turn.getAttribute('transform')!==swing)e.turn.setAttribute('transform',swing);
      if(street){const [turn,left]=this.advice();set(e.way.firstChild,turn);set(e.way.lastChild,left);}
      if(street&&!this.drawn){this.drawn=true;Drive().plan(e.town);}
      e.plan.setAttribute('viewBox',street?`${(c.v-w/2).toFixed(1)} ${(-c.u-w*.68).toFixed(1)} ${w} ${w}`:`${((t.hitched?clamp(p.v*.6,-28,28):middle.v)-11).toFixed(1)} ${(-middle.u-8).toFixed(1)} 22 21`);
    }
    drawSlip(){
      const S=global.SailingSlipway,w=S.wall,j=S.jetty,y=S.yard;
      this.el.slip.innerHTML=`<path class="water" d="M-60-60H60V0H-60Z"/><path class="ground" d="M${y.left} 0H${y.right}V${-y.from}H${y.left}Z"/><path class="ramp" d="M${-S.half} 0H${S.half}V${-S.waterline}H${-S.half}Z"/><path class="ramp under" d="M${-S.half} ${-S.waterline}H${S.half}V${-S.end}H${-S.half}Z"/><path class="wall" d="M${-w.at} 0V${-w.to}M${w.at} 0V${-w.to}"/><path class="jetty" d="M${j.at-j.half} ${-j.from}H${j.at+j.half}V${-j.to}H${j.at-j.half}Z"/>`+S.posts.map(([u,v,r])=>`<circle class="post" cx="${v}" cy="${-u}" r="${Math.max(r,.3)}"/>`).join('');
    }
    notices(){const t=this.state?.tow,words=t?.notice&&(t.notice==='shallow'&&t.aboard?'Båden flyder ikke endnu. Tryk B, og bak længere ned i vandet':WHY[t.notice]);if(words)this.api.toast(words,2.4);}

    // The cameras of the driver. While the boat is handed over, the view glides
    // from the car to her own, and the other way when he goes back to the car.
    frame(scene,s,dt,mode,fit){
      const t=s.tow;if(!t)return null;
      this.blend=clamp(this.blend+(t.aboard?1:-1)*dt/2.4,0,1);if(this.blend>=1)return null;
      const land=this.look(scene,t,s,fit,dt);
      // Looking round turns about the rig, and about the boat once she is loose.
      const c=t.car,q=t.hitched?t.trailer:c,mid=scene.V((c.x+q.x)/2,c.heave+1.2,-(c.y+q.y)/2),centre=mid.lerp(scene.V(s.x,s.heave+1,-s.y),Math.max(this.drift(t,s)*.6,smooth(0,.6,this.blend)));
      land.centre=centre;if(this.blend<=0)return land;
      const own=global.TackCraftCamera.frame(scene,s,dt,mode===4?0:mode,fit);if(!own)return t.aboard?null:land;
      // It looks at the boat first, and passes well above the car and the jetty.
      const k=smooth(0,1,this.blend),on=smooth(0,.55,this.blend),pos=land.pos.lerp(own.pos,k);pos.y+=3*Math.sin(Math.PI*k);return {pos,centre,target:land.target.lerp(own.target,on),fov:mix(land.fov,own.fov,k),rigid:own.rigid&&k>.98};
    }
    // How much the picture leans towards the boat: when she lies loose near a car
    // that stands still.
    drift(t,s){return smooth(1,9,clamp(Math.hypot(s.x-t.trailer.x,s.y-t.trailer.y)-2,0,18))*smooth(0,1,this.calm);}
    look(scene,t,s,fit,dt=0){
      const S=global.SailingSlipway,V=(x,y,z)=>scene.V(x,y,z),car=t.car,p=t.trailer,at=(q,x,z,up)=>V(q.x+x*Math.cos(q.theta)+z*Math.sin(q.theta),q.heave+up,-(q.y+x*Math.sin(q.theta)-z*Math.cos(q.theta)));
      this.calm=clamp(this.calm+(Math.abs(car.speed)<.3&&Math.hypot(s.x-car.x,s.y-car.y)<48?dt/1.4:-dt/.9),0,1);
      // With the trailer let go, the picture is of the car alone.
      const tied=t.hitched,off=clamp(Math.hypot(s.x-p.x,s.y-p.y)-2,0,18),lean=this.drift(t,s),slip=(u,v,z)=>{const w=S.world(u,v);return V(w.x,z,-w.y);};
      if(this.view===1){const mid=(tied?at(p,2,0,0):at(car,0,0,0)).lerp(V(s.x,0,-s.y),lean*.6),h=27*fit;return {pos:mid.clone().add(slip(-7,0,0)).sub(slip(0,0,0)).add(V(0,h,0)),target:mid.add(slip(-3.5,0,0)).sub(slip(0,0,0)),fov:48};}
      // High over the bow, down past the stern to where she is going, and from the roof of the car once she is off.
      if(this.view===2)return tied&&!t.off?{pos:at(p,2,0,6.4*fit),target:at(p,-8,0,-1.4),fov:56}:{pos:at(car,-1.2,0,tied?2.9:2.5),target:(tied?at(p,-3,0,0):at(car,-4.2,0,-.6)).lerp(V(s.x,s.heave+.6,-s.y),lean*.7),fov:60};
      const street=Drive().out(t);this.away=clamp((this.away??+street)+(street?1:-1)*dt/1.6,0,1);if(this.view===3&&street)return Drive().ahead(at,car,fit);
      if(this.view===3){const q=S.local(tied?p.x:car.x,tied?p.y:car.y),b=slip(clamp(q.u,-30,22)+1,clamp(q.v*.8,-30,30),0);return {pos:slip(16+off*lean*.35,11.5*fit,4.6),target:b.lerp(V(s.x,0,-s.y),lean*.5).add(V(0,-.6,0)),fov:52};}
      // Over the bonnet, looking down the ramp past the car and the boat. When she
      // is driven ahead for a while, it swings round behind.
      this.ahead=clamp(this.ahead+(car.speed>.5?dt:car.speed<-.05?-3*dt:-.15*dt),0,1.6);
      const behind=!t.rescue&&(street||this.ahead>.9||this.facing>.5&&this.ahead>.1);this.facing=clamp(this.facing+(behind?1:-1)*dt/2.2,0,1);
      const k=smooth(0,1,this.facing),a=mix(.29,Math.PI-.16,k),reach=mix(11.9,tied?17:10.5,k)*fit,front=(tied?at(p,4.2,0,-1.5):at(car,-4.6,0,-1.5)).lerp(V(s.x,-1.2,-s.y),lean*.5);
      // Behind her the picture comes a little after: round the bend, and back when
      // she pulls away.
      const f=this.follow??={theta:car.theta,push:0},behindBy=Math.atan2(Math.sin(car.theta-f.theta),Math.cos(car.theta-f.theta));
      f.theta=car.theta-clamp(behindBy*Math.exp(-dt*3),-.5,.5);f.push+=(clamp(car.ax||0,-6,4)-f.push)*(1-Math.exp(-dt*2.5));
      const eye=at({...car,theta:car.theta-Math.atan2(Math.sin(car.theta-f.theta),Math.cos(car.theta-f.theta))*k},(reach+f.push*.13*k)*Math.cos(a),reach*Math.sin(a)+Math.sin(Math.PI*k)*2,(6.4+k*(tied?2.9:-1.6))*fit);
      // Lower and closer between the houses, and never inside one.
      const yard={pos:eye,target:front.lerp(at(car,3,0,-1),k),fov:50};if(!this.away)return yard;
      const road=Drive().behind(at,{...car,theta:car.theta-Math.atan2(Math.sin(car.theta-f.theta),Math.cos(car.theta-f.theta))},tied&&global.SailingTow.TRAILERS[t.id],f.push,fit,dt),near=smooth(0,1,this.away);
      return {pos:yard.pos.lerp(road.pos,near),target:yard.target.lerp(road.target,near),fov:50};
    }
    // The lines on the reversing camera: where the trailer goes if the angle to
    // the car is held, with marks one, three and six metres behind it.
    drawGuide(scene,s){
      const t=s?.tow,show=!!t&&this.on&&this.view===2&&this.blend<=0&&this.api.kept('launchLines');if(this.guides.hidden===show)this.guides.hidden=!show;if(!show)return;
      const T=global.SailingTow.TRAILERS[t.id],C=global.SailingTow.CAR,tied=t.hitched,p=tied?t.trailer:t.car,{ground}=global.SailingTow,S=global.SailingSlipway,floor=(x,y)=>S.local(x,y).u>0&&!(S.height(x,y)>-9)?-9:ground(x,y),w=this.lines.svg.clientWidth||innerWidth,h=this.lines.svg.clientHeight||innerHeight,sea=s.hydro?.waterHeight??0,v=scene.V(0,0,0);
      const bend=tied?angle(t):0,k=tied?Math.sin(bend)/T.hitch.x:-Math.tan(t.car.steer)/C.wheelbase,half=tied?T.width/2+.12:C.width/2+.05,start=tied?-T.tail+.15:C.rear+.05,point=(d,z)=>{
        // Along the arc: straight back to the tail, and then as she turns.
        const run=d-start,turn=-k*run,th=p.theta+turn,x0=p.x-start*Math.cos(p.theta),y0=p.y-start*Math.sin(p.theta),m=p.theta+turn/2,x=x0-run*Math.cos(m)+z*Math.sin(th),y=y0-run*Math.sin(m)-z*Math.cos(th);
        v.set(x,Math.max(floor(x,y),sea)+.03,-y).project(scene.camera);return v.z<1&&v.z>-1?[(v.x+1)/2*w,(1-v.y)/2*h]:null;};
      const line=(a,b)=>[-half,half].map(z=>{const q=[];for(let i=0;i<=8;i++){const c=point(start+mix(a,b,i/8),z);if(c)q.push(c.map(n=>n.toFixed(1)).join(' '));}return q.length>1?'M'+q.join('L'):'';}).join(''),mark=d=>{const a=point(start+d,-half),b=point(start+d,half);return a&&b?`M${a.map(n=>n.toFixed(1)).join(' ')}L${b.map(n=>n.toFixed(1)).join(' ')}`:'';};
      const set=(node,d)=>node.setAttribute('d',d);set(this.lines.close,line(.2,1)+mark(1));set(this.lines.mid,line(1,3)+mark(3));set(this.lines.far,line(3,6)+mark(6));
      const deg=Math.round(Math.abs(bend)/DEG),text=this.api.setText;text(this.lines.bend,tied?'Vinkel '+deg+'°'+(deg>1?bend>0?' →':' ←':''):global.SailingTow.ACTS.hitch.why(t)?'Krogen: '+metres(global.SailingTow.coupling(t).gap):'Krogen er på plads. E kobler');this.lines.bend.classList.toggle('warn',!!t.sharp);
      text(this.lines.depth,t.depth<=0?'På land':'Dybde ved båden '+metres(t.depth));this.lines.depth.classList.toggle('good',!!t.deep);
    }

    // The pickup is the heaviest thing ashore to build. While one sails she is
    // made a few panels in each picture and her drawing programs are asked for,
    // so that starting with car and trailer does not stand the picture still.
    madeFor(scene){return this.made?.scene===scene?this.made:(this.made={scene,from:performance.now(),making:null,car:null,job:null,done:false});}
    build(made,until){
      made.making??=global.TackTow.carMaking(made.scene.T);
      let step;do step=made.making.next();while(!step.done&&performance.now()<until);
      if(step.done)made.car=step.value;
    }
    prepare(scene){
      const made=this.madeFor(scene),now=performance.now();
      if(made.done||!global.TackTow.carMaking||global.TackLoader?.busy||now-made.from<PREPARE.after)return;
      try{
        if(!made.car){this.build(made,now+PREPARE.slice);return;}
        made.job??={root:made.car.group};
        made.done=!global.TackShaderAhead||global.TackShaderAhead.ready(scene,made.job);
      }catch(error){global.TackCrashLog?.record('contained',error,{part:'bilen forberedes'});made.done=true;made.making=null;}
    }
    // The pickup for this scene: the one made ready, finished now if need be.
    pickup(scene){
      const made=this.madeFor(scene);
      if(!made.car)this.build(made,Infinity);
      made.done=true;return made.car;
    }

    // Car, trailer and slipway in the harbour.
    draw(scene,s){
      this.drawGuide(scene,s);
      // The figure of the boat is ashore first. She is posed after the boat is, see index.html.
      if(global.TackLaunchHand&&!scene.ashore){const hand=this.hand=new global.TackLaunchHand();scene.ashore=now=>hand.update(scene,now);}
      const M=global.TackTow;if(!M)return;const T=scene.T;
      if(this.scene!==scene){this.scene=scene;const slip=M.slip(T);scene.scene.add(slip.group);this.models=null;}
      const t=s?.tow;if(!t){if(this.models)for(const m of Object.values(this.models))(m.group||m.mesh).visible=false;this.prepare(scene);return;}
      if(!this.models||this.models.id!==t.id){
        // The last ones leave the harbour and the graphics card. Before, each change
        // between the boats on trailers left one more car, trailer and two ropes.
        // The pickup is the same behind every boat, and is kept.
        if(this.models)for(const m of Object.values(this.models))if(m!==this.models.car)M.release(m.group||m.mesh);
        const car=this.pickup(scene),trailer=M.trailer(T,t.id),line=M.line(T),tug=M.line(T);this.models={car,trailer,line,tug};Object.defineProperty(this.models,'id',{value:t.id});
        for(const m of [car.group,trailer.group,line.mesh,tug.mesh])scene.scene.add(m);
      }
      const {car,trailer,line,tug}=this.models,put=(g,p)=>{g.visible=true;g.position.set(p.x,p.heave,-p.y);g.rotation.set(p.heel,p.theta,p.pitch,'YZX');};
      put(car.group,t.car);put(trailer.group,t.trailer);
      car.set({steer:t.car.steer,spin:t.car.spin,brake:t.car.brake,reverse:t.car.gear<0,lights:true,pitch:t.car.nod,roll:t.car.sway,bounce:t.car.bounce,driver:!t.parked});
      const R=global.SailingTow.TRAILERS[t.id],eye=global.SailingTow.into(t.trailer,global.SailingTow.at(s,{...R.eye,z:0}));
      trailer.set({spin:t.trailer.roll,rollers:t.rollers,winch:t.winch,brake:t.car.brake,lights:true,lashed:t.lashed,strap:t.strap.on?{from:[R.winch.x,R.winch.y,0],to:[eye.x,eye.y,eye.z],slack:t.strap.pull<20?.04:0}:null,jockey:!t.hitched});
      line.mesh.visible=t.line.on;if(t.line.on){const S=global.SailingSlipway,j=S.jetty,c=S.world(j.to-.35,j.at-j.half+.12),e=global.SailingTow.at(s,{...R.eye,z:0}),d=Math.hypot(c.x-e.x,c.y-e.y);line.set(this.hand?.grip||[c.x,j.deck+.12,-c.y],[e.x,e.z,-e.y],clamp((t.line.length-d)/Math.max(1,d),.01,.5));}
      // The rope that pulls up what has gone too far: from the quay to the car, or
      // from the hook on the car to a trailer that stands alone.
      tug.mesh.visible=!!t.rescue;if(t.rescue){const W=global.SailingTow,S=global.SailingSlipway,C=W.CAR,lone=t.rescue.trailer,e=lone?W.at(t.trailer,{x:R.hitch.x,y:R.hitch.y,z:0}):W.at(t.car,{x:C.wheelbase+C.front-.05,y:.52,z:0}),h=W.at(t.car,{x:C.hitch.x,y:C.hitch.y,z:0}),place=S.local(e.x,e.y),quay=S.world(Math.min(-9,place.u-8),0),to=lone&&S.local(h.x,h.y).u<place.u?[h.x,h.z,-h.y]:[quay.x,S.top+.5,-quay.y];tug.set([e.x,e.z,-e.y],to,.012);}
      this.splash(scene,s,t);
    }
    // Sliding in with way on she throws the water aside. The hull's own spray
    // is worked out for a boat that sails, and does not see this.
    splash(scene,s,t){
      // One burst from the stern for each bit more of her that the water carries.
      const v=Math.hypot(s.vx,s.vy),borne=(s.hydro?.buoyancy||0)/(t.heavy||1e9);if(borne<.03||this.sunk==null||s.time<(this.splashed??0))this.sunk=borne<.03?0:2;
      if(borne<this.sunk+.13)return;const first=this.sunk===0;this.sunk=borne;if(v<.9||borne>1.25||!scene.emitBowSpray)return;
      const R=global.SailingTow.TRAILERS[t.id],low=scene.quality==='low'?.4:1,wind=s.wind||{vx:0,vy:0};if(first){this.splashed=s.time;this.splashSize=clamp(v/3,.3,1.4);}
      const stern=(global.PowerboatLines?.LINES[t.id].transom??-R.bow*.8)+.1;
      for(const side of [-1,1])for(const x of [stern,stern*.6]){
        const q=global.SailingTow.at(s,{x,y:0,z:side*R.beam*.8}),source={x:q.x,y:q.y,height:s.hydro?.waterHeight??0,depth:.12,closing:v,dirX:side*Math.sin(s.theta),dirY:-side*Math.cos(s.theta),driftX:s.vx*.85,driftY:s.vy*.85,waterX:0,waterY:0,relativeX:s.vx,relativeY:s.vy};
        scene.emitBowSpray(s,source,side,Math.min(8,2.4+v*1.6),.7+v*.75,Math.ceil((x===stern?16+v*15:7+v*6)*low),wind);scene.addImpactFoam?.(source,s.time,(x===stern?1:.5)*(.9+v*.6));
      }
    }
    sound(ctx,master,volume){
      const s=this.state,t=s?.tow,running=t&&!t.parked;if(!running&&!this.diesel)return;
      this.small??=global.TackLaunchAudio?.create(ctx,master);this.small?.update(running?t:null,volume*.5,this.splashed,this.splashSize);
      // From the helm the car is heard at its distance, and soon not at all.
      const away=t?.aboard?Math.hypot(s.x-t.car.x,s.y-t.car.y):0;
      this.diesel??=global.TackPickupAudio?.create(ctx,master);this.diesel?.update(running?t.car:null,volume*.5*Math.max(0,1/(1+away/9)-.08));
    }
  }
  const angle=t=>Math.atan2(Math.sin(t.car.theta-t.trailer.theta),Math.cos(t.car.theta-t.trailer.theta));
  global.TackLaunch=Launch;
})(globalThis);
