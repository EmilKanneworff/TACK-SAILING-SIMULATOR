/* The sail menu on F. While it is open the dock's round dials stand for the
   sails, one each, and the boat herself stands in a ring above them with the
   sails she has up. 1 to 9 give the order at once, a sail in the picture can be
   pressed too, and Esc or F puts the menu away. It keeps no state of its own:
   every order goes through the game's own buttons, and what a dial says is read
   back from the boat. The helm and the sheet keep their keys all the time. */
(function(global){
  'use strict';
  if(!global.TackDock)return;
  const Panel=global.TackGearPanel,Dock=global.TackDock,Card=global.TackPartCard,B=global.SailingBoats,P=global.SailPhysics,{ICONS}=global.TackGearDials;
  const {make}=Panel,$=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const TOUCH=matchMedia('(pointer:coarse) and (max-width:1000px)');
  const whole=x=>String(Math.round(x)),share=x=>clamp(Math.floor(100*x),1,99)+' %',area=x=>(x<10?x.toFixed(1).replace('.',','):whole(x))+' m²';
  const EXTRA=[[6,'gennaker'],[7,'code0'],[8,'spinnaker']],REEFS=['Fuldt','Reb 1','Reb 2'];
  Object.assign(ICONS,{
    main:'<path d="M17.5 3v18"/><path class="fill" d="M15 4C9.5 8 6 13 3.5 18.5H15z"/>',
    jib:'<path d="M6 3v18"/><path class="fill" d="M8.5 6c4 3.5 7.5 8 11 12.5h-11z"/>',
    wing:'<path class="fill" d="M9.5 3h4c2.5 5 3 12 2.5 17H7.5C7 14 7.5 8 9.5 3z"/><path d="M12.5 4.5v14"/>',
    gennaker:'<path d="M5 3v18"/><path class="fill" d="M7.5 4C15 4.5 21.5 10 20.5 18.5c-4-1.5-8-1.2-12 .5C11 14 10.5 9 7.5 4z"/>',
    code0:'<path d="M5 3v18"/><path class="fill" d="M7.5 4c5 3.5 9.5 8.5 13 14.5-4-.8-7.5-.6-11.500.5C10 14 9.5 9 7.5 4z"/>',
    spinnaker:'<path class="fill" d="M4 18.5C1.5 10 6 3.5 12 3.5S22.5 10 20 18.5c-5-2.2-11-2.2-16 0z"/><path d="M4 18.5 12 22l8-3.5"/>',
    shut:'<path d="M6 6l12 12M18 6 6 18"/>'
  });

  // ---- What the menu holds -----------------------------------------------------
  // Each point is its number, its name, what a press does, and how it stands in
  // the words of a dial: on, busy, value, figure, unit, hint, rest and text.
  class Points{
    constructor(menu){this.menu=menu;this.winds=new Map();this.now=new Map();}
    get panel(){return this.menu.panel;}
    // The wind at a sail that is still down, by the same sum the crew goes by.
    wind(c,type){
      const kept=this.winds.get(type),now=performance.now();if(kept&&now-kept.at<250)return kept;
      const sp=c.s.spinnaker,probe={type,hoist:1e-6,fill:0,luff:0,side:sp?.side??-1,sideBlend:sp?.sideBlend??-1,phase:'down'};
      const sail=P.aero({...c.s,spinnaker:probe},c.env).spinnaker,read={at:now,angle:sail.angle/P.DEG,speed:sail.localAirSpeed};
      this.winds.set(type,read);return read;
    }
    // What keeps an extra sail from filling, with the limit from its own data.
    // The arc fills up as the boat comes nearer to it.
    limit(c,type){
      const own=B.extraSailProfile(c.model,type),{angle,speed}=this.wind(c,type),{tws}=c.s.wind,most=Math.min(own.maxWind,own.maxTrueWind??Infinity);
      if(speed<.65||tws<.65)return {text:'For lidt vind',figure:'0',unit:'vind',value:0};
      if(speed>own.maxWind||tws>(own.maxTrueWind??Infinity))return {text:'For meget vind, højst '+most+' m/s',figure:'≤ '+most,unit:'m/s',value:clamp(most/Math.max(speed,tws),0,1)};
      return angle<own.open?{text:'Fald af til '+own.open+'°',figure:own.open+'°',unit:'fald af',value:clamp(angle/own.open,.02,.98)}:null;
    }
    // One reason that holds for the whole menu is said once, under it.
    stop(c){
      if(c.s.recovering||c.s.capsized)return c.sail('main').blocked;
      return c.command.engine!=null?'Motoren er tændt. M sætter sejlene igen.':'';
    }
    // The cloth with a given reef: the main, and the jib while it is set.
    size(c,reef,only){
      const {model}=c,main=model.mainArea??model.sailArea,foiler=model.kind==='foiler',jib=only||!model.jibArea||!c.sail('jib').ordered?0:model.jibArea;
      return foiler?main*B.foilerSailScale(model,'main',reef/2)**2+jib*B.foilerSailScale(model,'jib',reef/2)**2:main*B.softSailReefScale(model,reef)+jib*B.headsailScale(+$('headsailSetting').value)**2;
    }
    read(c){
      const {model,s}=c,list=[],stop=this.stop(c),wing=!!model.rigidWing;
      const reefs=this.panel.card.actions.select('reefSetting').children,wanted=+$('reefSetting').value,main=c.sail('main');
      const applied=model.kind==='foiler'?2*(s.rig?.reef??0):s.cruiserRig?.reef??0,moving=Math.abs(wanted-applied)>.016;
      const reef=i=>{if(!main.ordered&&!main.blocked)this.panel.press(this.panel.tool('main'));reefs[i].run();};
      const up=main.phase!=='down',work=main.phase==='rising'||main.phase==='lowering',size=area(this.size(c,wanted,true));
      // The arc has three parts. Each reef takes one away. A boat with one rig for
      // all winds has her main up or down, and no more.
      const one=!!model.oneRig,hoist=()=>this.panel.press(this.panel.tool('main'));
      list.push({n:1,to:one?0:3,id:'main',sail:'main',name:wing?'Vinge':'Storsejl',icon:wing?'wing':'main',split:one?null:up?3-wanted:0,run:()=>{
        if(one)hoist();else if(!main.ordered)reef(0);else if(wanted<2)reef(wanted+1);else if(main.blocked)reef(0);else hoist();},
        set:reef,off:stop,on:main.ordered,busy:moving||work,value:one?main.level:up?1:0,figure:up?work?share(main.phase==='rising'?main.level:1-main.level):size:'',
        text:up?(wing?reefs[wanted].label:one?'Oppe':REEFS[wanted])+', '+size:main.text});
      const sail=(n,type)=>{
        const tool=this.panel.tool(type);if(!tool.on(c))return;
        const w=c.sail(type),v=tool.view(c),extra=!!B.cruiserSails[type],moves=w.phase==='rising'||w.phase==='lowering',furl=type==='jib'&&w.ordered?c.g.furl:0;
        const point={n,id:type,sail:type,name:v.name,icon:v.name==='Vinge'?'wing':type,on:w.ordered,value:w.level*(1-furl),off:stop,text:w.text,run:()=>this.panel.press(tool)};
        if(w.blocked&&!stop)Object.assign(point,{fixed:true,text:'Altid oppe'});
        else if(moves)Object.assign(point,{busy:true,figure:share(w.phase==='rising'?w.level:1-w.level)});
        else if(furl>.01)Object.assign(point,{figure:share(1-furl),text:Math.round(100*furl)+' % rullet ind'});
        else if(w.level>0)point.figure=area(extra?model[B.cruiserSails[type].area]:this.size(c,wanted)-this.size(c,wanted,true));
        if(extra&&!stop&&w.level===0){
          // One such sail at a time: while the other comes down, this one waits.
          const other=s.spinnaker?.hoist>0&&s.spinnaker.type!==type,limit=this.limit(c,type);
          const wait=!other&&limit?v.name+' venter. '+limit.text+(limit.unit==='fald af'?', så sætter besætningen sejlet.':'.'):this.panel.card.actions.waiting(c,type);
          if(w.phase==='waiting')Object.assign(point,!other&&limit,{busy:true,hint:!other&&!!limit,text:'Venter',wait});
          // On easy the crew keeps the order until she can carry it. On hard it goes up, and flogs.
          else if(limit)Object.assign(point,limit,{hint:true});
        }
        if(w.doused)point.wait=this.panel.card.actions.waiting(c,type);
        list.push(point);
      };
      sail(4,'jib');for(const [n,type] of EXTRA)sail(n,type);
      if(model.jibArea){
        const {api}=this.panel.card.actions,up=['main','jib',...EXTRA.map(e=>e[1])].filter(type=>this.panel.tool(type).on(c)&&c.sail(type).level>.001&&api.sheet(type).can);
        const at=Math.max(0,up.findIndex(type=>api.sheet(type).chosen)),name=type=>this.panel.tool(type).view(c).name,only=up.length>1?'':up.length?'Kun ét sejl er sat':'Intet sejl er sat',value=up.length?api.sheet(up[at]).value:0;
        list.push({n:9,id:'sheet',name:'Skøde',icon:up.length?up[at]==='main'&&wing?'wing':up[at]:'main',off:stop||only,value,figure:whole(100*value)+' %',text:up.length?'Pilene styrer '+name(up[at]).toLowerCase():'',
          run:()=>this.panel.api.chooseSail(up[(at+1)%up.length])});
      }
      // Under the dials: what holds for them all, or why a sail that was ordered is not up.
      this.said=stop||list.find(p=>p.wait)?.wait||'';this.stopped=!!stop;this.now=new Map(list.map(p=>[p.id,p]));return list;
    }
  }

  // ---- The menu --------------------------------------------------------------
  class Menu{
    constructor(dock){
      this.dock=dock;this.panel=dock.panel;this.dials=dock.dials;this.points=new Points(this);this.shown=false;
      this.note=make('span',{role:'status'});this.ring=make('div',{class:'sail-ring',hidden:''});this.shelf=make('span',{hidden:''});dock.dock.append(this.ring,this.shelf);
      const {items}=this.dials,own={kind:items.kind,list:items.list,note:items.note,sails:items.sails};
      // The dock's dial for the reefs becomes the way into the menu.
      items.sails=c=>own.sails.call(items,c).map(item=>item?.id!=='reef'?item:{...item,id:'reef',name:'Sejl',icon:'sails',card:null,menu:true,press:()=>this.toggle()});
      items.kind=c=>{if(!this.shown)return own.kind.call(items,c);this.points.read(c);return 'menu'+[...this.points.now.keys()];};
      items.list=c=>this.shown?[...this.items(),this.more(c),{id:'shut',name:'Luk',key:'F',press:()=>this.close(),read:()=>({})}].filter(Boolean):own.list.call(items,c);
      items.note=kind=>kind.startsWith('menu')?[this.note]:own.note.call(items,kind);
      this.field();addEventListener('keydown',event=>this.key(event),true);
      // A dial and its sail in the picture light up together.
      const point=(on,event)=>{const id=event.target.closest?.('[data-dial^=sail-]')?.dataset.dial.slice(5);if(this.shown&&id&&!(event.type==='focusout'&&event.target.matches(':hover')))this.picture?.light(on?id:'');};
      for(const [name,on] of [['pointerover',true],['pointerout',false],['focusin',true],['focusout',false]])this.dials.root.addEventListener(name,event=>point(on,event));
      new MutationObserver(()=>this.tip()).observe($('coachSub'),{childList:true,characterData:true,subtree:true});
    }
    // A tip that names a number means the crew's, and the menu holds those now.
    tip(){
      const tip=$('coachSub'),words=tip.textContent;
      if(this.shown&&/^(Tryk|Vælg) \d/.test(words))tip.textContent='Luk sejlmenuen, og '+words[0].toLowerCase()+words.slice(1);
    }
    // The dock's own sail field opens the menu too, for a finger.
    field(){
      const field=this.button=$('sailPlanToggle');
      field.addEventListener('click',event=>{this.toggle();if(event.detail)this.panel.api.focusSea();});
    }
    has(c){return c.model.kind!=='motor';}
    items(){return [...this.points.now.values()].map(p=>({id:'sail-'+p.id,name:p.name,key:p.to?p.n+'–'+p.to:String(p.n),icon:p.icon,press:()=>this.press(p.n),read:()=>this.points.now.get(p.id)||{}}));}
    toggle(){this.shown?this.close():this.open();}
    // What takes more than a number: the jib rolled part way, and its size.
    more(c){
      return c.gear.has('furl')?{id:'more',name:'Mere',icon:'reef',about:'Mere: rul fokken, og vælg dens størrelse',read:()=>({}),press:()=>{
        this.close();this.panel.card.openAt('reef',this.dials.root.querySelector('[data-dial=reef]')||this.dock.dock);}}:null;
    }
    // With the dock narrow or put away the menu brings it out, and puts it back.
    stage(){const {classList}=document.body;return classList.contains('dock-slim')?1:classList.contains('dock-away')?2:0;}
    toStage(n){for(let i=0;i<3&&this.stage()!==n;i++)$('dockToggle').click();}
    open(){
      if(!this.panel.api.ready())return;const c=this.panel.context();if(!this.has(c))return;
      // One menu at a time.
      this.dock.close();this.panel.card.reveal(false);if(!$('telemetryPanel').hidden)$('telemetryClose').click();
      this.was=this.stage();this.toStage(0);
      // The game looks for this button by its name, also while its dial is away.
      this.shelf.append($('telemetryToggle'));
      this.points.read(c);this.say('');
      this.shown=true;document.body.classList.add('sail-menu-open');this.button.setAttribute('aria-expanded','true');
      if(TOUCH.matches&&!document.body.classList.contains('dock-open')){$('dockMore').click();this.spread=true;}
      this.picture=new Picture(this,c);this.ring.replaceChildren(...this.picture.nodes);this.ring.hidden=false;
      this.panel.api.wake();this.panel.update();this.tip();
    }
    close(){
      if(!this.shown)return false;
      this.shown=false;this.picture=null;this.ring.hidden=true;document.body.classList.remove('sail-menu-open');this.button.setAttribute('aria-expanded','false');
      if(this.spread){this.spread=false;if(document.body.classList.contains('dock-open'))$('dockMore').click();}
      if(this.was){const was=this.was;this.was=0;this.toStage(was);}
      this.panel.update();return true;
    }
    // Before the game's own keys. Only F, Esc and the numbers are taken.
    key(event){
      const {code,target}=event;if(event.metaKey||event.ctrlKey||event.altKey)return;
      if(target.matches?.('input,select,textarea,[contenteditable=true]')&&!target.closest('#sailingDock,.gear-fold')||!this.panel.api.ready())return;
      if(this.shown&&/^Key[GHM]$/.test(code)){this.close();return;}
      const digit=/^(?:Digit|Numpad)([1-9])$/.exec(code),kind=this.dials.items.kind(this.panel.context());
      const mine=code==='KeyF'?this.shown||kind==='sails'||kind==='power':this.shown&&(code==='Escape'||digit);if(!mine)return;
      event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
      if(code==='KeyF')this.toggle();else if(digit)this.press(+digit[1],true);else this.close();
    }
    press(n,typed){
      const c=this.panel.context(),list=this.points.read(c);if(!this.panel.api.ready())return;
      const group=list.find(p=>p.to>=n&&p.n<=n),point=group||list.find(p=>p.n===n);
      // The main has one dial for its three sizes. 5 takes it down and sets it.
      if(!point){if(n===5&&!this.points.stopped){this.panel.press(this.panel.tool('main'));this.after();}return;}
      const why=point.off||point.fixed&&point.text;
      if(why){this.say((point.off?'':point.name+': ')+why);this.view(point.id)?.root.animate?.([{transform:'none'},{transform:'translateX(-4px)'},{transform:'translateX(4px)'},{transform:'none'}],{duration:190});return;}
      this.say(point.hint&&!point.on&&c.env.difficulty!=='easy'?point.name+' blafrer her. '+point.text:'');
      // The game takes the keys back after an order. A dial reached by Tab keeps its place.
      const at=document.activeElement;
      if(group&&typed)group.set(n-group.n);else point.run();
      if(this.dials.root.contains(at))at.focus({preventScroll:true});
      this.after();
    }
    after(){
      this.panel.api.wake();this.panel.update();
      // The pictures beside the sheet say the same as 9 does here.
      const told=$('toast'),words=told.textContent.replace('Tryk på sejlets billede ved skødet',TOUCH.matches?'Tryk på Skøde':'Tryk 9');if(told.textContent!==words)told.textContent=words;
    }
    // An answer to a press stands for a while. Then the note is the boat's own again.
    say(text){this.answer=text;this.until=performance.now()+6000;this.speak();}
    speak(){const {setText}=this.panel.api;if(performance.now()>this.until)this.answer='';setText(this.note,this.answer||this.points.said||'');}
    view(id){return this.dials.views.find(v=>v.item.id==='sail-'+id);}
    draw(c){if(!this.shown)return;this.speak();this.picture?.draw(c);}
  }

  // ---- The boat in the ring ------------------------------------------------------
  // Her own mast, boom and sails from the side, by the measures of the model. The
  // ring round her is the cloth she has up, of all that she could carry.
  class Picture{
    constructor(menu,c){
      this.menu=menu;this.sum=make('span',{class:'dial-figure'});this.unit=make('small',{class:'dial-unit'},'m²');
      const m=c.model,half=(m.length||m.loa||2*Math.abs(m.mastX)+4)/2,top=m.mastTop||8,size=Math.max(top*1.12,half*2.05),k=78/size,X=x=>50+k*x,Y=y=>77-k*y;
      const foot=m.boomY||top*.12,boom=m.boomLength||half*.7,mast=m.mastX||0,bow=half*.97,at=(...p)=>p.map(([x,y])=>X(x).toFixed(1)+' '+Y(y).toFixed(1)).join('L');
      const main=r=>{const head=foot+(top-foot)*r;return 'M'+at([mast-.04*top,foot],[mast-boom,foot])+'Q'+at([mast-boom*.62,foot+(head-foot)*.62])+' '+at([mast-.04*top-boom*.06,head])+'Z';};
      const jib='M'+at([mast+.05*top,foot*.75],[bow*.96,foot*.6],[mast+.02*top,foot+(top-foot)*.86])+'Z';
      const big=(belly,lift)=>'M'+at([bow*1.04,foot*.7])+'Q'+at([bow*belly,top*.62])+' '+at([mast+.02*top,top*.97])+'Q'+at([mast+(bow-mast)*.42,top*.5])+' '+at([mast+(bow-mast)*.12,foot*lift])+'Z';
      const sail=(id,d)=>menu.points.now.has(id)?'<path data-sail="'+id+'" d="'+d+'"><title>'+menu.points.now.get(id).name+'</title></path>':'';
      this.main=main;
      // The dials below say all this in words and take the keys.
      this.nodes=[make('div',{class:'sail-ring-boat','aria-hidden':'true',html:'<svg viewBox="0 0 60 60"><path class="track" pathLength="100" d="M14.4 45.6A22 22 0 1 1 45.6 45.6"/><path class="arc" pathLength="100" d="M14.4 45.6A22 22 0 1 1 45.6 45.6"/></svg>'
        +'<svg viewBox="0 0 100 92">'+sail('spinnaker',big(1.5,1.3))+sail('gennaker',big(1.32,1))+sail('code0',big(1.12,.9))+sail('jib',jib)+sail('main',main(1))
        +'<path class="mast" d="M'+at([mast,0],[mast,top])+'M'+at([mast,foot*.9],[mast-boom,foot*.9])+'"/><path class="hull" d="M'+at([-half,.055*size],[bow,.07*size])+'Q'+at([bow*.8,-.02*size])+' '+at([half*.3,-.03*size])+'L'+at([-half*.94,-.012*size])+'Z"/></svg>'}),make('span',{class:'sail-ring-sum'},this.sum,this.unit)];
      this.sails=[...this.nodes[0].querySelectorAll('[data-sail]')];
      this.most=(m.mainArea??m.sailArea)+(m.jibArea||0)+Math.max(0,...(m.extraSails||[]).map(type=>m[B.cruiserSails[type].area]||0));
      for(const path of this.sails)path.onclick=event=>{menu.press(menu.points.now.get(path.dataset.sail).n);if(event.detail)menu.panel.api.focusSea();};
    }
    light(id){for(const path of this.sails)path.toggleAttribute('data-lit',path.dataset.sail===id);}
    draw(c){
      const {now}=this.menu.points,s=c.s.sail||{},total=(s.main?.area??0)+(s.jib?.area??0)+(c.s.spinnaker?.hoist>.01?s.spinnaker?.area??0:0),{setText}=this.menu.panel.api;
      setText(this.sum,total<10?total.toFixed(1).replace('.',','):whole(total));this.menu.ring.style.setProperty('--arc',Math.round(100*clamp(total/this.most,0,1)));
      for(const path of this.sails){
        const p=now.get(path.dataset.sail);if(!p)continue;const level=c.sail(p.sail).level;
        path.toggleAttribute('data-up',level>.01);path.toggleAttribute('data-hint',!!p.hint);path.style.setProperty('--level',level.toFixed(2));
        if(p.id==='main'){const at=Math.max(.05,level)*Math.min(1,(c.s.sail?.main?.area??0)/((c.model.mainArea??c.model.sailArea)*Math.max(.05,level))),d=this.main(clamp(level>.01?at:1,.05,1));if(path.getAttribute('d')!==d)path.setAttribute('d',d);}
      }
    }
  }

  // ---- Its place in the game ---------------------------------------------------
  let menu=null;
  const wrap=(proto,name,before,after)=>{const own=proto[name];proto[name]=function(...args){before?.(this,args);const result=own.apply(this,args);after?.(this,args);return result;};};
  wrap(Dock.prototype,'update',(dock,[c])=>{menu||=new Menu(dock);if(menu.boat!==c.model.id){menu.boat=c.model.id;menu.close();}if(menu.shown&&menu.stage()){menu.was=0;menu.close();}if(menu.shown&&(!menu.panel.api.ready()||!$('telemetryPanel').hidden))menu.close();},(dock,[c])=>menu.draw(c));
  wrap(Dock.prototype,'open',()=>menu?.close());
  wrap(Card.prototype,'press',()=>menu?.close());
  wrap(Card.prototype,'reveal',(card,[on])=>{if(on)menu?.close();});
  wrap(Panel.prototype,'fillHelp',null,(panel,[c])=>{
    const list=$('gearHelp');if(!list||c.model.kind==='motor')return;
    list.prepend(make('span',{},'F'),make('span',{},make('b',{},'Sejl: '),'Åbner sejlmenuen. 1 til 9 sætter, ruller og reber. F eller Esc lukker den.'));
  });
  // The arc of the main is in three parts, one for each size.
  wrap(global.TackGearDials.prototype,'draw',null,(dials,[view,now])=>{if(view.item.id==='sail-main')view.root.dataset.split=now.split??0;});
})(globalThis);
