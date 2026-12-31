/* Crash log. Loaded before everything else, so it also sees errors while the
 * game starts. Every fault is written to localStorage at once, and the game
 * writes a short pulse every two seconds, so a tab that is killed, frozen for
 * good or out of memory is still found and written down at the next start.
 *
 * TackCrashLog.record(kind, error|text, extra)  write a fault
 * TackCrashLog.action(name, detail)             one of the last 30 actions
 * TackCrashLog.context(fn)                      what the game is doing now
 * TackCrashLog.show()                           the log as a panel
 */
(function(root){
  'use strict';
  const KEY='tack.crashlog.v1',LIVE='tack.crashlog.live.',MAX=60,ACTIONS=30,PULSE_MS=2000,FREEZE_MS=1000,NOTICE_MS=2000,MAX_FREEZES=30;
  const LABEL={error:'Fejl',promise:'Fejl i baggrunden',worker:'Fejl i baggrundstråd',resource:'Fil kunne ikke hentes',fatal:'Spillet stoppede',
    freeze:'Spillet frøs',exit:'Spillet sluttede uventet','graphics-lost':'Grafikkortet mistede forbindelsen','graphics-restored':'Grafikken kom tilbage',
    black:'Sort skærm','not-a-number':'Ugyldigt tal i fysikken',restored:'Båden sat tilbage',contained:'En del af spillet fejlede',console:'Fejl skrevet i konsollen',
    memory:'Hukommelsen er ved at slippe op',lowered:'Grafikken blev sat ned'};
  const QUALITY={auto:'Auto',minimum:'Lavest',low:'Lav',balanced:'Mellem',high:'Høj',ultra:'Ultra'};
  const SERIOUS=new Set(['error','promise','worker','fatal','exit','black','not-a-number','contained','graphics-lost','freeze']);

  const memoryStore=new Map();
  const store={
    get(k){try{return root.localStorage.getItem(k);}catch{return memoryStore.get(k)??null;}},
    set(k,v){try{root.localStorage.setItem(k,v);return true;}catch{memoryStore.set(k,v);return false;}},
    remove(k){try{root.localStorage.removeItem(k);}catch{}memoryStore.delete(k);},
    keys(){try{return Object.keys(root.localStorage);}catch{return [...memoryStore.keys()];}}
  };
  const parse=t=>{try{return JSON.parse(t);}catch{return null;}};
  const session=Date.now().toString(36)+Math.random().toString(36).slice(2,6);
  const started=Date.now();
  let entries=Array.isArray(parse(store.get(KEY)))?parse(store.get(KEY)):[];
  const actions=[],listeners=new Set();
  let contextFn=null,lastWrite=0,pending=false;

  function short(v,n=600){v=String(v??'');return v.length>n?v.slice(0,n)+'…':v;}
  // File and line from the error itself, or from the first line of its stack that points into the game.
  function whereOf(error,file,line,column){
    if(file)return {file:short(String(file).replace(/^.*\/(assets\/)/,'$1').replace(/^https?:\/\/[^/]+\//,''),200),line:line||0,column:column||0};
    const stack=String(error?.stack||'');
    const m=stack.match(/((?:assets\/)?[\w.\-/]+\.(?:js|html))(?:\?[^:)]*)?:(\d+):(\d+)/);
    return m?{file:m[1].replace(/^.*\/(assets\/)/,'$1'),line:+m[2],column:+m[3]}:{file:'',line:0,column:0};
  }
  function memory(){
    const m=root.performance?.memory;
    return m?{usedMB:Math.round(m.usedJSHeapSize/1048576),limitMB:Math.round(m.jsHeapSizeLimit/1048576)}:null;
  }
  // Sailors in the room, oneself included.
  function players(){
    try{const f=root.FriVindLobby?.fleet;return f&&(f.inWorld||f.session)?Math.max(1,f.players.length):1;}catch{return 1;}
  }
  function snapshot(){
    let game=null;
    try{game=contextFn?contextFn():null;}catch(e){game={unreadable:short(e?.message||e,200)};}
    return {game,players:players(),memory:memory(),visible:root.document?root.document.visibilityState:'',window:root.innerWidth?root.innerWidth+'×'+root.innerHeight:'',runningFor:Math.round((Date.now()-started)/1000)};
  }
  function save(force){
    const now=Date.now();
    if(!force&&now-lastWrite<250){
      if(!pending){pending=true;setTimeout(()=>{pending=false;save(true);},260);}
      return;
    }
    lastWrite=now;
    // Many short freezes must not push the errors out of the log.
    let spare=entries.filter(e=>e.kind==='freeze').length-MAX_FREEZES;
    if(spare>0)entries=entries.filter(e=>e.kind!=='freeze'||spare--<=0);
    if(entries.length>MAX)entries=entries.slice(-MAX);
    let text=JSON.stringify(entries);
    // A full store must not take the log with it: drop the oldest until it fits.
    while(!store.set(KEY,text)&&entries.length>5){entries=entries.slice(Math.ceil(entries.length/4));text=JSON.stringify(entries);}
  }
  function record(kind,error,extra){
    const message=short(error&&typeof error==='object'&&'message' in error?error.message:error,800);
    const last=entries[entries.length-1];
    // The same fault in every picture is one entry that counts, not sixty entries a second.
    if(last&&kind!=='freeze'&&last.kind===kind&&last.message===message&&last.session===session&&Date.now()-Date.parse(last.lastAt||last.time)<60000){
      last.repeat=(last.repeat||1)+1;last.lastAt=new Date().toISOString();save(false);
      return last;
    }
    const where=whereOf(error,extra?.file,extra?.line,extra?.column);
    const entry={id:session+'-'+entries.length,session,time:new Date().toISOString(),kind,label:LABEL[kind]||kind,message,...where,
      stack:short(error?.stack||'',1500),...snapshot(),actions:actions.slice(-ACTIONS),
      version:root.document?.querySelector?.('meta[name="fri-vind-revision"]')?.content||'lokal'};
    if(extra){for(const [k,v] of Object.entries(extra))if(!['file','line','column'].includes(k))entry[k]=v;}
    entries.push(entry);save(SERIOUS.has(kind));
    for(const f of listeners){try{f(entry);}catch{}}
    return entry;
  }
  function action(name,detail){
    const row={t:+((Date.now()-started)/1000).toFixed(1),name:short(name,60)};
    if(detail!==undefined&&detail!=='')row.detail=short(detail,120);
    const last=actions[actions.length-1];
    if(last&&last.name===row.name&&last.detail===row.detail&&row.t-last.t<1){last.times=(last.times||1)+1;last.t=row.t;return;}
    actions.push(row);if(actions.length>ACTIONS)actions.shift();
  }

  // The pulse. If the game is gone without saying goodbye, the next start finds the last pulse.
  function pulse(){store.set(LIVE+session,JSON.stringify({session,at:Date.now(),started,...snapshot(),actions:actions.slice(-ACTIONS)}));}
  function goodbye(){store.remove(LIVE+session);}
  function findLostSessions(){
    for(const k of store.keys()){
      if(!k.startsWith(LIVE)||k===LIVE+session)continue;
      const p=parse(store.get(k));
      // Another open tab is still pulsing; leave it alone.
      if(p&&Date.now()-p.at<PULSE_MS*4)continue;
      store.remove(k);
      if(!p)continue;
      entries.push({id:p.session+'-exit',session:p.session,time:new Date(p.at).toISOString(),kind:'exit',label:LABEL.exit,
        message:'Spillet blev ikke lukket normalt. Fanen kan være lukket under et frys, browseren kan have lukket den, eller hukommelsen slap op. Tallene er fra de sidste sekunder.',
        file:'',line:0,column:0,game:p.game,memory:p.memory,visible:p.visible,window:p.window,runningFor:Math.round((p.at-p.started)/1000),actions:p.actions||[],foundAt:new Date().toISOString()});
    }
    save(true);
  }

  // A picture that comes more than a second late while the tab is in front is a
  // freeze. What can change the cost of a picture is counted at every picture
  // (a few reads, nothing made), so the log can say what was new when it stood.
  let lastFrame=0,wasVisible=true,shaders=0,boats=0,models=0,scripts=[];
  function watchFrames(t){
    const visible=root.document.visibilityState==='visible';
    const fleet=root.FriVindLobby?.fleet;
    const nowShaders=root.SAILING_GAME?.scene?.renderer?.info?.programs?.length||0,nowBoats=fleet?.boats.size||0,nowModels=fleet?.actors.size||0;
    if(nowShaders>shaders)action('shadere oversat',shaders+' → '+nowShaders);
    if(nowBoats!==boats)action('andre både i rummet',boats+' → '+nowBoats);
    if(nowModels!==models)action('andre bådmodeller',models+' → '+nowModels);
    if(lastFrame&&visible&&wasVisible&&t-lastFrame>FREEZE_MS){
      const seconds=+((t-lastFrame)/1000).toFixed(1);
      record('freeze',`Billedet stod stille i ${seconds.toFixed(1)} sekunder.`,{seconds,
        during:{shaders:[shaders,nowShaders],boats:[boats,nowBoats],models:[models,nowModels],scripts}});
    }
    shaders=nowShaders;boats=nowBoats;models=nowModels;if(scripts.length)scripts=[];
    lastFrame=t;wasVisible=visible;root.requestAnimationFrame(watchFrames);
  }

  function watchWorker(worker,name){
    if(!worker?.addEventListener)return worker;
    worker.addEventListener('error',e=>record('worker',e.message||'Baggrundstråden stoppede',{file:e.filename,line:e.lineno,column:e.colno,worker:name}));
    worker.addEventListener('messageerror',()=>record('worker','En besked fra baggrundstråden kunne ikke læses',{worker:name}));
    return worker;
  }

  function attach(){
    const w=root;
    w.addEventListener('error',e=>{
      const t=e.target;
      if(t&&t!==w&&(t.src||t.href)){record('resource',`Kunne ikke hente ${t.tagName?.toLowerCase()} ${short(t.src||t.href,200)}`);return;}
      if(!e.error&&/ResizeObserver loop/.test(e.message||''))return;
      record('error',e.error||e.message,{file:e.filename,line:e.lineno,column:e.colno});
    },true);
    w.addEventListener('unhandledrejection',e=>record('promise',e.reason instanceof Error?e.reason:short(e.reason?.message||e.reason||'Afvist uden grund')));
    w.document.addEventListener('webglcontextlost',()=>record('graphics-lost','WebGL context lost: browseren tog grafikkortet fra spillet.'),true);
    w.document.addEventListener('webglcontextrestored',()=>record('graphics-restored','Grafikkortet er tilbage, og grafikken er indlæst igen.'),true);
    // The last 30 things the player did.
    w.addEventListener('keydown',e=>{if(!e.repeat)action('tast',e.code||e.key);},true);
    w.addEventListener('pointerdown',e=>{
      const b=e.target?.closest?.('button,[data-boat],select,input,a,canvas');
      if(!b)return;
      action(b.tagName==='CANVAS'?'klik i havet':'klik',b.dataset?.boat||b.id||b.getAttribute('aria-label')||short(b.textContent,40));
    },true);
    w.addEventListener('change',e=>{const t=e.target;if(t?.id)action('valg',t.id+'='+(t.type==='checkbox'?t.checked:t.value));},true);
    w.addEventListener('resize',()=>action('vindue',w.innerWidth+'×'+w.innerHeight));
    w.document.addEventListener('visibilitychange',()=>{action(w.document.hidden?'fane skjult':'fane tilbage');if(!w.document.hidden)lastFrame=0;});
    w.addEventListener('pagehide',goodbye);
    // A file of code fetched while playing can hold up a picture.
    w.document.addEventListener('load',e=>{
      const t=e.target;if(t?.tagName!=='SCRIPT'||w.document.readyState!=='complete')return;
      const name=short(String(t.src).split('?')[0].split('/').pop(),60);
      scripts.push(name);action('script indlæst',name);
    },true);
    const oldError=w.console?.error;
    if(oldError)w.console.error=function(...args){
      try{const e=args.find(a=>a instanceof Error);record('console',e||args.map(a=>typeof a==='string'?a:a?.message||'').join(' ').trim()||'console.error');}catch{}
      return oldError.apply(this,args);
    };
    findLostSessions();pulse();setInterval(pulse,PULSE_MS);
    w.requestAnimationFrame(watchFrames);
  }

  // The log as a panel, opened from Indstillinger → Om spillet, or with ?crashlog in the address.
  const KIND_TEXT=e=>e.label||LABEL[e.kind]||e.kind;
  function describe(e){
    const g=e.game||{},parts=[];
    if(g.boat)parts.push('Båd: '+g.boat);
    if(g.place)parts.push('Sted: '+g.place);
    if(g.wind)parts.push('Vind: '+g.wind);
    if(g.quality)parts.push('Grafik: '+String(g.quality).replace(/[a-z]+/g,id=>QUALITY[id]||id));
    if(e.players)parts.push('Spillere: '+e.players);
    if(g.fps!=null)parts.push('FPS: '+g.fps);
    if(e.memory)parts.push(`Hukommelse: ${e.memory.usedMB} MB af ${e.memory.limitMB} MB`);
    if(g.gpu)parts.push('Grafikkort: '+g.gpu);
    if(g.mode)parts.push('Tilstand: '+g.mode);
    return parts.join(' · ');
  }
  function happened(e){
    const d=e.during;if(!d)return '';
    const change=(name,[a,b])=>a===b?`${name}: ${b} (uændret)`:`${name}: ${a} → ${b}`;
    return 'Under fryset: '+[change('oversatte shadere',d.shaders),change('andre både',d.boats),change('andre bådmodeller',d.models),
      'nye scripts: '+(d.scripts.join(', ')||'ingen')].join(' · ');
  }
  function show(){
    const d=root.document;let layer=d.getElementById('crashLog');
    if(!layer){
      layer=d.createElement('section');layer.id='crashLog';layer.className='modal-layer';layer.setAttribute('role','dialog');layer.setAttribute('aria-label','Crashlog');
      layer.innerHTML='<div class="modal crash-log"><button class="close" data-close-crashlog aria-label="Luk crashlog">×</button><div class="eyebrow">GEMT I BROWSEREN · OVERLEVER ET CRASH</div><h2>Crashlog</h2>'
        +'<p class="crash-log-help">Her står alle fejl, frys og tab af grafikkortet, nyeste øverst, med de sidste 30 handlinger før hver. Send filen til udvikleren, hvis spillet har crashet.</p>'
        +'<div class="crash-log-buttons"><button type="button" class="text-button" data-crashlog-download>Hent som fil</button><button type="button" class="text-button" data-crashlog-copy>Kopiér</button><button type="button" class="text-button" data-crashlog-clear>Ryd loggen</button></div>'
        +'<div class="crash-log-list"></div></div>';
      d.body.appendChild(layer);
      const style=d.createElement('style');
      style.textContent='#crashLog .crash-log{max-width:min(760px,94vw);max-height:86vh;overflow:auto}#crashLog .crash-log-list>details{border-top:1px solid rgba(255,255,255,.15);padding:.5em 0}#crashLog summary{cursor:pointer}#crashLog .crash-when{opacity:.7;font-size:.85em}#crashLog pre{white-space:pre-wrap;font-size:.78em;max-height:16em;overflow:auto;background:rgba(0,0,0,.25);padding:.5em;border-radius:6px}#crashLog .crash-log-buttons{display:flex;gap:.5em;flex-wrap:wrap}#crashLogNotice{position:fixed;left:50%;bottom:5.5em;transform:translateX(-50%);z-index:80;padding:.55em .9em;border-radius:10px;background:#5a2420;color:#fff3ee;font-size:.9em;box-shadow:0 4px 18px rgba(0,0,0,.35)}#crashLogNotice button{margin-left:.6em;background:none;border:1px solid currentColor;color:inherit;border-radius:6px;padding:.1em .5em}';
      d.head.appendChild(style);
      layer.addEventListener('click',ev=>{
        const t=ev.target;
        if(t===layer||t.closest('[data-close-crashlog]'))layer.hidden=true;
        else if(t.closest('[data-crashlog-download]'))download();
        else if(t.closest('[data-crashlog-copy]'))root.navigator.clipboard?.writeText(JSON.stringify(entries,null,1)).catch(()=>{});
        else if(t.closest('[data-crashlog-clear]')){entries=[];save(true);fill(layer);}
      });
    }
    fill(layer);layer.hidden=false;
  }
  function fill(layer){
    const list=layer.querySelector('.crash-log-list');list.textContent='';
    if(!entries.length){list.textContent='Ingen fejl er gemt.';return;}
    for(const e of [...entries].reverse()){
      const item=root.document.createElement('details'),head=root.document.createElement('summary'),body=root.document.createElement('pre');
      const when=new Date(e.time).toLocaleString('da-DK');
      head.innerHTML='<b></b> <span class="crash-when"></span><br><span></span>';
      head.children[0].textContent=KIND_TEXT(e)+(e.repeat>1?` (${e.repeat} gange)`:'');
      head.children[1].textContent=when;head.children[3].textContent=e.message;
      body.textContent=[e.file?`Fil: ${e.file}${e.line?' linje '+e.line:''}`:'',describe(e),happened(e),e.stack?'\n'+e.stack:'',
        '\nDe sidste handlinger:\n'+(e.actions||[]).map(a=>`${a.t} s  ${a.name}${a.detail?' '+a.detail:''}${a.times>1?' ×'+a.times:''}`).join('\n')].filter(Boolean).join('\n');
      item.append(head,body);list.appendChild(item);
    }
  }
  function download(){
    const blob=new Blob([JSON.stringify(entries,null,1)],{type:'application/json'}),a=root.document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='tack-crashlog-'+new Date().toISOString().slice(0,19).replace(/[:T]/g,'-')+'.json';
    root.document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }
  // A fault the game lives through is still shown, small and for a few seconds, so nothing is hidden.
  let noticeTimer=0;
  function notice(entry){
    if(!SERIOUS.has(entry.kind)||(entry.kind==='freeze'&&entry.seconds<=NOTICE_MS/1000)||entry.kind==='exit'||entry.repeat>1||!root.document?.body)return;
    const d=root.document;let n=d.getElementById('crashLogNotice');
    if(!n){n=d.createElement('div');n.id='crashLogNotice';n.setAttribute('role','status');n.innerHTML='<span></span><button type="button">Vis</button>';n.querySelector('button').onclick=()=>{n.hidden=true;show();};d.body.appendChild(n);}
    n.firstChild.textContent=KIND_TEXT(entry)+' · gemt i crashloggen';n.hidden=false;
    clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{n.hidden=true;},7000);
  }

  const api={
    record,action,watchWorker,show,download,
    context(fn){contextFn=fn;},
    entries:()=>entries.slice(),
    actions:()=>actions.slice(),
    clear(){entries=[];save(true);},
    onRecord(f){listeners.add(f);return ()=>listeners.delete(f);},
    session,
    // Small helper for code that may break without taking the game with it.
    guard(name,f){return function(...args){try{return f.apply(this,args);}catch(e){record('contained',e,{part:name});}};}
  };
  root.TackCrashLog=api;
  if(root.window===root&&root.document){
    attach();listeners.add(notice);
    if(/[?&]crashlog\b/.test(root.location?.search||''))root.addEventListener('DOMContentLoaded',show);
  }
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
