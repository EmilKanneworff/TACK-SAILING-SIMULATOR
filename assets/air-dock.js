/* The long, narrow bar of the craft that fly, built as the boats' and the
   pickup's: one slim line of readings, the throttle and round dials with their
   names and keys, and the line of keys under it. No arrow keys are drawn: the
   stick is the arrow keys on the keyboard (the owner, 1 Jan: A and C together,
   without the arrow-key icons). Every button does what its key does: it sends
   the key. The round dials are gear-dials.js's own, and the motor's lamp is
   engine-lamp.js's. */
(function(global){
'use strict';
const KT=1.943844,FT=3.28084,FPM=196.8504;
const make=(tag,attrs={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(attrs))k==='html'?e.innerHTML=v:e.setAttribute(k,v);e.append(...children);return e;};
const n=(v,d=0)=>v.toLocaleString('da-DK',{minimumFractionDigits:d,maximumFractionDigits:d});
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const flag=(node,name,on)=>node.toggleAttribute(name,!!on);
const sea=()=>document.getElementById('sea')?.focus({preventScroll:true});

// ---- Keys: a press on the screen is the key itself --------------------------
const send=(type,code)=>global.dispatchEvent(new KeyboardEvent(type,{code,bubbles:true,cancelable:true}));
const press=code=>{if(code==='KeyB')document.getElementById('boatMenuButton')?.click();else{send('keydown',code);send('keyup',code);}sea();};
function hold(node,code){
  const up=()=>{if(node.held){node.held=false;send('keyup',code);}};
  node.addEventListener('pointerdown',e=>{e.preventDefault();node.setPointerCapture?.(e.pointerId);node.held=true;send('keydown',code);});
  for(const type of ['pointerup','pointercancel','lostpointercapture','blur'])node.addEventListener(type,up);
}

// ---- What each craft has ----------------------------------------------------
// Only what the physics really computes. The helicopter has no airspeed of her
// own, so her speed is over the ground.
const speed=(h,id)=>[id==='terne'?'Fart i luften':'Fart over jord',n((id==='terne'?h.airspeed:h.groundSpeed)*KT),'kn'];
const READINGS=[
  (h,m)=>speed(h,m.id),
  h=>['Højde',n(Math.max(0,h.agl??h.height)*FT),'fod'],
  h=>{const up=Math.round(h.climb*FPM/10)*10||0;return ['Stig',(up>0?'+':'')+n(up),'fod/min'];},
  h=>['Kurs',String(Math.round((450-h.heading*180/Math.PI)%360)%360).padStart(3,'0')+'°',''],
  (h,m)=>m.id==='libel'?['Rotor',n(h.rotor*100),'%']:['Omdr.',n(Math.round(h.rpm/10)*10),'o/min'],
  h=>['Brændstof',n(h.fuel*3.785),'l']
];
const lever=(h,id)=>id==='libel'?{name:'Kollektiv',value:h.collective}:{name:'Gas',value:h.throttle};
const dialIcons={airCamera:'<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.5"/>',
  airFlaps:'<path d="M3 9c5-3 10-2 13 1"/><path class="fill" d="M15 10l6 6-2.5 1.5-5.5-5z"/>',
  airRudder:'<path d="M4 6h16l-3 6H7z"/><path class="fill live" style="transform:translateY(calc((1 - var(--v,1))*-6px))" d="M10 12h4v8h-4z"/><path class="water" d="M2 16h6M16 16h6"/>',
  airLevel:'<path d="M4 20h16M6 20v-5M12 20v-9M18 20V7"/>',
  airHelp:'<path d="M9 9a3 3 0 1 1 4.500 2.6c-1 .6-1.500 1.2-1.500 2.4M12 18v.2"/><circle cx="12" cy="12" r="10"/>',
  airPanel:'<path d="M3 6h18v12H3zM3 13h18"/>',
  airBoat:'<path d="M3 15h18c-1 3-4 4.500-9 4.500S4 18 3 15z"/><path class="fill" d="M11 3v10H5z"/>',
  airAgain:'<path d="M5 12a7 7 0 1 0 2-5M5 3v5h5"/>'};

// The dials are the boats' own class; only the panel they report to is small.
function dialsIn(row){
  const D=global.TackGearDials;Object.assign(D.ICONS,dialIcons);
  const dials=Object.create(D.prototype);
  dials.panel={api:{setText:text,ready:()=>true,wake(){},focusSea:sea},update(){}};dials.dock={dock:row,families:()=>[]};
  return dials;
}
function items(mode){
  const terne=mode.id==='terne',L=global.TackEngineLamp;
  const key=(id,name,letter,code,icon,read=()=>({}),about)=>({id,name,key:letter,icon,press:()=>press(code),read,about});
  const motor=L.dress({id:'airMotor',name:'Motor',key:'I',icon:'ignition',press:()=>press('KeyI'),read:()=>({})},()=>L.ofCraft(mode.s));
  return [motor,
    ...terne?[key('airFlaps','Flaps','F','KeyF','airFlaps',()=>({figure:['Op','25°','50°'][mode.s.notch],value:mode.s.notch/2,on:mode.s.notch>0})),
      key('airRudder','Vandror','G','KeyG','airRudder',()=>{const up=!!mode.s.waterRudderUp;return {figure:up?'Oppe':'Nede',value:up?0:1,on:!up,text:up?'Vandroret er trukket op':mode.s.waterRudder?'Vandroret er nede':'Løftet af sig selv i fart'};})]:[],
    key('airLevel','Niveau','L','KeyL','airLevel',()=>({figure:mode.hard?'Svær':'Let',value:+mode.hard})),
    key('airCamera','Kamera','C','KeyC','airCamera'),
    key('airHelp','Hjælp','H','KeyH','airHelp',()=>({on:mode.help!==false})),
    key('airPanel','Panel','P','KeyP','airPanel',()=>({on:!mode.panelHidden})),
    key('airBoat','Både','B','KeyB','airBoat')];
}

// ---- Parts ------------------------------------------------------------------
function readings(which){
  const root=make('div',{class:'ad-readings'}),parts=which.map(i=>{const name=make('small'),value=make('b'),unit=make('i');root.append(make('span',{class:'slim-reading'},name,make('span',{},value,unit)));return [READINGS[i],name,value,unit];});
  return {root,set(h,mode){for(const [read,name,value,unit] of parts){const [a,b,c]=read(h,mode);text(name,a);text(value,b);text(unit,c);}}};
}
function throttle(mode){
  const name=make('b'),pct=make('span'),slider=make('input',{type:'range',min:'0',max:'100',step:'1','aria-label':'Gas'});
  slider.addEventListener('input',()=>{const v=slider.value/100;mode.pending={...mode.pending,...mode.id==='libel'?{collective:v}:{throttle:v}};});
  slider.addEventListener('change',sea);
  return {root:make('div',{class:'ad-gas'},name,slider,pct),set(h){
    const {name:label,value}=lever(h,mode.id);text(name,label);text(pct,Math.round(value*100)+' %');
    // On Easy the helicopter's lever is the machine's own to move.
    const fixed=mode.id==='libel'&&!mode.hard;slider.disabled=fixed;slider.title=fixed?'På Let flytter W og S højden':'Træk, eller brug W og S';
    if(document.activeElement!==slider)slider.value=Math.round(value*100);
  }};
}
function dials(mode){
  const root=make('div',{class:'gear-dials ad-dials'}),d=dialsIn(root),views=items(mode).map(item=>d.dial(item));root.append(...views.map(v=>v.root));
  return {root,set(){for(const v of views)d.draw(v,v.item.read());}};
}
// The key line: what each key does and how it stands, and a press does it.
function keyLine(mode){
  const root=make('section',{class:'key-line ad-keys','aria-label':'Genvejstaster'});
  const terne=mode.id==='terne';
  const list=[
    ['KeyI','I',()=>'Motor',()=>global.TackEngineLamp.WORDS[global.TackEngineLamp.ofCraft(mode.s)]],
    ['KeyW','W',()=>terne?'Gas op':'Stig',null,true],
    ['KeyS','S',()=>terne?'Gas ned':'Synk',null,true],
    ['KeyA','A',()=>'Sideror BB',null,true],['KeyD','D',()=>'Sideror SB',null,true],
    ...terne?[['KeyF','F',()=>'Flaps',()=>['op','25°','50°'][mode.s.notch]],['KeyG','G',()=>'Vandror',()=>mode.s.waterRudderUp?'oppe':'nede']]:[],
    ['KeyL','L',()=>'Niveau',()=>mode.hard?'svær':'let'],['KeyC','C',()=>'Kamera'],['KeyH','H',()=>'Hjælp'],['KeyP','P',()=>'Panel'],['Quote','Ø',()=>'Kikkert'],['KeyB','B',()=>'Både']
  ];
  const nodes=list.map(([code,letter,name,state,held])=>{
    const small=make('small'),light=code==='KeyI'?make('i',{class:'engine-light'}):null;
    const chip=make('button',{type:'button',class:'key-chip press','data-key':code},make('kbd',{},letter),name(),...light?[light]:[],small);
    if(held)hold(chip,code);else chip.addEventListener('click',()=>press(code));
    root.append(chip);return {chip,small,light,state,code};
  });
  return {root,set(h){for(const {small,light,state,code,chip} of nodes){text(small,state?String(state(h)):'');if(light)global.TackEngineLamp.paint(light,global.TackEngineLamp.ofCraft(mode.s));flag(chip,'data-on',mode.keys.has(code));}}};
}
// ---- The bar ----------------------------------------------------------------
// P hides what is marked extra: the throttle and the line of keys.
const extra=part=>(part.root.classList.add('ad-extra'),part);
const bar=mode=>({bar:[readings([0,1,2,3,4,5]),extra(throttle(mode)),dials(mode)],below:[extra(keyLine(mode))]});

let root=null,shown=null,parts=[],warn=null;
function css(){
  const style=document.createElement('style');style.textContent=`
body.air-dock-on #airHud,body.air-dock-on .slim-dock,body.air-dock-on .hud>.key-line{display:none!important}
.air-dock{position:fixed;z-index:4;bottom:8px;left:calc((100% - 66px)/2);transform:translateX(-50%);width:max-content;max-width:calc(100vw - 82px);display:grid;justify-items:center;gap:4px;color:var(--cream);font-variant-numeric:tabular-nums;pointer-events:none}
.air-dock .ad-bar{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:2px 12px;padding:4px 12px;border-radius:15px;pointer-events:auto;max-width:100%}
.air-dock .ad-readings{display:flex;flex-wrap:wrap;justify-content:center;gap:2px 9px}
.air-dock .slim-reading i{font-style:normal;font-size:10px;color:#b9d2d2;margin-left:2px}
.air-dock .slim-reading b{font-size:17px}
.air-dock .ad-gas{display:grid;grid-template-columns:auto auto;justify-content:space-between;align-items:center;gap:0 8px;width:118px;font-size:11px;border-inline:1px solid var(--line);padding-inline:10px}
.air-dock .ad-gas input{grid-row:2;grid-column:1/-1;width:100%;margin:4px 0;pointer-events:auto}
.air-dock .ad-gas span{grid-row:1;grid-column:2;justify-self:end}
.air-dock .ad-gas input:disabled{opacity:.6;cursor:default}
.air-dock .ad-dials{container-type:normal;display:flex;flex-wrap:wrap;justify-content:center;gap:4px 2px}
.air-dock .gear-dial{width:48px;font-size:10.5px;gap:0}.air-dock .dial-ring{max-width:36px}.air-dock .dial-figure{font-size:11.5px}.air-dock .gear-dial[data-engine] .dial-figure{font-size:8.5px;letter-spacing:-.2px}.air-dock .dial-under{gap:1px 3px}
.air-dock .ad-keys{position:static;transform:none;display:flex;flex-wrap:wrap;justify-content:center;gap:3px 9px;max-width:100%}
body .air-dock .key-line.ad-keys{display:flex}
.air-dock .ad-keys .key-chip{pointer-events:auto;background:none;border:0;color:inherit;font:inherit;padding:0;touch-action:none}
.air-dock .ad-keys .key-chip[data-on] kbd{background:#7ae4cf;color:#06222b}
.air-dock .ad-warn{padding:3px 12px;border-radius:9px;background:#0c2330e6;font-size:12px;color:#ffcf6b;text-align:center}.air-dock .ad-warn[data-bad]{color:#ff8a7b}
.air-dock .ad-warn:empty{display:none}
.air-dock .ad-warn button{pointer-events:auto;margin-left:8px;border:1px solid #ffffff55;border-radius:6px;background:none;color:#fff;font:inherit}
.air-dock.hidden-extra .ad-extra{display:none}
@media(max-width:850px){.air-dock{left:8px;transform:none;width:calc(100vw - var(--rail-width,46px) - 20px);max-width:none}.air-dock .ad-bar{gap:4px 8px;padding:6px}.air-dock .ad-readings{gap:1px 8px}.air-dock .slim-reading b{font-size:15px}.air-dock .ad-dials{gap:3px 2px}.air-dock .gear-dial{width:44px}.air-dock .dial-ring{max-width:36px}.air-dock .dial-figure,.air-dock .gear-dial[data-engine] .dial-figure{font-size:8px;letter-spacing:-.3px}.air-dock .dial-under kbd{display:none}.air-dock .gear-dial[data-dial=airMotor] kbd{display:inline}
body .air-dock .key-line.ad-keys{display:none}}`;
  document.head.appendChild(style);
}
function build(mode){
  if(!root){css();root=make('section',{id:'airDock','aria-label':'Flyets bjælke'});document.body.appendChild(root);mode.game?.bottom?.(root);}
  root.className='air-dock';
  const made=bar(mode);parts=[...made.bar,...made.below];warn=make('div',{class:'ad-warn',role:'status'});
  root.replaceChildren(warn,make('div',{class:'ad-bar sailing-glass glass'},...made.bar.map(p=>p.root)),...made.below.map(p=>p.root));
  if(!made.bar.length)root.children[1].remove();
}
// Every warning stands above the bar, and a crash offers to start again.
let said='';
function warnings(mode,craft,h){
  const list=(craft.readings?.(h,{hard:mode.hard})||[]).filter(([,,cls])=>cls&&!(!mode.s.engineOn&&cls==='warn')).map(([k,v])=>k+': '+v);
  const now=h.crashed?'Havari: '+h.crashed:list.join(' · ');if(now===said&&warn.dataset.for===shown)return;said=now;warn.dataset.for=shown;
  warn.textContent=now;flag(warn,'data-bad',h.crashed||h.stall);
  if(h.crashed){const b=make('button',{type:'button'},'Start forfra (R)');b.onclick=()=>press('KeyR');warn.append(b);}
}
function update(mode,craft,h){
  // Another craft, or the same one begun again, gets a new bar.
  if(shown!==mode.id||parts.state!==mode.s){build(mode);shown=mode.id;parts.state=mode.s;said=null;}
  root.hidden=false;document.body.classList.add('air-dock-on');
  root.classList.toggle('hidden-extra',!!mode.panelHidden);
  for(const part of parts)part.set(h,mode);
  warnings(mode,craft,h);
}
function hide(){if(root)root.hidden=true;shown=null;document.body.classList.remove('air-dock-on');}
global.TackAirDock={update,hide};
})(globalThis);
