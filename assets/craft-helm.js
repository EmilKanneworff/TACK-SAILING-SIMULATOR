/* The helm of the fast motor craft: the lever every engine in the game has,
   and beside it each craft's own buttons and words. The ferry keeps her bridge,
   and Helms hands every call to the one who has the wheel. */
(function(global){
  'use strict';
  const KNOT=1.943844,HELD=['KeyQ','KeyE','KeyT'],LEVER={ArrowUp:1,KeyW:1,ArrowDown:-1,KeyS:-1};
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),ahead=s=>s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta);
  const fresh=()=>({throttle:0,lights:false});
  const PANEL=`
<div class="bridge-panel" role="group" aria-label="Bådens udstyr">
  <div class="bridge-buttons">
    <button type="button" data-press="KeyQ" title="Motorerne trækker hver sin vej, så båden drejer på stedet mod bagbord" aria-label="Drej på stedet mod bagbord. Hold nede"><span aria-hidden="true">◀</span> På stedet <kbd>Q</kbd></button>
    <button type="button" data-press="KeyE" title="Motorerne trækker hver sin vej, så båden drejer på stedet mod styrbord" aria-label="Drej på stedet mod styrbord. Hold nede">På stedet <span aria-hidden="true">▶</span> <kbd>E</kbd></button>
    <button type="button" data-order="moor" aria-pressed="false"><span>Fortøj</span> <kbd>M</kbd></button>
    <button type="button" data-order="lights" aria-pressed="false">Lanterner <kbd>L</kbd></button>
    <button type="button" data-stand aria-pressed="false" title="Tager gassen af og bakker til sidst, til båden ligger stille. Tryk igen for at afbryde">Brems <kbd>X</kbd></button>
    <button type="button" data-press="KeyT" aria-label="Horn. Hold nede">Horn <kbd>T</kbd></button>
  </div>
  <div class="bridge-status"><span title="Bagbord motor, omdrejninger i minuttet"></span><span title="Styrbord motor, omdrejninger i minuttet"></span></div>
</div>`;

  // Her own page of help. The rest of the page is about sails.
  const COMMON=[['Y','Kast eller hæv ankeret.'],['C · G','Skift kamera · Hold G, og bevæg musen for at kigge rundt. Du kan også trække på vandet.'],['Mellemrum · R','Pause og fortsæt · Begynd forfra'],['H · V · B','Hjælp · Vejr og vind · Vælg båd']];
  const page=({eyebrow,title,intro,keys,tips})=>'<div class="eyebrow">'+eyebrow+'</div><h2>'+title+'</h2><p>'+intro+'</p><div class="help-grid">'+[...keys,...COMMON].map(([key,text])=>'<span>'+key+'</span><span>'+text+'</span>').join('')+'</div>'+tips.map(([name,text])=>'<p><b>'+name+'</b> '+text+'</p>').join('');

  const RIB={
    help:{eyebrow:'RIB 600',title:'Gas. Rat. Bølger.',intro:'En åben gummibåd på 9,45 meter med to motorer på 300 hk. Med let last når den cirka 54 knob.',keys:[
      ['↑ / ↓','Skub gashåndtaget frem eller tilbage. Hold tasten nede, og det løber hurtigt. Det bliver, hvor du slipper det, og standser i neutral.'],
      ['← / →','Drej rattet. Begge motorer drejer med. 0 retter rattet op.'],
      ['Q / E','Drej på stedet mod bagbord / styrbord. Den ene motor går frem, den anden bak.'],
      ['X · N','Brems, til båden ligger stille · Neutral, så båden glider'],
      ['M','Fortøj ved en bro, eller kast los.'],
      ['L · T','Lanterner · Horn']],tips:[
      ['Kom op at plane.','Giv rigeligt gas. Stævnen løfter sig først. Ved cirka 19 knob falder den igen, og båden bliver hurtig og let at styre.'],
      ['Sving.','Båden lægger sig indad i svinget. Ved høj fart bliver svinget stort, så tag lidt af gassen først.'],
      ['Bølger.','Båden kan hoppe. På Let tager rorsmanden selv gas af, når den flyver. På Svær gør du det selv, og fuld gas i høj sø kan vælte den.'],
      ['I havnen.','Sejl under 5 knob. Så laver båden næsten ingen bølger, og Q og E drejer den på stedet.']]},
    difficulty:{easy:'Du styrer gas og rat. Rorsmanden tager selv lidt af gassen, når båden hopper på bølgerne.',hard:'Du styrer alt. Gassen bliver, hvor du slipper den, også når båden flyver hen over bølgerne.'},
    camera:'DREJ PÅ STEDET Q / E · BREMS X · FORTØJ M',cameras:{4:'Ved rattet'},
    quay:'Tag gassen af, og drej fri med Q eller E',
    names:{bridge:'Rat og gas',motor:'Motorer'},
    actions:{
      bridge:(card,c)=>[...card.lever(c),card.order(c,'lights'),card.held('horn','Horn','KeyT','T'),{id:'wheel',as:'title',label:'Rat'},...card.steer()],
      motor:(card,c)=>[...card.lever(c),{id:'spin',as:'title',label:'Drej på stedet'},card.held('spin-port','Bagbord','KeyQ','Q'),card.held('spin-starboard','Styrbord','KeyE','E'),card.note('spin-how','Hold nede. Den ene motor går frem, den anden bak.')],
      moor:(card,c)=>[card.order(c,'moor','main')]
    },
    readings(m){return ['Bb ','Sb '].map((side,i)=>{const e=m.engines[i];return side+global.TackLever.revs(e.rpm)+(e.gear<0?' bak':'');});},
    // What to do next, in the order a helmsman thinks of it.
    advice(state,helm){
      const m=state.motor,way=ahead(state)*KNOT,gas=m.order||0,spinning=Math.abs(m.bow||0)>.2;
      if(helm.standing)return ['Båden bremser','Hun falder ned i vandet og standser næsten af sig selv',false];
      if(m.wetArea<.5&&way>12)return ['Båden er i luften','Hold rattet lige, til hun lander',false];
      if(m.slam>1.6&&way>20)return ['Hårdt slag mod bølgen','Tag lidt af gassen i høj sø',true];
      if(gas&&gas*m.shaft<0)return ['Gearet skifter','Motorerne går gennem frigear først',false];
      if(spinning&&Math.abs(way)<7)return ['Drejer på stedet','Den ene motor går frem, den anden bak',false];
      if(!gas)return Math.abs(way)<.6?['Båden ligger stille','Giv frem med ↑ · drej på stedet med Q og E',false]:['Båden glider','Motorerne er i frigear. Tryk Brems (X) for at standse',false];
      if(gas<0)return ['Bakker','Styr med ← og → · motorerne trækker agterenden med',false];
      if(way<6&&gas<.2)return ['Havnefart','Så langsomt laver båden næsten ingen bølger',false];
      if(way<19)return gas<.3?['Stævnen løfter sig','Giv mere gas for at komme op at plane',false]:['På vej op at plane','Hold gassen. Stævnen falder igen, når båden planer',false];
      if(Math.abs(state.heel)>.20)return ['Skarpt sving','V-bunden bider sig fast, og båden lægger sig indad',false];
      return way>45?['Fuld fart','Små bevægelser med rattet er nok nu',false]:['Båden planer','Styr med ← og → · tag gassen af i høj sø',false];
    }
  };
  const CRAFT={rib:RIB};

  class CraftHelm extends global.TackLever{
    constructor(api){
      super();this.api=api;this.order=fresh();this.held=new Set();this.leverHeld=0;this.taps=[];this.button=0;this.standing=false;
      this.mount('craft','båden glider');
      this.helpPage=document.createElement('div');this.helpPage.className='craft-help';document.querySelector('#help .modal').append(this.helpPage);
      const panel=this.mountPanel('craft','Styreplads',PANEL);this.status=[...panel.querySelectorAll('.bridge-status span')];
      for(const b of panel.querySelectorAll('[data-order]'))b.onclick=()=>this.toggle(b.dataset.order);
      for(const b of panel.querySelectorAll('[data-press]'))this.holdButton(b,b.dataset.press);
    }
    // For the card beside a part that is pressed on the boat itself.
    get id(){return 'craft';}
    get names(){return this.craft.names;}
    get revsNote(){return this.status.map(e=>e.textContent).join(' · ');}
    face(name){
      const on=name==='moor'?!!this.api.berthed():!!this.order[name];
      return {on,key:{moor:'M',lights:'L'}[name],label:name==='moor'?on?'Kast los':'Fortøj':'Lanterner'};
    }
    actionsFor(card,c,part){return this.craft.actions[part]?.(card,c);}
    get craft(){return CRAFT[this.api.boat()]||null;}
    reset(){this.neutral();this.order=fresh();this.held.clear();this.leverHeld=0;this.taps=[];}
    release(){this.held.clear();this.button=0;}
    toggle(name){
      if(name!=='moor'){this.order[name]=!this.order[name];return;}
      const fast=!!this.api.berthed();
      if(this.api.moor(!fast)){this.neutral();if(fast)this.api.toast('Trosserne er inde',3);}
      else this.api.toast(this.api.berthRefusal()||'Der er intet at fortøje ved her',4);
    }
    // Returns true when the key belongs to the helm.
    key(code){
      if(LEVER[code])this.taps.push(LEVER[code]);
      if(code==='KeyM'){this.toggle('moor');return true;}
      if(code==='KeyL'){this.toggle('lights');return true;}
      if(code==='KeyN'){this.neutral();return true;}
      if(code==='KeyX'){this.stand();return true;}
      if(HELD.includes(code)){this.held.add(code);return true;}
      return /^(Digit|Numpad)[123]$/.test(code)||code==='KeyZ';
    }
    keyUp(code){this.held.delete(code);if(LEVER[code]){this.blocked=false;this.leverHeld=0;}}
    // Off the plane first: she drops into the water and stops herself. The
    // engines go astern only for the last of the way, as the gears can stand.
    standStill(state){
      const way=ahead(state);
      if(Math.abs(way)<.15){this.neutral();return;}
      this.order.throttle=Math.abs(way)>4.2?0:-clamp(way*.30+Math.sign(way)*.06,-.42,.42);
    }
    control(push,dt,state){
      const o=this.order;push=this.run(push,dt,state);
      // Power on her lines lets them go, so she never pulls at the quay.
      if(Math.abs(o.throttle)>.08&&this.api.berthed()){this.api.moor(false);this.api.toast('Trosserne kastes',3);}
      const down=c=>this.held.has(c)?1:0;
      return {throttle:Math.abs(o.throttle)<.03&&!push?0:o.throttle,bow:down('KeyE')-down('KeyQ'),lights:o.lights,horn:!!down('KeyT')};
    }
    // The cord on the helmsman's wrist stops the engines when she goes over.
    notices(state){if(state.capsized||state.recovering)this.neutral();}
    update(state){
      const craft=this.craft,m=state.motor;document.body.classList.toggle('craft-mode',!!craft);
      if(craft&&craft!==this.shown){this.shown=craft;this.helpPage.innerHTML=page(craft.help);}
      if(!craft||!m?.engines)return;
      const set=this.api.setText,fast=!!this.api.berthed(),word=this.word(state,fast);
      this.showSlider();set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);this.showShaft(clamp(m.shaft||0,-1,1));this.showStand();
      for(const b of this.panel.querySelectorAll('[data-order]')){
        const face=this.face(b.dataset.order),label=b.querySelector('span');b.setAttribute('aria-pressed',String(face.on));if(label)set(label,face.label);
      }
      for(const b of this.panel.querySelectorAll('[data-press]'))b.classList.toggle('input-active',this.held.has(b.dataset.press));
      craft.readings(m).forEach((text,i)=>set(this.status[i],text));
    }
    advice(state){
      if(!state.motor?.engines)return null;
      return this.api.berthed()?['Båden er fortøjet','Giv frem med ↑. Trosserne kastes af sig selv',false]:this.craft.advice(state,this);
    }
  }

  // One wheel at a time: the ferry's bridge, or the helm of a fast craft.
  class Helms{
    constructor(api){this.api=api;this.ferry=new global.TackFerryBridge(api);this.craft=new CraftHelm(api);}
    get now(){return this.craft.craft?this.craft:this.ferry;}
    // The words the page shows about her elsewhere.
    get cameraWords(){return this.craft.craft?.camera||'BOVPROPEL Q / E · RAMPE F · FORTØJ M';}
    difficultyWords(easy){return this.craft.craft?.difficulty[easy?'easy':'hard'];}
    get quayWords(){return this.craft.craft?.quay||'Sæt motoren i neutral, og skub fri med bovpropellen';}
    cameraName(mode){return (this.craft.craft?.cameras||(this.ferry.active?{2:'Agter',4:'Styrehus'}:{}))[mode];}
    get order(){return this.now.order;}
    key(code){return (this.craft.craft||this.ferry.active)&&this.now.key(code);}
    keyUp(code){this.now.keyUp(code);}
    control(push,dt,state){return this.now.control(push,dt,state);}
    advice(state){return this.now.advice(state);}
    notices(state){this.now.notices(state);}
    reset(state){this.ferry.reset(state);this.craft.reset();}
    release(){this.ferry.release();this.craft.release();}
    update(state){this.ferry.update(state);this.craft.update(state);}
  }
  global.TackHelms=Helms;
})(globalThis);
