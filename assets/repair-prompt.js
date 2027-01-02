/* "Reparér båd?": a few seconds after a craft is wrecked a round message asks
 * to make her whole where she is, by its button or by J ("Ja"). R still starts
 * over. Every letter has its work somewhere; J's (board, motor trim) means
 * nothing on a wreck, and J is taken only while the question stands.
 * A boat is asked about when her damage has put her out of the game
 * (damage.js: jumpAt, which covers the worst stage and the sinking), a flying
 * craft when she has crashed. Driven by one call a frame from damage-view.js. */
(function(global){
'use strict';
const WAIT=5.5;
let box=null,shown=null,crash=null,crashed=0;

function make(){
 box=document.createElement('div');box.id='repairPrompt';box.className='repair-prompt';box.hidden=true;box.setAttribute('role','status');
 box.innerHTML='<span></span><button type="button">Ja, reparér <kbd>J</kbd></button>';
 box.querySelector('button').onclick=accept;
 (document.getElementById('hud')||document.body).appendChild(box);
}
function show(word){
 if(!box){if(!word)return;make();}
 shown=word;box.hidden=!word;
 if(word)box.querySelector('span').textContent='Reparér '+word+'?';
}
// `d` is the boat's damage record, if she has one; `air` the flying mode.
function frame(dt,air,d,key){
 if(air){
  if(crash!==key){crash=key;crashed=0;}
  crashed=key.crashed?crashed+dt:0;
  show(crashed>=WAIT?(key.card?.type==='helicopter'?'helikopter':'fly'):null);return;
 }
 crash=null;
 const out=d?.stage&&d.stage>=global.TackDamage.CLASSES[d.cls].jumpAt;
 show(out&&d.t>=WAIT&&!key.ashore?'båd':null);
}
function accept(){
 if(!shown)return false;
 show(null);crash=null;
 if(global.TackAirMode?.active)return global.TackAirMode.repair();
 global.TackRepairBoat?.();return true;
}
global.addEventListener?.('keydown',e=>{
 if(!shown||e.code!=='KeyJ'||e.repeat||e.metaKey||e.ctrlKey||e.altKey||e.target?.closest?.('input:not([type=range]),textarea,select'))return;
 e.stopImmediatePropagation();e.preventDefault();accept();
},true);

global.TackRepairPrompt={frame,accept,WAIT,get shown(){return shown;}};
})(globalThis);
