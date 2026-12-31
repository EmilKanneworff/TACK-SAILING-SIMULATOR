/* The boat's extra functions, shown while the dock is narrow: what opens
   more, the keys of her own equipment, and buttons for what has no key. The
   basic keys and the menus' keys work but are not listed (owner, 29 Dec).
   ?taster=b shows instead the keys that belong to the one just pressed. The
   boat's own keys are read off her dials, so no list is kept here. */
(function(global){
  'use strict';
  const make=(tag,className,...children)=>{const e=document.createElement(tag);if(className)e.className=className;e.append(...children);return e;};
  // A key, what it does and, in a menu, how it stands now. Not all have a key.
  const chip=([key,name,state],className)=>make('span','key-chip'+(className?' '+className:''),...(key?[make('kbd','',key)]:[]),name,...(state?[make('small','',state)]:[]));
  class KeyLine{
    constructor(gear,mode,groups){
      this.gear=gear;this.groups=groups;this.mode=mode==='b'?'b':'a';this.shown='';this.timer=0;
      this.root=make('section','key-line');this.root.setAttribute('aria-label','Genvejstaster');this.root.dataset.mode=this.mode;
      this.pop=make('div','key-pop');this.pop.hidden=true;
      // The readings stand above the line by its height. A hidden line measures
      // nothing, so the height is taken again each time the line is shown or
      // changes size, and a height of nought is never kept (owner, 28 Dec).
      if(global.ResizeObserver)new ResizeObserver(()=>this.measure()).observe(this.root);
      // After the game has had the key, so the list is the one the key led to.
      if(this.mode==='b')addEventListener('keydown',event=>{
        if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||event.target.matches?.('input,select,textarea'))return;
        const {code}=event;setTimeout(()=>this.show(code),120);
      },true);
    }
    // The boat's keys, as they stand now.
    // H opens the harbour tools also on a boat that has no dial for them.
    own(){
      const letters=this.groups?.letters()||[],taken=new Set([...letters.map(k=>k[0]),'1–3','4–6','4','5','6']);
      return [...letters,...(this.gear.layout?.dials.views||[]).filter(v=>v.item.id!=='details').map(v=>[v.item.key,v.item.name]).filter(([key])=>key&&!taken.has(key))];
    }
    // Where the people stand on a motor boat. The weight of a sailing boat is
    // one of her basic keys and is not listed.
    stance(){
      const place=this.gear.context().model.kind==='motor'&&this.groups?.stance();
      return place?[['1','for'],['2','midt'],['3','agter']].map(([key,name],i)=>[key,name,(place.stance||0)===1-i?'✓':'']):[];
    }
    trim(){
      const home=this.groups?.home();
      return home?{title:home.title,keys:home.items.map((item,i)=>item&&[String(4+i),item.name,item.state||'','group-'+i]).filter(Boolean)}:null;
    }
    arrows(){const c=this.gear.context(),motor=c.model.kind==='motor'||c.command.engine!=null;return [['← →','Ror'],['↑ ↓',motor?'Gas':'Skøde']];}
    view(id){return (this.gear.layout?.dials.views||[]).find(v=>v.item.id===id);}
    // A dial as a button on the line: it stands lit while the thing is in use,
    // and the anchor says how much line is out.
    button(view,c){const {item}=view,now=item.read(c);return [item.key||this.groups?.path(item.id)||'',item.name,item.id==='anchor'&&now.on?now.figure:'',item.id,!!now.on];}
    // The boat's extra functions. The trim's own keys are left out where 4, 5
    // and 6 already stand first on the line with the same orders.
    all(){
      const c=this.gear.context(),trimmed=this.groups?.home()?.items[1],views=this.gear.layout?.dials.views||[];
      const twice=trimmed?['trimIn','trimOut','trimAuto'].map(id=>this.view(id)?.item.key):[],anchor=this.view('anchor');
      return [...this.stance(),
        ...this.own().filter(([key])=>!twice.includes(key)).map(k=>k[0]==='R'&&anchor?this.button(anchor,c):k),
        ...views.filter(v=>!v.item.key&&v.item.press&&v.item.id!=='details').map(v=>this.button(v,c))];
    }
    // What is open just now, with its own keys, or null. An open card comes
    // first, then a menu on the dials, then the engine of a boat with sails.
    context(){
      const back=['Esc','tilbage'],fold=document.querySelector('#gearFold:not([hidden])'),c=this.gear.context();
      // An open group or menu: its name, the page and its three.
      const group=this.groups?.current()||global.TackDialMenu?.state();
      if(group)return {title:group.title+' '+(group.page+1)+'/'+group.pages,keys:group.keys,back:['Esc','luk']};
      if(fold){
        const keys=[...fold.querySelectorAll('.gear-buttons button,.card-body button')].filter(b=>b.getClientRects().length).map(b=>{
          const key=b.getAttribute('aria-keyshortcuts')||b.querySelector('kbd')?.textContent||'';
          const name=(b.querySelector('.gear-name')||b.querySelector('span:not(.sr-only)'))?.textContent||b.getAttribute('aria-label')||'';
          return [key,name.trim(),b.querySelector('.gear-state')?.textContent||''];
        }).filter(k=>k[1]);
        return keys.length?{title:fold.querySelector('.gear-fold-top b')?.textContent||'',keys,back}:null;
      }
      // Under engine the sailing boat's keys are the engine's own.
      if(c.model.kind!=='motor'&&c.command.engine!=null)return {title:c.model.oars?'Årer':'Motor',keys:[...(c.model.oars||global.SailingGear?.ENGINE?.[c.model.id]?.bow?[['Q E',c.model.oars?'Drej':'Bov']]:[]),...(this.groups?.letters()||[]).filter(([key])=>key!=='F'&&key!=='G')],back:['M, så 4','tilbage til sejl']};
      return null;
    }
    // The line is only written again when a key or a word has changed.
    update(){
      const open=this.groups?.letter||global.TackDialMenu?.state();
      if(!document.body.classList.contains('dock-slim')&&!open){this.pop.hidden=true;return;}
      if(this.mode==='b'&&!open)return;
      const now=this.context(),keys=now?now.keys:this.all(),trim=now?null:this.trim();
      // The anchor's button is on the line, so it stays while a group is open.
      const anchor=now&&this.view('anchor');
      if(anchor&&!keys.some(k=>k[1]==='Anker'))keys.push(this.button(anchor,this.gear.context()));
      const text=JSON.stringify([now||keys,trim]);if(text===this.shown)return;this.shown=text;
      this.root.toggleAttribute('data-context',!!now);
      this.write(now,keys);
      // The trim stands first, with its own name, while no group is open.
      if(trim)this.root.prepend(make('b','key-title',trim.title+':'),...trim.keys.map(k=>this.pressable(k)));
      // The readings and the cards stand above the line, however tall it is.
      this.measure();
    }
    measure(){const tall=this.root.offsetHeight;if(tall>0)document.body.style.setProperty('--key-line-height',tall+'px');}
    // A choice of a menu or a thing of the boat can be pressed on the line.
    pressable(entry){
      const id=entry[3],node=chip(entry,id?'press':'');node.dataset.key=entry[0];
      if(entry[4])node.dataset.on='';
      if(id)node.addEventListener('click',()=>{
        if(id.startsWith('group-'))this.groups.pick(+id.slice(6));
        // The anchor's own button on the narrow dock stays in place under the
        // line, so a second press shuts what the first one opened.
        else document.querySelector(id==='anchor'?'.slim-anchor':'#gearDials [data-dial="'+id+'"]')?.click();
        document.getElementById('sea').focus({preventScroll:true});
      });
      return node;
    }
    write(now,keys){
      const line=keys.map(k=>this.pressable(k));
      this.root.replaceChildren(...now?[make('b','key-title',now.title),...line,chip(now.back,'back')]:line);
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
