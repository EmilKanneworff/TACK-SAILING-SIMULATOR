/* The right side of the dock: one round dial for each thing the boat has. The
   arc says how much of it is in use, and the middle says it in a figure or shows
   a picture. A press opens all that the thing can do, or does the one thing it
   does. The dials only show and pass on: orders go through gear-panel.js, the
   helm and the game's own fields. The styles are in gear-dials.css. */
(function(global){
  'use strict';
  const {make}=global.TackGearPanel,$=id=>document.getElementById(id);
  // A sailing boat's engine may have a bow thruster; the engine table says so.
  const hasBow=c=>!!global.SailingGear?.ENGINE?.[c?.model?.id]?.bow;

  // Icons are 24 by 24. A part of class live follows --v, the real state.
  const BOW='<path d="M9 21V11.5C9 8 11 5.5 13.5 3 16 5.5 18 8 18 11.5V21"/>';
  const ICONS={
    // Two oars crossed, blades down.
    oars:'<path d="M4 3l13.5 13.5M20 3 6.5 16.5"/><path class="fill" d="M16 15l4.5 2.5-3 3-2.5-4.5zM8 15l-4.5 2.5 3 3 2.5-4.5z"/>',
    ignition:'<circle cx="7.5" cy="12" r="4.5"/><circle class="fill" cx="6.5" cy="12" r="1.2"/><path d="M12 12h10M18 12v4M21.5 12v3"/>',
    crew:'<path d="M3 14h18c-1 4.5-4 6.5-9 6.5S4 18.5 3 14z"/><g class="live" style="transform:translateX(calc(var(--v,0)*8.5px))"><circle class="fill" cx="12" cy="5.5" r="2.3"/><path d="M12 8v6"/></g>',
    balance:'<path d="M12 5v14M7 20h10M12 6.5 4 8.5M12 6.5l8 2"/><path class="fill" d="M1.5 14 4 8.5 6.5 14zM17.5 14 20 8.5l2.5 5.5z"/>',
    reef:'<path d="M18 3v18"/><path class="ghost" d="M16 4 4 18.5h12z"/><path class="live fill" style="transform-origin:16px 18.5px;transform:scale(calc(.4 + .6*var(--v,1)))" d="M16 4 4 18.5h12z"/>',
    trim:'<path d="M5 3v18M5 9h16M18.5 9v11"/><path class="fill" style="fill:none" d="M5 18.5 13.5 9"/>',
    foils:'<path d="M2 6.5h20l-3 5H6z"/><path class="live fill" style="transform:translateY(calc((1 - var(--v,1))*-8px))" d="M10 11.5h4.5l-.6 9.5h-3.3z"/><path class="water" d="M2 14.5h5M17 14.5h5"/>',
    engine:'<circle cx="12" cy="12" r="1.8"/><path class="fill" d="M12.6 10c-2.6-6.5 3.8-7.6 2.7-3.2zM14 12.8c6.9 1 5.2 7.2 1.5 4.4zM10.1 12.6c-4.3 5.5-8.6.7-4.4-1.2z"/>',
    // An outboard seen from the side, the transom on the right: trimmed in, out,
    // and finding its own angle.
    trimIn:'<path d="M20 3v12"/><path class="water" d="M2 16.5h20"/><g style="transform-origin:14px 6px;transform:rotate(-14deg)"><path class="fill" d="M10.5 2.5h6l-.6 5h-4.8z"/><path d="M13.5 7.5v12M10.5 19.5h3"/></g><path d="M3.5 12.5 7.5 11M5.5 9.5l2 1.5-1.5 2"/>',
    trimOut:'<path d="M20 3v12"/><path class="water" d="M2 16.5h20"/><g style="transform-origin:14px 6px;transform:rotate(20deg)"><path class="fill" d="M10.5 2.5h6l-.6 5h-4.8z"/><path d="M13.5 7.5v12M10.5 19.5h3"/></g><path d="M7.5 9 3.5 10.5M5.5 8l-2 2.5 2 1.5"/>',
    trimAuto:'<path d="M20 3v12"/><path class="water" d="M2 16.5h20"/><g style="transform-origin:14px 6px;transform:rotate(4deg)"><path class="fill" d="M10.5 2.5h6l-.6 5h-4.8z"/><path d="M13.5 7.5v12M10.5 19.5h3"/></g><path d="M3 8.5a4 4 0 0 1 6.5-2M3.5 12a4 4 0 0 0 5 1.5"/>',
    harbour:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10.5h8M4 14c1 9 15 9 16 0"/>',
    details:'<path d="M5 18.5a9.5 9.5 0 1 1 14 0"/><path d="M12 13.5 16 8"/><circle class="fill" cx="12" cy="13.5" r="1.5"/>',
    sails:'<path d="M12 3v15"/><path class="fill" d="M10 5 3.5 16H10zM14 7l6 9h-6z"/><path d="M4 20h16"/>',
    ramp:'<path d="M12 6h10M12 6v9h10M2 19.5h7"/><path class="live fill" style="fill:none;transform-origin:12px 14px;transform:rotate(calc((1 - var(--v,0))*62deg))" d="M12 14 3.5 18"/>',
    // Drawn in outline while they are stowed, and full when they hang out.
    fenders:'<path d="M4 3h16M12 3v4"/><rect x="8.3" y="7" width="7.4" height="14" rx="3.7"/><rect class="fill" style="opacity:var(--v,0)" x="8.3" y="7" width="7.4" height="14" rx="3.7"/>',
    tube:'<path d="M2 5h6M8 5c2 2 3 4 4 6"/><ellipse cx="15" cy="14" rx="7" ry="4.5"/><ellipse class="fill" style="opacity:var(--v,0)" cx="15" cy="14" rx="7" ry="4.5"/><ellipse cx="15" cy="14" rx="3" ry="1.8"/>',
    moor:'<path d="M4 20V9M9 20V9M2 9h9M2 20h9"/><path class="fill" style="fill:none" d="M9 13c4 4 8 0 13 2"/>',
    lights:'<path class="fill" d="M8.5 13.5a5.5 5.5 0 1 1 7 0c-.8 1-1 2-1 3h-5c0-1-.2-2-1-3z"/><path d="M10 20h4"/>',
    searchlight:'<path class="fill" d="M3 9.5 9 6v12l-6-3.5z"/><path d="m13 8 8-3M13 12h8M13 16l8 3"/>',
    horn:'<path class="fill" d="M3 10v4h4l8 5V5l-8 5z"/><path d="M18.5 9c1.5 2 1.5 4 0 6"/>',
    stand:'<circle cx="12" cy="12" r="6.5"/><path d="M12 8.5v4M12 15.2v.1M4 5.5a10.5 10.5 0 0 0 0 13M20 5.5a10.5 10.5 0 0 1 0 13"/>',
    // The thruster throws water out on the side of the arrow.
    thrustPort:BOW+'<path class="fill" d="M6.5 8.5v6L1.5 11.5z"/>',
    thrustStarboard:'<g transform="matrix(-1 0 0 1 24 0)">'+BOW+'<path class="fill" d="M6.5 8.5v6L1.5 11.5z"/></g>',
    spinPort:'<path d="M9.5 19v-7.5c0-2.5 1-4.5 2.5-6.5 1.5 2 2.5 4 2.5 6.5V19z"/><path class="fill" style="fill:none" d="M5.5 17a9 9 0 0 1 .5-10.5M3 8.5 6.2 6l.8 3.8"/>',
    spinStarboard:'<g transform="matrix(-1 0 0 1 24 0)"><path d="M9.5 19v-7.5c0-2.5 1-4.5 2.5-6.5 1.5 2 2.5 4 2.5 6.5V19z"/><path class="fill" style="fill:none" d="M5.5 17a9 9 0 0 1 .5-10.5M3 8.5 6.2 6l.8 3.8"/></g>',
    leanFwd:'<circle class="fill" cx="16" cy="6" r="2.2"/><path d="M14.5 9 9 17M12.5 11.5l5 2.5M4 20.5h14M16 17h5M19 15l2 2-2 2"/>',
    leanPort:'<circle class="fill" cx="6" cy="6.5" r="2.2"/><path d="M7.5 9 13 17M9.5 11.5l5-2.5M5 20.5h14"/>',
    leanStarboard:'<g transform="matrix(-1 0 0 1 24 0)"><circle class="fill" cx="6" cy="6.5" r="2.2"/><path d="M7.5 9 13 17M9.5 11.5l5-2.5M5 20.5h14"/></g>',
    letGo:'<path d="M7 3v18"/><path class="fill" d="M9 4c7 1 9 4 6 7-2 2 3 3 4 6-4-1-6 0-10 0z"/>',
    pump:'<path d="M7 20C6 14 8 8 13 3"/><path class="fill" d="M9 17.5C8.5 12 10 8 13 5c3 4 4 8 3.5 12.5z"/><path d="M19.5 8.5v7M18 10l1.5-1.5L21 10M18 14l1.5 1.5L21 14"/>',
    fin:'<path d="M2 8h20"/><path class="fill" d="M10 8h6c-.5 5-2.5 9-6 11.5.8-4 .8-7.5 0-11.5z"/>',
    foil:'<path d="M2 5h20M12 5v13"/><path class="fill" d="M3.5 18.5c3-2 14-2 17 0-3 1-14 1-17 0z"/>'
  };
  const icon=name=>'<svg class="dial-icon" viewBox="0 0 24 24" aria-hidden="true">'+(ICONS[name]||global.TackGearPanel.ICONS[name])+'</svg>';
  const ARC='M14.4 45.6A22 22 0 1 1 45.6 45.6';
  const RING='<svg viewBox="0 0 60 60" aria-hidden="true"><path class="track" pathLength="100" d="'+ARC+'"/><path class="arc" pathLength="100" d="'+ARC+'"/></svg>';
  const whole=x=>String(Math.round(x)),percent=x=>Math.round(100*x)+' %';
  const set=(node,name,value)=>{if(node.getAttribute(name)!==value)value==null?node.removeAttribute(name):node.setAttribute(name,value);};

  // ---- What the boat has, and how each thing stands ---------------------------
  // An item has id, name and key, and one of: card, a part whose card it opens;
  // group, a family of tools that folds out; hold, a key it holds down; press.
  // spare marks what waits behind Mere on a phone under power.
  // read gives on, off (why it cannot be used), busy, value from 0 to 1 for the
  // arc, figure for the middle and text for those who hear the page.
  class Items{
    constructor(panel){this.panel=panel;}
    get helm(){return this.panel.card.actions.api.bridge();}
    get engine(){return this.panel.card.actions.api.engine();}
    pose(){return [1,2,3].find(n=>$('pose'+n).getAttribute('aria-pressed')==='true')||2;}
    details(){return {id:'details',name:'Detaljer',key:'Å',spare:true,root:$('telemetryToggle'),read:()=>({on:!$('telemetryPanel').hidden})};}
    // A name for each thing in the harbour that is in use, the weightiest first.
    moored(c){
      const {g}=c,out=[];if(g.anchor.phase!=='stowed')out.push('Anker: '+this.panel.tool('anchor').view(c).state.toLowerCase()+', '+whole(g.anchor.rode||0)+' m line');
      if(!this.helm.active&&!this.helm.craft&&g.berth.phase!=='free')out.push(g.berth.phase==='fast'?'Fortøjet':'Tager liner');
      if(g.mooring.phase==='fast')out.push('I bøje');if(g.pilot.mode!=='off')out.push('Autopilot');if(c.command.fenders)out.push('Fendere ude');return out;
    }
    harbour(){
      return this.panel.tools('harbour').length?{id:'harbour',name:'Havn',icon:'moor',key:'H',group:'harbour',spare:true,read:c=>{
        const use=this.moored(c),{anchor}=c.g,out=anchor.phase!=='stowed';return {on:!!use.length,value:out?Math.min(1,(anchor.rode||0)/50):0,figure:out?whole(anchor.rode||0)+' m':'',text:use.join(' · ')};}}:null;
    }
    // Under power every tool of the harbour has a dial of its own, so that
    // fenders, lines and anchor are one press away. The most used come first.
    atHand(){
      const rank=['fenders','berth','anchor','mooring','pilot','land','tube'];
      return this.panel.tools('harbour').filter(t=>t.id!=='ashore').sort((a,b)=>rank.indexOf(a.id)-rank.indexOf(b.id)).map(tool=>this.gearDial(tool)).concat(this.play());
    }
    // The toys that are towed have a group of their own, Vandsport, behind one dial.
    play(){
      return this.panel.tools('leg').length?[{id:'play',name:'Vandsport',key:'Y',icon:'tube',group:'leg',read:c=>{const out=!!c.command.tube;return {on:out,value:+out,text:out?'Ringen er ude':c.gear.has('ballast')?'Badering, bølge og surf':'Badering'};}}]:[];
    }
    gearDial(tool){
      return {id:tool.id,name:tool.name,key:tool.hint||'',spare:!['fenders','berth','anchor'].includes(tool.id),detail:tool.detail,press:button=>this.panel.press(tool,button),read:c=>{
        const v=tool.view(c),on=!!(v.pressed||v.lit),{anchor}=c.g;
        return {on,busy:v.busy,off:on?'':v.off,text:v.full||v.state,...tool.id==='anchor'?{value:Math.min(1,(anchor.rode||0)/50),figure:on?whole(anchor.rode||0)+' m':''}
          :tool.id==='pilot'?{value:v.value,figure:on?v.state:''}:{value:v.value??+on}};}};
    }
    // The anchor has a button of its own wherever the boat has one.
    anchor(){const tool=this.panel.tool('anchor');return this.panel.tools('harbour').includes(tool)?this.gearDial(tool):null;}
    // A button that works for as long as it is held, on the bridge or on the
    // helm that `by` names.
    held(id,name,key,code,picture,more){const helm=more.by||this.helm;return {id,name,key,hold:code,icon:picture,...more,by:helm,read:()=>({on:helm.held.has(code)})};}
    order(name,label,key,read,more){return {id:name,name:label,key,press:()=>this.helm.toggle(name),read,...more};}
    lamp(name,label,key){return this.order(name,label,key,()=>{const on=!!this.helm.order[name];return {on,value:+on,text:on?'Tændt':'Slukket'};},{spare:true});}
    // The key in the lock, I.
    // Off, starting or running is engine-lamp.js's to say, the same everywhere.
    lamped(item){const L=global.TackEngineLamp;return L?L.dress(item,c=>L.ofBoat(c,this.helm.active||this.helm.craft?this.helm:null)):item;}
    engineKey(){return this.lamped(this.order('off','Nøglen','I',c=>{const off=!!this.helm.order.off,turning=!!c.s.motor?.key&&!off;return {on:!off,busy:turning,value:+!off,text:off?'Motoren er slukket':turning?'Motoren starter':'Motoren går'};},{icon:'ignition',about:'Tænd og sluk motoren'}));}
    stand(helm,name='Brems'){return {id:'stand',name,key:'X',press:()=>helm().stand(),read:()=>({on:helm().standing,value:+helm().standing})};}

    ferry(){
      const {helm}=this,motor=c=>c.s.motor||{};
      return [
        this.engineKey(),
        this.order('ramp','Rampe','',c=>{const r=motor(c).ramp||0;return {on:r>.02,busy:r>.02&&r<.98,value:r,text:r>.98?'Nede':r>.02?percent(r)+' nede':'Oppe'};}),
        this.order('moor','Trosser','',c=>{const {on}=helm.face('moor',c.s);return {on,value:+on,text:on?'Fast':'Inde'};}),
        this.held('bowPort','Bov','Q','KeyQ','thrustPort',{about:'Bovpropel skubber vand mod bagbord. Stævnen drejer mod styrbord. Hold nede'}),
        this.held('bowStarboard','Bov','E','KeyE','thrustStarboard',{about:'Bovpropel skubber vand mod styrbord. Stævnen drejer mod bagbord. Hold nede'}),
        this.stand(()=>this.helm),this.lamp('lights','Lanterner','L'),this.lamp('searchlight','Projektør','K'),
        this.held('horn','Horn','T','KeyT','horn',{spare:true,about:'Horn. Hold nede'}),...this.atHand(),this.details()];
    }
    // The engines' trim, on the right with the rest (the owner asked for this on
    // 27 December): down and up while held, one press all the way, and auto. The
    // owner chose buttons with their keys on them; trim-gauge.js shows the rest.
    trim(craft){
      const Trim=global.TackTrim,Gauge=global.TackTrimGauge,now=()=>Trim.now,jet=craft.trim?.kind==='jet',range={in:-6,out:14,...craft.trim},motor=c=>c.s.motor||{trim:0},deg=c=>motor(c).trim/Trim.DEG;
      if(!Trim)return [];
      // A small outboard has no power trim, only the tilt up and down by hand.
      if(craft.trim===false)return craft.tilt?[{id:'trimLift',name:'Vip',key:'U',icon:'trimOut',press:()=>now().flip(this.panel.api.state().motor),read:c=>{
        const up=deg(c)>.5;return {on:up,busy:!!now().run,figure:up?'Oppe':'',value:+up,text:up?'Motoren er vippet op. U sænker den':'Vip motoren op af vandet med U'};}}]:[];
      Gauge.fit(range,jet);
      return [
        {id:'trimIn',name:'Ned',key:'−',icon:'trimIn',wire:b=>Trim.hold(b,-1),about:(jet?'Trim dysen ned. Stævnen bliver nede':'Trim ned. Stævnen kommer ned. Til start og skarpe sving')+'. Hold nede',read:()=>({on:now().button<0||now().run<0})},
        {id:'trimOut',name:'Op',key:'+',icon:'trimOut',wire:b=>Trim.hold(b,1),about:(jet?'Trim dysen op. Stævnen løfter sig':'Trim op. Stævnen løfter sig, og farten stiger')+'. Hold nede',read:c=>{
          const d=deg(c),up=Gauge.lifted(motor(c));return {on:now().button>0||now().run>0,figure:up?'Op':Trim.text(d),value:Math.max(0,Math.min(1,(d-range.in)/(range.out-range.in))),hint:d>(range.air??9.5)&&!up,text:up?'Vippet op':Trim.text(d)};}},
        {id:'trimLift',name:jet?'Helt op':'Vip',key:'U',icon:'trimOut',press:()=>now().flip(this.panel.api.state().motor),read:c=>{
          const up=Gauge.lifted(motor(c));return {on:up||now().run>0,busy:!!now().run,figure:up?'Oppe':'',value:+up,text:Gauge.why(motor(c))||(jet?'Trim dysen helt op og helt ned med U':'Vip motorerne helt op af vandet og ned igen med U')};}},
        {id:'trimAuto',name:'Auto',key:'O',icon:'trimAuto',press:()=>this.helm.toggle('trimAuto'),read:()=>{const on=!!now().auto;return {on,value:+on,text:on?(jet?'Dysen':'Motorerne')+' finder selv vinklen':'Du trimmer selv'};}}];
    }
    craft(){
      const {helm}=this,{craft}=helm,hides=name=>craft.hide?.includes(name),lean=!!craft.side,[port,starboard]=craft.side||[['Drej','Motorerne trækker hver sin vej, så båden drejer på stedet mod bagbord'],['Drej','Motorerne trækker hver sin vej, så båden drejer på stedet mod styrbord']];
      const word=lean?'Læn':'Drej',kit=craft.kit;
      return [
        // One engine cannot turn her on the spot.
        ...hides('spin')?[]:[this.held('turnPort',word,'Q','KeyQ',lean?'leanPort':'spinPort',{about:port[1]+'. Hold nede'}),this.held('turnStarboard',word,'E','KeyE',lean?'leanStarboard':'spinStarboard',{about:starboard[1]+'. Hold nede'})],
        kit?null:this.engineKey(),
        ...this.trim(craft),
        hides('moor')?null:this.order('moor','Trosser','',()=>{const {on}=helm.face('moor');return {on,value:+on,text:on?'Fast':'Inde'};}),
        {...this.stand(()=>this.helm,craft.stopWord),...craft.stopWord?{icon:'letGo'}:null},
        craft.lean?this.order('lean','Læn frem','',()=>{const on=!!helm.order.lean;return {on,value:+on,text:on?'Alle læner sig frem':'Alle sidder tilbage'};},{icon:'leanFwd',about:'Læn frem til og fra, så båden lettere kommer op at plane'}):null,
        kit?{id:'kit',name:'Sejl',key:'F',card:'kit',icon:'reef',read:()=>({figure:kit.now().sail+' m²',value:kit.now().sail/9,text:kit.now().sail+' m²'})}:null,
        kit?{id:'under',name:kit.now().foil?'Foil':'Finne',press:()=>kit.swap(helm),icon:kit.now().foil?'foil':'fin',read:()=>({text:kit.now().foil?'Sejler med foil':'Sejler med finne'})}:null,
        hides('lights')?null:this.lamp('lights','Lanterner','L'),
        hides('horn')?null:this.held('horn',craft.horn?.[0]||'Horn','T','KeyT',craft.horn?'pump':'horn',{spare:!craft.horn,about:(craft.horn?.[1]||'Horn')+'. Hold nede'}),
        ...this.atHand(),this.details()];
    }
    power(c){
      const by=this.engine;
      // The longship's rowers turn her on the spot: one side pulls, the other backs.
      if(c?.model.oars)return [{id:'sails',name:'Sæt sejl',key:'M → 4',press:()=>this.panel.toggleEngine(),read:()=>({text:'Tag årerne ind, og sæt sejlet igen'})},this.stand(()=>this.engine),
        this.held('bowPort','Drej','Q','KeyQ','spinStarboard',{by,about:'Bagbords årer ror, og styrbords bakker. Stævnen drejer mod styrbord. Hold nede'}),this.held('bowStarboard','Drej','E','KeyE','spinPort',{by,about:'Styrbords årer ror, og bagbords bakker. Stævnen drejer mod bagbord. Hold nede'}),
        ...this.atHand(),this.details()];
      // Bow dials only where the engine's data has a bow thruster (the 12 Metre has none).
      const bow=hasBow(c)?[this.held('bowPort','Bov','Q','KeyQ','thrustPort',{by,about:'Bovpropel skubber vand mod bagbord. Stævnen drejer mod styrbord. Hold nede'}),this.held('bowStarboard','Bov','E','KeyE','thrustStarboard',{by,about:'Bovpropel skubber vand mod styrbord. Stævnen drejer mod bagbord. Hold nede'})]:[];
      return [this.lamped({id:'sails',name:'Sæt sejl',key:'M → 4',press:()=>this.panel.toggleEngine(),read:()=>({text:'Sluk motoren, og sæt sejlene igen, som de var'})}),this.stand(()=>this.engine),
        ...bow,...this.atHand(),this.details()];
    }
    sails(c){
      const {panel}=this,has=group=>panel.tools(group).length>0;
      return [
        {id:'crew',name:'Vægt',key:'1–3',card:'crew',read:c=>{
          const easy=c.env.difficulty==='easy',n=this.pose(),side=Math.sign(c.s.crewCG?.z??c.s.crew??0)||1,word=easy?'Auto':$('pose'+n).title;
          return {value:side*(easy?.62:[0,.12,.62,1][n]),figure:word,text:easy?'Besætningen flytter sig selv':word+' i '+(side<0?'bagbord':'styrbord')+' side'};}},
        {id:'reef',name:c.model.rigidWing?'Kraft':'Reb',key:'F',card:'reef',read:c=>{
          const at=+$('reefSetting').value,now=c.model.kind==='foiler'?2*(c.s.rig?.reef??0):c.s.cruiserRig?.reef??0;
          return {on:at>0,busy:Math.abs(at-now)>.016,value:1-now/2*.75,figure:$('reefArea').textContent,text:$('reefSetting').selectedOptions[0]?.textContent+', '+$('reefArea').textContent};}},
        c.gear.has('balance')?{id:'balance',name:'Balance',key:'N',press:()=>panel.press(panel.tool('balance')),read:c=>{const v=panel.tool('balance').view(c);return {on:!!v.lit,value:v.value,figure:v.state,text:v.full};}}:null,
        has('sail')?{id:'trim',name:'Trim',key:'G',group:'sail',read:c=>{
          const used=panel.tools('sail').map(t=>[t,t.view(c)]).filter(([,v])=>v.pressed||v.lit),vang=c.gear.has('vang');
          return {on:used.length>0,value:vang?c.g.vang:0,figure:vang?percent(c.g.vang):'',text:used.map(([t,v])=>t.name+' '+v.state.toLowerCase()).join(' · ')||(vang?'Kicker '+percent(c.g.vang):'')};}}:null,
        has('foils')?{id:'foils',name:'Sværd',key:'J',group:'foils',read:c=>{
          const {board}=c.g,up=c.g.rudderDown<.97;return {on:board<.97||up,busy:Math.abs(board-(c.command.board??1))>.02,value:board,figure:percent(board),text:percent(board)+' nede'+(up?' · roret er oppe':'')};}}:null,
        has('engine')?this.lamped({id:'engine',name:c.model.oars?'Årer':'Motor',...c.model.oars?{icon:'oars'}:null,key:'M',press:()=>panel.toggleEngine(),read:c=>({off:c.reason('engine')||'',text:'Slukket'})}):null,
        this.anchor(),this.harbour(),this.details()];
    }
    // Which of the four she shows now. The windsurfer changes picture with her fin.
    kind(c){return this.helm.active?'ferry':this.helm.craft?'craft'+(this.helm.craft.kit?.now().foil||''):c.command.engine!=null?'power':'sails';}
    list(c){return this[this.kind(c).replace(/^craft.*/,'craft')](c).filter(Boolean);}
    // A line under the dials for what a helmsman wants to read there.
    note(kind){
      if(kind==='ferry')return [$('bridgeLoad'),$('bridgeRevs'),$('bridgeBerth')];
      return kind==='power'?[$('engineSails'),$('engineRevs')]:kind==='sails'?[]:this.helm.status;
    }
  }

  // ---- The dials --------------------------------------------------------------
  class Dials{
    constructor(dock){
      this.dock=dock;this.panel=dock.panel;this.items=new Items(dock.panel);this.views=[];this.shown='';
      this.root=make('section',{id:'gearDials',class:'gear-dials','aria-label':'Bådens udstyr'});
      dock.dock.querySelector('.dock-fittings').prepend(this.root);
    }
    // The letter on a dial opens it, on every boat that has it.
    key({code,repeat}){
      const view=this.views.find(v=>(v.item.group||v.item.card||v.item.menu)&&code==='Key'+v.item.key);if(!view&&code==='KeyH'&&this.items.panel.tools('harbour').length&&!this.views.some(v=>v.item.key==='H')){if(!repeat)this.press({group:'harbour'},this.root);return true;}
      if(!view||view.item.id==='foils')return false;
      if(!repeat)this.press(view.item,view.root);
      return true;
    }
    press(item,button){
      const {panel,dock}=this,at=button.getClientRects().length?button:dock.dock;if(!panel.api.ready())return;
      panel.api.wake();
      if(item.group)dock.foldGroup(dock.families().find(f=>f.id===item.group),at);
      else if(item.card)panel.card.openAt(item.card,at);
      else item.press(button);
      panel.update();
    }
    dial(item){
      const root=item.root||make('button',{type:'button'}),figure=make('span',{class:'dial-figure'}),unit=make('small',{class:'dial-unit'}),face=make('span',{class:'dial-face',html:icon(item.icon||item.id)});
      root.className='gear-dial';root.dataset.dial=item.id;root.toggleAttribute('data-spare',!!item.spare);set(root,'aria-keyshortcuts',item.key?.length===1?item.key:null);
      root.replaceChildren(make('span',{class:'dial-ring',html:RING}),make('span',{class:'dial-under'},make('span',{class:'dial-name'},item.name),make('kbd',{'aria-hidden':'true'},item.key||'')));
      root.firstChild.append(face,figure,unit);
      if(item.wire){item.wire(root);root.oncontextmenu=event=>event.preventDefault();}
      else if(item.hold){item.by.holdButton(root,item.hold);root.oncontextmenu=event=>event.preventDefault();}
      else if(!item.root)root.onclick=event=>{this.press(item,root);if(event.detail&&item.press&&!item.detail)this.panel.api.focusSea();};
      if(item.detail)root.setAttribute('aria-haspopup','dialog');
      if(item.group||item.card)root.setAttribute('aria-expanded','false');
      return {item,root,figure,unit};
    }
    build(c,kind){
      const list=this.items.list(c);this.shown=c.model.id+kind;this.views=list.map(item=>this.dial(item));
      this.notes=this.items.note(kind);this.line=make('p',{class:'dial-note'},...this.notes.map(()=>make('span')));
      this.root.dataset.rows=list.length>6?2:1;this.root.style.setProperty('--across',list.length>6?Math.ceil(list.length/2):list.length);
      this.root.toggleAttribute('data-tight',list.length>10);
      this.root.toggleAttribute('data-crowded',list.length>12);
      this.root.replaceChildren(make('div',{class:'dial-row'},...this.views.map(v=>v.root)),...(this.notes.length?[this.line]:[]));
    }
    update(c){
      if(!this.panel.card)return;
      const kind=this.items.kind(c);if(c.model.id+kind!==this.shown)this.build(c,kind);
      for(const view of this.views)this.draw(view,view.item.read(c));
      this.notes.forEach((node,i)=>this.panel.api.setText(this.line.children[i],node.textContent));
    }
    draw(view,now){
      const {root,item}=view,{setText}=this.panel.api,[,number,unit]=!now.unit&&/^([\d,−]+)\s?(\D+)$/.exec(now.figure||'')||[,now.figure||'',now.unit||''];
      setText(view.figure,number);setText(view.unit,unit);
      for(const mark of ['figure','on','busy','off','hint','rest'])root.toggleAttribute('data-'+mark,!!now[mark]);
      if(now.icon&&view.icon!==now.icon){view.icon=now.icon;root.querySelector('.dial-face').innerHTML=icon(now.icon);}
      const value=(now.value||0).toFixed(2);if(view.value!==value){view.value=value;root.style.setProperty('--v',value);root.style.setProperty('--arc',Math.round(Math.abs(value)*100));root.toggleAttribute('data-empty',Math.abs(value)<.01);}
      const about=item.about||item.name+(now.text?': '+now.text:'')+(now.off?'. '+now.off:'');
      // A dial with no key of its own shows the way to it through a group.
      const key=item.key||global.TackKeyGroups?.now?.path(item.id)||'';
      if(view.about!==about+key){view.about=about+key;root.setAttribute('aria-label',about);const kbd=root.querySelector('kbd');if(kbd)kbd.textContent=key;// Fra land has its own card, and the browser's tooltip would lie over it.
        root.title=item.id==='land'&&!now.off?'':about+(key?' ('+key+')':'');
        set(root,'aria-keyshortcuts',key?.length===1?key:null);}
      set(root,'data-engine',now.engine||null);
      if(item.press)set(root,'aria-pressed',String(!!now.on));
      root.classList.toggle('input-active',!!(item.hold||item.wire)&&!!now.on);
    }
  }
  Dials.ICONS=ICONS;
  global.TackGearDials=Dials;
})(globalThis);
