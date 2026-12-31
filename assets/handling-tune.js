/* Two sliders under Detaljer: how strong the engines are and how hard she
 * steers, for each boat that has them. 1,0 is the boat's standard. Kept in this
 * browser only. In a shared session everybody sails the standard boat, and
 * nothing of this is sent. */
(function(global){
'use strict';
const KEY='tack.handling.v2',NAMES={power:'Motorkraft',steer:'Styring',sail:'Sejlkraft'},MOST={power:10,steer:2,sail:10};
const clean=(x,key)=>Number.isFinite(+x)?Math.max(.5,Math.min(MOST[key],+x)):1;
let saved={},box,inputs,shown,online;
try{saved=JSON.parse(global.localStorage.getItem(KEY))||{};}catch{saved={};}
const comma=x=>x.toFixed(2).replace('.',',');
function show(id){
  for(const key in NAMES){const value=clean(saved[id]?.[key]??1,key);inputs[key].input.value=value;inputs[key].text.textContent=comma(value);inputs[key].input.disabled=online;inputs[key].row.hidden=!rows(id).includes(key);}
}
// In a shared session no boat keeps a setting, so every engine there weighs and
// looks as standard.
function apply(id){const tuning=global.SailingPowerboat.tuning;if(!online)tuning[id]=saved[id];}
function forget(){const tuning=global.SailingPowerboat.tuning;for(const key in tuning)delete tuning[key];}
function build(panel){
  const doc=panel.ownerDocument,el=(tag,text)=>{const node=doc.createElement(tag);if(text)node.textContent=text;return node;};
  box=el('section');box.id='handlingTune';box.setAttribute('aria-label','Motor og styring');box.style.cssText='display:grid;gap:4px;margin:6px 0 10px;font-size:12px';
  inputs={};
  for(const key in NAMES){
    const row=el('label'),input=el('input'),text=el('strong');row.style.cssText='display:grid;grid-template-columns:90px 1fr 36px;gap:8px;align-items:center';
    Object.assign(input,{type:'range',min:.5,max:MOST[key],step:.05,id:'handling-'+key});
    input.oninput=()=>{(saved[shown]??={})[key]=clean(input.value,key);text.textContent=comma(clean(input.value,key));apply(shown);
      try{global.localStorage.setItem(KEY,JSON.stringify(saved));}catch{/* private window */}};
    // Or the arrow keys would move the slider instead of the wheel.
    input.onchange=()=>input.blur();
    row.append(el('span',NAMES[key]),input,text);box.append(row);inputs[key]={input,text,row};
  }
  panel.querySelector('header').after(box);
}
// Called each step with the boat being sailed.
// Which sliders a boat has: the engine's where there is one, steering and the
// sails' where she has her own.
function rows(id){
  const P=global.SailingPowerboat,c=global.SailingBoats?.CONFIGS?.[id],list=[];
  if(P?.TUNABLE.includes(id))list.push('power','steer');
  // A sailing boat without an engine steers by her rudder alone, so she gets
  // the steering slider too (owner, 30 Dec).
  if(c&&P?.sailable(c)){if(!list.includes('steer'))list.push('steer');list.push('sail');}
  return list;
}
function frame(id,shared){
  const has=rows(id).length>0,panel=global.document.getElementById('telemetryPanel');
  if(id===shown&&!!shared===online)return;
  shown=id;online=!!shared;
  // Also when the boat sailed now has no sliders: others' boats are drawn too.
  if(online)forget();
  if(!box&&has&&panel)build(panel);
  if(box){box.hidden=!has;box.style.display=has?'grid':'none';if(has)show(id);}
  if(has)apply(id);
}
global.TackHandling={frame};
})(globalThis);
