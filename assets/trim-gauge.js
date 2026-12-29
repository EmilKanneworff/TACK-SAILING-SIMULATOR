/* The keys + and − for the trim of engines and jets, and the small picture that
   comes up over the two dials while it changes: the engine from the side, the
   angle, and whether the automatic has it. All of it is read from the boat. */
(function(global){
  'use strict';
  const DEG=Math.PI/180,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  let range=null,jet=false,popup=null,last=null,moving=0,way=0;
  const now=()=>global.TackTrim.now,motor=()=>global.SAILING_GAME?.state?.motor;
  const dial=()=>document.querySelector('.craft-mode #gearDials [data-dial=trimIn]');
  // How high the engines go out of the water, or 0: the same rule as the helm's.
  const top=()=>{const p=global.SailingBoats?.get?.(global.SAILING_GAME.state.boatId)?.propulsion?.trim;return p&&p.tilt>p.out?p.tilt:0;};
  const free=m=>{const s=global.SAILING_GAME.state;return Math.abs(m.order||0)<=.3&&s.vx*Math.cos(s.theta)+s.vy*Math.sin(s.theta)<=6;};
  const lifted=m=>!!range&&m.trim/DEG>range.out+.5;
  const why=m=>!top()?'':lifted(m)?'Motoren er vippet op. U sænker den':free(m)?'':'Helt op kræver lavt gas og under 12 knob';

  function build(){
    const p=document.createElement('div');p.className='trim-popup';p.hidden=true;
    p.innerHTML='<div class="trim-gauge"><svg viewBox="0 0 64 64" aria-hidden="true"><path class="sea" d="M0 42h64v22H0z"/><path class="hull" d="M40 16h24v24l-21 3z"/><g><path d="M24 6q1-4 8-4h5q4 1 4 5l-1 12H26zM30 19h8l-2 22h-6zM22 41h19l2 4q-1 5-5 5H24zM31 50h6l-4 8z"/></g></svg><span class="scale"><i class="good"></i><i class="air"></i><b></b></span><span class="read"><strong></strong><small></small></span></div><p></p>';
    document.body.append(p);return p;
  }
  function paint(m){
    const deg=m.trim/DEG,up=lifted(m),most=top(),part=most?72:100;
    const share=d=>d<=range.out||!most?part*clamp((d-range.in)/(range.out-range.in),0,1):part+(100-part)*clamp((d-range.out)/(most-range.out),0,1);
    const $=s=>popup.querySelector(s),good=$('.good'),air=$('.air'),out=!!m.engines?.length&&m.engines.every(e=>(e.wet??1)<.1),reason=why(m);
    $('g').setAttribute('transform','rotate('+(up?28+50*clamp((deg-range.out)/(most-range.out),0,1):clamp(deg*2,-14,28)).toFixed(1)+' 41 20)');
    $('b').style.bottom=share(deg)+'%';
    good.style.bottom=share(range.good[0])+'%';good.style.height=share(range.good[1])-share(range.good[0])+'%';
    air.style.bottom=share(range.air)+'%';air.style.height=share(range.out)-share(range.air)+'%';
    $('strong').textContent=up?'Vippet op':global.TackTrim.text(deg);
    $('small').textContent=out?'Skruen er ude af vandet':(way>0?'▲ op · ':way<0?'▼ ned · ':'')+(m.trimAuto?'Auto':'Manuel');
    $('p').textContent=reason;$('p').hidden=!reason;
    popup.dataset.way=way;popup.classList.toggle('tilts',!!most);popup.classList.toggle('lifted',up);
  }
  // It stands while the player trims, a moment after, and as long as the engines
  // are tilted up. The automatic trims all the time under way, so its own small
  // moves do not bring the picture up: the dial shows them.
  function frame(){
    requestAnimationFrame(frame);
    const at=range&&dial(),m=motor(),t=performance.now();
    if(!at||!m){last=null;if(popup)popup.hidden=true;return;}
    const deg=m.trim/DEG;
    if(last!=null&&Math.abs(deg-last)>.01&&!m.trimAuto){way=Math.sign(deg-last);moving=t;}else if(t-moving>250)way=0;
    last=deg;
    const show=!!at.getClientRects().length&&(moving&&t-moving<1600||!!now().button||!!now().run||lifted(m));
    popup??=build();popup.hidden=!show;if(!show)return;
    paint(m);
    const a=at.getBoundingClientRect(),dock=document.getElementById('sailingDock').getBoundingClientRect();
    popup.style.left=clamp(a.left+a.width-popup.offsetWidth/2,8,innerWidth-popup.offsetWidth-8)+'px';popup.style.bottom=innerHeight-dock.top+8+'px';
  }
  requestAnimationFrame(frame);

  const held=new Map();
  addEventListener('keydown',e=>{
    const push=e.key==='+'?1:e.key==='-'?-1:0;
    if(!push||e.metaKey||e.ctrlKey||e.altKey||!dial()||document.querySelector('.modal-layer:not([hidden])')||e.target.matches?.('input:not([type=range]),select,textarea'))return;
    e.preventDefault();held.set(e.code,push);now().button=push;now().wake();
  });
  const release=code=>{const push=held.get(code);if(!push)return;held.delete(code);if(now().button===push)now().button=0;};
  addEventListener('keyup',e=>release(e.code));
  addEventListener('blur',()=>{for(const code of [...held.keys()])release(code);});
  // The dials tell which range the engines in hand have.
  global.TackTrimGauge={fit(craft,isJet){range={good:[3,8],air:9.5,...craft};jet=isJet;},lifted,why};
})(globalThis);
