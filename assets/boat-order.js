/* The boat menu and the boat picker in order of size: shortest hull first.
   A new boat is put anywhere in the page; its length in boats.js places it. */
(function(global){
  'use strict';
  const length=id=>global.SailingBoats?.get(id)?.length??Infinity;
  function sort(parent,selector,idOf){
    if(!parent)return;
    const items=[...parent.querySelectorAll(selector)];
    items.map((el,i)=>({el,i,size:length(idOf(el))})).sort((a,b)=>a.size-b.size||a.i-b.i).forEach(({el})=>parent.appendChild(el));
  }
  function order(doc=global.document){
    sort(doc.getElementById('introBoat'),'option',el=>el.value);
    sort(doc.querySelector('#boatPicker .boat-options'),'.boat-option',el=>el.dataset.boat);
  }
  global.TackBoatOrder={order,length};
  if(typeof module!=='undefined'&&module.exports)module.exports=global.TackBoatOrder;
  else if(global.document)order();
})(globalThis);
