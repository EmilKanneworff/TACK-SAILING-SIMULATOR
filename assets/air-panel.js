/* The instrument panel for the craft that fly: round gauges with needles, as
 * in a real cockpit, drawn on small canvases. Each craft lists its gauges as
 * data (panel in its TackAirCraft record): which kinds, in which order, and
 * the coloured arcs from its own handbook numbers. The faces are drawn once
 * and kept; each frame only the needles are drawn over them.
 *
 * The kinds read the craft's hud() in the shared units (metres, m/s, radians)
 * and show them as the instruments do: knots, feet, feet a minute, degrees.
 */
(function(global){
'use strict';
const KT=1.943844,FT=3.28084,FPM=196.8504,DEG=180/Math.PI;
const C={face:'#0d0f10',rim:'#2b2f32',mark:'#eef0ec',dim:'#a7aeb0',green:'#35b552',yellow:'#e6c13a',red:'#e0412f',white:'#f2f2ee',
 sky:'#3f7fc2',ground:'#76512e',plane:'#f39a1e',needle:'#f6f6f2',lampOff:'#2a2d2f'};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// Angles on a dial are measured from twelve o'clock, clockwise, in degrees.
const polar=(r,deg)=>{const a=(deg-90)/DEG;return [Math.cos(a)*r,Math.sin(a)*r];};

// What each kind reads, and how its dial is laid out. value(h,s) is what the
// needle shows; face(g,ctx,R) draws the fixed face; hands(g,ctx,R) the needles.
const KINDS={
 asi:{label:'KNOTS',tau:.25,
  value:h=>(h.airspeed??h.speed)*KT,
  angle:(g,v)=>10+clamp(v,0,g.max)/g.max*320,
  face(g,ctx,R){arcs(g,ctx,R);scale(g,ctx,R,0,g.max,g.step||20,(g.step||20)/2);if(g.red)tick(ctx,R,this.angle(g,g.red),.62,C.red,3.2);label(ctx,R,g.label||this.label,.36);},
  hands(g,ctx,R){window_(ctx,R,Math.round(Math.max(0,g.v)*1.852)+' km/t',.58);needle(ctx,R,this.angle(g,g.v),.8);}},
 altimeter:{label:'ALT',tau:.3,
  value:h=>Math.max(0,h.altitude??h.height)*FT,
  face(g,ctx,R){for(let i=0;i<50;i++)tick(ctx,R,i*7.2,i%5?.88:.8,C.mark,i%5?1:2);for(let i=0;i<10;i++)num(ctx,R,String(i),i*36,.66,.2);
   label(ctx,R,'ALT',-.3,.1,-.3);label(ctx,R,'FEET',.32,.1,-.25);
   ctx.fillStyle='#000';ctx.fillRect(R*.3,-R*.09,R*.42,R*.18);ctx.fillStyle=C.white;ctx.font=`${R*.13}px ui-monospace,monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('1013',R*.51,0);},
  hands(g,ctx,R){const v=g.v;needle(ctx,R,(v%10000)/10000*360,.48,R*.07);needle(ctx,R,(v%1000)/1000*360,.82);}},
 vsi:{label:'VERT SPEED',tau:1.1,
  value:h=>h.climb*FPM/1000,
  // Nought at nine o'clock; climb up over the top, sink down below.
  angle:(g,v)=>-90+clamp(v,-g.max,g.max)/g.max*170,
  face(g,ctx,R){for(let v=-g.max;v<=g.max+1e-6;v+=.1){const big=Math.abs(v*2-Math.round(v*2))<1e-6;tick(ctx,R,this.angle(g,v),big?.8:.88,C.mark,big?2:1);}
   for(let v=.5;v<=g.max+1e-6;v+=.5)for(const s of [1,-1])num(ctx,R,String(Math.round(v*10)),this.angle(g,v*s),.64,.17);num(ctx,R,'0',-90,.64,.17);
   label(ctx,R,'UP',-.22,.11,-.3);label(ctx,R,'DOWN',.24,.11,-.3);label(ctx,R,'×100 FT/MIN',.4,.085,.18);},
  hands(g,ctx,R){needle(ctx,R,this.angle(g,g.v),.8);}},
 attitude:{tau:.12,
  value:(h)=>[h.pitch*DEG,h.roll*DEG],
  face(g,ctx,R){},
  hands(g,ctx,R){const [p,r]=g.v,px=R*.028;
   ctx.save();ctx.beginPath();ctx.arc(0,0,R*.9,0,Math.PI*2);ctx.clip();
   ctx.rotate(-r/DEG);ctx.translate(0,p*px);
   ctx.fillStyle=C.sky;ctx.fillRect(-R*2,-R*3,R*4,R*3);ctx.fillStyle=C.ground;ctx.fillRect(-R*2,0,R*4,R*3);
   ctx.strokeStyle=C.white;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-R*2,0);ctx.lineTo(R*2,0);ctx.stroke();
   ctx.lineWidth=1.2;for(const d of [-20,-10,10,20]){const w=R*(Math.abs(d)===10?.22:.32);ctx.beginPath();ctx.moveTo(-w,-d*px);ctx.lineTo(w,-d*px);ctx.stroke();}
   ctx.restore();
   // The roll scale on the rim turns with the horizon; the pointer at the top stays.
   ctx.save();ctx.rotate(-r/DEG);for(const d of [-60,-45,-30,-20,-10,10,20,30,45,60])tick(ctx,R,d,Math.abs(d)%30?.86:.8,C.white,Math.abs(d)%30?1.2:2);
   ctx.fillStyle=C.white;tri(ctx,0,-R*.9,R*.06,1);ctx.restore();
   ctx.fillStyle=C.plane;tri(ctx,0,-R*.78,R*.06,-1);
   ctx.strokeStyle=C.plane;ctx.lineWidth=R*.05;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-R*.42,0);ctx.lineTo(-R*.14,0);ctx.lineTo(-R*.07,R*.07);ctx.moveTo(R*.42,0);ctx.lineTo(R*.14,0);ctx.lineTo(R*.07,R*.07);ctx.stroke();
   ctx.beginPath();ctx.arc(0,0,R*.03,0,Math.PI*2);ctx.fillStyle=C.plane;ctx.fill();}},
 heading:{tau:.2,wrap:true,
  value:h=>(450-h.heading*DEG)%360,
  face(g,ctx,R){},
  hands(g,ctx,R){ctx.save();ctx.rotate(-g.v/DEG);
   for(let d=0;d<360;d+=5)tick(ctx,R,d,d%10?.84:d%30?.8:.76,C.mark,d%30?1:2);
   for(let d=0;d<360;d+=30){const n=({0:'N',90:'E',180:'S',270:'W'})[d]??String(d/10);num(ctx,R,n,d,.6,n.length===1&&isNaN(+n)?.22:.17,true);}
   ctx.restore();
   ctx.fillStyle=C.plane;tri(ctx,0,-R*.93,R*.06,-1);
   ctx.strokeStyle=C.plane;ctx.lineWidth=R*.04;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-R*.25);ctx.lineTo(0,R*.25);ctx.moveTo(-R*.22,-R*.02);ctx.lineTo(R*.22,-R*.02);ctx.moveTo(-R*.09,R*.2);ctx.lineTo(R*.09,R*.2);ctx.stroke();}},
 // Two needles on one dial, engine and rotor, in per cent: joined in flight,
 // split when the engine stops and the rotor turns on by itself.
 dualTach:{label:'RPM',tau:.15,
  value:(h,g)=>[clamp((h.engineRpm??h.rotor)*100*(g.scale||1),0,120),clamp(h.rotor*100*(g.scale||1),0,120)],
  angle:(g,v)=>-135+clamp(v,0,g.max)/g.max*270,
  face(g,ctx,R){arcs(g,ctx,R);scale(g,ctx,R,0,g.max,20,10);label(ctx,R,'ENG',.3,.1,-.22);label(ctx,R,'ROTOR',.3,.1,.26);label(ctx,R,'%',.55,.1);},
  hands(g,ctx,R){needle(ctx,R,this.angle(g,g.v[0]),.82,R*.045,C.white);needle(ctx,R,this.angle(g,g.v[1]),.62,R*.06,C.yellow);}},
 tach:{label:'RPM ×100',tau:.2,
  value:h=>(h.rpm||0)/100,
  angle:(g,v)=>-135+clamp(v,0,g.max)/g.max*270,
  face(g,ctx,R){arcs(g,ctx,R);scale(g,ctx,R,0,g.max,5,1);if(g.red)tick(ctx,R,this.angle(g,g.red),.62,C.red,3.2);label(ctx,R,this.label,.36);},
  hands(g,ctx,R){needle(ctx,R,this.angle(g,g.v),.8);}},
 manifold:{label:'MAN PRESS',tau:.3,
  value:h=>h.manifold??29.9,
  angle:(g,v)=>-135+(clamp(v,g.min,g.max)-g.min)/(g.max-g.min)*270,
  face(g,ctx,R){arcs(g,ctx,R);scale(g,ctx,R,g.min,g.max,5,1);if(g.red)tick(ctx,R,this.angle(g,g.red),.62,C.red,3.2);label(ctx,R,this.label,.34,.1);label(ctx,R,'IN HG',.5,.09);},
  hands(g,ctx,R){needle(ctx,R,this.angle(g,g.v),.8);}},
 // Radar height: the craft over what is right under her, in feet and metres,
 // and which it is, water or land. A real one reads up to 2,500 feet.
 radar:{tau:.15,
  value:h=>[Math.max(0,h.agl??h.height)*FT,(h.overWater??h.surface==='vand')?1:0],
  face(g,ctx,R){label(ctx,R,'RADAR ALT',-.56,.14);label(ctx,R,'FT',-.06,.12,.62);},
  hands(g,ctx,R){const ft=g.v[0],over=ft>2500;digits(ctx,R,over?'----':String(Math.round(ft)),-.06,.42);
   digits(ctx,R,over?'':Math.round(ft/FT)+' m',.3,.2,C.white);label(ctx,R,g.v[1]>.5?'over vand':'over jord',.6,.13);}},
 // The speed over the ground, as a GPS gives it, in knots and km/h.
 gps:{tau:.3,
  value:h=>(h.groundSpeed??h.speed)*KT,
  face(g,ctx,R){label(ctx,R,'GPS FART',-.56,.14);label(ctx,R,'KT',-.06,.12,.62);},
  hands(g,ctx,R){digits(ctx,R,String(Math.round(Math.max(0,g.v))),-.06,.42);digits(ctx,R,Math.round(Math.max(0,g.v)*1.852)+' km/t',.3,.2,C.white);label(ctx,R,'over jord',.6,.13);}},
 // Two needles on one dial, each on its own half, as the small engine gauges:
 // left and right each {label, key, min, max, arcs, red}.
 pair:{tau:.5,
  value:(h,g)=>[+(h[g.left.key]??g.left.min),+(h[g.right.key]??g.right.min)],
  angle:(half,v,side)=>side*(150-(clamp(v,half.min,half.max)-half.min)/(half.max-half.min)*120),
  face(g,ctx,R){for(const [half,side] of [[g.left,-1],[g.right,1]]){
    for(const [from,to,color] of half.arcs||[]){ctx.strokeStyle=C[color]||color;ctx.lineWidth=R*.08;ctx.beginPath();
     const a=(this.angle(half,from,side)-90)/DEG,b=(this.angle(half,to,side)-90)/DEG;ctx.arc(0,0,R*.84,Math.min(a,b),Math.max(a,b));ctx.stroke();}
    for(const v of [half.min,(half.min+half.max)/2,half.max])tick(ctx,R,this.angle(half,v,side),.72,C.mark,1.6);
    if(half.red!=null)tick(ctx,R,this.angle(half,half.red,side),.66,C.red,3);
    label(ctx,R,half.label,.0,.1,side*.45);label(ctx,R,half.unit||'',.16,.085,side*.45);
    num(ctx,R,half.lo??String(half.min),this.angle(half,half.min,side),.56,.12);num(ctx,R,half.hi??String(half.max),this.angle(half,half.max,side),.56,.12);}},
  hands(g,ctx,R){needle(ctx,R,this.angle(g.left,g.v[0],-1),.8,R*.05);needle(ctx,R,this.angle(g.right,g.v[1],1),.8,R*.05);
   ctx.beginPath();ctx.arc(0,0,R*.08,0,Math.PI*2);ctx.fillStyle=C.rim;ctx.fill();}},
 // Turn coordinator: the little plane banks with the rate of turn, the ball
 // shows the slip.
 turn:{tau:.3,
  value:(h)=>[clamp((h.turnRate??0)*DEG/3,-2,2),clamp(h.slip??0,-1,1)],
  face(g,ctx,R){for(const d of [-90,90])tick(ctx,R,d,.8,C.white,2.5);for(const d of [-70,70])tick(ctx,R,d,.8,C.white,2.5);
   label(ctx,R,'L',.62,.14,-.75);label(ctx,R,'R',.62,.14,.75);label(ctx,R,'2 MIN',.78,.09);label(ctx,R,'TURN COORDINATOR',-.42,.075);
   ctx.strokeStyle=C.dim;ctx.lineWidth=R*.12;ctx.lineCap='round';ctx.beginPath();ctx.arc(0,-R*.55,R*1.03,Math.PI*.5-.38,Math.PI*.5+.38);ctx.stroke();},
  hands(g,ctx,R){const [t,b]=g.v;ctx.save();ctx.rotate(t*20/DEG);ctx.strokeStyle=C.white;ctx.lineWidth=R*.05;ctx.lineCap='round';
   ctx.beginPath();ctx.moveTo(-R*.62,0);ctx.lineTo(R*.62,0);ctx.moveTo(0,0);ctx.lineTo(0,-R*.14);ctx.stroke();ctx.beginPath();ctx.arc(0,0,R*.09,0,Math.PI*2);ctx.fillStyle=C.white;ctx.fill();ctx.restore();
   const a=Math.PI*.5-b*.32;ctx.beginPath();ctx.arc(Math.cos(a)*R*1.03,-R*.55+Math.sin(a)*R*1.03,R*.055,0,Math.PI*2);ctx.fillStyle='#111';ctx.fill();}}
};

function arcs(g,ctx,R){for(const [from,to,color] of g.arcs||[]){const k=KINDS[g.kind];ctx.strokeStyle=C[color]||color;ctx.lineWidth=R*.07;ctx.beginPath();
 ctx.arc(0,0,R*.86,(k.angle(g,from)-90)/DEG,(k.angle(g,to)-90)/DEG);ctx.stroke();}}
function scale(g,ctx,R,from,to,major,minor){const k=KINDS[g.kind];
 for(let v=from;v<=to+1e-6;v+=minor){const big=Math.abs(v/major-Math.round(v/major))<1e-6;tick(ctx,R,k.angle(g,v),big?.78:.86,C.mark,big?2:1);if(big)num(ctx,R,String(Math.round(v)),k.angle(g,v),.6,.16);}}
function tick(ctx,R,deg,inner,color,width){const [x0,y0]=polar(R*inner,deg),[x1,y1]=polar(R*.93,deg);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();ctx.moveTo(x0,y0);ctx.lineTo(x1,y1);ctx.stroke();}
function num(ctx,R,text,deg,at,size,upright){const [x,y]=polar(R*at,deg);ctx.save();ctx.translate(x,y);if(upright)ctx.rotate(deg/DEG);ctx.fillStyle=C.mark;ctx.font=`600 ${R*size}px -apple-system,system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,0);ctx.restore();}
function label(ctx,R,text,y,size=.11,x=0){ctx.fillStyle=C.dim;ctx.font=`600 ${R*size}px -apple-system,system-ui,sans-serif`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,R*x,R*y);}
function needle(ctx,R,deg,len,width=R*.05,color=C.needle){ctx.save();ctx.rotate(deg/DEG);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(-width/2,R*.12);ctx.lineTo(-width*.35,-R*len);ctx.lineTo(0,-R*(len+.05));ctx.lineTo(width*.35,-R*len);ctx.lineTo(width/2,R*.12);ctx.closePath();ctx.fill();
 ctx.beginPath();ctx.arc(0,0,R*.07,0,Math.PI*2);ctx.fillStyle='#202325';ctx.fill();ctx.restore();}
// A small dark window with a reading in it, below the middle.
function window_(ctx,R,text,y){ctx.font=`600 ${R*.13}px ui-monospace,monospace`;const w=ctx.measureText(text).width+R*.12;
 ctx.fillStyle='#000';ctx.fillRect(-w/2,R*y-R*.1,w,R*.2);ctx.fillStyle=C.white;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,R*y);}
// A reading in figures, at y below the middle, size of R.
function digits(ctx,R,text,y,size,color=C.white){ctx.fillStyle=color;ctx.font=`600 ${R*size}px ui-monospace,monospace`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,0,R*y);}
function tri(ctx,x,y,s,dir){ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-s,y-dir*s*1.4);ctx.lineTo(x+s,y-dir*s*1.4);ctx.closePath();ctx.fill();}

