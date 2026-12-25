/* A trial of the sail menu: F opens it, 1 to 9 give the order at once, Esc or F
   puts it away. ?sejl=1 to 4 shows four ways to lay it out: a small list, the
   dock itself, the boat from the side, or tiles in the order of the number pad.
   Without it this file does nothing. The menu keeps no state of its own. Every
   order goes through the game's own buttons, and what it says is read back from
   the boat. The helm and the sheet keep their keys all the time. */
(function(global){
  'use strict';
  const KIND=Number(new URLSearchParams(global.location.search).get('sejl'));
  if(!(KIND>=1&&KIND<=4)||!global.TackDock)return;
  const Panel=global.TackGearPanel,Dock=global.TackDock,Card=global.TackPartCard,B=global.SailingBoats,P=global.SailPhysics;
  const {make}=Panel,$=id=>document.getElementById(id),MODE=['','liste','bjaelke','side','fliser'][KIND];
  const TOUCH=matchMedia('(pointer:coarse) and (max-width:1000px)'),LYING=matchMedia('(orientation:landscape)');
  document.head.append(make('link',{rel:'stylesheet',href:'assets/sejlmenu.css'}));
  document.body.classList.add('sejl','sejl-'+MODE);
  const percent=x=>Math.min(99,Math.max(1,Math.floor(100*x)))+' %';
  const say=(node,text)=>{if(node.textContent!==text)node.textContent=text;};
  const set=(node,name,on)=>{if(node.hasAttribute(name)!==!!on)node.toggleAttribute(name,!!on);};
  const REEFS=['Fuldt sejl','Reb 1','Reb 2'];
  const EXTRA=[[6,'gennaker'],[7,'code0'],[8,'spinnaker']];
  // The number pad has its lowest numbers at the bottom.
  const PAD=[7,8,9,4,5,6,1,2,3];

  // ---- What the menu holds -----------------------------------------------------
  // Each point is its number, its name, how it stands, and what a press does.
  //   on    in use now          busy  the crew is working on it
  //   off   why it is grey      hint  it can be done, but not to any use yet
  class Points{
    constructor(menu){this.menu=menu;this.winds=new Map();}
    get panel(){return this.menu.panel;}
    // The wind at a sail that is still down, by the same sum the crew goes by.
    wind(c,type){
      const kept=this.winds.get(type),now=performance.now();if(kept&&now-kept.at<250)return kept;
      const sp=c.s.spinnaker,probe={type,hoist:1e-6,fill:0,luff:0,side:sp?.side??-1,sideBlend:sp?.sideBlend??-1,phase:'down'};
      const sail=P.aero({...c.s,spinnaker:probe},c.env).spinnaker,read={at:now,angle:sail.angle/P.DEG,speed:sail.localAirSpeed};
      this.winds.set(type,read);return read;
    }
    // What keeps an extra sail from filling, with the limit from its own data:
    // what to do about it, and the word for a crew that waits for it.
    limit(c,type){
      const own=B.extraSailProfile(c.model,type),{angle,speed}=this.wind(c,type),tws=c.s.wind.tws,most=own.maxTrueWind??Infinity;
      if(speed<.65||tws<.65)return ['For lidt vind','Venter på vind'];
      if(speed>own.maxWind||tws>most){const wind=Math.min(own.maxWind,most)+' m/s';return ['Højst '+wind,'Venter på '+wind];}
      return angle<own.open?['Fald af til '+own.open+'°','Venter på '+own.open+'°']:null;
    }
    // One reason that holds for the whole menu is said once, over it.
    stop(c){
      if(c.s.recovering||c.s.capsized)return c.sail('main').blocked;
      return c.command.engine!=null?'Motoren er tændt. M sætter sejlene igen.':'';
    }
    read(c){
      const {model,s}=c,list=[],stop=this.stop(c),wing=!!model.rigidWing,easy=c.env.difficulty==='easy';
      const reefs=this.panel.card.actions.select('reefSetting').children,wanted=+$('reefSetting').value;
      const applied=model.kind==='foiler'?2*(s.rig?.reef??0):s.cruiserRig?.reef??0,moving=Math.abs(wanted-applied)>.016;
      reefs.forEach((reef,i)=>list.push({n:i+1,kind:'reef',reef:i,name:wing?reef.label:REEFS[i],on:reef.on,busy:reef.on&&moving,
        state:reef.on?moving?wing?'Ændres':'Rebes':$('reefArea').textContent:'',off:stop,run:reef.run}));
      const sail=(n,type)=>{
        const tool=this.panel.tool(type);if(!tool.on(c))return;
        const w=c.sail(type),v=tool.view(c),extra=!!B.cruiserSails[type],moves=w.phase==='rising'||w.phase==='lowering';
        const point={n,kind:'sail',type,shape:v.name==='Vinge'?'wing':type,name:v.name,on:w.ordered&&w.phase!=='waiting',busy:moves||w.phase==='waiting',level:w.level,off:stop||(w.blocked?'Altid oppe':''),
          state:w.text,run:()=>this.panel.press(tool)};
        if(moves)point.state=w.text.replace('…','')+(TOUCH.matches?'':' '+percent(w.phase==='rising'?w.level:1-w.level));
        else if(type==='jib'&&w.ordered&&c.g.furl>.01)point.state=Math.round(100*c.g.furl)+' % inde';
        if(extra&&!stop&&w.level===0){
          // One such sail at a time: while the other comes down, this one waits.
          const other=s.spinnaker?.hoist>0&&s.spinnaker.type!==type,limit=this.limit(c,type);
          if(w.phase==='waiting')point.state=!other&&limit?.[1]||'Venter';
          // On easy the crew will not set it here. On hard it goes up, and flogs.
          else if(limit){point.state=limit[0];if(easy)point.off=limit[0];else point.hint=true;}
        }
        else if(w.blocked&&!stop)point.state=point.off;
        list.push(point);
      };
      sail(4,'jib');sail(5,'main');for(const [n,type] of EXTRA)sail(n,type);
      if(model.jibArea){
        const {actions}=this.panel.card,up=['main','jib',...EXTRA.map(e=>e[1])].filter(type=>this.panel.tool(type).on(c)&&c.sail(type).level>.001&&actions.api.sheet(type).can);
        const held=up.findIndex(type=>actions.api.sheet(type).chosen),name=type=>this.panel.tool(type).view(c).name;
        const only=up.length>1?'':up.length?'Kun ét sejl':'Intet sejl';
        list.push({n:9,kind:'sheet',type:up[held],name:'Skødet styrer',short:'Skøde',state:only||name(up[held]??up[0]),off:stop||only,
          run:()=>this.panel.api.chooseSail(up[(held+1)%up.length])});
      }
      this.said=stop;return list;
    }
  }

  // ---- The menu --------------------------------------------------------------
  class Menu{
    constructor(dock){
      this.dock=dock;this.panel=dock.panel;this.points=new Points(this);this.views=new Map();this.shown=false;
      this.note=make('p',{class:'sejl-note',role:'status',hidden:''});
      this.quit=make('button',{type:'button',class:'sejl-luk','aria-label':'Luk sejlmenuen',title:'Luk (Esc)'},make('kbd',{},'Esc'),make('span',{'aria-hidden':'true'},'×'));
      this.quit.onclick=()=>{this.close();this.panel.api.focusSea();};
      this.body=make('div',{class:'sejl-punkter'});
      this.root=make('div',{id:'sejlMenu',class:'sejl-menu',role:'group','aria-label':'Sejl',hidden:''},make('div',{class:'sejl-top'},make('b',{},'Sejl'),this.quit),this.note,this.body);
      if(MODE==='bjaelke')dock.dock.append(this.root);else dock.dock.after(this.root);
      if(MODE==='side')this.picture=new global.TackSailPicture(this);
      this.field();
      addEventListener('keydown',event=>this.key(event),true);
      addEventListener('resize',()=>this.place());
      new MutationObserver(()=>this.tip()).observe($('coachSub'),{childList:true,characterData:true,subtree:true});
    }
    // A tip that names a number means the crew's, and the menu holds those now.
    tip(){
      const tip=$('coachSub'),words=tip.textContent;
      if(this.shown&&/^(Tryk|Vælg) \d/.test(words))tip.textContent='Luk sejlmenuen, og '+words[0].toLowerCase()+words.slice(1);
    }
    // The dock's own sail field opens the menu, for the mouse and for a finger.
    field(){
      const field=this.button=$('sailPlanToggle');
      field.append(make('span',{class:'sejl-aaben'},'Luk'),make('kbd',{class:'sejl-tast'},'F'));
      field.title='Sejl (F)';field.setAttribute('aria-controls','sejlMenu');field.setAttribute('aria-expanded','false');
      field.addEventListener('click',event=>{event.preventDefault();this.toggle();if(event.detail)this.panel.api.focusSea();});
    }
    has(c){return c.model.kind!=='motor';}
    toggle(){this.shown?this.close():this.open();}
    open(){
      if(!this.panel.api.ready())return;
      const c=this.panel.context();if(!this.has(c))return;
      // One menu at a time.
      this.dock.close();this.panel.card.reveal(false);$('sailPlan').open=false;
      if(!$('telemetryPanel').hidden)$('telemetryClose').click();
      if(!$('mobileCrewPanel').hidden)$('mobileCrewToggle').click();
      this.button.style.minWidth=this.button.offsetWidth+'px';
      this.shown=true;this.root.hidden=false;document.body.classList.add('sejl-er-aaben');this.button.setAttribute('aria-expanded','true');
      this.panel.api.wake();this.sync(c);this.place();this.tip();
    }
    close(){
      if(!this.shown)return false;
      const held=this.root.contains(document.activeElement);
      this.shown=false;this.root.hidden=true;document.body.classList.remove('sejl-er-aaben');this.button.setAttribute('aria-expanded','false');this.button.style.minWidth='';
      this.spot=null;document.documentElement.style.removeProperty('--sejl-op');
      // The camera was lifted clear of the menu. The game sets it back itself.
      if(this.lifted){this.lifted=false;dispatchEvent(new Event('resize'));}
      if(held)this.panel.api.focusSea();
      return true;
    }
    // Before the game's own keys. Only F, Esc and the numbers are taken.
    key(event){
      const {code,target}=event;if(event.metaKey||event.ctrlKey||event.altKey)return;
      const typing=target.matches?.('input,select,textarea,[contenteditable=true]')&&!target.closest('#sailingDock,.gear-fold,.sejl-menu');
      if(typing||!this.panel.api.ready())return;
      const digit=/^(?:Digit|Numpad)([1-9])$/.exec(code),mine=code==='KeyF'?this.has(this.panel.context()):this.shown&&(code==='Escape'||digit);
      if(!mine)return;
      event.preventDefault();event.stopImmediatePropagation();if(event.repeat)return;
      if(code==='KeyF')this.toggle();else if(digit)this.press(+digit[1]);else this.close();
    }
    press(n){
      const c=this.panel.context(),point=this.points.read(c).find(p=>p.n===n);if(!point||!this.panel.api.ready())return;
      const {root}=this.views.get(n)||{};
      // A grey point answers by showing its reason again. An extra sail that the
      // crew holds back can still be ordered: they set it when the wind allows.
      if(point.off&&(this.points.said||point.kind!=='sail'||!B.cruiserSails[point.type])){root?.animate?.([{transform:'none'},{transform:'translateX(-4px)'},{transform:'translateX(4px)'},{transform:'none'}],{duration:190});return;}
      point.run();this.panel.api.wake();this.panel.update();
      // The pictures beside the sheet are away while the menu is open.
      const told=$('toast'),words=told.textContent,now=words.replace('Tryk på sejlets billede ved skødet',TOUCH.matches?'Tryk på Skøde':'Tryk 9');if(now!==words)told.textContent=now;
      this.sync(this.panel.context());
    }

    light(part){this.panel.light(part||null);}

    // ---- Drawing ---------------------------------------------------------------
    build(list){
      this.drawn=list.map(p=>p.n).join();this.views.clear();
      const order=MODE==='fliser'?PAD.map(n=>list.find(p=>p.n===n)||n):list,row=n=>Math.ceil(n/3),rows=new Set(list.map(p=>row(p.n)));
      const parts=[];let kind='';
      for(const point of order){
        // A number the boat has no use for leaves its place empty on the pad.
        if(typeof point==='number'){if(rows.has(row(point)))parts.push(make('span',{class:'sejl-tom'}));continue;}
        const key=make('kbd',{},String(point.n)),name=make('b'),state=make('small'),icon=make('span',{class:'sejl-billede','aria-hidden':'true',html:face(point)});
        const root=make('button',{type:'button',class:'sejl-punkt','data-n':point.n,'data-kind':point.kind,'aria-keyshortcuts':point.n},key,icon,name,state);
        if(kind&&kind!==point.kind)root.classList.add('sejl-ny');kind=point.kind;
        root.onclick=event=>{this.press(point.n);if(event.detail)this.panel.api.focusSea();};
        root.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse'&&point.kind!=='sheet')this.light(point.type||'main');});root.addEventListener('pointerleave',()=>this.light(null));
        this.views.set(point.n,{root,name,state,icon});parts.push(root);
      }
      this.body.replaceChildren(...parts);this.body.style.setProperty('--antal',list.length);this.picture?.build(list);
    }
    sync(c){
      if(!this.shown)return;
      if(!this.panel.api.ready()||!this.has(c)||!$('telemetryPanel').hidden||!$('mobileCrewPanel').hidden){this.close();return;}
      const list=this.points.read(c),fresh=this.drawn!==list.map(p=>p.n).join();if(fresh)this.build(list);
      const {said}=this.points;say(this.note,said);if(this.note.hidden===!!said){this.note.hidden=!said;this.place();}
      for(const p of list){
        const {root,name,state,icon}=this.views.get(p.n);
        say(name,MODE==='liste'||!p.short?p.name:p.short);say(state,p.state);
        set(root,'data-on',p.on&&p.kind!=='sheet');set(root,'data-busy',p.busy&&!said);set(root,'data-off',p.off);set(root,'data-hint',p.hint||p.off===p.state);
        if(p.on!==undefined)root.setAttribute('aria-pressed',String(p.on));root.setAttribute('aria-disabled',String(!!p.off));
        const picture=p.kind==='sheet'?p.type||'main':p.shape;if(picture&&icon.firstElementChild.dataset.shape!==picture&&p.kind!=='reef')icon.firstElementChild.dataset.shape=picture;
      }
      this.picture?.sync(list,c);if(fresh)this.place();this.lift();
    }
    // Over the sail field, but clear of the hull. On a phone it lies on the dock.
    place(){
      if(!this.shown||MODE==='bjaelke')return;
      const seen=this.dock.dock.getBoundingClientRect(),slim=$('slimDock')?.getBoundingClientRect(),dock=seen.height?seen:slim?.height?slim:new DOMRect(8,innerHeight-14,innerWidth-16,14),{style}=this.root;
      style.bottom=innerHeight-dock.top+6+'px';style.maxHeight=dock.top-14+'px';
      if(TOUCH.matches){
        style.left=LYING.matches?'auto':dock.left+'px';style.right=innerWidth-dock.right+'px';
        document.documentElement.style.setProperty('--sejl-op',LYING.matches?'0px':this.root.offsetHeight+6+'px');this.picture?.lay();return;
      }
      style.right='auto';const width=this.root.offsetWidth,height=this.root.offsetHeight,field=this.button.getBoundingClientRect(),from=field.height?field.left:innerWidth/2-width/2;
      if(this.spot==null||this.spot.width!==width){
        const top=dock.top-6-height,hull=this.hull(top),right=Math.max(8,Math.min(dock.right,innerWidth-60)-width);
        let left=Math.min(from,right);
        if(hull&&hull.bottom>top&&hull.right+18>left&&hull.left-18<left+width){
          const after=hull.right+18,before=hull.left-18-width;
          left=after<=innerWidth-76-width?after:before>=8?before:right;
        }
        this.spot={width,left};
      }
      style.left=this.spot.left+'px';this.picture?.lay();
    }
    // The hull on the screen, and the boom's end when it hangs as low as the menu.
    hull(top){
      const scene=this.panel.api.scene(),box=global.TackPartGrips.outline(scene)?.hull;if(!box)return null;
      const {model:m,T}=scene,boom=this.panel.context().s.boom||0,view=scene.canvas.getBoundingClientRect();
      const end=new T.Vector3(m.mastX-m.boomLength*Math.cos(boom),m.boomY,m.boomLength*Math.sin(boom)).applyMatrix4(scene.hull.matrixWorld).project(scene.camera);
      const x=view.left+(end.x+1)/2*view.width,y=view.top+(1-end.y)/2*view.height;
      return y<top?box:{left:Math.min(box.left,x),right:Math.max(box.right,x),bottom:Math.max(box.bottom,y)};
    }
    // A phone held upright lifts the boat clear of the menu, as it does for the dock.
    lift(){
      if(!TOUCH.matches||LYING.matches||MODE==='bjaelke')return;
      const sea=$('sea'),{camera}=this.panel.api.scene(),width=sea.clientWidth,height=sea.clientHeight,offset=Math.round(this.dock.dock.offsetHeight*.46+this.root.offsetHeight*.62),{view}=camera;
      if(!view?.enabled||view.offsetY!==offset||view.fullHeight!==height)camera.setViewOffset(width,height,0,offset,width,height);
      this.lifted=true;
    }
  }
  // The game's own pictures of the sails. A reef shows both sails as they will be.
  function face(point){
    if(point.kind!=='reef')return '<span class="sail-plan-icon" data-shape="'+(point.shape||'main')+'"><i></i></span>';
    return '<span class="reef-preview sejl-reb"><i class="reef-main"></i><i class="reef-jib"></i><i class="reef-main reef-active"></i><i class="reef-jib reef-active"></i></span>';
  }
  // The size of each sail with that reef, from the boat's own data.
  function reefPictures(menu,c){
    const {model}=c;
    for(const n of [1,2,3]){
      const icon=menu.views.get(n)?.icon.firstElementChild;if(!icon)continue;
      const reef=n-1,foiler=model.kind==='foiler',scale=name=>foiler?B.foilerSailScale(model,name,reef/2):name==='jib'?1:B.softSailReefScale(model,reef);
      icon.classList.toggle('reef-has-jib',!!model.jibArea);icon.classList.toggle('reef-wing',!!model.rigidWing);
      const [,,main,jib]=icon.children,m=scale('main'),j=scale('jib');
      main.style.transform=foiler?'scale('+m+')':model.id==='laser'?'scale('+m+',1)':'scale(1,'+m+')';jib.style.transform='scale('+j+')';
    }
  }

  // ---- Its place in the game ---------------------------------------------------
  // The dock's own reef field uses the menu's words for the same three things.
  function sameWords(c){
    [...$('reefSetting').options].forEach((option,i)=>c.model.rigidWing?option.removeAttribute('label'):option.setAttribute('label',REEFS[i]));
  }
  let menu=null;
  const wrap=(proto,name,before,after)=>{const own=proto[name];proto[name]=function(...args){before?.(this,args);const result=own.apply(this,args);after?.(this,args);return result;};};
  wrap(Dock.prototype,'update',null,(dock,[c])=>{menu||=new Menu(dock);if(menu.boat!==c.model.id){menu.boat=c.model.id;menu.close();menu.drawn=null;sameWords(c);}menu.sync(c);});
  wrap(Dock.prototype,'open',()=>menu?.close());
  wrap(Card.prototype,'press',()=>menu?.close());
  wrap(Card.prototype,'reveal',(card,[on])=>{if(on)menu?.close();});
  wrap(Panel.prototype,'escape',()=>menu?.close());
  const build=Menu.prototype.build;Menu.prototype.build=function(list){build.call(this,list);reefPictures(this,this.panel.context());};
  // F no longer rolls the headsail in steps. That slider keeps its place in the
  // dock and on the sail itself.
  const furl=Panel.TOOLS.find(tool=>tool.id==='furl');furl.key=null;furl.hint='';
  wrap(Panel.prototype,'fillHelp',null,(panel,[c])=>{
    const list=$('gearHelp');if(!list||c.model.kind==='motor')return;
    for(const text of [...list.children])if(/^Rul fok:/.test(text.textContent)){text.previousSibling.remove();text.remove();}
    list.prepend(make('span',{},'F'),make('span',{},make('b',{},'Sejl: '),'Åbner sejlmenuen. 1 til 9 sætter, ruller og reber. F eller Esc lukker den.'));
  });
})(globalThis);
