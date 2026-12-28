/* F8: the water the hulls move, seen from above. Height is red (up) and blue
 * (down), full colour at 25 cm; white strokes are the water's motion; the
 * yellow stroke is the force the water's slope gives the hull. */
(function(){
'use strict';
let canvas=null,frame=0;
const SIDE=384;
function draw(){
 frame=requestAnimationFrame(draw);
 const water=window.SailingWater?.current,game=window.SAILING_GAME;
 if(!water||water.i0===null||!game)return;
 const g=canvas.getContext('2d'),n=water.size,cell=water.cell,image=draw.image??=new ImageData(n,n),data=image.data;
 for(let j=0;j<n;j++)for(let i=0;i<n;i++){
  const k=j*n+i,h=water.own.eta[k]+water.own.press[k]+water.others.eta[k]+water.others.press[k]+water.past.eta[k];
  const t=Math.max(-1,Math.min(1,h/.25)),o=((n-1-j)*n+i)*4,land=water.bin[k]===255;
  data[o]=land?90:20+235*Math.max(0,t);data[o+1]=land?80:30+60*Math.abs(t);data[o+2]=land?60:45+210*Math.max(0,-t);data[o+3]=235;
 }
 const sheet=draw.sheet??=Object.assign(document.createElement('canvas'),{width:n,height:n});
 sheet.getContext('2d').putImageData(image,0,0);
 g.imageSmoothingEnabled=false;g.drawImage(sheet,0,0,SIDE,SIDE);
 const to=(x,y)=>[(x/cell-water.i0)*SIDE/n,SIDE-(y/cell-water.j0)*SIDE/n];
 const stroke=(x,y,dx,dy,colour)=>{const [a,b]=to(x,y);g.strokeStyle=colour;g.beginPath();g.moveTo(a,b);g.lineTo(a+dx,b-dy);g.stroke();};
 for(let j=4;j<n;j+=6)for(let i=4;i<n;i+=6){
  const x=(water.i0+i)*cell,y=(water.j0+j)*cell,w=water.feel(x,y,false);
  if(w&&Math.hypot(w.flowX,w.flowY)>.03)stroke(x,y,w.flowX*24,w.flowY*24,'#fff');
 }
 const s=game.state,f=s.hydro;
 g.fillStyle='#fff';const [a,b]=to(s.x,s.y);g.fillRect(a-2,b-2,4,4);
 if(f)stroke(s.x,s.y,(f.waveFx||0)/40,(f.waveFy||0)/40,'#ff0');
 g.fillStyle='#fff';g.font='12px system-ui';
 g.fillText('Bølger ±25 cm · højest '+(water.crest*100).toFixed(0)+' cm · kraft '+Math.round(Math.hypot(f?.waveFx||0,f?.waveFy||0))+' N · hæk indhentet '+Math.round(water.selfShare*100)+' %',8,SIDE-8);
}
addEventListener('keydown',e=>{
 if(e.code!=='F8')return;
 e.preventDefault();
 if(canvas){cancelAnimationFrame(frame);canvas.remove();canvas=null;return;}
 canvas=Object.assign(document.createElement('canvas'),{width:SIDE,height:SIDE,id:'waterDebug'});
 canvas.style.cssText='position:fixed;left:8px;top:8px;z-index:99;pointer-events:none;border:1px solid #fff8';
 document.body.append(canvas);draw();
});
})();
