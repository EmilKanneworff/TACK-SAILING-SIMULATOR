/* What each part of the boat can do, as a plain list. The card beside the part
   shows it, and any other menu can show the same list. An action has
     id, label      what it is and what a press does now
     state          how it stands, in words
     on             true while it is in use
     flip           the label says what a press does now, so it is not marked as on
     reason         why it cannot be done now, or empty
     key            the key that already does the same
     run            does it
     children       smaller actions that belong to it
     range          {value, min, max, set, text} for what slides
     wire           ties a button that must be held down to its key
     as, tool       how a card draws it, see part-card.js
   Nothing is decided here. Orders go through gear-panel.js, the ferry's bridge
   and the game's own fields, and the state is read back from the same place. */
(function(global){
  'use strict';
  const $=id=>document.getElementById(id),percent=x=>Math.round(100*x)+' %',DEG=Math.PI/180;
  const DO={berth:['Fortøj ved broen','Kast los'],mooring:['Gør fast ved bøjen','Slip bøjen'],
    fenders:['Sæt fendere ud','Tag fendere ind'],rudder:['Løft roret op','Sænk roret'],preventer:['Sæt bomsikring','Slip bomsikring']};
  const STEPS={furl:['Rul ud','Rul ind'],vang:['Slæk','Stram'],traveller:['Mod bagbord','Mod styrbord']};
  const NAMES={rudder:'Ror',bag:'Store forsejl',crew:'Besætning',foils:'Foiler',thruster:'Bovpropel',ramp:'Agterrampe',moor:'Trosser',lights:'Lanterner',searchlight:'Projektør',horn:'Horn',motor:'Motor',bridge:'Styrehus',pilot:'Rat og autopilot',reef:'Reb'};
  // A tool with its own sliders and buttons shows them itself.
  const CONTROLS=new Set(['slider','pilot','anchor']);

  class PartActions{
    // api: bridge(), engine(), holdKey(button,code), sheet(type), setSheet(type,share), sailMessage(type)
    constructor(panel,api){this.panel=panel;this.api=api;}

    // ---- Pieces ---------------------------------------------------------------
    // A tool from the dock. What needs more than on and off has children.
    tool(c,id,as){
      const {panel}=this,t=panel.tool(id);if(!t||!t.on(c))return null;
      const v=t.view(c),on=!!v.pressed,again=()=>t.view(panel.context()).pressed?panel.turnOff(t):panel.press(t);
      // The anchor has three presses: let go, stop and haul in.
      const own=id==='anchor'?global.TackAnchor.LABEL[global.TackAnchor.next(c.g.anchor,c.command)]:null;
      return {id,as,tool:t,label:own||DO[id]?.[id==='rudder'?+!!c.command.rudderUp:+on]||t.name,name:t.name,state:v.full||v.state,on:!!(on||v.lit),flip:!!(own||DO[id]),reason:on?'':v.off||'',key:t.hint,
        run:t.press?own?()=>v.off&&!on&&c.g.anchor.phase==='stowed'?panel.press(t):panel.turnOff(t):again:undefined,children:this.steps(c,t)};
    }
    steps(c,t){
      const {panel}=this,p=c.command.pilot,small=(id,label,run,reason='',on,key)=>({id:t.id+'-'+id,label,run,reason,on,key});
      if(t.step)return [small('less',STEPS[t.id][0],()=>panel.step(t,-1),t.view(c).off,undefined,t.hint&&'⇧'+t.hint),small('more',STEPS[t.id][1],()=>panel.step(t,1),t.view(c).off,undefined,t.hint)];
      if(t.id==='board'){const now=c.command.board??1,set=v=>()=>panel.order('board',v),off=c.reason('board');
        return [small('down','Nede',set(null),off,now>.75),small('half','Halvt',set(.5),off,now<=.75&&now>.25),small('up','Oppe',set(0),off,now<=.25)];}
      if(t.id==='anchor'){const out=c.g.anchor.phase==='down'?'':'Ankeret skal ligge på bunden først';return [small('in','Hal 5 m ind',()=>panel.stepRode(-5),out,undefined,'8'),small('out','Slip 5 m mere',()=>panel.stepRode(5),out,undefined,'9')];}
      if(t.id==='pilot'){const none=p?'':'Autopiloten er slået fra',off=c.reason('pilot');
        return [small('course','Hold kurs',()=>panel.pilotHold('course'),off,p?.mode==='course'),small('wind','Hold vindvinkel',()=>panel.pilotHold('wind'),off,p?.mode==='wind'),
          ...[[-10,'10° mod bagbord'],[-1,'1° mod bagbord'],[1,'1° mod styrbord'],[10,'10° mod styrbord']].map(([d,label])=>small('turn'+d,label,()=>panel.pilotTurn(d),none))];}
      return undefined;
    }
    note(id,text){return text?{id,as:'note',state:text}:null;}
    // A field of the game that is a list. Its own names and its own order.
    select(id,label){
      const field=$(id);
      return {id,as:'choice',label,state:field.selectedOptions[0]?.textContent,children:[...field.options].map(o=>({id:id+'-'+o.value,label:o.textContent,on:o.value===field.value,reason:field.disabled?'Vent, til båden er rettet op':'',
        run:()=>{field.value=o.value;field.dispatchEvent(new Event('change'));}}))};
    }
    // A button of the game. A press here is a press there.
    button(id,label,key){const b=$(id);return {id,label,key,on:b.hasAttribute('aria-pressed')?b.getAttribute('aria-pressed')==='true':undefined,reason:b.disabled?'Kan ikke bruges nu':'',run:()=>b.click()};}

    sail(c,type){
      const w=c.sail(type),rolls=type==='jib'||type==='main'&&c.model.id==='laser';
      if(type==='main'&&c.model.rigidWing)return this.note('set-main',w.blocked);
      return {id:'set-'+type,as:'main',flip:true,label:rolls?'Rul '+w.name.toLowerCase()+(w.ordered?' ind':' ud'):w.ordered?'Tag '+this.small(w.name)+' ned':'Sæt '+this.small(w.name),state:w.text,on:w.ordered,reason:w.blocked,run:()=>this.panel.press(this.panel.tool(type))};
    }
    small(name){return name.startsWith('Code')?name:name.toLowerCase();}
    sheet(c,type){
      const s=this.api.sheet(type),wing=type==='main'&&c.model.rigidWing,none=s.can?'':'Sejlet er ikke sat',by=d=>()=>this.api.setSheet(type,Math.max(0,Math.min(1,this.api.sheet(type).value+d)));
      return [{id:'sheet',as:'range',label:wing?'Vingetrim':'Skøde',state:s.can?percent(s.value):'–',reason:none,range:{value:s.value,min:0,max:1,set:v=>this.api.setSheet(type,v),text:percent},
        children:[{id:'sheet-ease',label:'Slæk',run:by(-.1),reason:none},{id:'sheet-haul',label:'Hal ind',run:by(.1),reason:none}]},
        // With one sail the keys always hold its sheet.
        c.model.jibArea?{id:'sheet-choose',as:'wide',label:s.chosen?'Styres nu':'Styr dette sejl',key:'↑ ↓',on:s.chosen,reason:none,run:()=>this.panel.api.chooseSail(type)}:null];
    }
    tiles(c,...ids){return ids.map(id=>this.tool(c,id,'tile'));}
    steer(){
      const hold=code=>button=>this.api.holdKey(button,code),turn=$('rudderValue').textContent;
      return [{id:'steer-port',as:'hold',label:'Bagbord',key:'←',wire:hold('HelmPort')},{id:'steer-starboard',as:'hold',label:'Styrbord',key:'→',wire:hold('HelmStarboard')},
        {id:'steer-ahead',as:'wide',label:'Sejl ligeud',key:'0',run:()=>$('helmCentre').click()},this.note('steer-state','Roret står '+turn+' · '+$('helmIntent').textContent.replace(/^Ror · /,'').toLowerCase())];
    }

    // ---- The ferry ------------------------------------------------------------
    order(c,name,as){
      const b=this.api.bridge(),f=b.face(name,c.s);return {id:name,as,label:f.label,state:f.on?'Til':'Fra',on:f.on,flip:name==='ramp'||name==='moor',key:f.key,run:()=>b.toggle(name)};
    }
    held(name,label,code,key){return {id:name,as:'hold',label,key,wire:button=>this.api.bridge().holdButton(button,code)};}
    // The yacht's engine has the same lever, so the card has the same rows.
    lever(c,b=this.api.bridge(),id=b.id||'bridge'){
      const state=$(id+'Order').textContent;
      return [{id:'throttle',as:'range',label:'Gashåndtag',key:'↑ ↓',state,range:{value:b.order.throttle,min:-1,max:1,set:v=>b.setThrottle(v),text:()=>$(id+'Order').textContent},
        children:[{id:'throttle-back',label:'Bak',run:()=>b.setThrottle(b.order.throttle-.1)},{id:'throttle-ahead',label:'Frem',run:()=>b.setThrottle(b.order.throttle+.1)}]},
        {id:'neutral',label:'Neutral',key:'N',on:Math.abs(b.order.throttle)<.03&&!b.standing,run:()=>b.setThrottle(0)},{id:'stand',label:'Brems',key:'X',on:b.standing,run:()=>b.stand()},
        this.note('revs',b.revsNote||'Motoren går '+$(id+'Revs').textContent)];
    }
    foils(c){
      const m=c.model,name={port:'Bagbord foil',starboard:'Styrbord foil'};
      return [this.note('foils-how','Besætningen styrer foilerne selv.'),...['port','starboard'].map(key=>{
        const foil=c.s.foils?.[key]||{},down=foil.deployment??(m.foilUpAngle-(foil.arm||0))/(m.foilUpAngle-m.foilDownAngle);
        return {id:'foil-'+key,as:'reading',label:name[key],state:(down>.97?'Nede':down<.03?'Hævet':percent(down)+' nede')+' · flap '+Math.round((foil.flap||0)/DEG).toString().replace('-','−')+'°'};
      }),{id:'foil-height',as:'reading',label:'Skrog over vand',state:(c.s.foiling?.clearance||0).toFixed(1).replace('.',',').replace('-','−')+' m'}];
    }
    crew(c){
      const help=c.gear.has('balance')?{...this.tool(c,'balance'),as:'wide'}:null;
      if(c.env.difficulty==='easy')return [this.note('crew-easy','På Let flytter besætningen sig selv. Vælg Svær i menuen for at flytte dem.')];
      const move=$('foreAftSetting'),stop=c.s.recovering||c.s.capsized?'Vent, til båden er rettet op':'';
      const by=d=>()=>{move.value=Math.max(-100,Math.min(100,+move.value+d));move.dispatchEvent(new Event('input'));};
      return [{id:'pose',as:'choice',label:'Vægt',state:$('crewPoseLabel').textContent,children:[1,2,3].map(i=>this.button('pose'+i,$('pose'+i).title,String(i)))},
        {id:'side',as:'choice',label:'Side',children:[this.button('crewPort','Bagbord','Q'),this.button('crewStarboard','Styrbord','E')]},
        {id:'fore-aft',as:'range',label:'Frem og tilbage',key:'Z X',state:$('foreAftValue').textContent,reason:stop,range:{value:move.value/100,min:-1,max:1,set:v=>{move.value=Math.round(v*100);move.dispatchEvent(new Event('input'));},text:()=>$('foreAftValue').textContent},
          children:[{id:'aft',label:'Agter',run:by(-25),reason:stop},{id:'fore',label:'Frem',run:by(25),reason:stop}]},help];
    }

    // ---- Parts ----------------------------------------------------------------
    // One extra sail lives alone in its place, so the place is the sail.
    real(c,part){return part==='bag'&&c.model.extraSails?.length===1?c.model.extraSails[0]:part;}
    actions(c,part){
      // A fast craft has a helm of its own, with its own list.
      const own=this.api.bridge().actionsFor?.(this,c,part);if(own)return own;
      const reef=()=>c.model.oneRig?null:this.select('reefSetting',$('reefLabel').textContent),foiler=c.model.kind==='foiler';
      switch(part){
        case 'main':return [this.sail(c,part),reef(),...this.sheet(c,part),...this.tiles(c,'vang','traveller','preventer','release')];
        case 'jib':return [this.sail(c,part),c.gear.has('furl')?{...this.tool(c,'furl','controls'),heading:'Rul fok'}:null,foiler?reef():c.model.id==='yacht'?this.select('headsailSetting','Størrelse'):null,...this.sheet(c,part),...this.tiles(c,'release','heaveTo')];
        case 'code0':case 'gennaker':case 'spinnaker':return [this.sail(c,part),this.note('wait',this.waiting(c,part)),...this.sheet(c,part)];
        case 'bag':return c.model.extraSails.map(type=>({...this.sail(c,type),state:c.sail(type).text}));
        case 'board':return [{...this.tool(c,part),as:'choice',label:'Stilling'}];
        case 'rudder':return [c.gear.has('rudder')?this.tool(c,part,'main'):null,...this.steer()];
        case 'berth':return [this.tool(c,'berth','main'),this.tool(c,'mooring')&&{...this.tool(c,'mooring'),as:'wide'},c.gear.has('fenders')?{...this.tool(c,'fenders'),as:'wide'}:null];
        case 'pilot':return [this.tool(c,part,'controls'),{id:'wheel',as:'title',label:'Rat'},...this.steer()];
        case 'crew':return this.crew(c);
        // The size of what is set: the main, and the jib of a boat that has one.
        case 'reef':return [reef(),c.model.id==='yacht'?this.select('headsailSetting','Fok'):null,c.gear.has('furl')?{...this.tool(c,'furl','controls'),heading:'Rul fok'}:null];
        case 'foils':return this.foils(c);
        case 'thruster':return [this.held('bow-port','Stævn mod bagbord','KeyE','E'),this.held('bow-starboard','Stævn mod styrbord','KeyQ','Q'),this.note('bow-how','Hold nede. Virker bedst ved lav fart.')];
        case 'ramp':return [this.order(c,'ramp','main'),this.note('load',$('bridgeLoad').textContent)];
        case 'moor':return [this.order(c,'moor','main'),this.note('quay',$('bridgeBerth').textContent)];
        case 'lights':case 'searchlight':return [{...this.order(c,part,'main'),flip:true,label:part==='lights'?c.s.motor?.lights?'Sluk lanterner':'Tænd lanterner':c.s.motor?.searchlight?'Sluk projektør':'Tænd projektør'}];
        case 'horn':return [{...this.held('horn','Hold nede for at give lyd','KeyT','T'),as:'main'}];
        case 'motor':return this.lever(c);
        case 'engine':{
          const on=c.command.engine!=null;
          return [{id:'engine',as:'main',flip:true,label:on?'Sæt sejl, og sluk motoren':'Start motoren, og tag sejlene ned',on,key:'M',reason:on?'':c.reason('engine'),run:()=>this.panel.toggleEngine()},...on?this.lever(c,this.api.engine(),'engine'):[]];
        }
        case 'bridge':return [...this.lever(c),this.order(c,'lights'),this.order(c,'searchlight'),this.held('horn','Horn','KeyT','T'),this.tool(c,'pilot','controls')];
        default:{
          const t=this.tool(c,part,'main');if(!t)return [];
          if(!CONTROLS.has(t.tool.detail))return [t];
          // The anchor is dropped first. The other tools show all they can do.
          return part==='anchor'?[t,{...t,id:'anchor-line',as:'controls',children:undefined}]:[{...t,as:'controls'}];
        }
      }
    }
    // Why a sail that was ordered is not up yet.
    waiting(c,type){const w=c.sail(type);return w.phase==='waiting'||w.doused?this.api.sailMessage(type):'';}
    describe(part,c=this.panel.context()){
      if(!part||!c.s)return null;
      part=this.real(c,part);const tool=this.panel.tool(part),v=tool?.on(c)?tool.view(c):null,ferry=c.model.kind==='motor';
      const own=this.api.bridge().names?.[part];if(!v&&!NAMES[part]&&!own)return null;
      let name=own||v?.name||NAMES[part]||tool.name,state=v?v.full||v.state:'',key=tool?.on(c)?tool.hint:'';
      if(part==='pilot'&&!ferry)name=NAMES.pilot;
      else if(part==='rudder'){state=(v?state+' · ':'')+$('rudderValue').textContent;}
      else if(part==='crew')state=$('crewPoseLabel').textContent;
      else if(part==='reef'){state=$('reefArea').textContent;key='F';if(c.model.rigidWing)name='Kraft';}
      else if(part==='bag')state=c.model.extraSails.filter(t=>c.sail(t).level>.01).map(t=>this.panel.tool(t).name+' oppe').join(' · ')||'Ingen sat';
      else if(part==='motor'||part==='bridge')state=this.api.bridge().orderText.textContent;
      else if(['ramp','moor','lights','searchlight'].includes(part)){const m=c.s.motor||{},f=this.api.bridge().face(part,c.s);key=f.key;state=part==='ramp'?m.ramp>.98?'Nede':m.ramp<.02?'Oppe':'På vej':part==='moor'?f.on?'Fortøjet':'Fri':f.on?'Tændt':'Slukket';}
      else if(part==='horn')key='T';else if(part==='thruster')key='Q E';
      const actions=this.actions(c,part).filter(Boolean);
      return {id:part,name,state,reason:v&&!v.pressed&&!tool.sail&&v.off||'',key,actions};
    }
  }
  global.TackPartActions=PartActions;
})(globalThis);
