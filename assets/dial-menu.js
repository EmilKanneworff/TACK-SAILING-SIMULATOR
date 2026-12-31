/* The menus of the dock. While one is open the round dials stand for what it
   holds, and the boat stands in a ring above them and shows the same. The
   letter on its dial opens a menu, 1 to 9 give the order at once, a part in the
   picture can be pressed too, and Esc or the letter puts it away. Only one is
   open at a time. A menu keeps no state of its own: every order goes through the
   game's own buttons, and what a dial says is read back from the boat. The helm
   and the sheet keep their keys all the time.

   A kind of menu gives itself with TackDialMenu.add. It has id, letter, dial
   (the dock's dial that opens it), name, icon and words (its name in a sentence),
   and answers read(c), its points as they stand now, and picture(c). It may also
   have opens(kind), typed(n, c), more(c), told(point, c) and after().
   A point has n, id, name, icon and run, and how it stands in the words of a
   dial: on, busy, off, value, figure, unit, hint and text. */
(function(global){
  'use strict';
  if(!global.TackDock)return;
  const Panel=global.TackGearPanel,Dock=global.TackDock,Card=global.TackPartCard,Dials=global.TackGearDials,{make}=Panel,$=id=>document.getElementById(id);
  const TOUCH=matchMedia('(pointer:coarse) and (max-width:1000px)'),KINDS=[];

  class Menu{
    constructor(dock){
      this.page=0;this.dock=dock;this.panel=dock.panel;this.dials=dock.dials;this.kinds=KINDS.map(Kind=>new Kind(this));this.kind=null;this.now=new Map();this.said='';
      this.note=make('span',{role:'status'});this.ring=make('div',{class:'menu-ring',hidden:''});this.shelf=make('span',{hidden:''});dock.dock.append(this.ring,this.shelf);
      const {items}=this.dials,own={kind:items.kind,list:items.list,note:items.note,sails:items.sails};
      // A dial that opened a card before becomes the way into its menu.
      items.sails=c=>own.sails.call(items,c).map(item=>{
        const kind=item&&this.kinds.find(k=>k.dial===item.id);
        return kind?{...item,name:kind.name,icon:kind.icon||item.icon,card:null,group:null,menu:true,press:()=>this.toggle(kind)}:item;});
      items.kind=c=>{if(!this.kind)return own.kind.call(items,c);this.read(c);return 'menu'+this.kind.id+this.page+[...this.now.keys()];};
      items.list=c=>this.kind?[...this.items(),this.kind.more?.(c),items.anchor(),{id:'shut',name:'Luk',key:this.kind.letter,menu:true,press:()=>this.close(),read:()=>({})}].filter(Boolean):own.list.call(items,c);
      items.note=kind=>kind.startsWith('menu')?[this.note]:own.note.call(items,kind);
      addEventListener('keydown',event=>this.key(event),true);
      // A dial and its part in the picture light up together.
      const point=(on,event)=>{const id=event.target.closest?.('[data-point]')?.dataset.point;if(this.kind&&id&&!(event.type==='focusout'&&event.target.matches(':hover')))this.picture?.light(on?id:'');};
      for(const [name,on] of [['pointerover',true],['pointerout',false],['focusin',true],['focusout',false]])this.dials.root.addEventListener(name,event=>point(on,event));
      new MutationObserver(()=>this.tip()).observe($('coachSub'),{childList:true,characterData:true,subtree:true});
      for(const kind of this.kinds)kind.ready?.();
    }
    get shown(){return !!this.kind;}
    // A tip that names a number means the crew's, and the menu holds those now.
    tip(){
      const tip=$('coachSub'),words=tip.textContent;
      if(this.kind&&/^(Tryk|Vælg) \d/.test(words))tip.textContent='Luk '+this.kind.words+', og '+words[0].toLowerCase()+words.slice(1);
    }
    // One reason that holds for the whole menu is said once, under it.
    stop(c){
      if(c.s.recovering||c.s.capsized)return c.sail('main').blocked;
      return c.command.engine!=null?'Motoren er tændt. M sætter sejlene igen.':'';
    }
    read(c){this.stopped=this.stop(c);const list=this.kind.read(c,this.stopped);this.said=this.stopped||list.find(p=>p.wait)?.wait||'';this.now=new Map(list.map(p=>[p.id,p]));return list;}
    // 4 to 9 pick among six at a time, as in the key groups (key-groups.js).
    // The letter again turns the page.
    get per(){return global.TackKeyGroups?.PAGE||6;}
    get pages(){return Math.max(1,Math.ceil(this.now.size/this.per));}
    items(){const {id,letter}=this.kind,{pages,per}=this,write=global.TackKeyGroups?.keys||((l,p,n)=>(p?(p+1)+'× ':'')+l+' → '+(4+n));
      return [...this.now.values()].map((p,i)=>({id:id+'-'+p.id,point:p.id,name:p.name,key:write(letter,(Math.floor(i/per)-this.page+pages)%pages,i%per),icon:p.icon,press:()=>this.press(p.n),read:()=>this.now.get(p.id)||{}}));}
    turn(){this.page=(this.page+1)%this.pages;this.panel.update();}
    // A key picks by its place on the page, and does what a press on its dial does.
    choose(slot){this.read(this.panel.context());const point=[...this.now.values()][this.page*this.per+slot];if(point)this.press(point.n,true);}
    // The open menu as the key line shows it: its name, the page and the three.
    line(){
      if(!this.kind)return null;const list=[...this.now.values()];
      return {title:this.kind.name,page:this.page,pages:this.pages,keys:list.slice(this.page*this.per,(this.page+1)*this.per).map((p,i)=>[String(4+i),p.name,p.text||'',this.kind.id+'-'+p.id])};
    }
    toggle(kind){this.kind===kind?this.close():this.open(kind);}
    // With the dock narrow or put away a menu brings it out, and puts it back.
    stage(){const {classList}=document.body;return classList.contains('dock-slim')?1:classList.contains('dock-away')?2:0;}
    toStage(n){for(let i=0;i<3&&this.stage()!==n;i++)$('dockToggle').click();}
    open(kind){
      if(!this.panel.api.ready())return;const c=this.panel.context();if(c.model.kind==='motor')return;
      this.close();global.TackKeyGroups?.now?.close();this.page=0;this.dock.close();this.panel.card.reveal(false);if(!$('telemetryPanel').hidden)$('telemetryClose').click();
      // With the instruments hidden a menu would open where nobody sees it.
      if(document.body.classList.contains('clear-view'))$('viewButton').click();
      // With the keys on the narrow dock the menu is read there, and the dock stays narrow.
      this.was=this.stage();this.inLine=this.was===1&&!TOUCH.matches&&document.body.classList.contains('key-slim-line');
      if(!this.inLine)this.toStage(0);
      // The game looks for this button by its name, also while its dial is away.
      this.shelf.append($('telemetryToggle'));
      this.kind=kind;this.read(c);this.say('');
      document.body.classList.add('dial-menu-open',kind.id+'-menu-open');kind.shown?.(true);
      if(TOUCH.matches&&!document.body.classList.contains('dock-open')){$('dockMore').click();this.spread=true;}
      this.picture=kind.picture(c);this.ring.replaceChildren(...this.picture.nodes);this.ring.hidden=false;
      this.panel.api.wake();this.panel.update();this.tip();
    }
    close(){
      const {kind}=this;if(!kind)return false;
      this.kind=this.picture=null;this.ring.hidden=true;document.body.classList.remove('dial-menu-open',kind.id+'-menu-open');kind.shown?.(false);
      if(this.spread){this.spread=false;if(document.body.classList.contains('dock-open'))$('dockMore').click();}
      if(this.was){const {was}=this;this.was=0;this.toStage(was);}
      this.panel.update();return true;
    }
    // Before the game's own keys. Only the menu's own letter, Esc and the numbers
    // are taken. G looks round while it is held, so the game says when it was short.
    key(event){
      const {code,target}=event;if(event.metaKey||event.ctrlKey||event.altKey)return;
      if(target.matches?.('input,select,textarea,[contenteditable=true]')&&!target.closest('#sailingDock,.gear-fold')||!this.panel.api.ready())return;
      const letter=code.slice(3),{kind}=this,digit=/^(?:Digit|Numpad)([4-9])$/.exec(code);
      if(kind&&letter!==kind.letter&&/^Key[FGHJM]$/.test(code))this.close();
      // Å is what stands as "Mere" in the menu, as it is Detaljer outside one.
      const more=code==='BracketLeft'&&this.kind?.more?.(this.panel.context());
      if(more){event.preventDefault();event.stopImmediatePropagation();if(!event.repeat)more.press();return;}
      const state=this.dials.items.kind(this.panel.context()),wanted=code.startsWith('Key')&&letter!=='G'&&this.kinds.find(k=>k.letter===letter);
      const mine=wanted?this.kind===wanted||(wanted.opens?.(state)??state==='sails'):this.kind&&(code==='Escape'||digit||this.kind.key?.(event));if(!mine)return;
      event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
      if(wanted){if(this.kind===wanted&&this.pages>1)this.turn();else this.toggle(wanted);}else if(digit)this.choose(digit[1]-4);else if(code==='Escape')this.close();
    }
    press(n,typed){
      if(!this.panel.api.ready())return;
      const c=this.panel.context(),list=this.read(c),point=list.find(p=>p.n===n);
      if(!point)return;
      const why=point.off||point.fixed&&point.text;
      if(why){this.say((point.off&&point.off===this.stopped?'':point.name+': ')+why+(/[.!]$/.test(why)?'':'.'));this.view(point.id)?.root.animate?.([{transform:'none'},{transform:'translateX(-4px)'},{transform:'translateX(4px)'},{transform:'none'}],{duration:190});return;}
      this.say(this.kind.told?.(point,c)||'');
      // The game takes the keys back after an order. A dial reached by Tab keeps its place.
      const at=document.activeElement;
      // From the keys the main is taken down and set; a press on its dial reefs.
      if(typed&&point.typed)point.typed();else point.run();
      if(this.dials.root.contains(at))at.focus({preventScroll:true});
      this.after();
    }
    after(){this.panel.api.wake();this.panel.update();this.kind?.after?.();}
    // An answer to a press stands for a while. Then the note is the boat's own again.
    say(text,seconds=6){if(text&&this.inLine)this.panel.api.toast(text,seconds);this.answer=text;this.until=performance.now()+1000*seconds;this.speak();}
    speak(){const {setText}=this.panel.api;if(performance.now()>this.until)this.answer='';setText(this.note,this.answer||this.said);}
    view(id){return this.dials.views.find(v=>v.item.point===id);}
    draw(c){if(!this.kind)return;this.speak();this.picture?.draw(c);}
  }

  // ---- The ring ---------------------------------------------------------------
  // An arc round the picture, and one figure under it. The dials below say all
  // this in words and take the keys, so the picture is for the eye and a finger.
  const ARC='M14.4 45.6A22 22 0 1 1 45.6 45.6';
  class Picture{
    constructor(menu,drawing,unit){
      this.menu=menu;this.sum=make('span',{class:'dial-figure'});this.unit=make('small',{class:'dial-unit'},unit);
      this.nodes=[make('div',{class:'ring-boat','aria-hidden':'true',html:'<svg viewBox="0 0 60 60"><path class="track" pathLength="100" d="'+ARC+'"/><path class="arc" pathLength="100" d="'+ARC+'"/></svg><svg viewBox="0 0 100 92">'+drawing+'</svg>'}),make('span',{class:'ring-sum'},this.sum,this.unit)];
      this.parts=[...this.nodes[0].querySelectorAll('[data-part]')];
      for(const part of this.parts)part.addEventListener('click',event=>{const p=menu.now.get(part.dataset.part);if(p)menu.press(p.n);if(event.detail)menu.panel.api.focusSea();});
    }
    light(id){for(const part of this.parts)part.toggleAttribute('data-lit',part.dataset.part===id);}
    arc(value,figure){this.menu.panel.api.setText(this.sum,figure);this.menu.ring.style.setProperty('--arc',Math.round(100*Math.max(0,Math.min(1,value))));}
    draw(){}
  }

  // ---- Their place in the game ---------------------------------------------------
  let menu=null;
  const wrap=(proto,name,before,after)=>{const own=proto[name];proto[name]=function(...args){before?.(this,args);const result=own.apply(this,args);after?.(this,args);return result;};};
  wrap(Dock.prototype,'update',(dock,[c])=>{
    menu||=new Menu(dock);if(menu.boat!==c.model.id){menu.boat=c.model.id;menu.close();}
    if(menu.shown&&menu.stage()>(menu.inLine?1:0)){menu.was=0;menu.close();}
    if(menu.shown&&(!menu.panel.api.ready()||!$('telemetryPanel').hidden))menu.close();
  },(dock,[c])=>menu.draw(c));
  // G looks round while it is held, so its short press comes by way of the dials
  // and not by the menu's own keys. It turns the page as F does.
  const dialKey=Dials.prototype.key;
  Dials.prototype.key=function(event){
    if(menu?.shown&&menu.kind.letter==='G'&&event.code==='KeyG'&&menu.pages>1){menu.turn();return true;}
    return dialKey.call(this,event);
  };
  wrap(Dock.prototype,'open',()=>menu?.close());
  wrap(Card.prototype,'press',()=>menu?.close());
  wrap(Card.prototype,'reveal',(card,[on])=>{if(on)menu?.close();});
  wrap(Panel.prototype,'fillHelp',null,(panel,[c])=>{
    const list=$('gearHelp');if(!list||c.model.kind==='motor')return;
    for(const Kind of [...KINDS].reverse())list.prepend(make('span',{},Kind.letter),make('span',{},make('b',{},Kind.title+': '),Kind.help));
  });
  wrap(Dials.prototype,'draw',null,(dials,[view,now])=>{
    if(!view.item.point)return;const {dataset}=view.root;dataset.point=view.item.point;
    // The arc of the main is in three parts, one for each size.
    if(now.split!=null)dataset.split=now.split;
  });
  global.TackDialMenu={add:Kind=>KINDS.push(Kind),Picture,TOUCH,state:()=>menu?.line()||null,close:()=>menu?.close()};
})(globalThis);
