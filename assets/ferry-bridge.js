/* The bridge of M/F Lillebjørn: lever, bow thruster, gate, lines and lamps.
   It turns buttons and keys into control.motor. The physics decides what the
   ferry then does, so every order takes the time it takes on board. */
(function(global){
  'use strict';
  // The lever in the dock. Every boat with an engine has the same one. The
  // slider is the order, and the bar on it is what the propeller does by now.
  const face=(id,glides)=>`
<div class="bridge-lever">
  <span class="dock-label">Motor</span>
  <input id="${id}Throttle" class="sheet-range" type="range" min="-100" max="100" step="1" value="0" title="Prikken er håndtaget. Den lyse streg er skruen, som følger langsomt efter" aria-label="Gashåndtag. Under nul er bak, over nul er frem">
  <button type="button" class="keycap lever-stop" title="Skruen kobles fra, og ${glides} videre af sig selv (N)">Neutral</button>
</div>`;
  const PANEL=`
<div class="bridge-panel" role="group" aria-label="Færgens udstyr">
  <div class="bridge-buttons">
    <button type="button" data-hold="KeyQ" title="Skubber vand mod bagbord, så stævnen drejer mod styrbord" aria-label="Bovpropel skubber vand mod bagbord. Stævnen drejer mod styrbord. Hold nede"><span aria-hidden="true">◀</span> Bov <kbd>Q</kbd></button>
    <button type="button" data-hold="KeyE" title="Skubber vand mod styrbord, så stævnen drejer mod bagbord" aria-label="Bovpropel skubber vand mod styrbord. Stævnen drejer mod bagbord. Hold nede">Bov <span aria-hidden="true">▶</span> <kbd>E</kbd></button>
    <button type="button" data-toggle="ramp" aria-pressed="false"><span>Sænk rampe</span> <kbd>F 4</kbd></button>
    <button type="button" data-toggle="moor" aria-pressed="false"><span>Fortøj</span> <kbd>F 5</kbd></button>
    <button type="button" data-toggle="lights" aria-pressed="false">Lanterner <kbd>L</kbd></button>
    <button type="button" data-toggle="searchlight" aria-pressed="false">Projektør <kbd>K</kbd></button>
    <button type="button" data-stand aria-pressed="false" title="Motoren bakker selv, til færgen ligger stille, og går så i neutral. Tryk igen for at afbryde">Brems <kbd>X</kbd></button>
    <button type="button" data-hold="KeyT" aria-label="Horn. Hold nede">Horn <kbd>T</kbd></button>
    <button type="button" data-wing hidden title="Gå ud på brovingen og se ned langs siden: bagbord, styrbord og ind igen (U)">Brovinge <kbd>U</kbd></button>
  </div>
  <div class="bridge-status"><span id="bridgeLoad"></span><span id="bridgeRevs" title="Motorens omdrejninger i minuttet"></span><span id="bridgeBerth"></span></div>
</div>`;
  const KEYS={KeyF:'ramp',KeyM:'moor',KeyL:'lights',KeyK:'searchlight'},HELD=['KeyQ','KeyE','KeyT'];
  const fresh=()=>({throttle:0,ramp:false,moor:false,lights:false,searchlight:false});
  const comma=(x,n=0)=>x.toFixed(n).replace('.',',');
  // Revolutions to the nearest fifty, as a needle is read.
  const revs=x=>{const n=Math.round(x/50)*50;return (n>999?Math.floor(n/1000)+'.'+String(n%1000).padStart(3,'0'):n)+' o/min';};

  // An engine lever, on the ferry's bridge and in the yacht's cockpit alike.
  class Lever{
    mount(id,glides){
      const trim=document.querySelector('#sailingDock .trim-card'),lever=document.createElement('div'),$=part=>document.getElementById(id+part);
      lever.id=id+'Lever';lever.innerHTML=face(id,glides);trim.insertBefore(lever,document.getElementById('sheetControl'));
      const order=this.orderText=document.createElement('b');order.id=id+'Order';order.setAttribute('role','status');trim.querySelector('.helm-word').prepend(order);
      this.wire(lever,$('Throttle'));
    }
    // Its buttons and words, out of sight: the dials show how they stand.
    mountPanel(id,label,html){
      const panel=this.panel=document.createElement('section');panel.id=id+'Panel';panel.setAttribute('aria-label',label);panel.innerHTML=html;
      document.querySelector('#sailingDock .dock-fields').append(panel);
      this.standButton=panel.querySelector('[data-stand]');this.standButton.onclick=()=>this.stand();
      return panel;
    }
    showStand(){this.standButton.setAttribute('aria-pressed',String(this.standing));this.standButton.classList.toggle('input-active',this.standing);}
    // One step. A tap moves the lever two per cent. Held, it runs smoothly and
    // fast, from stop to full in about a second. It stops at neutral, and must
    // be let go before it passes to the other side.
    run(push,dt,state){
      for(const step of this.taps.splice(0)){this.standing=false;this.blocked=this.push(step*.02);this.leverHeld=dt;}
      if(!push){this.blocked=false;this.leverHeld=0;if(this.standing&&state)this.standStill(state);}
      else if(!this.blocked){
        this.standing=false;this.leverHeld+=dt;
        this.blocked=this.push(push*(.25+.95*Math.min(1,this.leverHeld/.3))*dt);
      }
      return push;
    }
    // Moves the lever by a share of its travel, never past neutral.
    push(change){
      const now=this.order.throttle,next=now+change;
      this.order.throttle=now*change<0&&next*change>=0?0:Math.max(-1,Math.min(1,next));
      return now*change<0&&this.order.throttle===0;
    }
    // Sets the lever by hand. Close to the middle it falls into neutral.
    setThrottle(v){this.standing=false;this.braking=null;this.order.throttle=Math.abs(v)<.04?0:Math.max(-1,Math.min(1,v));}
    neutral(){this.setThrottle(0);}
    stand(){this.standing=!this.standing;this.braking=null;if(!this.standing)this.order.throttle=0;}
    shaftOf(state){return state.motor?.shaft;}
    // Brings her to rest as a skipper does it: a firm pull against the way until
    // the shaft has just enough left in it, and then out of gear. `cut` is set
    // while it runs down. If wind or sea still carry her, she gets up to two more.
    standStill(state){
      const shaft=this.shaftOf(state);if(shaft==null)return;
      const way=state.vx*Math.cos(state.theta)+state.vy*Math.sin(state.theta);
      // Where she ends if the shaft is let go now: it still pulls as it stops.
      const ahead=way+shaft*Math.abs(shaft)*.9,b=this.braking??={from:Math.sign(ahead)||1,cut:0,pulls:1};
      if(ahead*b.from<-.1){b.cut||=1;this.order.throttle=0;}
      else if(!b.cut)this.order.throttle=-b.from*Math.max(.35,Math.min(1,Math.abs(ahead)/1.6));
      if(b.cut&&Math.abs(shaft)<.12){
        if(Math.abs(way)<.2||b.pulls>2)this.neutral();else this.braking={from:Math.sign(ahead)||1,cut:0,pulls:b.pulls+1};
      }
    }
    wire(root,slider){
      this.slider=slider;
      slider.oninput=()=>this.setThrottle(+slider.value/100);
      // The next key should steer the ship, not the slider.
      slider.onchange=()=>document.getElementById('sea').focus({preventScroll:true});
      root.querySelector('.lever-stop').onclick=()=>this.neutral();
    }
    // Works for as long as it is held down, with a finger or from the keyboard.
    holdButton(b,code){
      const release=()=>this.held.delete(code);
      b.onpointerdown=e=>{b.setPointerCapture?.(e.pointerId);this.held.add(code);this.api.wake();};
      b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onblur=release;
      b.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();this.held.add(code);}};b.onkeyup=release;
    }
    showSlider(){
      const value=String(Math.round(this.order.throttle*100));
      if(this.slider.value!==value&&document.activeElement!==this.slider||Math.abs(this.slider.value-value)>4)this.slider.value=value;
    }
    // Out of gear a boat carries her way for minutes, so the word says so.
    word(state,fast){
      const v=this.order.throttle,speed=Math.hypot(state.vx,state.vy)*1.943844;
      return this.standing?'Bremser':Math.abs(v)>=.03?(v>0?'Frem ':'Bak ')+Math.round(Math.abs(v)*100)+' %':speed>.4&&!fast?'Neutral · glider':'Neutral';
    }
    showShaft(shaft){
      const from=(50+Math.min(0,shaft)*50).toFixed(1)+'%',to=(50+Math.max(0,shaft)*50).toFixed(1)+'%',style=this.slider.style;
      if(this.shown!==from+to){this.shown=from+to;style.setProperty('--from',from);style.setProperty('--to',to);}
    }
  }

  class Bridge extends Lever{
    constructor(api){
      super();this.api=api;this.order=fresh();this.held=new Set();this.leverHeld=0;this.taps=[];this.standing=false;
      const $=id=>document.getElementById(id);this.mount('bridge','færgen glider');
      const panel=this.mountPanel('bridge','Kommandobro',PANEL);
      this.loadText=$('bridgeLoad');this.berthText=$('bridgeBerth');this.revsText=$('bridgeRevs');
      for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=()=>this.toggle(b.dataset.toggle);
      for(const b of panel.querySelectorAll('[data-hold]'))this.holdButton(b,b.dataset.hold);
      // A ship with bridge wings: the same as U, out to port, to starboard and in again.
      this.wingButton=panel.querySelector('[data-wing]');
      this.wingButton.onclick=()=>global.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyU',key:'u',bubbles:true}));
    }
    // What the button for an order says, and whether it is on.
    face(name,state){
      const m=state.motor||{},on=!!this.order[name]||name==='moor'&&!!this.api.berthed?.(),key=Object.keys(KEYS).find(code=>KEYS[code]===name)?.slice(3);
      return {on,key,label:name==='ramp'?m.ramp>.02&&m.ramp<.98?(m.rampOrder?'Rampe ned ':'Rampe op ')+Math.round(m.ramp*100)+' %':this.bow?on?'Luk porten':'Åbn porten':on?'Hæv rampe':'Sænk rampe'
        :name==='moor'?m.moored||on?'Kast los':'Fortøj':{lights:'Lanterner',searchlight:'Projektør'}[name]};
    }
    get active(){return global.SailingFerry.isFerry(this.api.boat());}
    // Faaborg III has her port in the bow, so she lies the other way round.
    get config(){return global.SailingBoats.CONFIGS[this.api.boat()];}
    get bow(){return !!this.config?.berthBow;}
    reset(state){this.order=fresh();this.held.clear();this.standing=false;this.leverHeld=0;this.taps=[];this.said=null;this.leaving=null;if(state?.motor?.moored){this.order.moor=true;this.order.ramp=state.motor.ramp>.5;}}
    release(){this.held.clear();}
    toggle(name){
      // At any other quay she lies on ordinary mooring lines.
      if(name==='moor'&&this.api.moor?.(!this.order.moor)){this.order.throttle=0;this.standing=false;return;}
      this.order[name]=!this.order[name];
      if(name==='off'&&this.order.off){this.order.throttle=0;this.standing=false;}
      // Making fast means stopping the engine first.
      if(name==='moor'&&this.order.moor){this.order.throttle=0;this.standing=false;}
      if(name==='moor'&&!this.order.moor&&this.order.ramp){this.order.ramp=false;this.api.toast('Rampen hæves, og trosserne går',3);}
    }
    // Returns true when the key belongs to the bridge.
    key(code){
      if(!this.active)return false;
      // Counted here, so two quick taps between two steps both move the lever.
      if(code==='ArrowUp'||code==='KeyW')this.taps.push(1);else if(code==='ArrowDown'||code==='KeyS')this.taps.push(-1);
      if(code==='KeyI'){this.toggle('off');return true;}
      if(KEYS[code]){this.toggle(KEYS[code]);return true;}
      if(code==='KeyN'){this.neutral();return true;}
      if(code==='KeyX'){this.stand();return true;}
      if(HELD.includes(code)){this.held.add(code);return true;}
      return /^(Digit|Numpad)[123]$/.test(code)||code==='KeyZ';
    }
    keyUp(code){
      this.held.delete(code);
      // A quick second press can fall between two simulation steps.
      if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(code)){this.blocked=false;this.leverHeld=0;}
    }
    // One simulation step.
    control(push,dt,state){
      const o=this.order;push=this.run(push,dt,state);
      if(o.off){o.throttle=0;push=0;}
      // Power ahead at the quay is the order to leave: the crew lets go and
      // raises the ramp, so she can never pull at lines the player forgot.
      // The player casts off and raises the ramp; the lever and the wheel never do
      // (owner, 29 Dec). Asking for way while she is held only says what to do first.
      if(this.said&&(o.moor||o.ramp)&&Math.abs(o.throttle)>.08){
        const now=performance.now();if(!(now-(this.hinted||0)<4000)){this.hinted=now;this.api.toast(o.ramp?(this.bow?'Luk porten først (F 4)':'Hæv rampen først (F 4)'):'Kast trosserne først (F 5)',4);}
      }
      const down=c=>this.held.has(c)?1:0;
      return {throttle:Math.abs(o.throttle)<.03&&!push?0:o.throttle,// Named after the water it throws: E blows to starboard and the bow goes
        // to port.
        bow:down('KeyQ')-down('KeyE'),ramp:o.ramp,moor:o.moor,lights:o.lights,searchlight:o.searchlight,horn:!!down('KeyT'),off:o.off};
    }
    // Orders the ship refuses go back, so the buttons show the truth.
    notices(state){
      const m=state?.motor;if(!m)return;
      if(m.notice==='ramp-speed'){this.order.ramp=false;this.api.toast('Rampen kan først sænkes under 2,5 knob',4);}
      if(m.notice==='moor-far'&&this.order.moor){this.order.moor=false;this.api.toast(this.moorAdvice(state),5);}
      const event=m.moored?m.moored:'';
      if(this.said!=null&&event!==this.said){const F=global.SailingFerry;this.api.toast(event?'Fortøjet i '+F.nameOf(event)+(m.ramp<.5?' · sænk rampen med F 4':''):'Trosserne er inde',4);}
      // Until she is clear of the harbour the crew is leaving, not arriving.
      if(this.said&&!event)this.leaving=this.said;else if(event)this.leaving=null;
      this.said=event;
    }
    moorAdvice(state){
      const F=global.SailingFerry,b=F.nearestBerth(state);
      if(!b||b.distance>60)return 'Der er intet færgeleje her';
      if(b.off>F.BERTH.angle)return 'Vend '+(this.bow?'stævnen':'agterenden')+' mod kajen, før du fortøjer';
      if(b.distance>F.BERTH.distance)return (this.bow?'Sejl':'Bak')+' tættere på kajen · '+comma(b.distance)+' m endnu';
      return 'For hurtigt til at få trosserne i land';
    }
    update(state){
      const on=this.active;document.body.classList.toggle('ferry-mode',on);
      if(!on||!state.motor)return;
      const m=state.motor,o=this.order,set=this.api.setText,word=this.word(state,m.moored);this.showSlider();
      set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);
      this.showStand();const shaft=m.shaft||0;this.showShaft(shaft);
      for(const b of this.panel.querySelectorAll('[data-toggle]')){
        const face=this.face(b.dataset.toggle,state),label=b.querySelector('span');b.setAttribute('aria-pressed',String(face.on));if(label)set(label,face.label);
      }
      // The bow buttons stay lit while the thruster runs, also as it spins down.
      for(const b of this.panel.querySelectorAll('[data-hold]'))b.classList.toggle('input-active',this.held.has(b.dataset.hold)||b.dataset.hold==='KeyQ'&&m.bow>.05||b.dataset.hold==='KeyE'&&m.bow<-.05);
      this.wingButton.hidden=!this.config?.bridgeWings;
      const room=this.config?.service;
      set(this.loadText,room?(m.cars||0)+' af '+room.cars+' biler · '+m.passengers+' af '+room.passengers+' passagerer':m.car?'1 bil om bord':m.passengers+' af 20 passagerer');
      // The same number as the engines are heard at. They idle near 650, and give full power at 2500.
      const d=m.diesels;set(this.revsText,revs(d?(d[0].shown+d[1].shown)/2:Math.max(650,2500*Math.abs(shaft))));
      const F=global.SailingFerry,b=F.nearestBerth(state);
      set(this.berthText,m.moored?'Ved '+F.nameOf(m.moored)+(m.ramp<.98?' · rampen er oppe':''):this.destination(state,b));
    }
    destination(state,nearest){
      const F=global.SailingFerry,all=F.berths(this.api.boat());if(!all.length)return '';
      // Her route goes round in the order of her berths.
      const route=this.config?.berthPorts,last=route?.indexOf(state.motor.lastPort)??-1,next=route&&route.slice(last+1).concat(route).map(id=>all.find(b=>b.id===id)).find(Boolean);
      const goal=nearest?.distance<60?nearest:next||all.find(b=>b.id!==state.motor.lastPort)||nearest;
      const d=Math.hypot(goal.x-state.x,goal.y-state.y);
      return F.nameOf(goal.id)+' · '+(d>950?comma(d/1000,1)+' km':Math.round(d)+' m');
    }
    bowAdvice(state,m,F,b,speed){
      if(m.moored){
        if(m.ramp<.98)return m.rampOrder?['Porten åbnes','Vent, til rampen ligger på kajen',false]:m.ramp>.02?['Porten lukkes','Bak med ↓, når den er lukket',false]:
          m.lastPort===m.moored&&(m.passengers||m.cars)?['Klar til afgang','Luk porten (F 4), kast trosserne (F 5), og bak ud med ↓',false]:['Ved kajen','Åbn porten med F 4',false];
        if(m.exchange>0)return [m.lastPort!==m.moored?m.cars?'Bilerne kører i land':'Passagererne går i land':m.waiting?.[m.moored]?.cars?'Bilerne kører om bord':'Der bordes','Vent, eller luk porten (F 4) og kast trosserne (F 5) for at sejle nu',false];
        return ['Alle er om bord','Luk porten (F 4), kast trosserne (F 5), og bak ud med ↓',false];
      }
      if(m.ramp>.02&&speed>1.5)return ['Porten er åben','Luk porten med F 4, før du sejler',true];
      if(this.standing)return ['Færgen bremser','Skruerne arbejder imod farten, til hun ligger stille',false];
      if(state.ground?.contact&&speed<2.5)return ['Færgen ligger mod kajen','Bak fri med ↓, og drej stævnen væk med Q eller E',true];
      if(b&&b.distance<130&&this.leaving!==b.id){
        if(speed>4.5)return ['For høj fart i havnen','Tag gassen af nu. Færgen løber langt.',true];
        if(b.off>F.BERTH.angle)return ['Læg til med stævnen','Drej stævnen mod kajen med Q og E',false];
        if(F.canMoor(state,b))return ['Klar til at fortøje','Tryk M',false];
        return ['Sejl ind til kajen','Lidt frem ad gangen · hold hende lige med Q og E',false];
      }
      if(b&&b.distance>=130)this.leaving=null;
      if(!m.throttle&&speed>=.4)return ['Færgen glider','Gashåndtaget står i neutral. Tryk X for at bremse helt ned',false];
      if(speed<.4)return ['Færgen ligger stille','Frem med ↑ · rattet alene drejer skruerne på tværs · bovpropel med Q og E',false];
      return ['På vej mod '+(this.destination(state,b)||'åbent vand'),'Begynd drejet i god tid, og tag farten af tidligt',false];
    }
    // What to do next, in the order a skipper does it.
    advice(state){
      const m=state.motor,F=global.SailingFerry;if(!m)return null;
      if(this.order.off)return ['Motoren er slukket','Tryk I, eller Nøglen, for at starte',false];
      const speed=Math.hypot(state.vx,state.vy)*1.943844,b=F.nearestBerth(state);
      if(this.bow)return this.bowAdvice(state,m,F,b,speed);
      if(m.moored&&m.throttle<0)return ['Færgen er fortøjet','Giv frem med ↑ for at sejle ud',true];
      if(m.moored){
        const busy=m.exchange>0;
        if(m.ramp<.98)return m.rampOrder?['Rampen sænkes','Vent, til den ligger på kajen',false]:m.ramp>.02?['Rampen hæves','Giv frem med ↑ for at sejle ud',false]:
          m.lastPort===m.moored&&(m.passengers||m.car)?['Klar til afgang','Hæv rampen (F 4), kast trosserne (F 5), og giv frem med ↑',false]:['Ved kajen','Sænk rampen med F 4',false];
        if(busy)return [m.car&&m.lastPort!==m.moored?'Bilen kører i land':m.lastPort!==m.moored?'Passagererne går i land':'Der bordes','Vent, til alle er over rampen',false];
        return ['Alle er om bord','Hæv rampen (F 4), kast trosserne (F 5), og giv frem med ↑',false];
      }
      if(m.ramp>.3&&speed>1.5)return ['Rampen er nede','Hæv rampen med F 4, før du sejler',true];
      if(this.standing)return ['Færgen bremser','Motoren arbejder imod farten, til hun ligger stille',false];
      if(state.ground?.contact&&speed<2.5)return ['Færgen ligger mod kajen','Bak fri med ↓, og drej stævnen væk med Q eller E',true];
      const leaving=b&&this.leaving===b.id;
      if(leaving&&b.distance>=130)this.leaving=null;
      if(leaving&&b.distance<130){
        if(speed>7)return ['For høj fart i havnen','Tag lidt af gassen. Færgen løber langt.',true];
        if(m.throttle&&m.throttle*m.shaft<0)return ['Gearet skifter','Skruen skal stoppe, før den går den anden vej',false];
        if(b.distance<9)return ['Kom fri af kajen','Lidt frem med ↑ · hold afstand med Q og E',false];
        return ['Ud af havnen','Drej med ←/→, hjælp til med Q og E · følg den stiplede rute på kortet',false];
      }
      if(b&&b.distance<130){
        if(speed>4.5)return ['For høj fart i havnen','Tag gassen af nu. Færgen løber langt.',true];
        if(b.off>F.BERTH.angle)return ['Læg til med agterenden','Drej stævnen fra kajen med Q og E',false];
        if(F.canMoor(state,b))return ['Klar til at fortøje','Tryk F 5 for at fortøje',false];
        return ['Bak ind til kajen','Lidt bak ad gangen · hold agterenden lige med Q og E',false];
      }
      if(m.throttle&&m.throttle*m.shaft<0)return ['Gearet skifter','Skruen skal stoppe, før den går den anden vej',false];
      if(Math.abs(m.throttle-m.shaft)>.25)return ['Motoren følger håndtaget','22 ton tager tid at sætte i gang og standse',false];
      if(!m.throttle&&speed>=.4)return ['Færgen glider','Motoren er i neutral. Tryk X for at bremse helt ned',false];
      if(speed<.4)return ['Færgen ligger stille','Giv frem med ↑ · bovpropel med Q og E',false];
      return ['På vej mod '+(this.destination(state,b)||'åbent vand'),'Begynd drejet i god tid, og tag farten af tidligt',false];
    }
  }
  Lever.revs=revs;global.TackLever=Lever;global.TackFerryBridge=Bridge;
})(globalThis);
