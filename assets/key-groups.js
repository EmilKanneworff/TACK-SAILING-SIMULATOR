/* The keys of the game, by the owner's plan of 28 December: 1, 2 and 3 are
   always the people's place. A letter opens a group, and 4 to 9 pick in it
   (owner, 31 Dec: six on a page, so no group needs its letter twice, and the
   keys are written "Y → 5", never "Y5", which reads as a function key). A
   group with more than six turns its page with the letter again; Esc leaves. F and G are the
   sail and trim menus of dial-menu.js, which page the same way. The other
   groups stand on the key line. With none open, a motor boat has its trim on
   4, 5 and 6. */
(function(global){
  'use strict';
  const PAGE=6,percent=x=>Math.round(100*x)+' %';
  // How the keys to an item are written: the letter, an arrow and the number.
  // On a later page, how many presses of the letter: "2× F → 4".
  const keys=(letter,page,slot)=>(page?(page+1)+'× ':'')+letter+' → '+(4+slot);
  // The hand on the boom, held (owner, 2 Jan): the two outer keys of 4, 5 and 6,
  // free on a boat with sails while no group is open. Change the keys here.
  const BOOM=[{name:'Bom bagbord',side:-1},null,{name:'Bom styrbord',side:1}];
  class KeyGroups{
    constructor(api){
      KeyGroups.now=this;this.api=api;this.letter=null;this.page=0;this.held=new Map();this.boomPush=0;
      addEventListener('keydown',e=>this.down(e),true);
      addEventListener('keyup',e=>this.up(e.code),true);
      addEventListener('blur',()=>this.release());
    }
    get panel(){return this.api.panel();}
    context(){return this.panel.context();}
    // A tool of the gear: what it is called, how it stands, and one press of it.
    tool(t){
      const v=t.view(this.context());
      return {id:t.id,name:t.name,state:v.state||'',run:()=>{if(t.view(this.context()).pressed)this.panel.turnOff(t);else this.panel.press(t);}};
    }
    order(name,label){const helm=this.api.helm(),{on}=helm.face(name,this.context().s);return {id:name,name:label,state:on?'Til':'Fra',run:()=>helm.toggle(name)};}
    hold(code,name){const helm=this.api.helm();return {id:'horn',name,state:'Hold nede',down:()=>helm.held.add(code),up:()=>helm.held.delete(code)};}
    // Down with the car and the trailer: the winch runs while it is held.
    car(){
      // A thing can have two buttons, its dial and one under Mere. The one that
      // is not put away speaks for it.
      const launch=this.api.launch(),button=id=>{const all=[...document.querySelectorAll('#launchPanel [data-gear='+id+']')];return all.find(b=>!b.hidden)||all[0];};
      return [['lashings','Surringer'],['strap','Strop'],['in','Spil ind'],['out','Slæk spil'],['line','Line'],['engines','Motorer'],['hitch','Trailer'],['brake','Håndbremse']]
        .filter(([id])=>button(id)&&!button(id).hidden).map(([id,name])=>({name,state:button(id).querySelector('em')?.textContent||'',...id==='in'||id==='out'
          ?{down:()=>launch.turnWinch(id==='in'?1:-1),up:()=>launch.turnWinch(0)}:{run:()=>launch.use(id)}}));
    }
    harbour(){
      const launch=this.api.launch();if(launch?.on)return this.car();
      const c=this.context(),helm=this.api.helm(),items=[];
      if(launch?.near)items.push({name:'Line til kajen',run:()=>launch.use('line')});
      if(c.model.kind==='motor'&&!helm?.active&&helm?.craft){
        const hides=name=>helm.craft.hide?.includes(name);
        if(!hides('moor'))items.push(this.order('moor','Trosser'));
        if(!hides('lights'))items.push(this.order('lights','Lanterner'));
        if(!hides('horn'))items.push(this.hold('KeyT',helm.craft.horn?.[0]||'Horn'));
      }
      const tools=this.panel.tools('harbour'),anchor=tools.find(t=>t.id==='anchor');
      items.push(...tools.filter(t=>t!==anchor).map(t=>this.tool(t)));
      // The anchor is always H and then 5 (owner, 29 Dec), and does what R does.
      if(anchor)items.splice(Math.min(1,items.length),0,{...this.tool(anchor),run:()=>this.panel.key({code:'KeyR',repeat:false,shiftKey:false})});
      // Going ashore, there only when made fast, is H and then 6 (or E): after
      // the lines and the anchor, so that their numbers stay as they were.
      const shore=items.findIndex(item=>item.id==='ashore');
      if(shore>2)items.splice(2,0,...items.splice(shore,1));
      if(c.g.anchor.phase!=='stowed')items.push({name:'Mere ankerline',run:()=>this.panel.stepRode(5)},{name:'Mindre ankerline',run:()=>this.panel.stepRode(-5)});
      return items;
    }
    engine(){
      const c=this.context(),helm=this.api.helm(),lever=this.api.engine();
      if(c.model.kind==='motor'){
        if(helm?.active)return [{name:'Neutral',run:()=>helm.neutral()},{name:'Brems',state:helm.standing?'Til':'',run:()=>helm.stand()}];
        const craft=helm?.craft;if(!craft||craft.kit)return [];
        const items=[];
        if(craft.trim!==false||craft.tilt)items.push({id:'trimLift',name:'Vip motor',run:()=>global.TackTrim.now.flip(this.context().s.motor)});
        if(craft.spring)items.push(this.order('cruise','Hold gas'));else items.push({name:'Neutral',run:()=>helm.neutral()});
        if(!craft.hide?.includes('stand'))items.push({name:craft.stopWord||'Brems',state:helm.standing?'Til':'',run:()=>helm.stand()});
        if(craft.lean)items.push(this.order('lean','Læn frem'));
        return items;
      }
      if(!c.gear.has('engine'))return [];
      const oars=!!c.model.oars,now=c.command.engine,on=now!=null;
      const start={id:'engine',name:on?'Sæt sejl':oars?'Årer ud':'Start motor',state:'',run:()=>this.panel.toggleEngine()};
      if(!on)return [start];
      const gas=by=>this.panel.stepEngine(by);
      return [start,{name:'Frem',state:now>0?percent(now):'',run:()=>gas(.2)},{name:'Bak',state:now<0?percent(-now):'',run:()=>gas(-.2)},
        {name:'Neutral',run:()=>lever.neutral()},{name:'Brems',state:lever.standing?'Til':'',run:()=>lever.stand()}];
    }
    // What a letter opens on this boat just now, or null when it opens nothing.
    group(letter){
      const c=this.context(),helm=this.api.helm(),motor=c.model.kind==='motor';
      if(this.api.launch()?.on)return letter==='H'?{title:'Bil og trailer',items:this.car()}:null;
      let title,items=[];
      if(letter==='H'){title='Havn';items=this.harbour();}
      else if(letter==='J'&&!motor){title='Sværd og ror';items=this.panel.tools('foils').map(t=>this.tool(t));}
      // What is towed for fun, the tube, is Y (owner, 29 Dec).
      else if(letter==='Y'){title='Vandsport';items=this.panel.tools('leg').map(t=>this.tool(t));}
      else if(letter==='M'){title=c.model.oars?'Årer':'Motor';items=this.engine();}
      else if(letter==='F'&&helm?.active){title='Færgen';items=[this.order('ramp','Rampe'),this.order('moor','Trosser'),this.order('lights','Lanterner'),this.order('searchlight','Projektør'),this.hold('KeyT','Horn')];}
      else if(letter==='F'&&motor&&helm?.craft?.kit){
        const {kit}=helm.craft,now=kit.now();title='Sejl';
        items=[...[4,5,6,7,8,9].map(size=>({name:size+' m²',state:now.sail===size?'Valgt':'',run:()=>kit.size(size,helm)})),{id:'under',name:now.foil?'Finne':'Foil',state:'Skift',run:()=>kit.swap(helm)}];
      }
      return items.length?{title,items}:null;
    }
    // The letters that open something on this boat, for the key line.
    letters(){
      const c=this.context(),motor=c.model.kind==='motor',car=this.api.launch()?.on,out=[];
      if(!car&&!motor)out.push(['F','Sejl'],...this.panel.tools('sail').length?[['G','Trim']]:[]);
      for(const letter of car?['H']:motor?['F','H','M','Y']:['H','J','M','Y']){const g=this.group(letter);if(g)out.push([letter,g.title]);}
      return out;
    }
    // The keys that reach a thing with no key of its own: the group's letter,
    // once for each page to turn, and the number in it. Empty where no group
    // holds it.
    path(id){
      // Læn frem has F to itself where F opens no group.
      if(id==='lean'&&!this.group('F'))return 'F';
      let best='';
      for(const [letter] of this.letters()){
        const at=this.group(letter)?.items.findIndex(item=>item.id===id)??-1;if(at<0)continue;
        const path=keys(letter,Math.floor(at/PAGE),at%PAGE);
        if(!best||path.length<best.length)best=path;
      }
      return best;
    }
    // A motor boat with no group open: 4, 5 and 6 are the trim, and on a water
    // jet the nozzle. An engine with only a tilt has down and up.
    home(){
      const c=this.context(),helm=this.api.helm(),craft=helm?.craft,trim=global.TackTrim?.now;
      if(c.model.boomPush&&!this.api.launch()?.on)return {title:'Skub',items:BOOM.map(item=>item&&{name:item.name,down:()=>{this.boomPush=item.side;},up:()=>{if(this.boomPush===item.side)this.boomPush=0;}})};
      if(c.model.kind!=='motor'||this.api.launch()?.on||helm?.active||!craft||!trim||craft.trim===false&&!craft.tilt)return null;
      const hold=way=>({down:()=>{trim.button=way;this.panel.api.wake();},up:()=>{if(trim.button===way)trim.button=0;}});
      if(craft.trim===false)return {title:'Vip',items:[{name:'ned',run:()=>trim.travel(-1)},null,{name:'op',run:()=>trim.travel(1)}]};
      return {title:craft.trim?.kind==='jet'?'Dyse':'Trim',items:[{name:'ned',...hold(-1)},{name:'auto',state:trim.auto?'til':'',run:()=>helm.toggle('trimAuto')},{name:'op',...hold(1)}]};
    }
    // Forward, amidships and aft. The ferry and the windsurfer have nobody to move.
    stance(){
      const helm=this.api.helm();
      const model=this.context().model;
      return model.kind==='motor'&&(global.SailingPowerboat?.weightShifts(model)??true)&&!this.api.launch()?.on&&!helm?.active&&helm?.craft&&!helm.craft.kit?helm.order:null;
    }
    pages(items){return Math.max(1,Math.ceil(items.length/PAGE));}
    // The open group as the key line shows it, or null.
    current(){
      if(!this.letter)return null;
      const group=this.group(this.letter);if(!group){this.close();return null;}
      const pages=this.pages(group.items);this.page%=pages;
      return {title:group.title,page:this.page,pages,keys:group.items.slice(this.page*PAGE,(this.page+1)*PAGE).map((item,i)=>[String(4+i),item.name,item.state||'','group-'+i])};
    }
    open(letter){
      if(!this.group(letter))return false;
      global.TackDialMenu?.close();this.panel.layout?.close();
      this.letter=letter;this.page=0;document.body.classList.add('key-group-open');this.api.changed();return true;
    }
    close(){
      if(!this.letter)return false;
      this.release();this.letter=null;document.body.classList.remove('key-group-open');this.api.changed();return true;
    }
    pick(slot,key='click'){
      const group=this.letter?this.group(this.letter):this.home(),item=group?.items[(this.letter?this.page*PAGE:0)+slot];if(!item)return;
      this.panel.api.wake();
      if(item.down){this.up(key);item.down();this.held.set(key,item.up);if(key==='click')setTimeout(()=>this.up('click'),400);}
      else item.run();
      this.panel.update();this.api.changed();
    }
    up(code){const end=this.held.get(code);if(!end)return;this.held.delete(code);end();}
    release(){for(const code of [...this.held.keys()])this.up(code);}
    down(e){
      const {code,target}=e;
      if(e.metaKey||e.ctrlKey||e.altKey||!this.api.ready())return;
      if(target.matches?.('input:not([type=range]),select,textarea,[contenteditable=true]'))return;
      // 4, 5 and 6 always pick; 7, 8 and 9 only in an open group, for elsewhere
      // they are the dock and the anchor line.
      const take=()=>{e.preventDefault();e.stopImmediatePropagation();},digit=(this.letter?/^(?:Digit|Numpad)([4-9])$/:/^(?:Digit|Numpad)([4-6])$/).exec(code);
      if(digit){
        // The sail and trim menus pick for themselves.
        if(global.TackDialMenu?.state())return;
        take();if(!e.repeat)this.pick(digit[1]-4,code);return;
      }
      // On a motor boat 1, 2 and 3 are where the people stand.
      const place=/^(?:Digit|Numpad)([1-3])$/.exec(code),order=place&&this.stance();
      if(order){take();if(!e.repeat){order.stance=[1,0,-1][place[1]-1];this.api.changed();}return;}
      if(code==='Escape'){if(this.close())take();return;}
      if(code==='KeyB'||code==='KeyR'){this.close();return;}
      const letter=/^Key([FGHJMY])$/.exec(code)?.[1];if(!letter)return;
      const motor=this.context().model.kind==='motor',car=this.api.launch()?.on;
      // F and G are menus of their own where there are sails.
      if((letter==='F'||letter==='G')&&!motor&&!car){this.close();return;}
      // U and J stay the motors' trim on a motor boat.
      if(letter==='G'||letter==='J'&&motor)return;
      if(this.letter===letter){
        take();if(e.repeat)return;
        const pages=this.pages(this.group(letter)?.items||[]);
        if(pages>1){this.release();this.page=(this.page+1)%pages;this.api.changed();}else this.close();
        return;
      }
      if(this.group(letter)){take();if(!e.repeat)this.open(letter);}
      // Down by the car only H opens anything.
      else if(car)take();
    }
  }
  KeyGroups.PAGE=PAGE;KeyGroups.keys=keys;
  global.TackKeyGroups=KeyGroups;
})(globalThis);
