/* What the sails are made of and how they are sewn. Every painter fills a
   canvas that runs from luff to leech and from head (top) to foot. */
(function(root){
'use strict';
const TAU=Math.PI*2,mix=(a,b,t)=>a+(b-a)*t;
function line(q,points){q.beginPath();points.forEach(([x,y],i)=>i?q.lineTo(x,y):q.moveTo(x,y));q.stroke();}
function shape(q,points){q.beginPath();points.forEach(([x,y],i)=>i?q.lineTo(x,y):q.moveTo(x,y));q.closePath();}
// Even cloth is never quite even: broad, faint differences between the panels.
function mottle(q,strength){
  const {width:w,height:h}=q.canvas;let seed=71;const next=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<70;i++){
    const x=next()*w,y=next()*h,r=(.10+.22*next())*w,dark=next()<.5,g=q.createRadialGradient(x,y,0,x,y,r);
    g.addColorStop(0,(dark?'rgba(40,46,48,':'rgba(255,253,244,')+(strength*next()).toFixed(3)+')');g.addColorStop(1,dark?'rgba(40,46,48,0)':'rgba(255,253,244,0)');
    q.fillStyle=g;q.fillRect(x-r,y-r,2*r,2*r);
  }
}
// White laminate cut in gores. Seams fan out of each corner, and the fans from
// tack and clew meet on one upright seam, so they form nested chevrons.
function radial(q,{tone='#f3f4f4',seam='rgba(92,101,110,.42)',sun=null}={}){
  const {width:w,height:h}=q.canvas,X=u=>w*u,Y=v=>h*(1-v),mid=.44,top=.60;
  q.fillStyle=tone;q.fillRect(0,0,w,h);
  const upper=[0,.15,.30,mid,.58,.72,.86,1],join=u=>top-.13*Math.abs(u-mid)/(u<mid?mid:1-mid);
  const gores=[];
  for(let i=1;i<upper.length;i++){const a=upper[i-1],b=upper[i];gores.push([[X(a),0],[X(b),0],[X(b),Y(join(b))],[X(a),Y(join(a))]]);}
  const spine=[0,.13,.24,.345,.445,.53,top];
  for(const side of [0,1]){
    const nodes=[...spine.map(v=>[X(mid),Y(v)]),...(side?[.58,.72,.86,1]:[.30,.15,0]).map(u=>[X(u),Y(join(u))])];
    for(let i=1;i<nodes.length;i++)gores.push([[X(side),h],nodes[i-1],nodes[i]]);
  }
  gores.forEach((gore,i)=>{shape(q,gore);q.fillStyle=i%2?'rgba(116,128,138,.045)':'rgba(255,255,255,.16)';q.fill();});
  mottle(q,.028);
  q.lineJoin='round';
  for(const gore of gores){shape(q,gore);q.strokeStyle='rgba(120,130,138,.13)';q.lineWidth=7;q.stroke();q.strokeStyle=seam;q.lineWidth=2;q.stroke();}
  // Cross seams join the shorter cloths of each fan.
  q.strokeStyle='rgba(92,101,110,.26)';q.lineWidth=1.6;
  for(const v of [.72,.84,.93])line(q,upper.map(u=>[X(u),Y(v-.012*Math.abs(u-mid))]));
  for(const corner of [0,1])for(const reach of [.40,.70])line(q,spine.map(v=>[X(mix(corner,mid,reach)),Y(v*reach)]));
  if(sun){q.fillStyle=sun;q.fillRect(w*.93,0,w*.07,h);q.fillRect(0,h*.984,w,h*.016);q.strokeStyle='rgba(92,101,110,.35)';line(q,[[w*.93,0],[w*.93,h*.984],[0,h*.984]]);}
}
// Rows of reef points with a stout ring in each edge.
function reefs(q,rows){
  const {width:w,height:h}=q.canvas;
  for(const v of rows){
    const y=(1-v)*h;
    for(const x of [0,w]){
      q.fillStyle='rgba(214,219,222,.75)';q.strokeStyle='rgba(98,100,92,.5)';q.lineWidth=2;
      const d=x?-1:1;shape(q,[[x,y-62],[x+d*105,y],[x,y+62]]);q.fill();q.stroke();
      q.fillStyle='#8d9391';q.beginPath();q.arc(x+d*20,y,11,0,TAU);q.fill();q.fillStyle='#2e3435';q.beginPath();q.arc(x+d*20,y,6,0,TAU);q.fill();
    }
    for(let i=1;i<7;i++){q.strokeStyle='rgba(74,80,82,.75)';q.lineWidth=4;line(q,[[w*i/7,y-3],[w*i/7+3,y+34]]);q.fillStyle='rgba(214,219,222,.8)';q.fillRect(w*i/7-13,y-13,26,20);}
  }
}
// Load-path membrane: yarns run in one piece from corner to corner between
// thin films, so the threads gather in the corners and fan out in the middle.
function membrane(q,{light='#565b62',dark='#353a41',yarn='rgba(16,19,21,.40)',tapes='rgba(20,22,23,.45)',bands=5}={}){
  const {width:w,height:h}=q.canvas,tone=q.createLinearGradient(0,0,w,0);
  tone.addColorStop(0,dark);tone.addColorStop(.38,light);tone.addColorStop(.72,light);tone.addColorStop(1,dark);
  q.fillStyle=tone;q.fillRect(0,0,w,h);mottle(q,.05);
  q.strokeStyle=yarn;q.lineWidth=1.5;
  const strand=(ax,ay,mx,my,bx,by)=>{q.beginPath();q.moveTo(ax,ay);q.quadraticCurveTo(mx,my,bx,by);q.stroke();};
  for(let i=0;i<=30;i++){
    const s=i/30;
    strand(w,h,w*(1.02-.95*s),h*(.56-.10*s),w*(.96-.92*s),0);        // clew to head
    strand(0,h,w*.62*s,h*.58,w*(.02+.90*s),0);                       // tack to head
    if(i%2)strand(w,h,w*.5,h*(.94-.42*s),0,h*(.98-.62*s));           // clew to luff
  }
  q.strokeStyle=tapes;q.lineWidth=3;
  for(let i=1;i<=bands;i++){const y=h*i/(bands+1);strand(0,y,w*.5,y+16,w,y-8);}
}
// Nylon panels between radial seams. The cloth is so thin that the seams
// show as darker lines when the sun is behind them.
const SEAM='rgba(20,26,40,.30)';
function gore(q,points,colour){shape(q,points);q.fillStyle=colour;q.fill();q.strokeStyle=SEAM;q.lineWidth=2.4;q.stroke();}
function corner(q,x,y,r,colour){
  for(const share of [1,.68,.4]){q.beginPath();q.arc(x,y,r*share,0,TAU);q.fillStyle=colour;q.globalAlpha=.34;q.fill();q.globalAlpha=1;q.strokeStyle='rgba(14,18,26,.4)';q.lineWidth=2;q.stroke();}
}
// A tri-radial spinnaker: gores fan out from the head and from both clews and
// meet on a chevron across the belly.
function triRadial(q,{head,clew,patch}){
  const {width:w,height:h}=q.canvas,n=head.length,join=x=>h*(.60-.20*(1-Math.abs(2*x/w-1)));
  q.fillStyle=clew[0];q.fillRect(0,0,w,h);
  for(let i=0;i<n;i++){const a=w*i/n,b=w*(i+1)/n,mid=a<w/2&&b>w/2?[[w/2,join(w/2)]]:[];gore(q,[[a,0],[b,0],[b,join(b)],...mid,[a,join(a)]],head[i]);}
  const m=clew.length;
  for(const side of [0,1]){
    const X=x=>side?w-x:x;
    q.save();shape(q,[[X(0),h],[X(0),join(0)],[X(w/2),join(w/2)],[X(w/2),h]]);q.clip();
    for(let i=0;i<m;i++){
      const a=Math.PI/2*Math.pow(i/m,.85),b=Math.PI/2*Math.pow((i+1)/m,.85),r=2*h;
      gore(q,[[X(0),h],[X(r*Math.cos(a)),h-r*Math.sin(a)],[X(r*Math.cos(b)),h-r*Math.sin(b)]],clew[i]);
    }
    q.restore();
  }
  q.strokeStyle='rgba(20,26,40,.45)';q.lineWidth=4;line(q,[[0,join(0)],[w/2,join(w/2)],[w,join(w)]]);
  q.fillStyle=patch;q.globalAlpha=.55;q.fillRect(0,0,w,h*.035);q.globalAlpha=1;
  for(const x of [0,w])corner(q,x,h,w*.16,patch);
}
// An asymmetric sail in one colour, shaded gore by gore, with an accent that
// follows the fan from the tack.
function gennaker(q,{base,shade,accent=null,patch}){
  const {width:w,height:h}=q.canvas,n=9;
  q.fillStyle=base;q.fillRect(0,0,w,h);
  for(let i=0;i<n;i++)gore(q,[[w*i/n,0],[w*(i+1)/n,0],[w*(i+1)/n,h*.52],[w*i/n,h*.52]],i%2?shade:base);
  for(const side of [0,1]){
    const X=x=>side?w-x:x,m=8,split=side?w*.42:w*.58;
    q.save();shape(q,[[X(0),h],[X(0),h*.52],[X(split),h*.52],[X(split),h]]);q.clip();
    for(let i=0;i<m;i++){const a=Math.PI/2*i/m,b=Math.PI/2*(i+1)/m,r=2*h;
      gore(q,[[X(0),h],[X(r*Math.cos(a)),h-r*Math.sin(a)],[X(r*Math.cos(b)),h-r*Math.sin(b)]],accent&&(i===2||i===3)?accent:i%2?shade:base);}
    q.restore();
  }
  q.strokeStyle='rgba(20,10,10,.35)';q.lineWidth=3;line(q,[[0,h*.52],[w,h*.52]]);
  q.fillStyle=patch;q.globalAlpha=.55;q.fillRect(0,0,w,h*.035);q.globalAlpha=1;
  for(const x of [0,w])corner(q,x,h,w*.15,patch);
}
// A wing sail: a stiff, painted leading box and clear film shrunk over ribs.
function wing(q,{box,film,rib,top,band}){
  const {width:w,height:h}=q.canvas;
  const clear=q.createLinearGradient(0,0,w,0);clear.addColorStop(0,film[0]);clear.addColorStop(.55,film[1]);clear.addColorStop(1,film[0]);
  q.fillStyle=clear;q.fillRect(0,0,w,h);mottle(q,.07);
  // Behind the film the carbon frames show as soft dark lines.
  for(let i=1;i<26;i++){const y=h*i/26;q.fillStyle=rib;q.globalAlpha=i%4?.32:.6;q.fillRect(0,y-3,w,i%4?6:11);q.globalAlpha=1;q.fillStyle='rgba(255,255,255,.20)';q.fillRect(0,y+(i%4?4:7),w,3);}
  for(const u of [.55,.72,.86]){q.fillStyle=rib;q.globalAlpha=.45;q.fillRect(w*u-4,0,8,h);q.globalAlpha=1;}
  q.fillStyle=box;q.fillRect(0,0,w*.36,h);q.fillStyle='rgba(255,255,255,.07)';q.fillRect(w*.05,0,w*.06,h);
  q.fillStyle=top;q.fillRect(0,0,w,h*.13);q.fillStyle=band;q.fillRect(0,h*.13,w,h*.018);
}
root.SailPaint={radial,reefs,membrane,triRadial,gennaker,wing};
if(typeof module!=='undefined'&&module.exports)module.exports=root.SailPaint;
})(typeof globalThis!=='undefined'?globalThis:this);