// One gauge: a canvas, its kept face and its needle's present value.
function gauge(spec,size){
 const k=KINDS[spec.kind];if(!k)return null;
 const g={...spec,k,v:null,canvas:document.createElement('canvas'),face:document.createElement('canvas'),size:0};
 g.canvas.className='air-gauge';g.canvas.title=spec.title||'';
 return g;
}
function layout(g,size){
 const dpr=Math.min(2,global.devicePixelRatio||1),px=Math.round(size*dpr);if(g.size===px)return;g.size=px;
 for(const c of [g.canvas,g.face]){c.width=px;c.height=px;}g.canvas.style.width=g.canvas.style.height=size+'px';
 const ctx=g.face.getContext('2d'),R=px/2;ctx.clearRect(0,0,px,px);ctx.save();ctx.translate(R,R);
 // Bezel, face, then what the kind draws on it.
 ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.fillStyle=C.rim;ctx.fill();
 ctx.beginPath();ctx.arc(0,0,R*.95,0,Math.PI*2);ctx.fillStyle=C.face;ctx.fill();
 const r=R*.95;g.k.face(g,ctx,r);ctx.restore();
}
// Ease the needle towards the reading, as a real one lags a little; the
// heading card goes the short way round.
function ease(g,target,dt){
 const f=1-Math.exp(-dt/(g.k.tau||.2));
 if(g.v==null)return g.v=Array.isArray(target)?[...target]:target;
 if(Array.isArray(target)){for(let i=0;i<target.length;i++)g.v[i]+=(target[i]-g.v[i])*f;return g.v;}
 if(g.k.wrap){const d=((target-g.v+540)%360)-180;return g.v=(g.v+d*f+360)%360;}
 return g.v+=(target-g.v)*f;
}
function paint(g){
 const ctx=g.canvas.getContext('2d'),px=g.size,R=px/2;ctx.clearRect(0,0,px,px);ctx.drawImage(g.face,0,0);
 ctx.save();ctx.translate(R,R);ctx.beginPath();ctx.arc(0,0,R*.95,0,Math.PI*2);ctx.clip();g.k.hands(g,ctx,R*.95);ctx.restore();
 // A glint on the glass.
 ctx.save();ctx.translate(R,R);const gl=ctx.createLinearGradient(-R,-R,R*.2,R*.2);gl.addColorStop(0,'rgba(255,255,255,.10)');gl.addColorStop(.5,'rgba(255,255,255,0)');
 ctx.fillStyle=gl;ctx.beginPath();ctx.arc(0,0,R*.95,0,Math.PI*2);ctx.fill();ctx.restore();
}

