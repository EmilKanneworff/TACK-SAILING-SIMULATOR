/* The keys, shown while the dock is narrow. Three looks to choose between,
   ?taster=a|b|c: a, every key on a slim line; b, the keys that belong to the one
   just pressed; c, the few most used, and the rest on hover. The boat's own keys
   are read off her dials, so no list is kept here.
   ?keys=a|b|c is a choice still open: "Alle taster" lays every key out in one
   row along the bottom; a, a band over the whole width; b, grouped keys with
   dividers; c, the line itself grown longer. */
(function(global){
  'use strict';
  const make=(tag,className,...children)=>{const e=document.createElement(tag);if(className)e.className=className;e.append(...children);return e;};
  // A key, what it does and, in a menu, how it stands now. Not all have a key.
  const chip=([key,name,state],className)=>make('span','key-chip'+(className?' '+className:''),...(key?[make('kbd','',key)]:[]),name,...(state?[make('small','',state)]:[]));
  class KeyLine{
    constructor(gear,mode,row){
      this.gear=gear;this.mode=['a','b','c'].includes(mode)?mode:'c';this.shown='';this.timer=0;
      this.root=make('section','key-line');this.root.setAttribute('aria-label','Genvejstaster');this.root.dataset.mode=this.mode;
      this.row=this.mode==='c'&&['a','b','c'].includes(row)?row:null;this.open=false;
      if(this.row){
        this.root.dataset.row=this.row;
        // The wheel rolls the row sideways where it is longer than the window.
        this.root.addEventListener('wheel',event=>{const s=this.root.querySelector('.key-scroll');if(s){s.scrollLeft+=event.deltaY;this.edges();}},{passive:true});
        addEventListener('resize',()=>{if(this.open)requestAnimationFrame(()=>this.edges());});
      }
      this.pop=make('div','key-pop');this.pop.hidden=true;
      // After the game has had the key, so the list is the one the key led to.
      if(this.mode==='b')addEventListener('keydown',event=>{
        if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.matches?.('input,select,textarea'))return;
        const {code}=event;setTimeout(()=>this.show(code),120);
      },true);
    }
    // The boat's keys, as they stand now.
    // H opens the harbour tools also on a boat that has no dial for them.
    own(){
      const keys=(this.gear.layout?.dials.views||[]).map(v=>[v.item.key,v.item.name]).filter(([key])=>key);
      if(this.gear.tools('harbour').length&&!keys.some(([key])=>key==='H'))keys.push(['H','Havn']);
      return keys;
    }
    arrows(){const c=this.gear.context(),motor=c.model.kind==='motor'||c.command.engine!=null;return [['← →','Ror'],['↑ ↓',motor?'Gas':'Skøde']];}
    all(){return [...this.arrows(),...(this.gear.context().model.kind==='motor'?[]:[['0','Midt']]),...this.own(),['C','Kamera'],['Mellemrum','Pause'],['V','Vejr'],['B','Båd'],['?','Hjælp'],['Esc','Bjælke']];}
    // What is open just now, with its own keys, or null. An open card comes
    // first, then a menu on the dials, then the engine of a boat with sails.
    context(){
      const back=['Esc','tilbage'],fold=document.querySelector('#gearFold:not([hidden])'),views=this.gear.layout?.dials.views||[],c=this.gear.context();
      if(fold){
        const keys=[...fold.querySelectorAll('.gear-buttons button,.card-body button')].filter(b=>b.getClientRects().length).map(b=>{
          const key=b.getAttribute('aria-keyshortcuts')||b.querySelector('kbd')?.textContent||'';
          const name=(b.querySelector('.gear-name')||b.querySelector('span:not(.sr-only)'))?.textContent||b.getAttribute('aria-label')||'';
          return [key,name.trim(),b.querySelector('.gear-state')?.textContent||''];
        }).filter(k=>k[1]);
        return keys.length?{title:fold.querySelector('.gear-fold-top b')?.textContent||'',keys,back}:null;
      }
      if(document.body.classList.contains('dial-menu-open')){
        // Also what has no key, such as "Mere": it is pressed with the mouse.
        const keys=views.filter(v=>v.item.id!=='shut').map(v=>[v.item.key||'',v.item.name,v.item.read(c).text||'',v.item.id]);
        return {title:document.body.classList.contains('trim-menu-open')?'Trim':'Sejl',keys,back};
      }
      // Under engine the sailing boat's dials are the engine's own.
      if(c.model.kind!=='motor'&&c.command.engine!=null)return {title:c.model.oars?'Årer':'Motor',keys:[...this.arrows(),...this.own().filter(([key])=>key!=='M')],back:['M','tilbage til sejl']};
      return null;
    }
    // The line is only written again when a key or a word has changed.
    update(){
      if(!document.body.classList.contains('dock-slim')){this.pop.hidden=true;if(this.open){this.open=false;this.shown='';this.root.removeAttribute('data-open');}return;}
      if(this.mode==='b')return;
      const now=this.context(),all=now?now.keys:this.all(),text=JSON.stringify([now||all,this.open]);if(text===this.shown)return;this.shown=text;
      this.root.toggleAttribute('data-context',!!now);
      this.root.toggleAttribute('data-open',this.open&&!now);
      this.write(now,all);
      if(this.open&&!now)this.edges();
      // The readings and the cards stand above the line, however tall it is.
      document.body.style.setProperty('--key-line-height',this.root.offsetHeight+'px');
    }
    // A choice of a menu can be pressed on the line, as on its dial.
    pressable(entry){
      const id=entry[3],node=chip(entry,id?'press':'');
      if(id)node.addEventListener('click',()=>{document.querySelector('#gearDials [data-dial="'+id+'"]')?.click();document.getElementById('sea').focus({preventScroll:true});});
      return node;
    }
    write(now,all){
      if(now){this.root.replaceChildren(make('b','key-title',now.title),...all.map(k=>this.pressable(k)),chip(now.back,'back'));return;}
      if(this.row&&this.open){this.writeRow(all);return;}
      if(this.mode==='a'){this.root.replaceChildren(...all.map(k=>chip(k)));return;}
      const used=['← →','↑ ↓','M','H','C','Esc'],few=all.filter(k=>used.includes(k[0])),rest=all.filter(k=>!used.includes(k[0]));
      const more=make('button','key-more','Alle taster');more.type='button';
      if(this.row){this.root.replaceChildren(...few.map(k=>chip(k)),this.toggle('Alle taster'));return;}
      this.root.replaceChildren(...few.map(k=>chip(k)),make('span','key-rest',more,make('span','key-all',...rest.map(k=>chip(k)))));
    }
    // The button that lays the whole row out, or folds it again.
    toggle(name){
      const button=make('button','key-more',name);button.type='button';button.setAttribute('aria-expanded',String(this.open));
      button.addEventListener('click',()=>{this.open=!this.open;this.update();document.getElementById('sea').focus({preventScroll:true});});
      return button;
    }
    writeRow(all){
      let items=all.map(k=>chip(k));
      if(this.row==='b'){
        const of=names=>all.filter(k=>names.includes(k[0])),own=this.own().map(k=>k[0]);
        items=[['Styring',of(['← →','↑ ↓','0'])],['Båden',all.filter(k=>own.includes(k[0]))],['Udsigt',of(['C','V','B'])],['Spillet',of(['Mellemrum','?','Esc'])]]
          .filter(([,keys])=>keys.length).map(([name,keys])=>make('span','key-group',make('b','',name),make('span','key-group-keys',...keys.map(k=>chip(k)))));
      }
      const scroll=make('span','key-scroll',...items);
      scroll.addEventListener('scroll',()=>this.edges(),{passive:true});
      this.root.replaceChildren(scroll,this.toggle('Færre'));
    }
    // A faded edge says that there is more to that side.
    edges(){
      const s=this.root.querySelector('.key-scroll');if(!s)return;
      s.classList.toggle('more-left',s.scrollLeft>1);s.classList.toggle('more-right',s.scrollLeft<s.scrollWidth-s.clientWidth-1);
    }
    // What goes with the key that was just pressed.
    related(code){
      const letter=code.startsWith('Key')?code.slice(3):'',own=this.own();
      if(/^Arrow|^(Digit|Numpad)0$/.test(code))return {title:'Styring',keys:[...this.arrows(),['0','Ror midt']]};
      // With the engine on, or a menu open, the dials are already the answer.
      if(letter==='M'||document.body.classList.contains('dial-menu-open'))return {title:'Nu kan du',keys:[...this.arrows(),...own]};
      const dial=(this.gear.layout?.dials.views||[]).find(v=>v.item.key===letter);
      const tool=['sail','harbour','foils','crew'].flatMap(g=>this.gear.tools(g).map(t=>[g,t])).find(([,t])=>t.hint===letter);
      const group=dial?.item.group||tool?.[0];
      if(group)return {title:{sail:'Trim',harbour:'Havn',foils:'Foil',crew:'Besætning'}[group]||'Mere',keys:this.gear.tools(group).filter(t=>t.hint).map(t=>[t.hint,t.name])};
      if(own.some(([key])=>key===letter)||/^(Digit|Numpad)[1-9]$|^Key[QEXZ]$/.test(code))return {title:'Flere taster',keys:own};
      return null;
    }
    show(code){
      if(!document.body.classList.contains('dock-slim'))return;
      // An open card of tools is the answer already.
      if(document.querySelector('.gear-fold:not([hidden])')){this.pop.hidden=true;return;}
      const now=this.related(code);if(!now||!now.keys.length)return;
      this.pop.replaceChildren(make('b','',now.title),...now.keys.map(k=>chip(k,k[0]===code.slice(3)?'pressed':'')));this.pop.hidden=false;
      clearTimeout(this.timer);this.timer=setTimeout(()=>{this.pop.hidden=true;},3500);
    }
  }
  global.TackKeyLine=KeyLine;
})(globalThis);
