/* What the sails are made of and how they are sewn. Every painter fills a
   canvas that runs from luff to leech and from head (top) to foot. */
(function(root){
'use strict';
const TAU=Math.PI*2;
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
// Cross-cut woven polyester: horizontal cloths with an overlapped, twice
// stitched seam. Cream white, as Dacron is after a season or two.
function dacron(q,{panels=15,tone='#f3f1e8',sun=null}={}){
  const {width:w,height:h}=q.canvas;
  q.fillStyle=tone;q.fillRect(0,0,w,h);
  for(let i=0;i<panels;i++){
    q.fillStyle=i%2?'rgba(120,122,108,.035)':'rgba(255,255,255,.10)';q.fillRect(0,h*i/panels,w,h/panels);
  }
  mottle(q,.035);
  for(let i=1;i<panels;i++){
    const y=h*i/panels,bend=x=>y+10*Math.sin(Math.PI*x/w)-8*x/w;
    q.fillStyle='rgba(150,150,134,.20)';shape(q,[[0,bend(0)],[w*.5,bend(w*.5)],[w,bend(w)],[w,bend(w)+11],[w*.5,bend(w*.5)+11],[0,bend(0)+11]]);q.fill();
    q.strokeStyle='rgba(98,100,92,.34)';q.lineWidth=1.3;q.setLineDash([7,3]);
    for(const d of [2,9])line(q,[[0,bend(0)+d],[w*.25,bend(w*.25)+d],[w*.5,bend(w*.5)+d],[w*.75,bend(w*.75)+d],[w,bend(w)+d]]);
    q.setLineDash([]);
  }
  // A furling genoa carries a strip of acrylic that covers it when rolled up.
  if(sun){
    q.fillStyle=sun;q.fillRect(w*.915,0,w*.085,h);q.fillRect(0,h*.957,w,h*.043);
    q.strokeStyle='rgba(235,238,236,.35)';q.lineWidth=2;q.setLineDash([8,4]);line(q,[[w*.921,0],[w*.921,h*.961],[0,h*.961]]);q.setLineDash([]);
  }
}
// Rows of reef points with a stout ring in each edge.
function reefs(q,rows){
  const {width:w,height:h}=q.canvas;
  for(const v of rows){
    const y=(1-v)*h;
    for(const x of [0,w]){
      q.fillStyle='rgba(208,206,190,.75)';q.strokeStyle='rgba(98,100,92,.5)';q.lineWidth=2;
      const d=x?-1:1;shape(q,[[x,y-62],[x+d*105,y],[x,y+62]]);q.fill();q.stroke();
      q.fillStyle='#8d9391';q.beginPath();q.arc(x+d*20,y,11,0,TAU);q.fill();q.fillStyle='#2e3435';q.beginPath();q.arc(x+d*20,y,6,0,TAU);q.fill();
    }
    for(let i=1;i<7;i++){q.strokeStyle='rgba(74,80,82,.75)';q.lineWidth=4;line(q,[[w*i/7,y-3],[w*i/7+3,y+34]]);q.fillStyle='rgba(205,203,186,.8)';q.fillRect(w*i/7-13,y-13,26,20);}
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
root.SailPaint={dacron,reefs,membrane,triRadial,gennaker,wing};
if(typeof module!=='undefined'&&module.exports)module.exports=root.SailPaint;
})(typeof globalThis!=='undefined'?globalThis:this);
