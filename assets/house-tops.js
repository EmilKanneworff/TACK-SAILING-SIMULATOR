/* How high the houses stand as they are drawn, a metre to a square, in metres
 * over the sea. harbour-model.js notes each house's triangles as it writes
 * them; what flies (air-mode.js) crashes on the same roofs that are seen. */
(function(g){
'use strict';
const SIZE=32,NONE=-32768,tiles=new Map(),drawn=new Set();
function put(i,j,h){
 const k=(i>>5)*65536+(j>>5),n=(j&31)*SIZE+(i&31);let t=tiles.get(k);
 if(!t)tiles.set(k,t=new Int16Array(SIZE*SIZE).fill(NONE));
 if(h>t[n])t[n]=h;
}
// A triangle in the scene's frame: x east, y up, z south. Each square whose
// middle it covers takes its height there; walls cover none.
function triangle([ax,ay,az],[bx,by,bz],[cx,cy,cz]){
 const p=-az,q=-bz,r=-cz,area=(bx-ax)*(r-p)-(cx-ax)*(q-p);if(Math.abs(area)<.05)return;
 for(let i=Math.ceil(Math.min(ax,bx,cx)-.5);i<=Math.floor(Math.max(ax,bx,cx)-.5);i++)for(let j=Math.ceil(Math.min(p,q,r)-.5);j<=Math.floor(Math.max(p,q,r)-.5);j++){
  const x=i+.5,y=j+.5,v=((x-ax)*(r-p)-(cx-ax)*(y-p))/area,w=((bx-ax)*(y-p)-(x-ax)*(q-p))/area;
  if(v>=-.001&&w>=-.001&&v+w<=1.001)put(i,j,Math.round((ay+(by-ay)*v+(cy-ay)*w)*10));
 }
}
g.TackHouseTops={
 note(id,triangles){drawn.add(id);triangles(triangle);},
 // Whether the house has been drawn, so that nothing need be reckoned for it.
 drawn:id=>drawn.has(id),
 at(x,y){const i=Math.floor(x),j=Math.floor(y),t=tiles.get((i>>5)*65536+(j>>5)),h=t?t[(j&31)*SIZE+(i&31)]:NONE;return h===NONE?-Infinity:h/10;}
};
})(globalThis);
