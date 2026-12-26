/* The narrow dock: what the sailor looks at under way, as numbers on one line,
   low in the middle of the screen, and nothing to press. The dock has three
   stages, see SlimDock.STAGES. */
(function(global){
  'use strict';
  const html=(tag,attributes={},...children)=>{
    const e=document.createElement(tag);
    for(const [k,v] of Object.entries(attributes))e.setAttribute(k,v);
    e.append(...children);return e;
  };
  // New words go into the text that is there, which leaves the styles of the page alone.
  const write=(e,text)=>{if(!e.firstChild)e.append('');if(e.firstChild.data!==text)e.firstChild.data=text;};
  // Each reading is its text, or its text and its name. Null leaves it out.
  const READINGS=[['Fart','speed'],['Vind','wind'],['Relativ vind','apparent'],['Kurs','heading'],['Krængning','heel'],['Skøde','work']];
  function reading(label,key){
    const value=html('b'),name=html('small',{},label),root=html('span',{class:'slim-reading','data-reading':key},name,value);
    return {root,set(all){
      const given=all[key];root.hidden=given==null;if(given==null)return;
      const [text,title]=Array.isArray(given)?given:[given,label];
      write(value,text);write(name,title);
    }};
  }
  class SlimDock{
    constructor(){
      this.root=html('section',{id:'slimDock',class:'slim-dock','aria-label':'De vigtigste instrumenter',hidden:''});
      this.parts=READINGS.map(([label,key])=>reading(label,key));this.root.append(...this.parts.map(p=>p.root));
    }
    show(on){this.root.hidden=!on;}
    update(readings){if(!this.root.hidden)for(const part of this.parts)part.set(readings);}
  }
  SlimDock.STAGES=['full','slim','away'];
  global.TackSlimDock=SlimDock;
})(globalThis);
