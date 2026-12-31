/* Round aircraft instruments painted on a 2D canvas, for any cockpit drawn in
 * the scene: a light aircraft's six-pack and engine gauges, as a Cessna 172's.
 * A craft keeps one canvas as an atlas of cells and paints into it a few
 * times a second; the texture is laid on the dials of its panel.
 *
 * draw(ctx, kind, cx, cy, r, v) paints one instrument centred at (cx, cy) with
 * radius r. v holds the readings in the units the instrument shows:
 *  asi       {knots, arcs:[[from,to,colour]], red, max}  knots outside, mph inside
 *  attitude  {pitch, roll}                               radians
 *  altimeter {feet}
 *  turn      {rate, slip}                                deg/s; slip -1..1 (the ball)
 *  heading   {deg}
 *  vsi       {fpm}
 *  tach      {rpm, green:[from,to], red}
 *  engine    {fuelL, fuelR, capacity, oilT, oilP}        gallons, °F, psi
 *  compass   {deg}                                       the wet compass's card, seen edge on
 *  clock     {seconds}
 */
(function(global){
'use strict';
const PI=Math.PI,TAU=2*PI,clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const COLOURS={green:'#2fae4a',yellow:'#e8c21c',red:'#d6332b',white:'#f2f2ee'};
const FACE='#111416',INK='#f2f2ee',RIM='#2a2e30';

function bezel(ctx,cx,cy,r){
 ctx.save();ctx.fillStyle=RIM;ctx.beginPath();ctx.arc(cx,cy,r*1.08,0,TAU);ctx.fill();
 ctx.fillStyle=FACE;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fill();ctx.restore();
}
// A ring of ticks and numbers: values from..to laid over the angles a0..a1
// (radians, clockwise from twelve o'clock).
function scale(ctx,cx,cy,r,{from,to,a0,a1,major,minor,label=v=>String(v),inner=.78,size=.15,font='bold'}){
 const at=v=>a0+(v-from)/(to-from)*(a1-a0);
 ctx.save();ctx.strokeStyle=INK;ctx.fillStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';
 for(let v=from;v<=to+1e-9;v+=minor){const a=at(v),big=Math.abs((v-from)/major-Math.round((v-from)/major))<1e-6,s=Math.sin(a),c=-Math.cos(a);
  ctx.lineWidth=r*(big?.035:.02);ctx.beginPath();ctx.moveTo(cx+s*r*(big?.82:.88),cy+c*r*(big?.82:.88));ctx.lineTo(cx+s*r*.96,cy+c*r*.96);ctx.stroke();
  if(big&&label(v)!==''){ctx.font=`${font} ${Math.round(r*size)}px Arial`;ctx.fillText(label(v),cx+s*r*inner*.86,cy+c*r*inner*.86);}}
 ctx.restore();return at;
}
function arc(ctx,cx,cy,r,a0,a1,colour,width){
 ctx.save();ctx.strokeStyle=COLOURS[colour]||colour;ctx.lineWidth=width;ctx.beginPath();ctx.arc(cx,cy,r,a0-PI/2,a1-PI/2);ctx.stroke();ctx.restore();
}
function needle(ctx,cx,cy,r,a,{length=.82,width=.05,tail=.18,colour=INK}={}){
 ctx.save();ctx.translate(cx,cy);ctx.rotate(a);ctx.fillStyle=colour;ctx.beginPath();
 ctx.moveTo(-r*width/2,r*tail);ctx.lineTo(-r*width*.35,-r*length*.85);ctx.lineTo(0,-r*length);ctx.lineTo(r*width*.35,-r*length*.85);ctx.lineTo(r*width/2,r*tail);ctx.closePath();ctx.fill();
 ctx.fillStyle='#222';ctx.beginPath();ctx.arc(0,0,r*.07,0,TAU);ctx.fill();ctx.restore();
}
function text(ctx,s,x,y,size,colour=INK,weight='bold'){ctx.save();ctx.fillStyle=colour;ctx.font=`${weight} ${Math.round(size)}px Arial`;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(s,x,y);ctx.restore();}

const KINDS={
 // Knots outside, miles an hour on the inner ring, as a 172P's.
 asi(ctx,cx,cy,r,v){
  const max=v.max||180,a0=.12*PI,a1=1.88*PI;
  const at=v2=>a0+clamp(v2,0,max)/max*(a1-a0);
  for(const [f,t,col] of v.arcs||[])arc(ctx,cx,cy,col==='white'?r*.74:r*.9,at(f),at(t),col,r*(col==='white'?.06:.08));
  if(v.red){const a=at(v.red);ctx.save();ctx.strokeStyle=COLOURS.red;ctx.lineWidth=r*.05;ctx.beginPath();ctx.moveTo(cx+Math.sin(a)*r*.8,cy-Math.cos(a)*r*.8);ctx.lineTo(cx+Math.sin(a)*r*.97,cy-Math.cos(a)*r*.97);ctx.stroke();ctx.restore();}
  scale(ctx,cx,cy,r,{from:0,to:max,a0,a1,major:20,minor:10,inner:.8,size:.14,label:x=>x&&x%20===0?String(x):''});
  // The mph ring inside: the same angles, 1.151 miles an hour to the knot.
  const mph=m=>at(m/1.15078);ctx.save();ctx.fillStyle='#bfc3c4';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`${Math.round(r*.09)}px Arial`;
  for(let m=40;m<=max*1.15;m+=40){const a=mph(m);ctx.fillText(String(m),cx+Math.sin(a)*r*.5,cy-Math.cos(a)*r*.5);}ctx.restore();
  text(ctx,'KNOTS',cx,cy+r*.3,r*.1);text(ctx,'MPH',cx,cy-r*.28,r*.08,'#bfc3c4','normal');
  needle(ctx,cx,cy,r,at(v.knots||0));
 },
 // The sky and the ground on a ball that turns with the roll and slides with the pitch.
 attitude(ctx,cx,cy,r,v){
  const roll=v.roll||0,pitch=clamp(v.pitch||0,-.6,.6),k=r*1.9;
  ctx.save();ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.clip();ctx.translate(cx,cy);ctx.rotate(-roll);ctx.translate(0,pitch*k);
  ctx.fillStyle='#3d8fd6';ctx.fillRect(-2*r,-3*r,4*r,3*r);ctx.fillStyle='#7a4a24';ctx.fillRect(-2*r,0,4*r,3*r);
  ctx.strokeStyle=INK;ctx.lineWidth=r*.03;ctx.beginPath();ctx.moveTo(-2*r,0);ctx.lineTo(2*r,0);ctx.stroke();
  for(const p of [-20,-10,10,20]){const y=-p*PI/180*k,w=r*(Math.abs(p)===10?.25:.4);ctx.lineWidth=r*.02;ctx.beginPath();ctx.moveTo(-w,y);ctx.lineTo(w,y);ctx.stroke();}
  ctx.restore();
  // The bank scale and its pointer, which turns with the sky.
  ctx.save();ctx.translate(cx,cy);ctx.strokeStyle=INK;ctx.lineWidth=r*.03;
  for(const b of [-60,-30,-20,-10,0,10,20,30,60]){const a=b*PI/180,l=b%30===0?.16:.09;ctx.beginPath();ctx.moveTo(Math.sin(a)*r*.98,-Math.cos(a)*r*.98);ctx.lineTo(Math.sin(a)*r*(.98-l),-Math.cos(a)*r*(.98-l));ctx.stroke();}
  ctx.rotate(-roll);ctx.fillStyle='#f28a1a';ctx.beginPath();ctx.moveTo(0,-r*.8);ctx.lineTo(-r*.07,-r*.68);ctx.lineTo(r*.07,-r*.68);ctx.fill();ctx.restore();
  // The little aeroplane, fixed.
  ctx.save();ctx.strokeStyle='#f28a1a';ctx.lineWidth=r*.07;ctx.beginPath();ctx.moveTo(cx-r*.5,cy);ctx.lineTo(cx-r*.17,cy);ctx.lineTo(cx-r*.08,cy+r*.08);ctx.moveTo(cx+r*.5,cy);ctx.lineTo(cx+r*.17,cy);ctx.lineTo(cx+r*.08,cy+r*.08);ctx.stroke();
  ctx.fillStyle='#f28a1a';ctx.beginPath();ctx.arc(cx,cy,r*.05,0,TAU);ctx.fill();ctx.restore();
 },
 altimeter(ctx,cx,cy,r,v){
  const ft=Math.max(-990,v.feet||0);
  scale(ctx,cx,cy,r,{from:0,to:1000,a0:0,a1:TAU,major:100,minor:20,inner:.8,size:.17,label:x=>x<1000?String(x/100):''});
  text(ctx,'ALT',cx,cy-r*.32,r*.1);text(ctx,'FEET',cx,cy+r*.38,r*.08,'#bfc3c4','normal');
  ctx.save();ctx.fillStyle='#000';ctx.fillRect(cx+r*.25,cy-r*.08,r*.3,r*.16);ctx.restore();text(ctx,'1013',cx+r*.4,cy,r*.09,'#e8e8e0','normal');
  needle(ctx,cx,cy,r,(ft/10000)*TAU,{length:.5,width:.11});
  needle(ctx,cx,cy,r,(ft/1000)*TAU,{length:.82,width:.06});
 },
 turn(ctx,cx,cy,r,v){
  text(ctx,'TURN COORDINATOR',cx,cy-r*.55,r*.08,'#bfc3c4','normal');text(ctx,'L',cx-r*.72,cy+r*.18,r*.12);text(ctx,'R',cx+r*.72,cy+r*.18,r*.12);text(ctx,'2 MIN',cx,cy+r*.42,r*.08,'#bfc3c4','normal');
  ctx.save();ctx.strokeStyle=INK;ctx.lineWidth=r*.04;for(const a of [-1,1]){const t=PI/2+a*20*PI/180;ctx.beginPath();ctx.moveTo(cx-a*Math.sin(t)*r*.62,cy+Math.cos(t)*r*.62);ctx.lineTo(cx-a*Math.sin(t)*r*.85,cy+Math.cos(t)*r*.85);ctx.stroke();}
  ctx.beginPath();ctx.moveTo(cx-r*.85,cy);ctx.lineTo(cx-r*.62,cy);ctx.moveTo(cx+r*.62,cy);ctx.lineTo(cx+r*.85,cy);ctx.stroke();ctx.restore();
  // The aeroplane banks 20 degrees at a standard rate turn, three degrees a second.
  ctx.save();ctx.translate(cx,cy);ctx.rotate(clamp((v.rate||0)/3,-2,2)*20*PI/180);ctx.strokeStyle=INK;ctx.lineWidth=r*.07;ctx.beginPath();ctx.moveTo(-r*.6,0);ctx.lineTo(r*.6,0);ctx.stroke();
  ctx.fillStyle=INK;ctx.beginPath();ctx.arc(0,0,r*.1,0,TAU);ctx.fill();ctx.fillRect(-r*.03,-r*.22,r*.06,r*.2);ctx.restore();
  // The ball in its curved glass.
  ctx.save();ctx.fillStyle='#d8d8cc';ctx.beginPath();ctx.ellipse(cx,cy+r*.62,r*.42,r*.1,0,0,TAU);ctx.fill();ctx.fillStyle='#111';ctx.beginPath();ctx.arc(cx+clamp(v.slip||0,-1,1)*r*.34,cy+r*.63,r*.08,0,TAU);ctx.fill();
  ctx.strokeStyle='#111';ctx.lineWidth=r*.015;ctx.beginPath();ctx.moveTo(cx-r*.1,cy+r*.52);ctx.lineTo(cx-r*.1,cy+r*.72);ctx.moveTo(cx+r*.1,cy+r*.52);ctx.lineTo(cx+r*.1,cy+r*.72);ctx.stroke();ctx.restore();
 },
 // The card turns under a fixed aeroplane: the heading stands at the top.
 heading(ctx,cx,cy,r,v){
  const h=(v.deg||0)*PI/180;ctx.save();ctx.translate(cx,cy);ctx.rotate(-h);
  ctx.strokeStyle=INK;ctx.fillStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let d=0;d<360;d+=5){const a=d*PI/180,big=d%30===0,l=d%10===0?.12:.07;ctx.lineWidth=r*(d%10===0?.03:.02);ctx.beginPath();ctx.moveTo(Math.sin(a)*r*.95,-Math.cos(a)*r*.95);ctx.lineTo(Math.sin(a)*r*(.95-l),-Math.cos(a)*r*(.95-l));ctx.stroke();
   if(big){ctx.save();ctx.rotate(a);ctx.font=`bold ${Math.round(r*.16)}px Arial`;ctx.fillText({0:'N',90:'E',180:'S',270:'W'}[d]||String(d/10),0,-r*.66);ctx.restore();}}
  ctx.restore();
  ctx.save();ctx.strokeStyle='#f28a1a';ctx.lineWidth=r*.06;ctx.beginPath();ctx.moveTo(cx,cy-r*.35);ctx.lineTo(cx,cy+r*.3);ctx.moveTo(cx-r*.3,cy-r*.05);ctx.lineTo(cx+r*.3,cy-r*.05);ctx.moveTo(cx-r*.12,cy+r*.25);ctx.lineTo(cx+r*.12,cy+r*.25);ctx.stroke();
  ctx.fillStyle='#f28a1a';ctx.beginPath();ctx.moveTo(cx,cy-r*.98);ctx.lineTo(cx-r*.06,cy-r*.86);ctx.lineTo(cx+r*.06,cy-r*.86);ctx.fill();ctx.restore();
 },
 // Thousands of feet a minute, zero at nine o'clock.
 vsi(ctx,cx,cy,r,v){
  const at=f=>-PI/2+clamp(f,-2000,2000)/2000*(PI*.94);
  ctx.save();ctx.strokeStyle=INK;ctx.fillStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let f=-2000;f<=2000;f+=100){const a=at(f),big=f%500===0;ctx.lineWidth=r*(big?.035:.02);ctx.beginPath();ctx.moveTo(Math.sin(a)*r*(big?.8:.87)+cx,-Math.cos(a)*r*(big?.8:.87)+cy);ctx.lineTo(Math.sin(a)*r*.96+cx,-Math.cos(a)*r*.96+cy);ctx.stroke();
   if(f%500===0){ctx.font=`bold ${Math.round(r*.15)}px Arial`;ctx.fillText(String(Math.abs(f)/100),cx+Math.sin(a)*r*.66,cy-Math.cos(a)*r*.66);}}
  ctx.restore();text(ctx,'UP',cx-r*.15,cy-r*.32,r*.09);text(ctx,'DOWN',cx-r*.15,cy+r*.32,r*.09);text(ctx,'VERTICAL SPEED',cx+r*.18,cy-r*.1,r*.06,'#bfc3c4','normal');text(ctx,'100 FEET PER MIN',cx+r*.18,cy+r*.1,r*.06,'#bfc3c4','normal');
  needle(ctx,cx,cy,r,at(v.fpm||0));
 },
 tach(ctx,cx,cy,r,v){
  const a0=-.75*PI,a1=.75*PI,at=x=>a0+clamp(x,0,35)/35*(a1-a0);
  if(v.green)arc(ctx,cx,cy,r*.9,at(v.green[0]/100),at(v.green[1]/100),'green',r*.08);
  if(v.red){const a=at(v.red/100);ctx.save();ctx.strokeStyle=COLOURS.red;ctx.lineWidth=r*.05;ctx.beginPath();ctx.moveTo(cx+Math.sin(a)*r*.8,cy-Math.cos(a)*r*.8);ctx.lineTo(cx+Math.sin(a)*r*.97,cy-Math.cos(a)*r*.97);ctx.stroke();ctx.restore();}
  scale(ctx,cx,cy,r,{from:0,to:35,a0,a1,major:5,minor:1,inner:.8,size:.15,label:x=>String(x)});
  text(ctx,'RPM',cx,cy+r*.3,r*.1);text(ctx,'X100',cx,cy+r*.45,r*.07,'#bfc3c4','normal');
  const hours=(v.hours||1234.5).toFixed(1).padStart(6,'0');ctx.save();ctx.fillStyle='#000';ctx.fillRect(cx-r*.24,cy-r*.42,r*.48,r*.15);ctx.restore();text(ctx,hours,cx,cy-r*.345,r*.1,'#e8e8e0','normal');
  needle(ctx,cx,cy,r,at((v.rpm||0)/100));
 },
 // Four small gauges in one case: fuel left and right, oil temperature and pressure.
 engine(ctx,cx,cy,r,v){
  const small=(x,y,label,frac,green,unit)=>{
   const a0=-.6*PI,a1=.6*PI,at=f=>a0+clamp(f,0,1)*(a1-a0);ctx.save();ctx.strokeStyle='#555';ctx.lineWidth=r*.02;ctx.beginPath();ctx.arc(x,y+r*.12,r*.34,a0-PI/2,a1-PI/2);ctx.stroke();ctx.restore();
   if(green)arc(ctx,x,y+r*.12,r*.34,at(green[0]),at(green[1]),'green',r*.05);
   text(ctx,label,x,y+r*.24,r*.07,'#bfc3c4','normal');text(ctx,unit,x,y-r*.06,r*.06,'#bfc3c4','normal');
   ctx.save();ctx.translate(x,y+r*.12);ctx.rotate(at(frac));ctx.fillStyle=INK;ctx.fillRect(-r*.015,-r*.34,r*.03,r*.34);ctx.restore();
  };
  const cap=v.capacity||19;
  small(cx-r*.45,cy-r*.45,'FUEL L',(v.fuelL||0)/cap,null,'GAL');small(cx+r*.45,cy-r*.45,'FUEL R',(v.fuelR||0)/cap,null,'GAL');
  small(cx-r*.45,cy+r*.2,'OIL °F',((v.oilT||0)-75)/(245-75),[(100-75)/170,(245-75)/170*.98],'TEMP');small(cx+r*.45,cy+r*.2,'OIL PSI',(v.oilP||0)/115,[60/115,90/115],'PRESS');
 },
 // The wet compass seen from the seat: a drum of headings behind a lubber line.
 compass(ctx,cx,cy,r,v){
  ctx.save();ctx.fillStyle='#0b0c0d';ctx.fillRect(cx-r,cy-r*.6,2*r,1.2*r);ctx.beginPath();ctx.rect(cx-r*.9,cy-r*.5,1.8*r,r);ctx.clip();
  const d=(v.deg||0);ctx.fillStyle=INK;ctx.strokeStyle=INK;ctx.textAlign='center';ctx.textBaseline='middle';
  for(let k=-40;k<=40;k+=5){const h=Math.round(d/5)*5+k,x=cx+(h-d)/40*r*.95;const hh=((h%360)+360)%360;
   ctx.lineWidth=r*.02;ctx.beginPath();ctx.moveTo(x,cy+r*.2);ctx.lineTo(x,cy+r*(hh%10===0?.42:.32));ctx.stroke();
   if(hh%30===0){ctx.font=`bold ${Math.round(r*.3)}px Arial`;ctx.fillText({0:'N',90:'E',180:'S',270:'W'}[hh]||String(hh/10),x,cy-r*.12);}}
  ctx.restore();ctx.save();ctx.strokeStyle='#f28a1a';ctx.lineWidth=r*.04;ctx.beginPath();ctx.moveTo(cx,cy-r*.5);ctx.lineTo(cx,cy+r*.5);ctx.stroke();ctx.restore();
 },
 clock(ctx,cx,cy,r,v){
  scale(ctx,cx,cy,r,{from:0,to:60,a0:0,a1:TAU,major:5,minor:1,inner:.78,size:.15,label:x=>x%15===0&&x<60?String(x/5||12):''});
  const t=v.seconds||0;needle(ctx,cx,cy,r,(t/3600%12)/12*TAU,{length:.5,width:.09});needle(ctx,cx,cy,r,(t/60%60)/60*TAU,{length:.78,width:.06});needle(ctx,cx,cy,r,(t%60)/60*TAU,{length:.85,width:.025,colour:'#d6332b'});
 }
};

function draw(ctx,kind,cx,cy,r,v={}){
 const f=KINDS[kind];if(!f)return false;
 if(kind!=='compass')bezel(ctx,cx,cy,r);
 ctx.save();if(kind!=='compass'){ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.clip();}f(ctx,cx,cy,r,v);ctx.restore();
 // A glint on the glass.
 if(kind!=='compass'){ctx.save();const g=ctx.createLinearGradient(cx-r,cy-r,cx+r,cy+r);g.addColorStop(0,'rgba(255,255,255,.10)');g.addColorStop(.45,'rgba(255,255,255,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(cx,cy,r,0,TAU);ctx.fill();ctx.restore();}
 return true;
}

global.TackGaugeFaces={draw,KINDS:Object.keys(KINDS)};
})(globalThis);
