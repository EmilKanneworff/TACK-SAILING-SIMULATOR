/* The sail menu on F, one of the menus in dial-menu.js. Each sail has a dial, and
   the boat in the ring wears the sails she has up. */
(function(global){
  'use strict';
  if(!global.TackDialMenu)return;
  const B=global.SailingBoats,P=global.SailPhysics,{ICONS}=global.TackGearDials,{Picture:Ring,TOUCH}=global.TackDialMenu;
  const $=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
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

  class Sails{
    constructor(menu){
      this.menu=menu;this.winds=new Map();
      Object.assign(this,{id:'sail',letter:'F',dial:'reef',name:'Sejl',icon:'sails',words:'sejlmenuen'});
    }
    get panel(){return this.menu.panel;}
    // With the engine on the menu can be opened, and says why it rests.
    opens(state){return state==='sails'||state==='power';}
    // The field at the sheet opens the menu too, for a finger.
    ready(){
      this.button=$('sailPlanToggle');
      this.button.addEventListener('click',event=>{this.menu.toggle(this);if(event.detail)this.panel.api.focusSea();});
    }
    shown(on){this.button.setAttribute('aria-expanded',String(on));}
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
    // The cloth with a given reef: the main, and the jib while it is set.
    size(c,reef,only){
      const {model}=c,main=model.mainArea??model.sailArea,foiler=model.kind==='foiler',jib=only||!model.jibArea||!c.sail('jib').ordered?0:model.jibArea;
      return foiler?main*B.foilerSailScale(model,'main',reef/2)**2+jib*B.foilerSailScale(model,'jib',reef/2)**2:main*B.softSailReefScale(model,reef)+jib*B.headsailScale(+$('headsailSetting').value)**2;
    }
    read(c,stop){
      const {model,s}=c,list=[],wing=!!model.rigidWing;
      const reefs=this.panel.card.actions.select('reefSetting').children,wanted=+$('reefSetting').value,main=c.sail('main');
      const applied=model.kind==='foiler'?2*(s.rig?.reef??0):s.cruiserRig?.reef??0,moving=Math.abs(wanted-applied)>.016;
      const reef=i=>{if(!main.ordered&&!main.blocked)this.panel.press(this.panel.tool('main'));reefs[i].run();};
      const up=main.phase!=='down',work=main.phase==='rising'||main.phase==='lowering',size=area(this.size(c,wanted,true));
      // The arc has three parts. Each reef takes one away. A boat with one rig for
      // all winds has her main up or down, and no more.
      const one=!!model.oneRig,hoist=()=>this.panel.press(this.panel.tool('main'));
      list.push({n:1,id:'main',sail:'main',name:wing?'Vinge':'Storsejl',icon:wing?'wing':'main',split:one?null:up?3-wanted:0,typed:hoist,run:()=>{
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
      sail(4,'jib');
      // The reef has its own place beside the two sails: one press, one step round.
      if(!one)list.push({n:2,id:'reef',sail:'main',name:wing?'Kraft':'Reb',icon:'reef',off:stop,on:wanted>0,busy:moving,value:1-wanted/3,
        text:wing?reefs[wanted].label:REEFS[wanted],run:()=>reef((wanted+1)%3)});
      for(const [n,type] of EXTRA)sail(n,type);
      if(model.jibArea){
        const {api}=this.panel.card.actions,up=['main','jib',...EXTRA.map(e=>e[1])].filter(type=>this.panel.tool(type).on(c)&&c.sail(type).level>.001&&api.sheet(type).can);
        const at=Math.max(0,up.findIndex(type=>api.sheet(type).chosen)),name=type=>this.panel.tool(type).view(c).name,only=up.length>1?'':up.length?'Kun ét sejl er sat':'Intet sejl er sat',value=up.length?api.sheet(up[at]).value:0;
        list.push({n:9,id:'sheet',name:'Skøde',icon:up.length?up[at]==='main'&&wing?'wing':up[at]:'main',off:stop||only,value,figure:whole(100*value)+' %',text:up.length?'Pilene styrer '+name(up[at]).toLowerCase():'',
          run:()=>this.panel.api.chooseSail(up[(at+1)%up.length])});
      }
      // Going into the sails leaves the view as it is: the picture comes with the first thing chosen.
      for(const point of list)for(const way of ['run','typed']){const own=point[way];if(own)point[way]=()=>{if(this.menu.picture)this.menu.picture.chosen=true;own();};}
      return list;
    }
    told(point,c){return point.hint&&!point.on&&c.env.difficulty!=='easy'?point.name+' blafrer her. '+point.text:'';}
    // What takes more than a number: the jib rolled part way, and its size.
    more(c){
      return c.gear.has('furl')?{id:'more',name:'Mere',key:'Å',icon:'reef',about:'Mere: rul fokken, og vælg dens størrelse',read:()=>({}),press:()=>{
        const {menu}=this;menu.close();this.panel.card.openAt('reef',menu.dials.root.querySelector('[data-dial=reef]')||menu.dock.dock);}}:null;
    }
    // The pictures beside the sheet say the same as 9 does here.
    after(){
      const told=$('toast'),words=told.textContent.replace('Tryk på sejlets billede ved skødet',TOUCH.matches?'Tryk på Skøde':'Tryk F, og vælg Skøde');if(told.textContent!==words)told.textContent=words;
    }
    picture(c){return new Picture(this.menu,c);}
  }
  Object.assign(Sails,{letter:'F',title:'Sejl',help:'Åbner sejlmenuen. 4, 5 og 6 sætter, ruller og reber. F igen viser de næste tre, og Esc lukker den. 1, 2 og 3 er altid vægten.'});

  // ---- The boat in the ring ------------------------------------------------------
  // Her own mast, boom and sails from the side, by the measures of the model. The
  // ring round her is the cloth she has up, of all that she could carry.
  class Picture extends Ring{
    constructor(menu,c){
      const m=c.model,half=(m.length||m.loa||2*Math.abs(m.mastX)+4)/2,top=m.mastTop||8,size=Math.max(top*1.12,half*2.05),k=78/size,X=x=>50+k*x,Y=y=>77-k*y;
      const foot=m.boomY||top*.12,boom=m.boomLength||half*.7,mast=m.mastX||0,bow=half*.97,at=(...p)=>p.map(([x,y])=>X(x).toFixed(1)+' '+Y(y).toFixed(1)).join('L');
      const main=r=>{const head=foot+(top-foot)*r;return 'M'+at([mast-.04*top,foot],[mast-boom,foot])+'Q'+at([mast-boom*.62,foot+(head-foot)*.62])+' '+at([mast-.04*top-boom*.06,head])+'Z';};
      const jib='M'+at([mast+.05*top,foot*.75],[bow*.96,foot*.6],[mast+.02*top,foot+(top-foot)*.86])+'Z';
      const big=(belly,lift)=>'M'+at([bow*1.04,foot*.7])+'Q'+at([bow*belly,top*.62])+' '+at([mast+.02*top,top*.97])+'Q'+at([mast+(bow-mast)*.42,top*.5])+' '+at([mast+(bow-mast)*.12,foot*lift])+'Z';
      const sail=(id,d)=>menu.now.has(id)?'<path data-part="'+id+'" d="'+d+'"><title>'+menu.now.get(id).name+'</title></path>':'';
      super(menu,sail('spinnaker',big(1.5,1.3))+sail('gennaker',big(1.32,1))+sail('code0',big(1.12,.9))+sail('jib',jib)+sail('main',main(1))
        +'<path class="mast" d="M'+at([mast,0],[mast,top])+'M'+at([mast,foot*.9],[mast-boom,foot*.9])+'"/><path class="hull" d="M'+at([-half,.055*size],[bow,.07*size])+'Q'+at([bow*.8,-.02*size])+' '+at([half*.3,-.03*size])+'L'+at([-half*.94,-.012*size])+'Z"/>','m²');
      this.main=main;
      this.most=(m.mainArea??m.sailArea)+(m.jibArea||0)+Math.max(0,...(m.extraSails||[]).map(type=>m[B.cruiserSails[type].area]||0));
    }
    draw(c){
      this.menu.ring.hidden=!this.chosen;
      const {now}=this.menu,s=c.s.sail||{},total=(s.main?.area??0)+(s.jib?.area??0)+(c.s.spinnaker?.hoist>.01?s.spinnaker?.area??0:0);
      this.arc(total/this.most,total<10?total.toFixed(1).replace('.',','):whole(total));
      for(const path of this.parts){
        const p=now.get(path.dataset.part);if(!p)continue;const level=c.sail(p.sail).level;
        path.toggleAttribute('data-up',level>.01);path.toggleAttribute('data-hint',!!p.hint);path.style.setProperty('--level',level.toFixed(2));
        if(p.id==='main'){const at=Math.max(.05,level)*Math.min(1,(c.s.sail?.main?.area??0)/((c.model.mainArea??c.model.sailArea)*Math.max(.05,level))),d=this.main(clamp(level>.01?at:1,.05,1));if(path.getAttribute('d')!==d)path.setAttribute('d',d);}
      }
    }
  }

  global.TackDialMenu.add(Sails);
})(globalThis);