// The panel for one craft: its gauges in a row, its warning lamps under them.
function create(host,spec){
 const el=document.createElement('div');el.className='air-gauges';host.appendChild(el);
 // Gauges stand in rows as in the craft's own panel (row in each spec, 0 first).
 const gauges=(spec.gauges||[]).map(s=>gauge(s)).filter(Boolean),rows=[];
 for(const g of gauges){const k=g.row||0;if(!rows[k]){rows[k]=document.createElement('div');rows[k].className='air-row';}rows[k].appendChild(g.canvas);}
 for(const r of rows)if(r)el.appendChild(r);
 const across=Math.max(1,...rows.map(r=>r?r.children.length:0));
 const lamps=document.createElement('div');lamps.className='air-lamps';host.appendChild(lamps);
 const lights=(spec.lights||[]).map(l=>{const b=document.createElement('span');b.className='air-lamp';b.textContent=l.label;b.title=l.title||'';lamps.appendChild(b);return {...l,el:b,on:null};});
 if(!lights.length)lamps.remove();
 const panel={el,gauges,lights,last:0,size:0,
  // The gauges' size follows the screen: smaller on a small one, two rows if need be.
  fit(){const w=global.innerWidth||1200,n=across,size=Math.round(clamp((w-36)/n-10,40,spec.size||92));
   if(size!==panel.size){panel.size=size;for(const g of gauges)layout(g,size);}},
  draw(h,dt,now){
   panel.fit();
   for(const g of gauges){ease(g,g.k.value(h,g),dt);}
   // Needles are painted at most thirty times a second.
   if(now-panel.last<33)return;panel.last=now;
   for(const g of gauges)paint(g);
   for(const l of lights){const on=!!l.when(h);if(on!==l.on){l.on=on;l.el.classList.toggle('on',on);l.el.classList.toggle(l.tone||'amber',true);}}
  }};
 return panel;
}

const CSS=`.air-gauges{display:flex;flex-direction:column;align-items:center;gap:6px;padding:8px 10px;background:linear-gradient(#24282b,#16191b);border-radius:14px 14px 0 0;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.air-row{display:flex;gap:8px;justify-content:center}.air-gauge{border-radius:50%;box-shadow:0 2px 6px rgba(0,0,0,.6)}
.air-lamps{display:flex;gap:6px;justify-content:center;flex-wrap:wrap;padding:5px 8px;background:#16191b}
.air-lamp{font:700 10px/1 ui-monospace,monospace;letter-spacing:.04em;padding:4px 6px;border-radius:3px;background:${C.lampOff};color:#555b5e}
.air-lamp.on.amber{background:#e6a51c;color:#201400;box-shadow:0 0 8px #e6a51c}.air-lamp.on.red{background:#e0412f;color:#fff;box-shadow:0 0 8px #e0412f}.air-lamp.on.green{background:#3fbf5a;color:#002b0c}`;

global.TackAirPanel={create,KINDS,CSS,units:{KT,FT,FPM}};
})(globalThis);
