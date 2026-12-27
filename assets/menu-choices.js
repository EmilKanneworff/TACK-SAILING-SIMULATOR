/* The menu's pick-one settings shown as buttons side by side. The select or
 * slider underneath still holds the value and does the work. */
(function(global){
'use strict';
const made=[];
function build(){
  for(const field of document.querySelectorAll('#personalControls .weather-row select, #quality')){
    const row=field.closest('.weather-row'),slider=field.type==='range';
    const names=slider?['Auto','Lav','Mellem','Høj','Ultra']:[...field.options].map(o=>o.text);
    const values=slider?names.map((_,i)=>String(i)):[...field.options].map(o=>o.value);
    const change=value=>{if(field.value===value)return;field.value=value;field.dispatchEvent(new Event('change',{bubbles:true}));sync();};
    const group=document.createElement('div'),title=row.querySelector('label').firstChild.textContent.trim();
    const button=(text,press)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=press;group.append(b);return b;};
    let show;
    if(row.classList.contains('as-switch')){
      group.className='choice-switch';
      const toggle=button('',()=>change(field.value==='on'?'off':'on'));
      toggle.setAttribute('role','switch');toggle.setAttribute('aria-label',title);
      show=()=>toggle.setAttribute('aria-checked',String(field.value==='on'));
    }else{
      group.className='choices';group.setAttribute('role','group');group.setAttribute('aria-label',title);
      const buttons=names.map((name,i)=>button(name,()=>change(values[i])));
      show=()=>buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(field.value===values[i])));
    }
    field.classList.add('chosen-by-buttons');field.tabIndex=-1;field.setAttribute('aria-hidden','true');
    field.addEventListener('change',()=>show());
    row.append(group);made.push(show);
  }
}
function sync(){if(!made.length)build();for(const show of made)show();}
global.TackMenuChoices={sync};
})(globalThis);
