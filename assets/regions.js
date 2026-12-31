/* The maps of the game. The first is the South Funen world as it has always
 * been; another brings its own data file, chosen with ?kort=<id> or the menu.
 * A change of map loads the page again, so nothing is rebuilt while sailing. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const KEY='tack.kort',LIST=[
 {id:'faaborg',name:'Det sydfynske øhav'},
 {id:'oeresund',name:'Nivå Bugt – Helsingør'}
];
let asked;
try{asked=new URLSearchParams(g.location?.search||'').get('kort')||g.localStorage?.getItem(KEY);}catch{}
const id=LIST.some(r=>r.id===asked)?asked:'faaborg';
// A map's data is fetched only when it is chosen. The tag written here runs
// before the next script of the page, from the same folder as this one.
const here=g.document?.currentScript?.src;
if(id!=='faaborg'&&!g.TackRegionData?.[id]&&here)g.document.write(['-data.js','-roads.js'].map(file=>'<script src="'+new URL(id+file,here).href+'"><\/script>').join(''));
const chosen=()=>id==='faaborg'?null:g.TackRegionData?.[id]||null;
g.TackRegion={id,list:LIST,get data(){return chosen();},get world(){return chosen()?.world||null;}};
function choose(next){
 try{g.localStorage.setItem(KEY,next);}catch{}
 const url=new URL(g.location.href);url.searchParams.set('kort',next);g.location.assign(url);
}
g.TackRegion.choose=choose;
// The chooser stands on the start screen and in the menu.
g.document?.addEventListener('DOMContentLoaded',()=>{
 const data=chosen();
 if(data)for(const credit of g.document.querySelectorAll('.map-attribution')){
  credit.title='Spilkort · ikke til navigation. Kyst og bygninger: GeoDanmark. Dybder: Danmarks Dybdemodel og EMODnet Bathymetry. Havne, sømærker, Ven og Sverige: OpenStreetMap.';
  credit.textContent='Spilkort · © GeoDanmark · OpenStreetMap · EMODnet';
 }
 const preset=g.document.getElementById('startLocationPreset');
 if(data&&preset){
  preset.replaceChildren(...Object.keys(data.starts).map(key=>new Option(data.names[key]||'Standard',key)),new Option('Valgt på kortet','custom'));
  preset.lastChild.hidden=true;
 }
 const picker=(key,look)=>{
  const row=g.document.createElement('div'),label=g.document.createElement('label'),select=g.document.createElement('select');
  row.className=look;label.htmlFor=key;label.textContent='Kort';select.id=key;
  for(const r of LIST)select.add(new Option(r.name,r.id,false,r.id===id));
  select.onchange=()=>choose(select.value);row.append(label,select);return row;
 };
 const intro=g.document.getElementById('introDifficulty');
 intro?.parentElement.before(picker('introRegion','intro-difficulty'));
 g.document.getElementById('personalControls')?.prepend(picker('menuRegion','weather-row'));
});
});
