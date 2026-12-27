/* MIDLERTIDIG: tre forslag til trim-knapperne bag ?trimui=a|b|c. Kun det valgte
   lander. Alt vist kommer fra fysikkens motor.trim og motor.trimAuto. */
(function(global){
  'use strict';
  const mode=new URLSearchParams(location.search).get('trimui');if(!['a','b','c'].includes(mode))return;
  const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  let items=null,range={in:-6,out:14,good:[3,8],air:9.5},jet=false,popup=null,rocker=null,fold=null,opener=null,shutAt=0,last=null,moving=0,way=0,gauges=[];
  const Trim=()=>global.TackTrim,now=()=>Trim().now,motor=()=>global.SAILING_GAME?.state?.motor;
  const active=()=>!!items&&!!items.helm.craft&&items.helm.craft.trim!==false&&!!document.querySelector('.craft-mode')&&!!motor();
  // Om båden kan vippe helt op, og hvornår: samme regel som rattets highest().
  const tilting=()=>{const p=global.SailingBoats?.get?.(global.SAILING_GAME.state.boatId)?.propulsion?.trim;return p&&p.tilt>p.out?p.tilt:0;};
  const speed=()=>{const s=global.SAILING_GAME.state;return s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta);};
  const free=m=>Math.abs(m.order||0)<=.3&&speed()<=6;
  const lifted=m=>m.trim/DEG>range.out+.5;
  const why=m=>{if(!tilting())return '';if(free(m))return lifted(m)?'Motoren er vippet op. J sænker den':'';
    return 'Helt op kræver lavt gas og under 12 knob';};
  const out=m=>!!m.engines?.length&&Math.max(...m.engines.map(e=>e.wet??1))<.1;
  const el=(tag,cls,html)=>{const n=document.createElement(tag);n.className=cls;if(html!=null)n.innerHTML=html;if(tag==='button')n.type='button';return n;};

  // Motoren set fra siden og en lodret skala over vinklen.
  function gauge(){
    const root=el('div','tu-gauge','<svg class="tu-motor" viewBox="0 0 64 64" aria-hidden="true"><path class="sea" d="M0 42h64v22H0z"/><path class="hull" d="M40 16h24v24l-21 3z"/><g><path d="M24 6q1-4 8-4h5q4 1 4 5l-1 12H26zM30 19h8l-2 22h-6zM22 41h19l2 4q-1 5-5 5H24zM31 50h6l-4 8z"/></g></svg><span class="tu-scale"><i class="good"></i><i class="air"></i><b></b></span><span class="tu-read"><strong></strong><small></small></span>');
    gauges.push(root);return root;
  }
  function paint(root,m){
    const deg=m.trim/DEG,up=lifted(m),top=tilting(),part=top?72:100,
      share=d=>d<=range.out||!top?part*clamp((d-range.in)/(range.out-range.in),0,1):part+(100-part)*clamp((d-range.out)/(top-range.out),0,1);
    root.querySelector('g').setAttribute('transform','rotate('+(up?28+50*clamp((deg-range.out)/(top-range.out),0,1):clamp(deg*2,-14,28)).toFixed(1)+' 41 20)');
    root.querySelector('b').style.bottom=share(deg)+'%';
    const good=root.querySelector('.good'),air=root.querySelector('.air');good.style.bottom=share(range.good[0])+'%';good.style.height=share(range.good[1])-share(range.good[0])+'%';air.style.bottom=share(range.air)+'%';air.style.height=share(range.out)-share(range.air)+'%';root.classList.toggle('tilts',!!top);root.classList.toggle('lifted',up);
    root.querySelector('strong').textContent=up?'Vippet op':Trim().text(deg);
    root.querySelector('small').textContent=out(m)?'Skruen er ude af vandet':(way>0?'▲ op · ':way<0?'▼ ned · ':'')+(m.trimAuto?'Auto':'Manuel');
    root.dataset.way=way;root.classList.toggle('manual',!m.trimAuto);
  }
  const holdButton=(dir,label,key)=>{const b=el('button','tu-hold tu-'+(dir>0?'up':'down'),'<span>'+(dir>0?'▲':'▼')+' '+label+'</span><kbd>'+key+'</kbd>');b.setAttribute('aria-label',label+'. Hold nede ('+key+')');Trim().hold(b,dir);b.oncontextmenu=e=>e.preventDefault();return b;};
  const autoButton=()=>{const b=el('button','tu-auto','<span>Auto</span><kbd>O</kbd>');b.title='Auto-trim til og fra (O)';b.onclick=()=>{items.helm.toggle('trimAuto');now().wake();};return b;};

  // Hele vejen med ét tryk: helt op af vandet, og ned igen.
  const travelButton=(dir,label,key)=>{const b=el('button','tu-travel','<span>'+label+'</span><kbd>'+key+'</kbd>');b.dataset.dir=dir;b.onclick=()=>{now().travel(dir);};return b;};
  const reason=()=>el('p','tu-why');
  function content(){
    const box=el('div','tu-fold');box.dataset.tu='fold';
    const g=gauge(),all=el('div','tu-all');
    all.append(travelButton(1,jet?'Helt op':'Løft helt op af vandet','U'),travelButton(-1,jet?'Helt ned':'Sænk helt','J'));
    const keys=el('div','tu-stack');keys.append(holdButton(1,'Trim op','+'),autoButton(),holdButton(-1,'Trim ned','−'));
    box.append(g,keys,all,reason());return box;
  }
  function openFold(button,pinned){
    opener=button;fold=content();items.panel.layout.open(button,jet?'Trim af vandstrålen':'Trim af motorerne',fold);shutAt=pinned?0:performance.now()+2600;
  }

  // ---- The dials ---------------------------------------------------------------
  function dials(owner,craft,base){
    items=owner;jet=craft.trim?.kind==='jet';range={in:-6,out:14,good:[3,8],air:9.5,...craft.trim};
    if(!base.length)return base;
    if(mode==='c')return [];
    const [down,up,auto]=base;
    const lift={id:'trimLift',name:'Vip',key:'U',icon:'trimOut',press:()=>{const m=motor();now().travel(lifted(m)||now().run>0?-1:1);},
      read:c=>{const m=c.s.motor||{trim:0},high=lifted(m);return {on:high||now().run>0,busy:!!now().run,figure:high?'Oppe':'',value:high?1:0,text:why(m)||(high?'Vippet op. Tryk for at sænke':'Vip motoren helt op af vandet')};}};
    if(mode==='a')return [{...down,name:'Ned',key:'−',about:'Trim ned: stævnen kommer ned. Hold − nede'},{...up,name:'Op',key:'+',about:'Trim op: stævnen løfter sig. Hold + nede'},lift,{...auto,name:'Auto'}];
    return [{id:'trimOut',name:'Trim',key:'+ −',icon:'trimOut',about:'Trim op og ned (tasterne + og −)',press:button=>{if(fold&&fold.isConnected&&!items.panel.layout.folded.hidden){items.panel.layout.close();return;}openFold(button,true);},
      read:c=>({...up.read(c),text:undefined,on:!!now().button||!!now().run})}];
  }

  // ---- Every frame ---------------------------------------------------------------
  function frame(){
    requestAnimationFrame(frame);
    const on=active(),m=motor(),t=performance.now();
    if(mode==='c'&&on&&!rocker?.isConnected){
      rocker=el('div','tu-rocker');
      const side=el('div','tu-side');side.append(travelButton(1,jet?'Helt op':'Løft op','U'),holdButton(1,'Op','+'),holdButton(-1,'Ned','−'),travelButton(-1,jet?'Helt ned':'Sænk','J'),autoButton());
      rocker.append(el('b','tu-title',jet?'Trim af strålen':'Trim af motorerne'),gauge(),side,reason());document.body.append(rocker);
    }
    if(rocker){const dock=document.getElementById('sailingDock').getBoundingClientRect();rocker.hidden=!on||!dock.height;rocker.style.bottom=innerHeight-dock.top+8+'px';rocker.style.left=Math.max(8,dock.left)+'px';}
    if(!on){last=null;if(popup)popup.hidden=true;return;}
    const deg=m.trim/DEG;
    if(last!=null&&Math.abs(deg-last)>.01){way=Math.sign(deg-last);moving=t;}else if(t-moving>250)way=0;
    last=deg;
    if(mode==='a'){
      popup??=(()=>{const p=el('div','tu-popup');p.append(gauge(),reason());document.body.append(p);return p;})();
      const anchor=document.querySelector('#gearDials [data-dial=trimIn]'),show=anchor&&anchor.getClientRects().length&&(t-moving<1600&&moving||now().button||now().run||lifted(m));
      popup.hidden=!show;
      if(show){const a=anchor.getBoundingClientRect(),dock=document.getElementById('sailingDock').getBoundingClientRect();popup.style.left=clamp(a.left+a.width-popup.offsetWidth/2,8,innerWidth-popup.offsetWidth-8)+'px';popup.style.bottom=innerHeight-dock.top+8+'px';}
    }
    if(mode==='b'){
      const button=document.querySelector('#gearDials [data-dial=trimOut]'),open=fold?.isConnected&&!items.panel.layout.folded.hidden;
      if(open&&shutAt){if(now().button||now().run)shutAt=t+2600;else if(t>shutAt)items.panel.layout.close();}
      if(!open&&button&&(now().button||now().run))openFold(button,false);
    }
    gauges=gauges.filter(g=>g.isConnected);
    for(const g of gauges)paint(g,m);
    for(const p of document.querySelectorAll('.tu-why')){const text=why(m);if(p.textContent!==text)p.textContent=text;p.hidden=!text;}
    for(const b of document.querySelectorAll('.tu-travel')){const dir=+b.dataset.dir;b.classList.toggle('input-active',now().run===dir);b.classList.toggle('tu-off',dir>0&&!!tilting()&&!free(m));}
    for(const b of document.querySelectorAll('.tu-auto'))b.setAttribute('aria-pressed',String(!!m.trimAuto));
    for(const b of document.querySelectorAll('.tu-hold'))b.classList.toggle('input-active',Math.sign(now().button||now().run)===(b.classList.contains('tu-up')?1:-1));
  }
  requestAnimationFrame(frame);

  // ---- The keys + and − -----------------------------------------------------------
  const held=new Map();
  addEventListener('keydown',e=>{
    const dir=e.key==='+'?1:e.key==='-'?-1:0;
    if(!dir||e.metaKey||e.ctrlKey||e.altKey||!active()||!items.panel.api.ready()||e.target.matches?.('input:not([type=range]),select,textarea'))return;
    e.preventDefault();held.set(e.code,dir);now().button=dir;now().wake();
  });
  const release=code=>{const dir=held.get(code);if(!dir)return;held.delete(code);if(now().button===dir)now().button=0;};
  addEventListener('keyup',e=>release(e.code));
  addEventListener('blur',()=>{for(const code of [...held.keys()])release(code);});
  document.head.append(Object.assign(document.createElement('link'),{rel:'stylesheet',href:'assets/trim-ui.css'}));
  global.TackTrimUI={dials};
})(globalThis);
