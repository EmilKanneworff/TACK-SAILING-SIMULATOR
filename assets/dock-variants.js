/* Ten ways to lay the boats' gear out in the dock, for trying side by side.
   ?dock=1 … ?dock=10 chooses one and shows a small switcher. Each entry in
   VARIANTS is a few lines that place buttons made by gear-panel.js; the
   functions behind them are the same. The styles are in dock-variants.css. */
(function(global){
  'use strict';
  const {make}=global.TackGearPanel,KNOT=.514444,DEG=Math.PI/180,FAVOURITES='fri-vind.dock-favourites.v1';
  const CHEVRON='<svg class="gear-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="m1.5 1.5 4.5 4.5 4.5-4.5"/></svg>';
  const START={laser:['board','vang'],dinghy:['vang','traveller','furl'],yacht:['furl','engine','pilot'],ac75:['release','anchor'],ac72:['release','anchor'],ferry:['pilot','anchor','fenders']};

  const VARIANTS=[
    {id:1,type:'Alt fremme',name:'Knapper med tekst',menu:'burger',build:d=>d.section(d.families().map(f=>d.block(f,'text')))},
    {id:2,type:'Alt fremme',name:'Ikoner med navn',menu:'icons',build:d=>d.section(d.families().map(f=>d.block(f,'icon')))},
    {id:3,type:'Alt fremme',name:'Hver ting på sin plads',menu:'burger',build:d=>{
      const of=id=>d.families().find(f=>f.id===id)?.tools||[],sail=of('sail').filter(t=>t.id!=='furl'),furl=of('sail').filter(t=>t.id==='furl');
      const beside=[['Sejltrim',sail],['Sværd og ror',of('foils')]].filter(([,tools])=>tools.length).map(([label,tools])=>d.block({label,tools},'text'));
      if(beside.length)d.put(make('div',{class:'gear-beside'},...beside),d.dock.querySelector('.trim-card'));
      if(furl.length)d.put(d.block({label:'Rul fok',tools:furl},'text'),d.dock.querySelector('.dock-reef'));
      d.section(d.families().filter(f=>f.id==='harbour').map(f=>d.block(f,'text')));
    }},
    {id:4,type:'Alt fremme',name:'Én lav linje',menu:'burger',build:d=>d.section(d.families().map(f=>d.block(f,'chip')))},

    {id:5,type:'Fold ud',name:'Vælgere som Reb',menu:'icons',inside:true,build:d=>d.section(d.families().map(f=>d.picker(f)))},
    {id:6,type:'Fold ud',name:'Faner i dockens højre del',menu:'burger',inside:true,build:d=>d.tabs()},
    {id:7,type:'Fold ud',name:'Docken vokser en række',menu:'icons',inside:true,build:d=>d.section(d.families().map(f=>d.opener(f)))},

    {id:8,type:'Følger situationen',name:'Lige nu',menu:'burger',build:d=>d.follow(false)},
    {id:9,type:'Følger situationen',name:'Lige nu og favoritter',menu:'icons',build:d=>d.follow(true)},
    {id:10,type:'Følger situationen',name:'Ét forslag ad gangen',menu:'burger',build:d=>d.advise()}
  ];

  const LYING=matchMedia('(pointer:coarse) and (max-width:1000px) and (orientation:landscape)');
  class Dock{
    constructor(panel,api){
      this.panel=panel;this.api=api;this.dock=document.getElementById('sailingDock');this.fittings=this.dock.querySelector('.dock-fittings');
      this.rail=document.querySelector('.tools');this.touch=matchMedia('(pointer:coarse) and (max-width:1000px)');
      this.gear=make('section',{id:'gearDock',class:'gear-dock','aria-label':'Bådens udstyr'});
      this.row=make('section',{id:'gearRow',class:'gear-row-up','aria-label':'Alt udstyr',hidden:''});
      this.folded=make('div',{id:'gearFold',class:'gear-fold',role:'dialog',hidden:''});
      this.placed=[];this.dock.after(this.folded);this.dock.prepend(this.row);
      this.buildMenu();
      const asked=+new URLSearchParams(location.search).get('dock');
      this.reviewing=VARIANTS.some(v=>v.id===asked);this.choose(this.reviewing?asked:1);
      if(this.reviewing)this.buildReview();
      this.touch.addEventListener('change',()=>{this.close();this.placeMenu();});
      addEventListener('resize',()=>this.place());
      document.getElementById('sailPlan').addEventListener('toggle',event=>{if(event.target.open)this.close();});
      // Rest the choice while a pointer is on it, so nothing moves under a hand.
      for(const [type,on] of [['pointerenter',true],['pointerleave',false]])this.gear.addEventListener(type,event=>{this.over=on&&event.pointerType==='mouse';});
    }
    choose(id){
      this.variant=VARIANTS.find(v=>v.id===id);
      const root=document.documentElement.dataset;root.gear=id;
      // Without ?dock the menu stays where it has always been, as slim buttons.
      root.menu=this.reviewing?this.variant.menu:'icons';
      root.gearInside=String(!!this.variant.inside);
      this.placeMenu();if(this.panel.boat)this.build();
    }
    build(){
      this.close();this.panel.drop(this.gear);this.panel.drop(this.row);
      for(const element of this.placed){this.panel.drop(element);element.remove();}
      this.placed=[];this.opened=null;this.tick=null;this.shown='';this.row.hidden=true;this.editing=false;
      delete this.fittings.dataset.tab;this.gear.removeAttribute('data-now');
      (this.variant.inside?this.fittings:this.dock).append(this.gear);
      if(!this.touch.matches)this.dock.append(this.menu);
      this.gear.dataset.gearOf=this.panel.boat;this.groups=[];this.variant.build(this);
      this.gear.hidden=!this.gear.childElementCount;
    }

    // ---- Building blocks --------------------------------------------------
    families(){
      const {panel}=this,motor=panel.tool('engine').on(panel.context());
      return [['sail','Sejltrim'],['foils','Sværd og ror'],['harbour',motor?'Motor og havn':'Havn']].map(([id,label])=>({id,label,tools:panel.tools(id)})).filter(f=>f.tools.length);
    }
    block(family,kind){
      return make('div',{class:'gear-block','data-family':family.id||'',role:'group','aria-label':family.label,style:'--count:'+family.tools.length},make('span',{class:'dock-label'},family.label),
        make('div',{class:'gear-buttons'},...family.tools.map(t=>this.panel.button(t,kind))));
    }
    section(children){this.gear.replaceChildren(...children);}
    put(element,home){this.placed.push(element);home.append(element);}
    summary(family){
      const c=this.panel.context(),busy=family.tools.map(t=>[t,t.view(c)]).filter(([,v])=>v.pressed||v.lit);
      return busy.length?busy.map(([t,v])=>t.name+' '+v.state.toLowerCase()).join(' · '):family.id==='harbour'?'Intet i brug':'Normalt';
    }
    // A button for a whole group. It looks like the reef chooser.
    group(family,act){
      const text=make('span',{class:'gear-summary'}),button=make('button',{type:'button',class:'gear-pick','aria-label':family.label,'aria-expanded':'false','data-family':family.id},text);
      button.insertAdjacentHTML('beforeend',CHEVRON);button.onclick=()=>act(button);
      (this.groups??=[]).push({family,text,button});
      return make('div',{class:'gear-block'},make('span',{class:'dock-label'},family.label),button);
    }
    picker(family){return this.group(family,button=>this.foldGroup([family],button));}
    opener(family){return this.group(family,()=>this.raise(this.opened===family.id?null:family));}

    // ---- Small fold-outs above the dock ------------------------------------
    open(anchor,label,content){
      this.close();this.showMenu(false);const plan=document.getElementById('sailPlan');plan.open=false;
      this.anchor=anchor;this.folded.setAttribute('aria-label',label);
      const done=make('button',{type:'button',class:'gear-close','aria-label':'Luk'},'×');done.onclick=()=>this.close(true);
      this.folded.replaceChildren(make('div',{class:'gear-fold-top'},make('b',{},label),done),...content);
      this.folded.hidden=false;anchor?.setAttribute('aria-expanded','true');this.place();
    }
    place(){
      if(this.folded.hidden)return;
      const dock=this.dock.getBoundingClientRect(),at=this.anchor?.getClientRects().length?this.anchor.getBoundingClientRect():dock,width=this.folded.offsetWidth;
      this.folded.style.left=Math.max(8,Math.min(Math.max(dock.right-width,8),at.left+at.width/2-width/2))+'px';
      // On a phone held sideways the open dock leaves no room above it. There the
      // fold-out lies over the dock and stops at the steering keys.
      const top=innerHeight-dock.top>innerHeight*.5&&LYING.matches?innerHeight-112:dock.top;
      this.folded.style.bottom=innerHeight-top+6+'px';
      this.folded.style.maxHeight=Math.max(120,top-20)+'px';
    }
    // The controls of one tool: a slider, the engine, the pilot or the anchor.
    fold(tool,anchor){
      if(this.folded.contains(anchor)){this.lower(tool,anchor);return;}
      if(!this.folded.hidden&&this.anchor===anchor&&!this.inside){this.close();return;}
      const control=this.panel.controls(tool);this.open(anchor,tool.name,[control.root]);this.control=control;control.sync(this.panel.context());this.place();
    }
    // A tool with controls inside an open group shows them under the group.
    lower(tool,anchor){
      const same=this.inside===tool.id;this.lowered?.remove();for(const b of this.folded.querySelectorAll('.gear-tool[aria-expanded]'))b.removeAttribute('aria-expanded');
      this.inside=same?null:tool.id;this.control=null;if(same){this.place();return;}
      const control=this.panel.controls(tool);this.lowered=make('div',{class:'gear-lowered'},make('b',{},tool.name),control.root);
      this.folded.append(this.lowered);anchor.setAttribute('aria-expanded','true');this.control=control;control.sync(this.panel.context());this.place();this.lowered.scrollIntoView({block:'nearest'});
    }
    foldGroup(families,button,label=families[0].label){
      if(!this.folded.hidden&&this.anchor===button){this.close();return;}
      this.open(button,label,families.map(f=>{const b=this.block(f,'card');if(families.length===1)b.firstElementChild.remove();return b;}));
      this.place();
    }
    close(focus){
      const was=!this.folded.hidden,menu=document.body.classList.contains('menu-open');
      if(menu)this.showMenu(false,true);
      if(was){
        const anchor=this.anchor;anchor?.setAttribute('aria-expanded','false');if(anchor?.classList.contains('gear-tool'))anchor.removeAttribute('aria-expanded');
        this.panel.drop(this.folded);this.folded.hidden=true;this.anchor=this.control=this.inside=this.lowered=null;
        if(focus&&anchor?.getClientRects().length)anchor.focus({preventScroll:true});
      }
      return was||menu;
    }
    buttonOf(id){for(const {root,tool} of this.panel.views.values())if(tool.id===id&&root.getClientRects().length)return root;return this.dock;}

    // ---- One row more in the dock ------------------------------------------
    raise(family){
      this.close();this.panel.drop(this.row);this.opened=family?.id||null;this.row.hidden=!family;
      if(family)this.row.append(...(family.families||[family]).map(f=>this.block(f,'icon')));
      for(const g of this.groups||[])g.button.setAttribute('aria-expanded',String(g.family.id===this.opened));
      this.all?.setAttribute('aria-expanded',String(this.opened==='all'));
    }
    allButton(act,text='Alle'){
      const button=make('button',{type:'button',class:'gear-all','aria-expanded':'false','aria-label':'Alt udstyr'},make('span',{class:'gear-summary'},text));
      button.insertAdjacentHTML('beforeend',CHEVRON);button.onclick=()=>act(button);return this.all=button;
    }

    // ---- 6: tabs that swap the right part of the dock -----------------------
    tabs(){
      const {panel,fittings}=this,families=this.families(),motor=panel.context().model.kind==='motor';
      const tabs=make('div',{class:'gear-tabs',role:'tablist','aria-label':'Vælg, hvad docken viser'}),page=make('div',{class:'gear-page',role:'tabpanel',id:'gearPage'});
      const list=[{id:'crew',label:motor?'Bro':'Besætning og reb'},...families];
      const show=(family,focus)=>{
        this.close();fittings.dataset.tab=family.id;panel.drop(page);page.hidden=family.id==='crew';
        if(family.tools){const b=this.block(family,'text');b.firstElementChild.remove();page.append(b);}
        for(const tab of tabs.children){const on=tab.dataset.tab===family.id;tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;if(on&&focus)tab.focus();}
        this.tab=family.id;
      };
      list.forEach((family,i)=>{
        const tab=make('button',{type:'button',role:'tab','data-tab':family.id,'aria-controls':'gearPage'},family.label);
        tab.onclick=()=>show(family);
        tab.onkeydown=event=>{const step={ArrowRight:1,ArrowLeft:-1}[event.code];if(step){event.preventDefault();event.stopPropagation();show(list[(i+step+list.length)%list.length],true);}};
        tabs.append(tab);
      });
      this.section([tabs,page]);show(list.find(f=>f.id===this.tab)||list[0]);
    }

    // ---- 8 and 9: the tools that fit the moment ----------------------------
    situation(c){
      const {s,g}=c,speed=Math.hypot(s.vx||0,s.vy||0)/KNOT,near=Math.min(g.berth.distance??1e9,g.mooring.distance??1e9),was=this.now;
      if(s.capsized||s.recovering)return 'capsized';
      if(g.anchor.phase!=='stowed'||g.berth.phase!=='free'||g.mooring.phase==='fast'||c.command.engine||near<(was==='harbour'?70:45)&&speed<4)return 'harbour';
      if(c.model.kind==='motor')return speed<3?'harbour':'sailing';
      return Math.abs(s.wind?.twa||0)>(was==='downwind'?112:122)*DEG?'downwind':'sailing';
    }
    static NOW={
      harbour:['I havn',['engine','fenders','berth','anchor','mooring','rudder']],
      sailing:['Under sejl',['vang','traveller','furl','board','heaveTo','release','rudder','pilot','berth']],
      downwind:['På læns',['preventer','spinnaker','gennaker','code0','vang','board','furl','release','pilot','berth']],
      capsized:['Kæntret',['righting','board','release']]
    };
    follow(pins){
      const label=make('span',{class:'dock-label','aria-live':'polite'}),buttons=make('div',{class:'gear-buttons'}),top=make('span',{class:'gear-top'},label),now=make('div',{class:'gear-block gear-now',role:'group','aria-label':'Passer til situationen'},top,buttons);
      const everything=()=>({id:'all',families:this.families()}),parts=[now];let kept;
      if(pins){
        kept=make('div',{class:'gear-buttons'});
        const edit=make('button',{type:'button',class:'gear-edit','aria-pressed':'false'},'Ret');
        edit.onclick=()=>{this.editing=!this.editing;edit.setAttribute('aria-pressed',String(this.editing));edit.textContent=this.editing?'Færdig':'Ret';this.raise(this.editing?everything():null);if(this.editing)this.markPins();};
        parts.unshift(make('div',{class:'gear-block gear-kept',role:'group','aria-label':'Favoritter'},make('span',{class:'gear-top'},make('span',{class:'dock-label'},'Favoritter'),edit),kept));
      }
      top.append(this.allButton(()=>{if(this.editing)return;this.raise(this.opened==='all'?null:everything());}));this.section(parts);
      const show=c=>{
        const [name,ids]=Dock.NOW[this.now],own=pins?this.favourites():[],limit=pins||this.touch.matches?4:6;
        const chosen=ids.map(id=>this.panel.tool(id)).filter(t=>t.on(c)&&!own.includes(t.id)).slice(0,limit),key=this.now+chosen.map(t=>t.id)+own;
        if(key===this.shown)return;this.shown=key;
        if(this.anchor&&this.gear.contains(this.anchor))this.close();
        this.panel.api.setText(label,chosen.length?name:'Udstyr');this.gear.dataset.now=this.now;
        this.panel.drop(buttons);buttons.style.setProperty('--count',Math.max(3,chosen.length));buttons.append(...chosen.map(t=>this.panel.button(t,'text')));
        if(kept){this.panel.drop(kept);kept.style.setProperty('--count',Math.max(3,own.length));kept.append(...own.map(id=>this.panel.button(this.panel.tool(id),'text')));if(!own.length)kept.append(make('span',{class:'gear-empty'},'Tryk Ret og vælg'));}
      };
      this.refresh=()=>{this.shown='';show(this.panel.context());};
      this.now=this.situation(this.panel.context());this.waiting=null;show(this.panel.context());
      this.tick=c=>{
        const next=this.situation(c),time=performance.now();
        if(next===this.now){this.waiting=null;return;}
        if(this.waiting?.next!==next)this.waiting={next,at:time};
        // Wait until the change has lasted, and never swap under a hand.
        const patience=next==='capsized'||this.now==='capsized'?400:2500;
        if(time-this.waiting.at<patience||this.over||this.gear.contains(document.activeElement)&&document.activeElement.matches(':focus-visible')||this.anchor&&this.gear.contains(this.anchor))return;
        this.now=next;this.waiting=null;show(c);
      };
    }
    favourites(){
      try{const all=JSON.parse(localStorage.getItem(FAVOURITES))||{};this.kept=all;}catch{this.kept??={};}
      const c=this.panel.context();return (this.kept[this.panel.boat]||START[this.panel.boat]||[]).filter(id=>this.panel.tool(id)?.on(c)).slice(0,4);
    }
    pin(id){
      const own=this.favourites(),on=own.includes(id);
      if(!on&&own.length>=4){this.panel.say('Der er plads til fire favoritter. Tag en væk først.');return;}
      this.kept[this.panel.boat]=on?own.filter(x=>x!==id):[...own,id];
      try{localStorage.setItem(FAVOURITES,JSON.stringify(this.kept));}catch{}
      this.refresh();this.markPins();
    }
    markPins(){
      const own=this.favourites();
      for(const root of this.row.querySelectorAll('.gear-tool')){
        const id=root.dataset.tool;root.toggleAttribute('data-kept',own.includes(id));root.removeAttribute('aria-disabled');
        root.onclick=()=>this.pin(id);
      }
    }

    // ---- 10: one suggestion ------------------------------------------------
    static ADVICE=[
      ['righting',c=>c.s.recovering||c.s.capsized,'Sejleren bruger sin vægt på sværdet'],
      ['anchor',c=>c.g.anchor.dragging,'Ankeret drager. Giv mere line'],
      ['rudder',c=>c.g.rudderDown<.5&&c.speed>1,'Roret er oppe, og båden kan ikke styres'],
      ['fenders',c=>c.g.berth.distance<35&&c.g.fenders.out<.5&&!c.command.fenders,'Broen er tæt på. Beskyt siden'],
      ['berth',c=>c.g.berth.phase==='free'&&!c.reason('berth'),'Broen er inden for rækkevidde'],
      ['mooring',c=>c.g.mooring.phase==='free'&&!c.reason('mooring'),'Bøjen er inden for rækkevidde'],
      ['fenders',c=>c.command.fenders&&c.g.berth.phase==='free'&&!(c.g.berth.distance<90)&&c.speed>2.5,'Broen er langt væk. Tag dem ind'],
      ['release',c=>c.g.release&&c.speed<1.5,'Båden er standset. Tag skøderne igen'],
      ['preventer',c=>c.downwind&&!c.g.preventer.on&&!c.reason('preventer'),'Bommen kan slå over på denne kurs'],
      ['preventer',c=>c.g.preventer.on&&Math.abs(c.s.wind?.twa||0)<80*DEG,'Vinden er foran. Slip bommen fri'],
      ['release',c=>Math.abs(c.s.heel||0)>32*DEG&&c.model.kind!=='foiler'&&!c.g.release,'Båden krænger meget'],
      ['board',c=>c.downwind&&c.g.board>.9,'På læns giver halvt sværd mindre modstand'],
      ['board',c=>!c.downwind&&c.g.board<.9&&c.speed>1,'Med sværdet nede driver båden mindre til siden'],
      ['gennaker',c=>c.downwind&&c.calm&&!c.extra,'Mere sejl på læns giver mere fart'],
      ['pilot',c=>c.g.pilot.mode==='off'&&!c.reason('pilot')&&c.speed>3,'Rolig sejlads. Lad den holde kursen'],
      ['engine',c=>!c.command.engine&&c.speed<1&&c.g.anchor.phase==='stowed'&&c.g.berth.phase==='free','Båden ligger næsten stille'],
      ['vang',c=>c.speed>2&&!c.downwind&&c.windy&&c.g.vang<.8,'I frisk vind holder en stram kicker sejlet fladt'],
      ['anchor',c=>c.speed<1&&c.g.anchor.phase==='stowed'&&!c.reason('anchor'),'Båden ligger næsten stille']
    ];
    advise(){
      const slot=make('div',{class:'gear-buttons'}),why=make('p',{class:'gear-why','aria-live':'polite'}),block=make('div',{class:'gear-block gear-advice',role:'group','aria-label':'Forslag'},make('span',{class:'dock-label'},'Forslag'),slot);
      const all=this.allButton(button=>this.foldGroup(this.families(),button,'Alt udstyr'),'Vis alt');
      this.section([block,make('div',{class:'gear-block gear-more'},make('span',{class:'dock-label'},'Udstyr'),all)]);
      const show=(id,text)=>{this.shown=id+text;if(this.anchor&&slot.contains(this.anchor))this.close();this.panel.drop(slot);slot.replaceChildren(...(id?[this.panel.button(this.panel.tool(id),'text')]:[]),why);this.panel.api.setText(why,text);block.toggleAttribute('data-calm',!id);};
      const read=c=>{
        const s=c.s;c.speed=Math.hypot(s.vx||0,s.vy||0)/KNOT;c.downwind=Math.abs(s.wind?.twa||0)>125*DEG&&c.speed>1;
        const wind=c.env.speed??6;c.calm=wind<9;c.windy=wind>8;c.extra=(s.spinnaker?.hoist??0)>.02||c.sail('gennaker').ordered||c.sail('spinnaker').ordered;
        return Dock.ADVICE.find(([id,when])=>this.panel.tool(id).on(c)&&when(c));
      };
      let since=0,next='';
      this.tick=c=>{
        const found=read(c),key=found?found[0]+found[2]:'Alt er i orden',time=performance.now();
        if(key===this.shown)return void(next='');
        if(next!==key){next=key;since=time;}
        if(this.shown&&(time-since<2200||this.over||this.anchor&&slot.contains(this.anchor)))return;
        show(found?.[0]||'',found?.[2]||'Alt er i orden');
      };
      this.shown='';this.tick(this.panel.context());
    }

    update(c){
      this.control?.sync(c);
      if(!this.groups?.length||!this.groups[0].button.isConnected)this.groups=this.groups?.filter(g=>g.button.isConnected);
      for(const g of this.groups||[]){const text=this.summary(g.family);this.panel.api.setText(g.text,text);if(g.said!==text)g.button.title=g.family.label+': '+(g.said=text);}
      if(this.tick&&performance.now()-(this.tickedAt||0)>250){this.tickedAt=performance.now();this.tick(c);}
    }

    // ---- The menu -----------------------------------------------------------
    buildMenu(){
      this.menuButton=make('button',{id:'menuButton',type:'button','aria-label':'Menu','aria-expanded':'false','aria-controls':'gameMenu',html:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>'});
      this.menu=make('div',{class:'dock-menu'},make('span',{class:'dock-label'},'Menu'),this.menuButton);this.rail.id='gameMenu';
      this.menuButton.onclick=event=>{this.showMenu(!document.body.classList.contains('menu-open'));if(!event.detail)this.rail.querySelector('button:not([hidden])')?.focus();};
      // The camera is stepped through; everything else opens a panel.
      this.rail.addEventListener('click',event=>{if(event.target.closest('button:not(#cameraButton)'))this.showMenu(false,true);});
      // Alone in the narrow column the menu needs a picture as well.
      const own=document.getElementById('preferencesButton');
      if(!own.querySelector('svg'))own.insertAdjacentHTML('afterbegin','<svg class="rail-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>');
      for(const button of this.rail.querySelectorAll('button'))if(!button.title&&!button.getAttribute('aria-label'))button.title=button.textContent.trim();
    }
    placeMenu(){
      this.showMenu(false,true);
      if(this.touch.matches)this.rail.before(this.menu);else this.dock.append(this.menu);
    }
    showMenu(open,quiet){
      if(open)this.close();
      document.body.classList.toggle('menu-open',open);this.menuButton.setAttribute('aria-expanded',String(open));
      if(!open&&!quiet&&this.rail.contains(document.activeElement))this.menuButton.focus({preventScroll:true});
    }

    // ---- Trying them out ----------------------------------------------------
    buildReview(){
      const name=make('span',{'aria-live':'polite'}),step=by=>{
        const next=VARIANTS[(VARIANTS.indexOf(this.variant)+by+VARIANTS.length)%VARIANTS.length];this.choose(next.id);
        const url=new URL(location.href);url.searchParams.set('dock',next.id);history.replaceState(null,'',url);draw();
      };
      const draw=()=>{name.replaceChildren(make('b',{},this.variant.id+' · '+this.variant.name),make('small',{},this.variant.type));};
      const back=make('button',{type:'button','aria-label':'Forrige forslag'},'‹'),on=make('button',{type:'button','aria-label':'Næste forslag'},'›');
      back.onclick=()=>step(-1);on.onclick=()=>step(1);draw();
      document.getElementById('hud').append(make('div',{id:'dockReview',class:'dock-review',role:'group','aria-label':'Forslag til dock'},back,name,on));
    }
  }
  Dock.VARIANTS=VARIANTS.map(({id,type,name})=>({id,type,name}));global.TackDock=Dock;
})(globalThis);
