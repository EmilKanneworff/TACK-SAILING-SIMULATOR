/* Where a hull is drawn in the water.
 *
 * A boat at rest floats where her volume carries her weight, and for several
 * models that is above the waterline they are drawn and painted for, by up to
 * 17 cm: she seemed to stand on the sea. She is drawn down by that much. Only
 * the picture changes; the forces still work on the hull where it was, so no
 * speed, heel or turn differs.
 */
(function(root){
'use strict';
// Past this heel the lee deck is near the water, and she is drawn where she is.
const UPRIGHT=.12,HEELED=.40;
const smooth=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const rests=new Map();
// How far above her drawn waterline she lies at rest on flat water, metres.
function rest(P,boatId){
 let high=rests.get(boatId);
 if(high===undefined){
  const env={...P.DEFAULT_ENV,boatId,speed:0,gusts:0,waves:0,waveHeight:0,chop:0,shelter:false};
  high=P.configFor({boatId}).kind==='foiler'?0:Math.max(0,P.createState({boatId,x:0,y:-13000,vx:0,vy:0,heel:0,pitch:0},env).heave);
  rests.set(boatId,high);
 }
 return high;
}
// The state as it is drawn. On the trailer she is where the trailer holds her.
function shown(P,s){
 if(s.tow&&!s.tow.off||s.airborne)return s;
 const down=rest(P,s.boatId||'laser')*(1-smooth(UPRIGHT,HEELED,Math.abs(s.heel||0)));
 return down>.001?{...s,heave:(s.heave||0)-down}:s;
}
root.TackFloatLine={rest,shown};
if(typeof module!=='undefined'&&module.exports)module.exports=root.TackFloatLine;
})(typeof window==='undefined'?globalThis:window);
