/* Where the boats' gear sits in the dock: one chooser for each group, shaped
   like the reef chooser, that folds out above the dock. The buttons are made
   by gear-panel.js, and the styles are in gear-dock.css. */
(function(global){
  'use strict';
  const {make}=global.TackGearPanel;
  const CHEVRON='<svg class="gear-caret" viewBox="0 0 12 8" aria-hidden="true"><path d="m1.5 1.5 4.5 4.5 4.5-4.5"/></svg>';
  const LYING=matchMedia('(pointer:coarse) and (max-width:1000px) and (orientation:landscape)');
  class Dock{
    constructor(panel){
      this.panel=panel;this.dock=document.getElementById('sailingDock');this.groups=[];
      this.gear=make('section',{id:'gearDock',class:'gear-dock','aria-label':'Bådens udstyr'});
      this.folded=make('div',{id:'gearFold',class:'gear-fold',role:'dialog',hidden:''});
      this.dock.after(this.folded);this.dock.querySelector('.dock-fittings').append(this.gear);
      this.labelMenu();
      matchMedia('(pointer:coarse) and (max-width:1000px)').addEventListener('change',()=>this.close());
      addEventListener('resize',()=>this.place());
      document.getElementById('sailPlan').addEventListener('toggle',event=>{if(event.target.open)this.close();});
    }
    // The menu shows pictures only, so every button needs a picture and a name.
    labelMenu(){
      const own=document.getElementById('preferencesButton');
      if(!own.querySelector('svg'))own.insertAdjacentHTML('afterbegin','<svg class="rail-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h16"/></svg>');
      for(const button of document.querySelectorAll('.tools button'))if(!button.title&&!button.getAttribute('aria-label'))button.title=button.textContent.trim();
    }
    build(){
      this.close();this.panel.card?.reveal(false);this.groups=[];
      this.gear.replaceChildren(...this.families().map(f=>this.chooser(f)));
      this.gear.hidden=!this.gear.childElementCount;
    }

    // ---- Groups --------------------------------------------------------------
    families(){
      const {panel}=this;
      return [['sail','Indstil sejl'],['foils','Sværd og ror'],['engine','Motor'],['harbour','Havn']].map(([id,label])=>({id,label,tools:panel.tools(id)})).filter(f=>f.tools.length);
    }
    summary(family){
      const c=this.panel.context();
      if(family.id==='engine')return family.tools[0].view(c).state;
      const busy=family.tools.map(t=>[t,t.view(c)]).filter(([,v])=>v.pressed||v.lit);
      return busy.length?busy.map(([t,v])=>t.name+' '+v.state.toLowerCase()).join(' · '):family.id==='harbour'?'Intet i brug':'Normalt';
    }
    chooser(family){
      const text=make('span',{class:'gear-summary'}),button=make('button',{type:'button',class:'gear-pick','aria-label':family.label,'aria-expanded':'false','data-family':family.id},text);
      // The engine is one press: on, with the sails down, or off again.
      if(family.id==='engine'){button.removeAttribute('aria-expanded');button.dataset.tool='engine';button.append(make('kbd',{},'M'));button.onclick=()=>{this.panel.toggleEngine();this.panel.api.focusSea();};}
      else{button.insertAdjacentHTML('beforeend',CHEVRON);button.onclick=()=>this.foldGroup(family,button);}
      this.groups.push({family,text,button});
      return make('div',{class:'gear-block','data-block':family.id},make('span',{class:'dock-label'},family.label),button);
    }

    // ---- The fold-out above the dock -----------------------------------------
    // A part of the boat has its card here too. It finds its own place.
    open(anchor,label,content,card){
      this.close();this.panel.card?.reveal(false);document.getElementById('sailPlan').open=false;
      this.anchor=anchor;this.card=card||null;this.folded.setAttribute('aria-label',label);
      const done=make('button',{type:'button',class:'gear-close','aria-label':'Luk'},'×');done.onclick=()=>this.close(true);
      this.folded.replaceChildren(make('div',{class:'gear-fold-top'},make('b',{},label),done),content);
      this.folded.hidden=false;anchor?.setAttribute('aria-expanded','true');this.place();
    }
    place(){
      if(this.folded.hidden)return;
      if(this.card){this.card.place(this.folded);return;}
      // With the dock put away the fold-out stands at the bottom of the screen.
      const seen=this.dock.getBoundingClientRect(),dock=seen.height?seen:new DOMRect(0,innerHeight-30,innerWidth,30),at=this.anchor?.getClientRects().length&&this.anchor!==this.dock?this.anchor.getBoundingClientRect():dock,width=this.folded.offsetWidth;
      this.folded.style.left=Math.max(8,Math.min(Math.max(dock.right-width,8),at.left+at.width/2-width/2))+'px';
      // On a phone held sideways the open dock leaves no room above it. There the
      // fold-out lies over the dock and stops at the steering keys.
      const top=innerHeight-dock.top>innerHeight*.5&&LYING.matches?innerHeight-112:dock.top;
      this.folded.style.bottom=innerHeight-top+6+'px';
      this.folded.style.maxHeight=Math.max(120,top-20)+'px';
    }
    foldGroup(family,button){
      if(!this.folded.hidden&&this.anchor===button){this.close();return;}
      this.open(button,family.label,make('div',{class:'gear-buttons',role:'group','aria-label':family.label,style:'--count:'+family.tools.length},...family.tools.map(t=>this.panel.button(t))));
      this.place();
    }
    // The controls of one tool: a slider, the pilot or the anchor.
    // From a button in an open group they come under the group, and from a key
    // they come alone.
    fold(tool,anchor){
      if(this.folded.contains(anchor)){this.lower(tool,anchor);return;}
      if(!this.folded.hidden&&this.anchor===anchor&&!this.inside){this.close();return;}
      const control=this.panel.controls(tool);this.open(anchor,tool.name,control.root);this.follow(control);
    }
    lower(tool,anchor){
      const same=this.inside===tool.id;this.lowered?.remove();for(const b of this.folded.querySelectorAll('.gear-tool[aria-expanded]'))b.removeAttribute('aria-expanded');
      this.inside=same?null:tool.id;this.control=null;if(same){this.place();return;}
      const control=this.panel.controls(tool);this.lowered=make('div',{class:'gear-lowered'},make('b',{},tool.name),control.root);
      this.folded.append(this.lowered);anchor.setAttribute('aria-expanded','true');this.follow(control);this.lowered.scrollIntoView({block:'nearest'});
    }
    follow(control){this.control=control;control.sync(this.panel.context());this.place();}
    close(focus){
      if(this.folded.hidden)return false;
      const anchor=this.anchor;anchor?.setAttribute('aria-expanded','false');
      this.panel.drop(this.folded);this.folded.hidden=true;this.anchor=this.control=this.inside=this.lowered=null;
      const card=this.card;this.card=null;card?.closed(focus);
      if(focus&&anchor?.getClientRects().length)anchor.focus({preventScroll:true});
      return true;
    }
    update(c){
      this.card?.sync(c);this.control?.sync(c);
      for(const g of this.groups){const text=this.summary(g.family);this.panel.api.setText(g.text,text);if(g.said!==text)g.button.title=g.family.label+': '+(g.said=text);}
    }
  }
  global.TackDock=Dock;
})(globalThis);
