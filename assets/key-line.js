/* The keys, shown while the dock is narrow. Three looks to choose between,
   ?taster=a|b|c: a, every key on a slim line; b, the keys that belong to the one
   just pressed; c, the few most used, and the rest on hover. The boat's own keys
   are read off her dials, so no list is kept here. */
(function(global){
  'use strict';
  const make=(tag,className,...children)=>{const e=document.createElement(tag);if(className)e.className=className;e.append(...children);return e;};
  const chip=([key,name],className)=>make('span','key-chip'+(className?' '+className:''),make('kbd','',key),name);
  class KeyLine{
    constructor(gear,mode){
      this.gear=gear;this.mode=['a','b','c'].includes(mode)?mode:'c';this.shown='';this.timer=0;
      this.root=make('section','key-line');this.root.setAttribute('aria-label','Genvejstaster');this.root.dataset.mode=this.mode;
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
    // The line is only written again when a key or a word has changed.
    update(){
      if(!document.body.classList.contains('dock-slim')){this.pop.hidden=true;return;}
      if(this.mode==='b')return;
      const all=this.all(),text=JSON.stringify(all);if(text===this.shown)return;this.shown=text;
      if(this.mode==='a'){this.root.replaceChildren(...all.map(k=>chip(k)));return;}
      const used=['← →','↑ ↓','M','H','C','Esc'],few=all.filter(k=>used.includes(k[0])),rest=all.filter(k=>!used.includes(k[0]));
      const more=make('button','key-more','Alle taster');more.type='button';
      this.root.replaceChildren(...few.map(k=>chip(k)),make('span','key-rest',more,make('span','key-all',...rest.map(k=>chip(k)))));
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
