/* The auxiliary engine's lever, the same one as on the ferry's bridge. While the
   engine is on the sails are down, and the lever stands where the sheet was:
   the keys that hauled and eased now give power ahead and astern. The engine
   itself is a tool in gear-panel.js, and every order to it ends there. Q and E,
   which shift the crew under sail, turn her with the bow thruster under engine. */
(function(global){
  'use strict';
  const PANEL=`
<div class="bridge-panel" role="group" aria-label="Motor">
  <div class="bridge-buttons">
    <button type="button" data-engine-off title="Sluk motoren, og sæt sejlene igen, som de var">Sæt sejl <kbd>M 4</kbd></button>
    <button type="button" data-stand aria-pressed="false" title="Motoren bakker selv, til båden ligger stille, og går så i neutral. Tryk igen for at afbryde">Brems <kbd>X</kbd></button>
  </div>
  <div class="bridge-status"><span id="engineSails"></span><span id="engineRevs" title="Motorens omdrejninger i minuttet"></span></div>
</div>`;
  const clampUnit=v=>Math.max(-1,Math.min(1,v));
  class EngineLever extends global.TackLever{
    constructor(api){
      super();this.api=api;this.held=new Set();this.bow=0;this.order={throttle:0};this.sent=0;this.leverHeld=0;this.taps=[];this.standing=false;this.on=false;this.sails=null;
      this.mount('engine','båden glider');
      const panel=this.mountPanel('engine','Motor',PANEL),$=id=>document.getElementById(id);
      panel.querySelector('[data-engine-off]').onclick=()=>api.stop();
      this.sailsText=$('engineSails');this.revsText=$('engineRevs');
    }
    shaftOf(state){return state.gear?.engine?.shaft??0;}
    // Another boat, or the same one from the start. Her sails are her own.
    reset(){this.held.clear();this.bow=0;this.on=false;this.sails=null;this.standing=false;this.taps=[];this.order.throttle=this.sent=0;this.show();}
    // Once in every simulation step, before the orders go to the boat.
    step(push,dt,state){
      const command=this.api.command(),on=command!=null;
      if(on!==this.on){
        this.on=on;this.standing=false;this.taps=[];this.held.clear();
        if(on)this.sails=this.api.lowerSails();else if(this.sails){this.api.setSails(this.sails);this.sails=null;}
        this.show();
      }
      const bow=on?this.held.has('KeyQ')-this.held.has('KeyE'):0;if(bow!==this.bow)this.api.thrust(this.bow=bow);
      if(!on)return false;
      this.api.lowerNext(this.sails);
      // A gear chosen elsewhere moves this lever too.
      if(command!==this.sent){this.order.throttle=command;this.standing=false;}
      this.run(push,dt,state);
      const v=Math.abs(this.order.throttle)<.03&&!push?0:Math.round(this.order.throttle*100)/100;
      if(v!==command)this.api.set(v);
      this.sent=v;
      return true;
    }
    // Returns true when the key belongs to the engine.
    key(code){
      if(!this.on)return false;
      if(code==='ArrowUp'||code==='KeyW')this.taps.push(1);else if(code==='ArrowDown'||code==='KeyS')this.taps.push(-1);
      if(code==='KeyN'||code==='Space'){this.neutral();return true;}
      if(code==='KeyX'){this.stand();return true;}
      if(code==='KeyQ'||code==='KeyE'){this.held.add(code);return true;}
      return code==='KeyZ';
    }
    keyUp(code){this.held.delete(code);}
    release(){this.held.clear();}
    show(){document.body.classList.toggle('engine-mode',this.on);}
    update(state){
      if(!this.on)return;
      const oars=!!this.api.oars?.();this.api.setText(this.label??=document.querySelector('#engineLever .dock-label'),oars?'Årer':'Motor');
      if(oars)return this.updateOars(state);
      const e=state.gear?.engine,set=this.api.setText,starting=!(e?.rpm>800),word=starting?'Starter':this.word(state,state.gear?.berth);
      this.showSlider();set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);this.showShaft(e?.shaft??0);this.showStand();
      set(this.sailsText,this.api.lowering()?'Sejlene tages ned':'Sejlene er nede');set(this.revsText,global.TackLever.revs(e?.shown??e?.rpm??0));
    }
    // On the longship the lever calls the stroke for sixty rowers.
    updateOars(state){
      const r=state.oars||{},set=this.api.setText,o=this.order.throttle,word=(r.out??0)<.98?'Årerne lægges ud':Math.abs(o)<.03?'Roerne hviler':(o>0?'Ror ':'Bakker ')+Math.round(r.rate||0)+' tag i minuttet';
      this.showSlider();set(this.orderText,word);this.slider.setAttribute('aria-valuetext',word);this.showShaft(Math.sign(o)*clampUnit((r.rate||0)/32));this.showStand();
      set(this.sailsText,this.api.lowering()?'Sejlet tages ned':'Sejlet er nede');set(this.revsText,(r.fresh??1)>.8?'Friske roere':(r.fresh??1)>.5?'Roerne bliver trætte':'Roerne er udmattede');
    }
    // What to do next under engine.
    advice(state){
      if(!this.on)return null;
      if(this.api.oars?.()){
        const r=state.oars||{},o=this.order.throttle;
        if(this.api.lowering())return ['Sejlet tages ned','Årerne lægges ud om et øjeblik',false];
        if(this.standing)return ['Roerne bremser','De bakker, til skibet ligger stille',false];
        if((r.fresh??1)<.5&&Math.abs(o)>.6)return ['Roerne er trætte','Sæt takten ned med ↓, så de kan komme til kræfter',true];
        if(Math.abs(o)>=.03)return ['Skibet ros','Mellemrum lader roerne hvile · M sætter sejlet igen',false];
        return ['Årerne er ude','Ro frem med ↑ eller bak med ↓. Q og E drejer skibet på stedet',false];
      }
      const speed=Math.hypot(state.vx,state.vy)*1.943844;
      if(this.api.lowering())return ['Sejlene tages ned','Motoren er klar om et øjeblik',false];
      if(this.standing)return ['Båden bremser','Motoren arbejder imod farten, til hun ligger stille',false];
      if(Math.abs(this.order.throttle)>=.03)return ['Sejler for motor','Mellemrum er neutral · M sætter sejlene igen',false];
      return speed>=.4?['Båden glider','Motoren er i neutral. Tryk X for at bremse helt ned',false]:['Motoren er i neutral','Giv frem med ↑ eller bak med ↓',false];
    }
  }
  global.TackEngineLever=EngineLever;
})(globalThis);
