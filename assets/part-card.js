/* The boat itself as the control panel. A press on a part opens a small card
   beside it with everything that part can do, and a line shows what it belongs
   to. The card is the dock's own fold-out in another place. What it holds comes
   from part-actions.js. The button beside the dock's tab puts a name on every
   part, and each name opens the same card, also from the keyboard.
   Nothing here runs per frame unless a card or the names are showing. */
(function(global){
  'use strict';
  const {make}=global.TackGearPanel,$=id=>document.getElementById(id),clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const NS='http://www.w3.org/2000/svg',TOUCH=matchMedia('(pointer:coarse) and (max-width:1000px)');
  const node=(tag,attributes)=>{const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);return e;};
  const HAND='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 11V4.6a1.6 1.6 0 0 1 3.2 0V10m0-.6a1.5 1.5 0 0 1 3 0V11m0-.4a1.5 1.5 0 0 1 2.9 0V15c0 3.6-2.2 6-5.6 6-2.6 0-3.9-1-5.2-3.2L4.6 14a1.5 1.5 0 0 1 2.5-1.6L9 14.6"/></svg>';
  const overlap=(a,b)=>Math.max(0,Math.min(a.right,b.right)-Math.max(a.left,b.left))*Math.max(0,Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top));

  class PartCard{
    constructor(panel,api){
      this.panel=panel;this.dock=panel.layout;this.actions=new global.TackPartActions(panel,api);
      this.shown=null;this.map=null;this.views=new Map();
      this.lines=node('svg',{id:'partLines',class:'part-lines','aria-hidden':'true'});$('hud').append(this.lines);
      this.button=make('button',{id:'partsButton',type:'button','aria-pressed':'false','aria-label':'Vis, hvad der kan trykkes på',title:'Vis, hvad der kan trykkes på',class:'icon icon-text parts-toggle',html:HAND+'<span>Bådens dele</span>'});
      this.button.onclick=event=>{const on=this.reveal(!this.map);if(event.detail)panel.api.focusSea();else if(on)this.map.items[0]?.label.focus({preventScroll:true});};
      document.querySelector('#hud .tools').append(this.button);
      addEventListener('resize',()=>{this.at=null;this.dock.place();if(this.map)this.arrange();});
    }
    get scene(){return this.panel.api.scene();}

    // ---- Opening and closing ----------------------------------------------------
    // A press on the boat. Beside every part it puts away what is open.
    press(part,event){
      if(!part||!this.open(part,{x:event.clientX,y:event.clientY})){this.dock.close();this.reveal(false);}
    }
    open(part,from,keyboard){
      const about=this.panel.api.ready()&&this.actions.describe(part);if(!about?.actions.length)return false;
      this.panel.readReasons(this.panel.context(),true);
      const content=make('div',{class:'card-body'});
      this.at=null;this.from=from;
      this.dock.open(null,about.name,content,this);
      this.shown=part;this.at=null;this.content=content;this.head=make('small',{class:'card-state'});this.key=make('kbd');
      this.dock.folded.classList.add('part-card');this.dock.folded.dataset.part=about.id;
      this.dock.folded.querySelector('.gear-fold-top b').after(this.key,this.head);
      this.render(about);this.dock.place();this.panel.light(null);this.run();
      if(keyboard)this.dock.folded.querySelector('.card-body :is(button,input):not(:disabled)')?.focus({preventScroll:true});
      this.back=keyboard?this.button:null;
      return true;
    }
    // The same card from a button in the dock. It stands over the button.
    openAt(part,button){
      if(this.shown&&this.over===button){this.dock.close();return;}
      if(!this.open(part,null))return;
      this.over=button;this.at=null;button.setAttribute('aria-expanded','true');this.dock.place();
    }
    // Called by the fold-out when it is put away.
    closed(focus){
      this.over?.setAttribute('aria-expanded','false');
      // A button held down when the card goes must not stay down.
      for(const view of this.views.values())view.letGo?.();
      const fold=this.dock.folded;fold.classList.remove('part-card');delete fold.dataset.part;fold.style.top='';
      const from=this.over;this.shown=this.at=this.over=null;this.views.clear();this.lines.replaceChildren();this.panel.light(null);
      if(focus&&(from?.getClientRects().length||this.back))(this.back||from).focus({preventScroll:true});else if(focus)this.panel.api.focusSea();
    }
    sync(){
      const about=this.actions.describe(this.shown);if(!about){this.dock.close();return;}
      const {setText}=this.panel.api;
      const key=about.actions.some(a=>a.key===about.key)?'':about.key||'';
      setText(this.head,about.state);setText(this.key,key);this.key.hidden=!key;
      if(this.signature(about.actions)!==this.drawn)this.render(about);
      else for(const action of about.actions)this.views.get(action.id)?.update(action);
      if(this.scene.boatRoot?.userData.gear?.halo?.visible)global.TackPartGrips.halo(this.scene.boatRoot.userData.gear,this.shown);
    }

    // ---- The content --------------------------------------------------------------
    signature(list){return list.map(a=>a.id+':'+a.as+(a.as==='choice'?a.children.length:'')).join();}
    render(about){
      const held=this.content.contains(document.activeElement)?document.activeElement.dataset.act:null;
      for(const view of this.views.values())view.letGo?.();
      this.panel.drop(this.content);this.views.clear();this.drawn=this.signature(about.actions);
      let group=null,kind='';
      for(const action of about.actions){
        const view=this.draw(action),sort=action.as==='tile'?'gear-buttons':!action.as||action.as==='hold'?'card-row':'';
        this.views.set(action.id,view);
        if(!sort){this.content.append(view.root);group=null;}
        else{if(!group||kind!==sort){group=make('div',{class:sort,role:'group','aria-label':sort==='card-row'?about.name:'Indstil sejl'});this.content.append(group);}group.append(view.root);if(sort==='gear-buttons')group.style.setProperty('--count',group.childElementCount);}
        kind=sort;view.update?.(action);
      }
      if(held)this.content.querySelector('[data-act="'+held+'"]')?.focus({preventScroll:true});
      this.dock.place();
    }
    // One button for one action. What it says and does is read when it is used.
    press1(action,className='card-act'){
      const text=make('span'),key=make('kbd'),root=make('button',{type:'button',class:className,'data-act':action.id},text,key),{api}=this.panel,{setText}=api;let now=action;
      root.onclick=event=>{
        if(!api.ready())return;
        if(now.reason)this.panel.say(now.reason+(/[.!]$/.test(now.reason)?'':'.'));else now.run?.();
        api.wake();this.panel.update();if(event.detail)api.focusSea();
      };
      const view={root,update:a=>{
        now=a;setText(text,a.label);setText(key,a.key||'');key.hidden=!a.key;
        if(a.on!==undefined&&!a.flip)root.setAttribute('aria-pressed',String(!!a.on));
        root.setAttribute('aria-disabled',String(!!a.reason));const title=a.reason||'';if(root.title!==title)root.title=title;
      }};
      if(action.wire){
        let finger=null;action.wire(root);root.onclick=event=>{if(event.detail)api.focusSea();};
        root.addEventListener('pointerdown',event=>{finger=event.pointerId;});
        view.letGo=()=>{if(finger!==null)root.dispatchEvent(new PointerEvent('pointercancel',{pointerId:finger}));finger=null;};
        root.addEventListener('contextmenu',event=>event.preventDefault());
      }
      view.update(action);return view;
    }
    draw(action){
      const {panel}=this,{setText}=panel.api,{as}=action;
      if(as==='tile'){
        const root=panel.button(action.tool);if(action.key)root.append(make('kbd',{class:'tile-key','aria-hidden':'true'},action.key));
        return {root,update(){}};
      }
      if(as==='controls'){
        const control=panel.controls(action.tool),root=make('div',{class:'card-field'});
        if(action.heading)root.append(this.line(action.heading,action.key));
        const steps=action.steps?action.children.map(child=>this.press1(child)):[];
        if(steps.length)root.append(make('div',{class:'card-row'},...steps.map(view=>view.root)));
        root.append(control.root);
        return {root,update:a=>{steps.forEach((view,i)=>view.update(a.children[i]));control.sync(panel.context());}};
      }
      if(as==='note'){const root=make('p',{class:'card-note'});return {root,update:a=>setText(root,a.state)};}
      if(as==='title')return {root:make('b',{class:'card-title'},action.label),update(){}};
      if(as==='reading'){const value=make('b'),root=make('div',{class:'card-line'},make('span',{},action.label),value);return {root,update:a=>setText(value,a.state)};}
      if(as==='choice'){
        const buttons=action.children.map(child=>this.press1(child)),root=make('div',{class:'card-field'},this.line(action.label,action.key),make('div',{class:'card-choice',role:'group','aria-label':action.label},...buttons.map(view=>view.root)));
        return {root,update:a=>buttons.forEach((view,i)=>view.update(a.children[i]))};
      }
      if(as==='range')return this.slide(action);
      const view=this.press1(action,'card-act card-'+(as||'button'));if(as!=='main')return view;
      // Under the first button it says why it cannot be used.
      const why=make('p',{class:'card-note',role:'status'}),root=make('div',{class:'card-field'},view.root,why);
      return {root,letGo:view.letGo,update:a=>{view.update(a);setText(why,a.reason?a.reason+(/[.!]$/.test(a.reason)?'':'.'):'');why.hidden=!a.reason;}};
    }
    line(label,key,...more){return make('div',{class:'card-line'},make('span',{},label,...(key?[' ',make('kbd',{},key)]:[])),...more);}
    slide(action){
      const {setText}=this.panel.api,{range}=action,output=make('output'),ends=action.children.map(child=>this.press1(child,'card-act card-end')),scale=100;
      const input=make('input',{type:'range',class:'sheet-range',id:'part-'+action.id,min:range.min*scale,max:range.max*scale,step:1,'aria-label':action.label,'data-act':action.id});
      let now=action,dragging=false;
      input.onpointerdown=()=>{dragging=true;};input.onpointercancel=()=>{dragging=false;};
      input.oninput=()=>{now.range.set(input.value/scale);this.panel.api.wake();this.panel.update();};
      input.onpointerup=()=>{dragging=false;this.panel.api.focusSea();};
      const root=make('div',{class:'card-field'},this.line(action.label,action.key,output),make('div',{class:'card-slide'},ends[0].root,input,ends[1].root));
      return {root,update:a=>{
        now=a;const value=String(Math.round(a.range.value*scale));if(!dragging&&input.value!==value)input.value=value;
        const fill=((input.value/scale-a.range.min)/(a.range.max-a.range.min)*100).toFixed(0)+'%';if(input.style.getPropertyValue('--fill')!==fill)input.style.setProperty('--fill',fill);
        setText(output,a.state);input.setAttribute('aria-valuetext',a.state);input.disabled=!!a.reason;ends.forEach((view,i)=>view.update(a.children[i]));
      }};
    }

    // ---- The card's place ----------------------------------------------------------
    // On a phone the card may lie over the readings, but never over the keys.
    room(){
      const boxOf=id=>{const box=$(id)?.getBoundingClientRect();return box?.height?box:null;},dock=boxOf('sailingDock');
      const floor=TOUCH.matches?boxOf('steerLeftKey')||dock:dock||boxOf('slimDock');
      this.floor=dock?dock.top:innerHeight;
      return {left:8,top:8,right:innerWidth-8,bottom:(floor?floor.top:innerHeight)-8};
    }
    place(fold){
      const room=this.room();fold.style.bottom='auto';fold.style.maxHeight=Math.max(120,room.bottom-room.top)+'px';
      const width=fold.offsetWidth,height=fold.offsetHeight;
      if(!this.at)this.at=this.choose(room,width,height);
      const x=clamp(this.at.x,room.left,Math.max(room.left,room.right-width)),y=clamp(this.at.y,room.top,Math.max(room.top,room.bottom-height));
      fold.style.left=x+'px';fold.style.top=y+'px';
    }
    // Near the part, clear of the hull, and over as little else as possible.
    choose(room,width,height){
      // Over its button in the dock, or in the middle when the dock is put away.
      if(this.over){const box=this.over.getBoundingClientRect(),edge=$('sailingDock').getBoundingClientRect().right;return {x:edge?Math.min(box.left+box.width/2,edge-width/2)-width/2:(room.left+room.right-width)/2,y:room.bottom-height};}
      const G=global.TackPartGrips,part=G.locate(this.scene,this.shown,this.floor)||this.from||{x:innerWidth/2,y:room.bottom/2},{hull,rig}=G.outline(this.scene)||{hull:{left:part.x-60,right:part.x+60,top:part.y-40,bottom:part.y+40}},gap=26;
      const things=[[hull,7],[rig||hull,.5]];
      for(const [selector,weight] of [['#hud .tools',2],['#courseCard',.6],['#coach',1],['#sailingDock',.4]])for(const e of document.querySelectorAll(selector)){const box=e.getBoundingClientRect();if(box.height)things.push([box,weight]);}
      const xs=[hull.right+gap,hull.left-gap-width,part.x+gap,part.x-gap-width,(rig||hull).right+gap,(rig||hull).left-gap-width,part.x-width/2,room.left,room.right-width],ys=[part.y-height/2,part.y-44,hull.top-gap-height,hull.bottom+gap,room.top,room.bottom-height-30,room.bottom-height];
      // A sail is large, and much of it still shows behind the card.
      const hides=this.panel.tool(this.shown)?.sail?12:60;let best=null,least=Infinity;
      for(const x0 of xs)for(const y0 of ys){
        const x=clamp(x0,room.left,Math.max(room.left,room.right-width)),y=clamp(y0,room.top,Math.max(room.top,room.bottom-height)),box={left:x,top:y,right:x+width,bottom:y+height};
        const dx=Math.max(x-part.x,0,part.x-x-width),dy=Math.max(y-part.y,0,part.y-y-height);
        let cost=Math.hypot(dx,dy)*.06+(dx||dy?0:hides);for(const [thing,weight] of things)cost+=overlap(box,thing)*weight/700;
        if(cost<least){least=cost;best={x,y};}
      }
      return best;
    }

    // ---- Lines from the card and the names to the parts ------------------------------
    run(){if(!this.frame)this.frame=requestAnimationFrame(()=>{this.frame=0;if(this.follow())this.run();});}
    line2(items){
      while(this.lines.childElementCount<items.length*2)this.lines.append(node('path',{}),node('circle',{r:4}));
      while(this.lines.childElementCount>items.length*2)this.lines.lastChild.remove();
      items.forEach(({from,to},i)=>{
        const path=this.lines.children[i*2],ring=this.lines.children[i*2+1],show=to?.seen?'':'none';path.style.display=ring.style.display=show;if(show)return;
        path.setAttribute('d','M'+from.x.toFixed(1)+' '+from.y.toFixed(1)+'L'+to.x.toFixed(1)+' '+to.y.toFixed(1));ring.setAttribute('cx',to.x.toFixed(1));ring.setAttribute('cy',to.y.toFixed(1));
      });
    }
    follow(){
      const G=global.TackPartGrips,scene=this.scene;if(!scene?.boatRoot)return false;
      if(this.shown){
        const box=this.dock.folded.getBoundingClientRect(),to=G.locate(scene,this.shown,this.floor);
        if(!to||overlap(box,{left:to.x-6,right:to.x+6,top:to.y-6,bottom:to.y+6}))this.line2([]);
        else this.line2([{from:{x:clamp(to.x,box.left,box.right),y:clamp(to.y,box.top+12,box.bottom-12)},to}]);
        return true;
      }
      if(this.map){
        // The camera has turned: the names move over to their parts again.
        const now=performance.now(),grips=scene.boatRoot.userData.gear.grips();if(now-this.arrangedAt>600&&!this.map.root.matches(':hover,:focus-within')){
          this.arrangedAt=now;if(this.map.items.some(item=>{const at=G.locate(scene,item.part,this.floor,grips);return at?.seen&&Math.hypot(at.x-item.at.x,at.y-item.at.y)>70;}))this.arrange();
        }
        this.line2(this.map.items.map(item=>({from:item.from,to:G.locate(scene,item.part,this.floor,grips)})));return true;
      }
      return false;
    }

    // ---- All the names at once ---------------------------------------------------------
    reveal(on){
      if(!on||!this.panel.api.ready()){
        if(!this.map)return false;
        const focus=this.map.root.contains(document.activeElement);this.map.root.remove();this.map=null;this.lines.replaceChildren();this.button.setAttribute('aria-pressed','false');this.panel.light(null);
        if(focus)this.button.focus({preventScroll:true});return true;
      }
      if(this.map)return true;
      this.dock.close();$('sailPlan').open=false;
      const parts=this.scene.boatRoot?.userData.gear;if(!parts)return false;
      const c=this.panel.context(),seen=new Set(),items=[],root=make('div',{id:'partMap',class:'part-map',role:'group','aria-label':'Det, der kan trykkes på'});
      for(const part of [...['main','jib','code0','gennaker','spinnaker'].filter(name=>parts.sail(name)?.visible),...parts.grips().map(grip=>grip.part),...(c.gear.has('mooring')?['mooring']:[])]){
        const about=this.actions.describe(part,c);if(!about?.actions.length||seen.has(about.id))continue;
        if(part==='mooring'&&!global.TackPartGrips.locate(this.scene,part))continue;
        seen.add(about.id);
        const label=make('button',{type:'button',class:'part-label','data-part':about.id,'aria-keyshortcuts':about.key?.length===1?about.key:null,'aria-label':about.name+(about.state?', '+about.state:'')},make('span',{},about.name),...(about.key?[make('kbd',{},about.key)]:[]));
        label.onclick=event=>this.open(part,null,!event.detail);
        label.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')this.panel.light(part);});label.addEventListener('focus',()=>this.panel.light(part));
        for(const type of ['pointerleave','blur'])label.addEventListener(type,()=>this.panel.light(null));
        items.push({part,label});root.append(label);
      }
      $('hud').append(root);this.map={root,items};this.button.setAttribute('aria-pressed','true');
      this.arrange();this.run();return true;
    }
    // Names stand in columns on each side of the boat, in the order of their
    // parts, clear of the chart, the menu and the message.
    arrange(){
      this.arrangedAt=performance.now();
      const {items}=this.map,room=this.room(),G=global.TackPartGrips,row=TOUCH.matches?46:32,middle=(room.top+room.bottom)/2;
      // Over the dock only when there is little room above it.
      if(this.floor-room.top>row*5)room.bottom=Math.min(room.bottom,this.floor-4);
      const chart=$('courseCard').getBoundingClientRect(),message=$('coach').getBoundingClientRect(),near=[chart,message,...[...document.querySelectorAll('#hud .tools button')].map(b=>b.getBoundingClientRect())].filter(box=>box.height);
      for(const item of items){const at=G.locate(this.scene,item.part,this.floor);item.at=at?.seen?at:{x:at?clamp(at.x,room.left,room.right):innerWidth/2,y:at?clamp(at.y,room.top,room.bottom):middle};item.width=item.label.offsetWidth;}
      const byX=[...items].sort((a,b)=>a.at.x-b.at.x),half=Math.ceil(items.length/2),place=(item,x,y,from)=>{item.label.style.transform='translate('+x.toFixed(0)+'px,'+y.toFixed(0)+'px)';item.from=from;};
      const columns=(side,list,edge)=>{
        list.sort((a,b)=>a.at.y-b.at.y);
        while(list.length){
          const wide=Math.max(...list.map(item=>item.width)),left=side<0?edge-wide:edge,right=left+wide;if(left<room.left-1||right>room.right+1)return false;
          let {top,bottom}=room;for(const box of near)if(box.left<right&&left<box.right)if(box.top+box.bottom<innerHeight)top=Math.max(top,box.bottom+6);else bottom=Math.min(bottom,box.top-4);
          const column=list.splice(0,Math.max(1,Math.floor((bottom-top)/row))),ys=column.map(item=>item.at.y-row/2);
          for(let i=0;i<ys.length;i++)ys[i]=Math.max(ys[i],i?ys[i-1]+row:top);
          for(let i=ys.length-1;i>=0;i--)ys[i]=Math.min(ys[i],i<ys.length-1?ys[i+1]-row:bottom-row);
          column.forEach((item,i)=>place(item,side<0?edge-item.width:edge,ys[i],{x:edge,y:ys[i]+(row-4)/2}));
          edge+=side*(Math.max(...column.map(item=>item.width))+10);
        }
        return true;
      };
      const widest=list=>Math.max(...list.map(item=>item.width)),west=byX.slice(0,half),east=byX.slice(half);
      const fits=columns(-1,west,Math.max(byX[0].at.x-34,room.left+widest(west)))&columns(1,east,Math.min(byX.at(-1).at.x+34,room.right-(east.length?widest(east):0)));
      if(fits)return;
      // Too narrow for that: line by line under the chart, beside the menu.
      const menu=near.slice(2),left=Math.max(room.left,...menu.filter(box=>box.left<innerWidth/2).map(box=>box.right+8));let x=left,y=Math.max(room.top,chart.bottom+6);
      for(const item of byX.sort((a,b)=>a.at.y-b.at.y)){
        if(x>left&&x+item.width>room.right){x=left;y+=row;}
        place(item,x,y,{x:x+item.width/2,y:y+row-2});x+=item.width+4;
      }
    }
  }
  global.TackPartCard=PartCard;
})(globalThis);
