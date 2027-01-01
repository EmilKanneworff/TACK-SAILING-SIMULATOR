/* One indication of the motor for everything that has one: off, starting or
   running. It reads data only (a boat's context, a craft that flies, the
   pickup), so a new craft gets it without code of its own. It dresses a round
   dial (gear-dials.js, used by the boats and the flight bar) or paints any
   other element. null means there is no motor, and nothing is shown. */
(function(global){
  'use strict';
  const WORDS={off:'Slukket',starting:'Starter',on:'Tændt'};
  // A boat: bridge is her helm on the motor boats and ferries, which have a key
  // of their own (order.off). A boat with sails has her engine in the command.
  const ofBoat=(c,bridge)=>{
    if(bridge)return bridge.order.off?'off':c.s.motor?.key?'starting':'on';
    if(c.command.engine!=null)return c.s.gear?.engine?.key?'starting':'on';
    return c.gear.has('engine')&&!c.model.oars?'off':null;
  };
  // Anything that runs up: the craft that fly.
  const ofCraft=s=>s.engineOn===undefined?null:!s.engineOn?'off':s.engineStart<1?'starting':'on';
  // The pickup has no key: she only stops when water gets into the engine.
  const ofCar=car=>car.stalled?'off':'on';
  // A dial item gets the state in its ring and in words.
  const dress=(item,state)=>({...item,read:c=>{
    const now=item.read(c),engine=state(c);
    return engine?{...now,engine,figure:WORDS[engine],on:engine!=='off',busy:engine==='starting',text:now.text||'Motoren: '+WORDS[engine].toLowerCase()}:now;
  }});
  const paint=(node,state)=>{
    if(node.dataset.engine===state)return;
    node.dataset.engine=state;node.title='Motoren: '+WORDS[state].toLowerCase();node.setAttribute('aria-label',node.title);
  };
  if(global.document){
    const css=document.createElement('style');css.textContent=`
.gear-dial[data-engine] .dial-figure{font-size:11.5px;letter-spacing:-.2px}
[data-rows="2"] .gear-dial[data-engine] .dial-figure{font-size:9.5px}
.gear-dial[data-engine] .dial-ring::after{content:"";position:absolute;top:1px;right:1px;width:9px;height:9px;border-radius:50%;border:1px solid #06222b;background:#e0675a}
.gear-dial[data-engine=starting] .dial-ring::after{background:#f0bd70;box-shadow:0 0 7px #f0bd70;animation:engine-lamp .7s steps(2,start) infinite}
.gear-dial[data-engine=on] .dial-ring::after{background:#57e08a;box-shadow:0 0 7px #57e08a}
.gear-dial[data-engine=off] .track{stroke:#8a4a48}
.gear-dial[data-engine=off] .dial-figure{color:#ffb0a6}
.gear-dial[data-engine=on] .arc{stroke:#57e08a}
.engine-light{display:inline-block;width:9px;height:9px;border-radius:50%;background:#e0675a;vertical-align:baseline}
.engine-light[data-engine=starting]{background:#f0bd70;animation:engine-lamp .7s steps(2,start) infinite}
.engine-light[data-engine=on]{background:#57e08a;box-shadow:0 0 7px #57e08a}
@keyframes engine-lamp{to{opacity:.25}}
@media(prefers-reduced-motion:reduce){[data-engine] .dial-ring::after,.engine-light{animation:none!important}}`;
    document.head.appendChild(css);
  }
  global.TackEngineLamp={WORDS,ofBoat,ofCraft,ofCar,dress,paint};
})(globalThis);
