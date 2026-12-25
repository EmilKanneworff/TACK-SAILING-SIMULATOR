/* A trial of the right side of the dock: ?felt=1 to 5 shows five ways to lay
   out the same gear. Without it this file does nothing. Every button here uses
   the game's own controls, so an order goes the way it always did. */
(function(global){
  'use strict';
  const KIND=Number(new URLSearchParams(global.location.search).get('felt'));
  if(!(KIND>=1&&KIND<=5)||!global.TackDock)return;
  const {make}=global.TackGearPanel,$=id=>document.getElementById(id),DEG=Math.PI/180;
  const NAMES=['','raekke','baad','kort','udstyr','skiver'],MODE=NAMES[KIND];
  document.head.append(make('link',{rel:'stylesheet',href:'assets/felt.css'}));
  document.body.classList.add('felt','felt-'+MODE);

  // Icons are 24 by 24. A part of class live follows --v, the real state.
  const ICONS={
    crew:'<path d="M3 14h18c-1 4.5-4 6.5-9 6.5S4 18.5 3 14z"/><g class="live" style="transform:translateX(calc(var(--v,0)*8.5px))"><circle class="fill" cx="12" cy="5.5" r="2.3"/><path d="M12 8v6"/></g>',
    reef:'<path d="M18 3v18"/><path class="ghost" d="M16 4 4 18.5h12z"/><path class="live fill" style="transform-origin:16px 18.5px;transform:scale(calc(.4 + .6*var(--v,1)))" d="M16 4 4 18.5h12z"/>',
    trim:'<path d="M5 3v18M5 9h16M18.5 9v11"/><path class="fill" style="fill:none" d="M5 18.5 13.5 9"/>',
    foils:'<path d="M2 6.5h20l-3 5H6z"/><path class="live fill" style="transform:translateY(calc((1 - var(--v,1))*-8px))" d="M10 11.5h4.5l-.6 9.5h-3.3z"/><path class="water" d="M2 14.5h5M17 14.5h5"/>',
    engine:'<circle cx="12" cy="12" r="1.8"/><path class="fill" d="M12.6 10c-2.6-6.5 3.8-7.6 2.7-3.2zM14 12.8c6.9 1 5.2 7.2 1.5 4.4zM10.1 12.6c-4.3 5.5-8.6.7-4.4-1.2z"/>',
    harbour:'<circle cx="12" cy="5" r="2"/><path d="M12 7v14M8 10.5h8M4 14c1 9 15 9 16 0"/>',
    details:'<path d="M5 18.5a9.5 9.5 0 1 1 14 0"/><path d="M12 13.5 16 8"/><circle class="fill" cx="12" cy="13.5" r="1.5"/>',
    sails:'<path d="M12 3v15"/><path class="fill" d="M10 5 3.5 16H10zM14 7l6 9h-6z"/><path d="M4 20h16"/>',
    ramp:'<path d="M12 6h10M12 6v9h10M2 19.5h7"/><path class="live fill" style="fill:none;transform-origin:12px 14px;transform:rotate(calc((1 - var(--v,0))*62deg))" d="M12 14 3.5 18"/>',
    moor:'<path d="M4 20V9M9 20V9M2 9h9M2 20h9"/><path class="fill" style="fill:none" d="M9 13c4 4 8 0 13 2"/>',
    lights:'<path class="fill" d="M8.5 13.5a5.5 5.5 0 1 1 7 0c-.8 1-1 2-1 3h-5c0-1-.2-2-1-3z"/><path d="M10 20h4"/>',
    searchlight:'<path class="fill" d="M3 9.5 9 6v12l-6-3.5z"/><path d="m13 8 8-3M13 12h8M13 16l8 3"/>',
    horn:'<path class="fill" d="M3 10v4h4l8 5V5l-8 5z"/><path d="M18.5 9c1.5 2 1.5 4 0 6"/>',
    stand:'<circle cx="12" cy="12" r="6.5"/><path d="M12 8.5v4M12 15.2v.1M4 5.5a10.5 10.5 0 0 0 0 13M20 5.5a10.5 10.5 0 0 1 0 13"/>',
    bowQ:'<path d="M9 21V11.5C9 8 11 5.5 13.5 3 16 5.5 18 8 18 11.5V21"/><path class="fill" d="M6.5 8.5v6L1.5 11.5z"/>',
    bowE:'<path d="M6 21V11.5C6 8 8 5.5 10.5 3 13 5.5 15 8 15 11.5V21"/><path class="fill" d="M17.5 8.5v6l5-3z"/>',
    all:'<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle class="fill" cx="15.5" cy="7" r="2.3"/><circle class="fill" cx="8.5" cy="17" r="2.3"/>'
  };
  const icon=name=>'<svg class="felt-icon" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>';
  const whole=x=>String(Math.round(x)),percent=x=>Math.round(100*x)+' %';
  const say=(node,text)=>{if(node&&node.textContent!==text)node.textContent=text;};
  const set=(node,name,value)=>{if(node.getAttribute(name)!==value)value==null?node.removeAttribute(name):node.setAttribute(name,value);};

  // ---- What the boat has, and how each thing stands -----------------------------
  // read gives on, off (why not), text (only what is worth saying), value from 0
  // to 1 for a picture, and number and unit, a figure that is always there.
  class Gear{
    constructor(dock){this.dock=dock;this.panel=dock.panel;}
    get bridge(){return this.panel.card.actions.api.bridge();}
    get reefed(){const c=this.panel.context();return c.model.kind==='foiler'?2*(c.s.rig?.reef??0):c.s.cruiserRig?.reef??0;}
    busy(group,c){return this.panel.tools(group).map(t=>[t,t.view(c)]).filter(([,v])=>v.pressed||v.lit);}
    // What the group has in use, the weightiest first.
    trimmed(c){
      const g=c.g,out=[];if(g.release)out.push('Sluppet');if(g.heaveTo.on)out.push('Ligger bi');if(g.preventer.on)out.push('Sikret');
      for(const [t,v] of this.busy('sail',c))if(t.id==='vang')out.push('Kicker '+percent(c.g.vang));else if(t.id==='furl')out.push('Fok '+percent(1-c.g.furl));else if(t.id==='traveller')out.push('Vogn '+v.state);
      return out;
    }
    moored(c){
      const g=c.g,out=[];if(g.anchor.phase!=='stowed')out.push('Anker '+whole(g.anchor.rode||0)+' m');if(c.model.kind!=='motor')if(g.berth.phase==='fast')out.push('Fortøjet');else if(g.berth.phase==='taking')out.push('Liner');
      if(g.mooring.phase==='fast')out.push('I bøje');if(g.pilot.mode!=='off')out.push('Pilot '+this.panel.tool('pilot').view(c).state);if(c.command.fenders)out.push('Fendere');return out;
    }
    top(c){
      const s=c.s,now=Math.hypot(s.vx,s.vy)*1.943844;if(this.best?.boat!==s.boatId||s.time<this.best.time)this.best={boat:s.boatId,knots:0};
      this.best.time=s.time;if(!s.capsized&&!s.recovering)this.best.knots=Math.max(this.best.knots,now);return this.best.knots.toFixed(1).replace('.',',')+' kn';
    }
    pose(){return [1,2,3].find(n=>$('pose'+n).getAttribute('aria-pressed')==='true')||2;}
    all(c){
      const {panel}=this,ferry=c.model.kind==='motor',engine=c.command.engine!=null,group=id=>panel.tools(id).length>0,list=[];
      const press=id=>()=>$(id).click(),bridge=(id,name,key,read)=>({id,name,key,press:()=>this.bridge.toggle(id),read});
      const harbour={id:'harbour',name:'Havn',key:'H',group:'harbour',read:c=>{const use=this.moored(c),a=c.g.anchor,depth=a.depth;return {on:!!use.length,text:use[0]||'',more:use.length-1,use,
        value:a.phase==='stowed'?0:Math.min(1,(a.rode||0)/50),number:use.length?use[0].replace(/^\D*(?=\d)/,''):depth>0?whole(depth)+' m':'–',caption:use.length?/\d/.test(use[0])?use[0].replace(/ ?\d.*/,''):'':'Dybde'};}};
      const details={id:'details',name:'Detaljer',key:'',press:press('telemetryToggle'),read:c=>({on:!$('telemetryPanel').hidden,text:'',number:this.top(c),caption:'Topfart'})};
      const revs=()=>(ferry?$('bridgeRevs'):$('engineRevs')).textContent;
      if(ferry){
        const m=()=>panel.context().s.motor||{},speed=s=>Math.hypot(s.vx,s.vy)*1.943844,hold=(id,name,key,code,icon)=>({id,name,key,hold:code,icon,read:()=>({on:this.bridge.held.has(code),text:'',number:id==='horn'?'Hold':icon==='bowQ'?'◀':'▶',caption:''})});
        list.push(
          bridge('ramp','Rampe','F',c=>({on:m().ramp>.02,busy:m().ramp>.02&&m().ramp<.98,value:m().ramp||0,text:m().ramp>.98?'Nede':m().ramp>.02?percent(m().ramp):'',number:m().ramp>.98?'Nede':m().ramp>.02?percent(m().ramp):'Oppe',off:speed(c.s)>2.5&&!(m().ramp>.02)?'Rampen kan først sænkes under 2,5 knob':''})),
          bridge('moor','Trosser','M',c=>{const on=this.bridge.face('moor',c.s).on;return {on,text:on?'Fast':'',value:+on,number:on?'Fast':'Inde',off:!on&&!global.SailingFerry.canMoor(c.s)&&c.reason('berth')||''};}),
          hold('bowQ',MODE==='baad'?'◀ Bov':'Bov','Q','KeyQ','bowQ'),hold('bowE',MODE==='baad'?'Bov ▶':'Bov','E','KeyE','bowE'),
          {id:'stand',name:'Brems',key:'X',press:()=>this.bridge.stand(),read:()=>({on:this.bridge.standing,text:'',value:+this.bridge.standing,number:this.bridge.standing?'Til':'Fra'})},
          bridge('lights','Lanterner','L',()=>({on:this.bridge.order.lights,text:'',value:+this.bridge.order.lights,number:this.bridge.order.lights?'Tændt':'Slukket'})),
          bridge('searchlight','Projektør','K',()=>({on:this.bridge.order.searchlight,text:'',value:+this.bridge.order.searchlight,number:this.bridge.order.searchlight?'Tændt':'Slukket'})),
          hold('horn','Horn','T','KeyT'),harbour,details);
        return {list,note:()=>[$('bridgeLoad').textContent,revs(),$('bridgeBerth').textContent]};
      }
      if(engine){
        list.push({id:'sails',name:'Sæt sejl',key:'M',press:()=>panel.toggleEngine(),read:()=>({on:false,text:'',number:'Nede'})},
          {id:'stand',name:'Brems',key:'X',press:()=>$('enginePanel').querySelector('[data-stand]').click(),read:()=>{const on=$('enginePanel').querySelector('[data-stand]').getAttribute('aria-pressed')==='true';return {on,text:'',value:+on,number:on?'Til':'Fra'};}},harbour,details);
        return {list,note:()=>[$('engineSails').textContent,revs()]};
      }
      list.push({id:'crew',name:'Vægt',key:'1–3',card:'crew',read:c=>{
          const easy=c.env.difficulty==='easy',n=this.pose(),side=c.s.crewCG?.z??c.s.crew??0;
          return {on:false,off:c.s.capsized||c.s.recovering?'Vent, til båden er rettet op':'',pose:n,side:Math.sign(side)||1,easy,text:easy?'Auto':$('pose'+n).title,value:(Math.sign(side)||1)*[0,.12,.62,1][n],number:easy?'Auto':$('pose'+n).title,caption:easy?'':side<0?'Bagbord':'Styrbord'};}},
        {id:'reef',name:c.model.rigidWing?'Kraft':'Reb',key:'F',card:'felt-reef',read:c=>{
          const at=+$('reefSetting').value,now=this.reefed;return {on:at>0,busy:Math.abs(at-now)>.016,value:1-now/2*.75,area:$('reefArea').textContent,text:at?c.model.rigidWing?['','Dæmpet','Lav'][at]:at+(at>1?' reb':' reb'):'',number:$('reefArea').textContent,caption:at?at+' reb':''};}});
      if(group('sail'))list.push({id:'trim',name:'Trim',key:'G',group:'sail',read:c=>{const use=this.trimmed(c),vang=c.gear.has('vang');return {on:!!use.length,text:use[0]||'',more:use.length-1,use,value:vang?c.g.vang:+!c.g.release,
        number:use.length?use[0].replace(/^\D*(?=\d)/,''):vang?percent(c.g.vang):'Fast',caption:use.length?/\d/.test(use[0])?use[0].replace(/ ?\d.*/,''):'':vang?'Kicker':'Skøder'};}});
      if(group('foils'))list.push({id:'foils',name:'Sværd',key:'J',group:'foils',read:c=>{const b=c.g.board,r=c.g.rudderDown<.97,moving=Math.abs(b-(c.command.board??1))>.02;
        const use=[...(b<.97?['Sværd '+percent(b)]:[]),...(r?['Ror oppe']:[])];return {on:!!use.length,busy:moving,value:b,text:b<.97?percent(b):r?'Ror oppe':'',use,number:percent(b),caption:r?'Ror oppe':'nede'};}});
      if(group('engine'))list.push({id:'engine',name:'Motor',key:'M',press:()=>panel.toggleEngine(),read:c=>({on:false,off:c.reason('engine'),text:'',value:0,number:'Slukket'})});
      list.push(harbour,details);
      return {list,note:null};
    }
  }

  // ---- The buttons ------------------------------------------------------------
  class Felt{
    constructor(dock){
      this.dock=dock;this.panel=dock.panel;this.gear=new Gear(dock);this.views=[];this.signature='';
      this.root=make('section',{id:'feltDock',class:'felt-dock','aria-label':'Bådens udstyr'});
      dock.dock.querySelector('.dock-fittings').prepend(this.root);
      new ResizeObserver(()=>this.tie()).observe(this.root);
      addEventListener('keydown',event=>this.key(event),true);
    }
    // F, G and H open their groups. Only the trial does this.
    key(event){
      if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.closest?.('input[type=text],textarea,select')||!this.panel.api.ready())return;
      const view=this.views.find(v=>v.item.key&&'Key'+v.item.key===event.code&&(v.item.group||v.item.card));if(!view)return;
      event.preventDefault();event.stopImmediatePropagation();this.press(view.item,view.root.getClientRects().length?view.root:this.root);
    }
    press(item,button){
      const {panel,dock}=this;if(!panel.api.ready())return;panel.api.wake();
      if(MODE==='udstyr'&&(item.group||item.card)){this.unfold(item.id,this.big,true);return;}
      if(item.group){dock.foldGroup(dock.families().find(f=>f.id===item.group),button);return;}
      if(item.card){this.card(item.card,button);return;}
      const off=item.read(panel.context()).off;
      if(off&&item.id!=='engine'&&item.id!=='moor'){panel.say(off+'.');return;}
      item.press();panel.update();
    }
    // The card of a part, over the button instead of beside the part.
    card(part,button){
      const {card}=this.panel,{dock}=this;
      if(!card.feltReady){
        card.feltReady=true;const describe=card.actions.describe.bind(card.actions),choose=card.choose.bind(card),closed=card.closed.bind(card);
        card.actions.describe=(name,c=this.panel.context())=>{
          if(name!=='felt-reef')return describe(name,c);
          const A=card.actions,furl=c.gear.has('furl')?{...A.tool(c,'furl','controls'),heading:'Rul fok'}:null;
          return {id:name,name:c.model.rigidWing?'Kraft':'Reb',state:$('reefArea').textContent,reason:'',key:'',actions:[A.select('reefSetting',$('reefLabel').textContent),c.model.id==='yacht'?A.select('headsailSetting','Fok'):null,furl].filter(Boolean)};
        };
        card.choose=(room,w,h)=>{if(!card.over)return choose(room,w,h);const at=card.over.getBoundingClientRect();return {x:at.left+at.width/2-w/2,y:dock.dock.getBoundingClientRect().top-8-h};};
        card.closed=focus=>{card.over=null;closed(focus);};
      }
      if(card.shown===part&&card.over===button){dock.close();return;}
      dock.close();card.over=button;if(!card.open(part,null))card.over=null;
    }
    face(item){return make('span',{class:'felt-face',html:icon(item.icon||item.id)});}
    button(item){
      const name=make('span',{class:'felt-name'},item.name),text=make('span',{class:'felt-text'}),key=make('kbd',{'aria-hidden':'true'},item.key),caption=make('small',{class:'felt-caption'});
      const root=make('button',{type:'button',class:'felt-button','data-id':item.id,'aria-keyshortcuts':item.key?.length===1?item.key:null});
      key.hidden=!item.key;const face=this.face(item),view={item,root,name,text,key,caption,face};
      if(MODE==='kort')root.append(make('span',{class:'felt-top'},face,name,key),make('span',{class:'felt-value'},text,caption));
      else if(MODE==='baad')root.append(name,key,text);
      else if(MODE==='skiver'){
        view.ring=make('span',{class:'felt-ring',html:'<svg viewBox="0 0 60 60" aria-hidden="true"><path class="track" pathLength="100" d="M14.4 45.6A22 22 0 1 1 45.6 45.6"/><path class="arc" pathLength="100" d="M14.4 45.6A22 22 0 1 1 45.6 45.6"/></svg>'});
        view.unit=make('small',{class:'felt-unit'});view.ring.append(face,text,view.unit);root.append(view.ring,make('span',{class:'felt-under'},name,key));
      }else root.append(face,make('span',{class:'felt-under'},name,key),text);
      if(item.hold)this.gear.bridge.holdButton(root,item.hold);
      else root.onclick=event=>{this.press(item,root);if(event.detail&&!item.group&&!item.card)this.panel.api.focusSea();};
      root.addEventListener('contextmenu',event=>{if(item.hold)event.preventDefault();});
      return view;
    }
    build(c){
      if(!this.panel.card)return;
      const {list,note}=this.gear.all(c);this.signature=this.sign(c);this.note=note;this.parts=null;this.big=null;
      this.views=list.map(item=>this.button(item));this.root.dataset.count=list.length;this.root.style.setProperty('--n',list.length);
      const roots=this.views.map(v=>v.root),line=make('p',{class:'felt-note'},...(note?note().map(()=>make('span')):[]));this.line=note?line:null;
      if(MODE==='baad')this.boat(c,roots);
      else if(MODE==='udstyr')this.gather(c);
      else this.root.replaceChildren(make('div',{class:'felt-items'},...roots));
      if(note&&MODE!=='baad')this.root.append(line);
      this.update(c);this.tie();
    }
    sign(c){return c.model.id+(c.command.engine!=null);}
    update(c){
      if(!this.panel.card)return;
      if(this.sign(c)!==this.signature){this.build(c);return;}
      for(const view of this.views)this.draw(view,view.item.read(c),c);
      if(this.line)this.note().forEach((t,i)=>say(this.line.children[i],t));
      if(this.big)this.summary(c);
      if(this.sheet&&!this.dock.folded.hidden&&this.dock.folded.contains(this.sheet.root))this.sheet.sync(c);
    }
    draw(view,v){
      const {root,item}=view,open=this.dock.anchor===root||this.panel.card.over===root;
      root.toggleAttribute('data-on',!!v.on);root.toggleAttribute('data-busy',!!v.busy);root.toggleAttribute('data-open',open);set(root,'data-off',v.off?'':null);
      say(view.text,MODE==='kort'?v.number||'':v.text||'');say(view.caption,v.caption||'');
      if(MODE==='skiver'){
        const figure=['crew','reef','trim','foils'].includes(item.id)||item.id==='harbour'&&v.value?v.number:'',[,number,unit]=/^([\d,−]+)\s?(\D+)$/.exec(figure)||[,figure,''];
        say(view.text,number);say(view.unit,unit);root.toggleAttribute('data-figure',!!figure);
      }
      if(item.id==='harbour'&&this.picture)this.picture.toggleAttribute('data-anchored',!!v.value);
      view.root.toggleAttribute('data-text',!!view.text.textContent);
      if(v.value!==undefined){const value=v.value.toFixed(2);if(view.value!==value){root.style.setProperty('--v',view.value=value);root.style.setProperty('--arc',(Math.abs(v.value)*100).toFixed(0));root.toggleAttribute('data-empty',Math.abs(v.value)<.01);}}
      const about=item.name+(v.text||v.number?': '+(v.text||v.number):'')+(v.off?'. '+v.off:'');set(root,'aria-label',about);set(root,'title',about+(item.key?' ('+item.key+')':''));
      if(!item.hold&&!item.group&&!item.card)set(root,'aria-pressed',String(!!v.on));
      const part=this.parts?.[item.id];if(part)for(const p of part){p.toggleAttribute('data-on',!!v.on);p.toggleAttribute('data-off',!!v.off);if(view.value!=null)p.style.setProperty('--v',view.value);}
    }

    // ---- 2: the boat from the side -------------------------------------------------
    boat(c,roots){
      const D=global.TackFeltBoats,kind=D[c.model.id]?c.model.id:'yacht',half=Math.ceil(roots.length/2);
      const order=D[kind].left,left=roots.filter(r=>order.includes(r.dataset.id)),right=roots.filter(r=>!order.includes(r.dataset.id));
      const sort=(list,by)=>list.sort((a,b)=>by.indexOf(a.dataset.id)-by.indexOf(b.dataset.id));sort(left,order);sort(right,D[kind].right);
      const picture=make('div',{class:'felt-picture',html:'<svg viewBox="0 0 176 150" aria-hidden="true">'+D.sea+D[kind].draw+'</svg>'}),ties=make('div',{class:'felt-ties',html:'<svg aria-hidden="true"></svg>'});
      this.ties=ties.firstElementChild;this.picture=picture.firstElementChild;this.parts={};
      const engine=c.command.engine!=null;picture.toggleAttribute('data-engine',engine);
      for(const p of picture.querySelectorAll('[data-part]')){
        (this.parts[p.dataset.part]??=[]).push(p);const view=this.views.find(v=>v.item.id===p.dataset.part);if(!view)continue;
        p.classList.add('hot');// The name keeps the focus, or losing it would let go again.
        p.onmousedown=event=>event.preventDefault();
        if(view.item.hold)this.gear.bridge.holdButton(p,view.item.hold);else p.onclick=()=>view.root.click();
        const lit=on=>()=>{p.toggleAttribute('data-hover',on);view.root.toggleAttribute('data-hover',on);};
        for(const e of [p,view.root]){e.addEventListener('pointerenter',lit(true));e.addEventListener('pointerleave',lit(false));}
      }
      this.root.replaceChildren(make('div',{class:'felt-boat','data-half':half},make('div',{class:'felt-side'},...left),picture,make('div',{class:'felt-side'},...right),ties));if(this.line)picture.append(this.line);
    }
    // Lines from the names to their parts.
    tie(){
      if(MODE!=='baad'||!this.ties)return;
      requestAnimationFrame(()=>{
        const box=this.ties.getBoundingClientRect(),pic=this.picture.getBoundingClientRect();if(!box.width)return;
        const scale=Math.min(pic.width/176,pic.height/150),x0=pic.left+(pic.width-176*scale)/2-box.left,y0=pic.top+(pic.height-150*scale)/2-box.top;let d='',dots='';
        for(const v of this.views){
          const p=this.parts[v.item.id]?.find(p=>p.dataset.at),r=v.root.getBoundingClientRect();if(!p||!r.width||getComputedStyle(p).display==='none')continue;
          const [x,y]=p.dataset.at.split(' ').map(Number),px=x0+x*scale,py=y0+y*scale,west=r.left<pic.left,ex=(west?r.right:r.left)-box.left,ey=r.top+r.height/2-box.top,bend=ex+(west?9:-9);
          d+=`M${ex.toFixed(1)} ${ey.toFixed(1)}H${bend.toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}`;dots+=`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.2"/>`;
        }
        this.ties.innerHTML='<path d="'+d+'"/>'+dots;
      });
    }

    // ---- 4: one button that holds it all ----------------------------------------------
    gather(c){
      const ferry=c.model.kind==='motor',engine=c.command.engine!=null,now=ferry?['bowQ','bowE','stand','horn']:engine?['sails','stand']:[];
      const row=make('div',{class:'felt-now'});
      if(!ferry&&!engine){
        this.poses=[1,2,3].map(n=>{const b=make('button',{type:'button',class:'felt-pose'});b.onclick=event=>{$('pose'+n).click();if(event.detail)this.panel.api.focusSea();};return b;});row.append(...this.poses);
      }else{this.poses=null;row.append(...this.views.filter(v=>now.includes(v.item.id)).map(v=>v.root));}
      this.chips=make('span',{class:'felt-chips'});this.used=null;
      this.big=make('button',{type:'button',class:'felt-big','aria-haspopup':'dialog','aria-expanded':'false',html:icon('all')},make('b',{},'Udstyr'),this.chips);
      this.big.insertAdjacentHTML('beforeend','<svg class="gear-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="m1.5 6.5 4.5-4.5 4.5 4.5"/></svg>');
      this.big.onclick=()=>{if(!this.dock.folded.hidden&&this.dock.anchor===this.big)this.dock.close();else this.unfold(this.tab||null,this.big);};
      const side=this.views.filter(v=>v.item.id==='engine'||v.item.id==='details').map(v=>v.root);
      this.root.replaceChildren(row,make('div',{class:'felt-main'},this.big,...side));
    }
    summary(c){
      if(this.poses){const n=this.gear.pose();this.poses.forEach((b,i)=>{const own=$('pose'+(i+1)),easy=c.env.difficulty==='easy';say(b,own.title?(i+1)+' '+own.title:String(i+1));set(b,'aria-pressed',String(!easy&&n===i+1));b.disabled=own.disabled||easy;});}
      const chips=this.views.filter(v=>!['engine','details','sails','stand','crew'].includes(v.item.id)&&!v.item.hold).map(v=>{const r=v.item.read(c);return [v.item.name,v.item.key,r.on?r.use?.length?r.use.join(' · '):v.item.id==='reef'?r.text:v.item.name+(r.text?' '+r.text.toLowerCase():''):''];});
      const used=chips.join('|');if(this.used!==used){this.used=used;this.chips.replaceChildren(...chips.map(([name,key,on])=>make('i',on?{'data-on':''}:{},on||name)));}
    }
    unfold(id,anchor,again){
      const c=this.panel.context();
      const tabs=[...(c.model.kind==='motor'?[{id:'ship',name:'Færge',key:''}]:[]),...this.views.map(v=>v.item).filter(i=>i.group||i.card)];
      const item=tabs.find(t=>t.id===id)||tabs[c.model.kind==='motor'?0:Math.min(1,tabs.length-1)];
      if(!this.dock.folded.hidden&&this.dock.anchor===anchor&&this.tab===item.id&&again){this.dock.close();return;}
      this.tab=item.id;
      const rows=this.rows(item,c),bar=make('div',{class:'felt-tabs',role:'tablist'},...tabs.map(t=>{const b=make('button',{type:'button',role:'tab','aria-selected':String(t===item)},make('span',{},t.id==='foils'?'Sværd og ror':t.name),...(t.key?[make('kbd',{},t.key)]:[]));b.onclick=()=>this.unfold(t.id,anchor);return b;}));
      const root=make('div',{class:'felt-sheet'},bar,make('div',{class:'felt-rows'},...rows.map(r=>r.root)),make('p',{class:'felt-esc'},make('kbd',{},'Esc'),' lukker'));
      this.dock.open(anchor,'Udstyr',root);this.sheet={root,sync:c=>rows.forEach(r=>r.sync(c))};this.sheet.sync(this.panel.context());this.dock.place();
    }
    // One row: a picture, a name, what moves it, and how it stands.
    rows(item,c){
      const {panel}=this,A=panel.card.actions,line=(name,control,read,key)=>{
        const value=make('output'),root=make('div',{class:'felt-row'},make('span',{class:'felt-row-name'},name,...(key?[' ',make('kbd',{},key)]:[])),control,value);
        return {root,sync:c=>{const v=read(c);say(value,v.text);root.toggleAttribute('data-off',!!v.off);root.title=v.off||'';}};};
      const flip=(name,key,run,read)=>{const b=make('button',{type:'button',class:'felt-switch',role:'switch','aria-label':name},make('i')),row=line(name,b,read,key);b.onclick=()=>{run();panel.update();};
        return {root:row.root,sync:c=>{row.sync(c);set(b,'aria-checked',String(!!read(c).on));}};};
      const choose=(name,options,read,key)=>{const buttons=options.map(o=>{const b=make('button',{type:'button'},o.label);b.onclick=()=>{o.run();panel.update();};return b;}),row=line(name,make('span',{class:'felt-choice'},...buttons),read,key);
        return {root:row.root,sync:c=>{row.sync(c);const at=read(c).at;buttons.forEach((b,i)=>set(b,'aria-pressed',String(at===i)));}};};
      const slide=(name,s,key,read)=>{const input=make('input',{type:'range',class:'sheet-range',min:s.min*100,max:s.max*100,step:1,'aria-label':name});input.oninput=()=>{s.set(input.value/100);panel.update();};
        const row=line(name,input,read,key);return {root:row.root,sync:c=>{row.sync(c);const v=Math.round(s.get(c)*100);if(document.activeElement!==input&&+input.value!==v)input.value=v;const fill=((input.value/100-s.min)/(s.max-s.min)*100).toFixed(0)+'%';input.style.setProperty('--fill',fill);}};};
      if(item.id==='ship')return ['ramp','moor','lights','searchlight'].map(id=>{const i=this.views.find(v=>v.item.id===id).item;return flip(i.name,i.key,()=>this.gear.bridge.toggle(id),c=>{const v=i.read(c);return {on:v.on,off:v.off,text:v.number};});});
      if(item.id==='crew'){const move=$('foreAftSetting');return [
        choose('Vægt',[1,2,3].map(n=>({label:$('pose'+n).title,run:()=>$('pose'+n).click()})),()=>({at:this.gear.pose()-1,text:''}),'1–3'),
        choose('Side',[{label:'Bagbord',run:()=>$('crewPort').click()},{label:'Styrbord',run:()=>$('crewStarboard').click()}],()=>({at:$('crewPort').getAttribute('aria-pressed')==='true'?0:1,text:''}),'Q E'),
        slide('Frem og tilbage',{min:-1,max:1,get:()=>move.value/100,set:v=>{move.value=Math.round(v*100);move.dispatchEvent(new Event('input'));}},'Z X',()=>({text:$('foreAftValue').textContent}))];}
      const select=(name,id,key,text)=>{const s=$(id);return choose(name,[...s.options].map(o=>({label:o.textContent.replace(/ ·.*/,''),run:()=>{s.value=o.value;s.dispatchEvent(new Event('change'));}})),()=>({at:s.selectedIndex,text:text()}),key);};
      const tool=t=>{const read=c=>{const v=t.view(c);return {on:v.pressed,off:v.pressed?'':v.off,text:v.off&&!v.pressed?'':v.state};};
        if(t.slider)return slide(t.name,{...t.slider,set:v=>t.slider.set(v,panel)},t.hint,read);
        if(t.id==='board')return choose(t.name,[['Oppe',0],['Halvt',.5],['Nede',null]].map(([label,v])=>({label,run:()=>panel.order('board',v)})),c=>{const v=c.command.board??1;return {at:v>.75?2:v>.25?1:0,text:percent(c.g.board)};},t.hint);
        if(t.id==='rudder')return choose(t.name,[['Oppe',true],['Nede',null]].map(([label,v])=>({label,run:()=>panel.order('rudderUp',v)})),c=>({at:c.command.rudderUp?0:1,text:percent(c.g.rudderDown)}),t.hint);
        return flip(t.name,t.hint,()=>{const v=t.view(panel.context());if(v.pressed)panel.turnOff(t);else panel.press(t);},read);};
      if(item.id==='reef')return [select(item.name,'reefSetting','',()=>$('reefArea').textContent),...(c.model.id==='yacht'?[select('Fok','headsailSetting','',()=>'')]:[]),...(c.gear.has('furl')?[tool({...panel.tool('furl'),hint:''})]:[])];
      const list=panel.tools(item.group).filter(t=>t.id!=='furl').map(tool);
      if(item.id==='harbour'){const step=by=>()=>panel.stepRode(by);list.splice(1+panel.tools('harbour').findIndex(t=>t.id==='anchor'),0,choose('Ankerline',[{label:'Hal 5 m ind',run:step(-5)},{label:'Giv 5 m',run:step(5)}],c=>({at:-1,off:c.g.anchor.phase==='down'?'':'Ankeret skal ligge på bunden først',text:whole(c.g.anchor.phase==='stowed'?0:c.g.anchor.rode||0)+' m'}),'8 9'));}
      return list;
    }
  }

  const Dock=global.TackDock;
  global.TackDock=class extends Dock{
    constructor(panel){super(panel);this.felt=new Felt(this);}
    update(c){super.update(c);this.felt.update(c);}
    close(focus){const was=super.close(focus);this.felt&&(this.felt.sheet=null);return was;}
  };
})(globalThis);
