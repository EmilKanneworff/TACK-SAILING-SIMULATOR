/* The bridge of M/F Lillebjørn: lever, bow thruster, gate, lines and lamps.
   It turns buttons and keys into control.motor. The physics decides what the
   ferry then does, so every order takes the time it takes on board. */
(function(global){
  'use strict';
  const HTML=`
<div class="bridge-lever">
  <span class="dock-label">Motor <span class="keycap">↑</span> <span class="keycap">↓</span></span><b id="bridgeOrder" role="status">Stop</b>
  <div class="lever-row">
    <button type="button" class="keycap" data-lever="-1" aria-label="Træk håndtaget ét trin tilbage">−</button>
    <input id="bridgeThrottle" class="sheet-range" type="range" min="-100" max="100" step="5" value="0" aria-label="Gashåndtag. Under nul er bak, over nul er frem">
    <button type="button" class="keycap" data-lever="1" aria-label="Skub håndtaget ét trin frem">+</button>
    <button type="button" class="keycap lever-stop" data-lever="0" title="Neutral (N)">Stop</button>
  </div>
  <div class="shaft-track" title="Hvad skruen faktisk gør. Motoren følger langsomt efter håndtaget."><i id="bridgeShaft"></i></div>
</div>`;
  const PANEL=`
<div class="bridge-panel" role="group" aria-label="Færgens udstyr">
  <div class="bridge-buttons">
    <button type="button" data-hold="KeyQ" title="Skubber vand mod bagbord, så stævnen drejer mod styrbord" aria-label="Bovpropel skubber vand mod bagbord. Stævnen drejer mod styrbord. Hold nede"><span aria-hidden="true">◀</span> Bov <kbd>Q</kbd></button>
    <button type="button" data-hold="KeyE" title="Skubber vand mod styrbord, så stævnen drejer mod bagbord" aria-label="Bovpropel skubber vand mod styrbord. Stævnen drejer mod bagbord. Hold nede">Bov <span aria-hidden="true">▶</span> <kbd>E</kbd></button>
    <button type="button" data-toggle="ramp" aria-pressed="false"><span>Sænk rampe</span> <kbd>F</kbd></button>
    <button type="button" data-toggle="moor" aria-pressed="false"><span>Fortøj</span> <kbd>M</kbd></button>
    <button type="button" data-toggle="lights" aria-pressed="false">Lanterner <kbd>L</kbd></button>
    <button type="button" data-toggle="searchlight" aria-pressed="false">Projektør <kbd>K</kbd></button>
    <button type="button" data-hold="KeyT" aria-label="Horn. Hold nede">Horn <kbd>T</kbd></button>
  </div>
  <div class="bridge-status"><span id="bridgeLoad"></span><span id="bridgeRevs" title="Motorens omdrejninger i minuttet"></span><span id="bridgeBerth"></span></div>
</div>`;
  const KEYS={KeyF:'ramp',KeyM:'moor',KeyL:'lights',KeyK:'searchlight'},HELD=['KeyQ','KeyE','KeyT'];
  const fresh=()=>({throttle:0,ramp:false,moor:false,lights:false,searchlight:false});
  const comma=(x,n=0)=>x.toFixed(n).replace('.',',');

  class Bridge{
    constructor(api){
      this.api=api;this.order=fresh();this.held=new Set();this.leverHeld=0;this.neutralStop=0;
      const $=id=>document.getElementById(id),trim=document.querySelector('#sailingDock .trim-card'),lever=document.createElement('div');
      lever.id='bridgeLever';lever.innerHTML=HTML;trim.insertBefore(lever,trim.querySelector('.helm-feedback'));
      const panel=document.createElement('section');panel.id='bridgePanel';panel.setAttribute('aria-label','Kommandobro');panel.innerHTML=PANEL;
      document.querySelector('#sailingDock .dock-fittings').prepend(panel);
      this.slider=$('bridgeThrottle');this.orderText=$('bridgeOrder');this.shaft=$('bridgeShaft');this.loadText=$('bridgeLoad');this.berthText=$('bridgeBerth');this.revsText=$('bridgeRevs');this.panel=panel;
      this.slider.oninput=()=>{const v=+this.slider.value/100;this.order.throttle=Math.abs(v)<.06?0:v;};
      // The next key should steer the ship, not the slider.
      this.slider.onchange=()=>document.getElementById('sea').focus({preventScroll:true});
      for(const b of lever.querySelectorAll('[data-lever]'))b.onclick=()=>{const step=+b.dataset.lever;this.order.throttle=step?Math.max(-1,Math.min(1,Math.round((this.order.throttle+step*.1)*10)/10)):0;};
      for(const b of panel.querySelectorAll('[data-toggle]'))b.onclick=()=>this.toggle(b.dataset.toggle);
      for(const b of panel.querySelectorAll('[data-hold]')){
        const release=()=>this.held.delete(b.dataset.hold);
        b.onpointerdown=e=>{b.setPointerCapture?.(e.pointerId);this.held.add(b.dataset.hold);api.wake();};
        b.onpointerup=b.onpointercancel=b.onlostpointercapture=b.onblur=release;
        b.onkeydown=e=>{if(e.code==='Enter'||e.code==='Space'){e.preventDefault();e.stopPropagation();this.held.add(b.dataset.hold);}};b.onkeyup=release;
      }
    }
    get active(){return this.api.boat()==='ferry';}
    reset(state){this.order=fresh();this.held.clear();this.said=null;this.leaving=null;if(state?.motor?.moored){this.order.moor=true;this.order.ramp=state.motor.ramp>.5;}}
    release(){this.held.clear();}
    toggle(name){
      this.order[name]=!this.order[name];
      // Making fast means stopping the engine first.
      if(name==='moor'&&this.order.moor)this.order.throttle=0;
      if(name==='moor'&&!this.order.moor&&this.order.ramp){this.order.ramp=false;this.api.toast('Rampen hæves, og trosserne går',3);}
    }
    // Returns true when the key belongs to the bridge.
    key(code){
      if(!this.active)return false;
      if(KEYS[code]){this.toggle(KEYS[code]);return true;}
      if(code==='KeyN'){this.order.throttle=0;return true;}
      if(HELD.includes(code)){this.held.add(code);return true;}
      return /^(Digit|Numpad)[123]$/.test(code)||code==='KeyZ'||code==='KeyX';
    }
    keyUp(code){
      this.held.delete(code);
      // A quick second press can fall between two simulation steps.
      if(['ArrowUp','ArrowDown','KeyW','KeyS'].includes(code))this.blocked=false;
    }
    // One simulation step. The lever stops at neutral, and must be let go
    // before it can pass on to the other side.
    control(push,dt){
      const o=this.order;
      if(!push)this.blocked=false;
      else if(!this.blocked){
        const next=Math.max(-1,Math.min(1,o.throttle+push*.45*dt));
        if(o.throttle*push<0&&next*push>=0){o.throttle=0;this.blocked=true;}else o.throttle=next;
      }
      // Power ahead at the quay is the order to leave: the crew lets go and
      // raises the ramp, so she can never pull at lines the player forgot.
      if(this.said&&o.moor&&o.throttle>.08){o.moor=o.ramp=false;this.api.toast('Trosserne kastes, og rampen hæves',4);}
      const down=c=>this.held.has(c)?1:0;
      return {throttle:Math.abs(o.throttle)<.03&&!push?0:o.throttle,// Named after the water it throws: E blows to starboard and the bow goes
        // to port.
        bow:down('KeyQ')-down('KeyE'),ramp:o.ramp,moor:o.moor,lights:o.lights,searchlight:o.searchlight,horn:!!down('KeyT')};
    }
    // Orders the ship refuses go back, so the buttons show the truth.
    notices(state){
      const m=state?.motor;if(!m)return;
      if(m.notice==='ramp-speed'){this.order.ramp=false;this.api.toast('Rampen kan først sænkes under 2,5 knob',4);}
      if(m.notice==='moor-far'&&this.order.moor){this.order.moor=false;this.api.toast(this.moorAdvice(state),5);}
      const event=m.moored?m.moored:'';
      if(this.said!=null&&event!==this.said){const F=global.SailingFerry;this.api.toast(event?'Fortøjet i '+F.nameOf(event)+(m.ramp<.5?' · sænk rampen med F':''):'Trosserne er inde',4);}
      // Until she is clear of the harbour the crew is leaving, not arriving.
      if(this.said&&!event)this.leaving=this.said;else if(event)this.leaving=null;
      this.said=event;
    }
    moorAdvice(state){
      const F=global.SailingFerry,b=F.nearestBerth(state);
      if(!b||b.distance>60)return 'Der er intet færgeleje her';
      if(b.off>F.BERTH.angle)return 'Vend agterenden mod kajen, før du fortøjer';
      if(b.distance>F.BERTH.distance)return 'Bak tættere på kajen · '+comma(b.distance)+' m endnu';
      return 'For hurtigt til at få trosserne i land';
    }
    update(state){
      const on=this.active;document.body.classList.toggle('ferry-mode',on);
      if(!on||!state.motor)return;
      const m=state.motor,o=this.order,set=this.api.setText,value=String(Math.round(o.throttle*100));
      if(this.slider.value!==value&&document.activeElement!==this.slider||Math.abs(this.slider.value-value)>4)this.slider.value=value;
      const word=Math.abs(o.throttle)<.03?'Stop':(o.throttle>0?'Frem ':'Bak ')+Math.round(Math.abs(o.throttle)*100)+' %';
      set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);
      const shaft=m.shaft||0;this.shaft.style.left=(shaft<0?50+shaft*50:50)+'%';this.shaft.style.width=Math.abs(shaft)*50+'%';
      for(const b of this.panel.querySelectorAll('[data-toggle]')){
        const name=b.dataset.toggle,label=b.querySelector('span'),down=!!o[name];b.setAttribute('aria-pressed',String(down));
        if(name==='ramp')set(label,m.ramp>.02&&m.ramp<.98?(m.rampOrder?'Rampe ned ':'Rampe op ')+Math.round(m.ramp*100)+' %':down?'Hæv rampe':'Sænk rampe');
        if(name==='moor')set(label,m.moored?'Kast los':'Fortøj');
      }
      for(const b of this.panel.querySelectorAll('[data-hold]'))b.classList.toggle('input-active',this.held.has(b.dataset.hold));
      set(this.loadText,m.car?'1 bil om bord':m.passengers+' af 20 passagerer');
      // Perkins M215C: idles near 650, and gives its 158 kW at 2500 rpm.
      const rpm=Math.round((Math.max(650,2500*Math.abs(shaft)))/50)*50;set(this.revsText,(rpm>999?Math.floor(rpm/1000)+'.'+String(rpm%1000).padStart(3,'0'):rpm)+' o/min');
      const F=global.SailingFerry,b=F.nearestBerth(state);
      set(this.berthText,m.moored?'Ved '+F.nameOf(m.moored)+(m.ramp<.98?' · rampen er oppe':''):this.destination(state,b));
    }
    destination(state,nearest){
      const F=global.SailingFerry,all=F.berths();if(!all.length)return '';
      const goal=nearest?.distance<60?nearest:all.find(b=>b.id!==state.motor.lastPort)||nearest;
      const d=Math.hypot(goal.x-state.x,goal.y-state.y);
      return F.nameOf(goal.id)+' · '+(d>950?comma(d/1000,1)+' km':Math.round(d)+' m');
    }
    // What to do next, in the order a skipper does it.
    advice(state){
      const m=state.motor,F=global.SailingFerry;if(!m)return null;
      const speed=Math.hypot(state.vx,state.vy)*1.943844,b=F.nearestBerth(state);
      if(m.moored&&m.throttle<0)return ['Færgen er fortøjet','Giv frem med ↑ for at sejle ud',true];
      if(m.moored){
        const busy=m.exchange>0;
        if(m.ramp<.98)return m.rampOrder?['Rampen sænkes','Vent, til den ligger på kajen',false]:m.ramp>.02?['Rampen hæves','Giv frem med ↑ for at sejle ud',false]:
          m.lastPort===m.moored&&(m.passengers||m.car)?['Klar til afgang','Giv frem med ↑. Trosserne kastes af sig selv',false]:['Ved kajen','Sænk rampen med F',false];
        if(busy)return [m.car&&m.lastPort!==m.moored?'Bilen kører i land':m.lastPort!==m.moored?'Passagererne går i land':'Der bordes','Vent, til alle er over rampen',false];
        return ['Alle er om bord','Giv frem med ↑. Rampe og trosser klares af besætningen',false];
      }
      if(m.ramp>.3&&speed>1.5)return ['Rampen er nede','Hæv rampen med F, før du sejler',true];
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
        if(F.canMoor(state,b))return ['Klar til at fortøje','Tryk M',false];
        return ['Bak ind til kajen','Lidt bak ad gangen · hold agterenden lige med Q og E',false];
      }
      if(m.throttle&&m.throttle*m.shaft<0)return ['Gearet skifter','Skruen skal stoppe, før den går den anden vej',false];
      if(Math.abs(m.throttle-m.shaft)>.25)return ['Motoren følger håndtaget','22 ton tager tid at sætte i gang og standse',false];
      if(speed<.4)return ['Færgen ligger stille','Giv frem med ↑ · bovpropel med Q og E',false];
      return ['På vej mod '+(this.destination(state,b)||'åbent vand'),'Begynd drejet i god tid, og tag farten af tidligt',false];
    }
  }
  global.TackFerryBridge=Bridge;
})(globalThis);
