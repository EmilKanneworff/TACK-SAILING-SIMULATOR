/* Where the ferry lays her gate, a short ramp is cut down into the quay. The
   quay is a metre higher than her deck, so without it the gate would have to
   go through the edge. The ramp goes on in one line with the gate.
   One set of measures for the ground, the walls, the people and the cars.
   Only drawn: a hull still meets the quay along the edge it has. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  // Half the width, and how far in it reaches at the port and the starboard
  // side of her keel. In Faaborg the asphalt lies closer on one side, and the
  // ground is drawn a little under the streets (`under`).
  const SHAPE={'faaborg-havn':{half:1.45,reach:[2.0,1.55],under:.05},'dyreborg-havn':{half:1.45,reach:[2.6,2.6]},'bjorno-havn':{half:1.45,reach:[2.6,2.6]}};
  // The hinge of the gate: how far she keeps it off the quay, and its height
  // with a car on board, when she lies lowest.
  const HINGE={off:.80,y:.33};
  const known=new Map();
  function of(port){
    if(!port?.ferryBerth||!SHAPE[port.id])return null;if(known.has(port.id))return known.get(port.id);
    const f=port.ferryBerth,{half,reach,under=0}=SHAPE[port.id],fx=Math.cos(f.heading),fy=Math.sin(f.heading),deck=port.deck,top=deck-under,low=HINGE.y+HINGE.off*(top-HINGE.y)/(HINGE.off+(reach[0]+reach[1])/2);
    // In from the edge, and to starboard of her keel.
    const local=(x,y)=>{const a=x-f.quayX,b=y-f.quayY;return {back:-(a*fx+b*fy),off:a*fy-b*fx};},world=(back,off)=>[f.quayX-fx*back+fy*off,f.quayY-fy*back-fx*off];
    const deep=off=>mix(reach[0],reach[1],clamp((off+half)/(2*half),0,1)),level=(back,off)=>mix(low,top,clamp(back/deep(off),-.2,1));
    const floor=(x,y)=>{const {back,off}=local(x,y);return level(back,off);},within=(x,y)=>{const {back,off}=local(x,y);return Math.abs(off)<=half&&back>-1.5&&back<=deep(off);};
    // Corners anticlockwise seen from above.
    const rim=[world(-1.5,-half),world(-1.5,half),world(reach[1],half),world(reach[0],-half)],turn=rim.reduce((sum,p,i)=>{const q=rim[(i+1)%4];return sum+p[0]*q[1]-q[0]*p[1];},0);if(turn<0)rim.reverse();
    const side=(i,p)=>{const a=rim[i],b=rim[(i+1)%4];return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);};
    const half2=(poly,i,sign)=>{const out=[];poly.forEach((p,j)=>{const q=poly[(j+1)%poly.length],d=sign*side(i,p),e=sign*side(i,q);if(d>=0)out.push(p);if(d*e<0){const t=d/(d-e);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}});return out;};
    const size=poly=>Math.abs(poly.reduce((sum,p,i)=>{const q=poly[(i+1)%poly.length];return sum+p[0]*q[1]-q[0]*p[1];},0))/2;
    // A piece of ground as the parts outside the ramp and the part in it.
    function split(poly){
      const parts=[];let rest=poly;
      for(let i=0;i<4&&rest.length>2;i++){const out=half2(rest,i,-1);if(out.length>2&&size(out)>1e-4)parts.push({poly:out,low:false});rest=half2(rest,i,1);}
      return rest.length>2&&size(rest)>1e-4?[...parts,{poly:rest,low:true}]:[{poly,low:false}];
    }
    // How much of the way from a to b is within the ramp, as two shares of it.
    function span(a,b){
      let u=0,v=1;for(let i=0;i<4;i++){const d=side(i,[a.x,a.y]),e=side(i,[b.x,b.y]);if(d<0&&e<0)return null;if(d<0)u=Math.max(u,d/(d-e));else if(e<0)v=Math.min(v,d/(d-e));}return v-u>1e-4?[u,v]:null;
    }
    const between=(a,b,t)=>({x:mix(a.x,b.x,t),y:mix(a.y,b.y,t)});
    // The kerb stops on either side of it.
    const open=(a,b)=>{const q=span(a,b);return q?[[0,q[0]],[q[1],1]].filter(([u,v])=>(v-u)*Math.hypot(b.x-a.x,b.y-a.y)>.1).map(([u,v])=>[between(a,b,u),between(a,b,v)]):[[a,b]];};
    // The wall of the quay from t0 to t1 of an edge, and how high it is.
    function wall(a,b,t0,t1){
      const q=span(a,b),u=q&&Math.max(t0,q[0]),v=q&&Math.min(t1,q[1]);if(!q||v-u<1e-4)return [[t0,t1,deck,deck]];
      const h=t=>{const p=between(a,b,t);return floor(p.x,p.y);},parts=[[u,v,h(u),h(v)]];if(u-t0>1e-4)parts.push([t0,u,deck,deck]);if(t1-v>1e-4)parts.push([v,t1,deck,deck]);return parts;
    }
    // Its two sides, where there is ground beside it.
    function sides(put,land){
      for(const s of [-1,1]){
        const n=12,end=deep(s*half),row=Array.from({length:n+1},(_,i)=>{const back=end*i/n,[x,y]=world(back,s*half),[u,v]=world(back,s*(half+.06));return {x,y,h:level(back,s*half),on:land(u,v)};});
        for(let i=1;i<=n;i++){const a=row[i-1],b=row[i];if(!a.on||!b.on)continue;const face=[[a.x,a.h,-a.y],[b.x,b.h,-b.y],[b.x,deck,-b.y],[a.x,deck,-a.y]];put(s>0?face:[face[1],face[0],face[3],face[2]]);}
      }
    }
    const landing={id:port.id,half,reach,deck,low,local,world,floor,within,split,open,wall,sides};known.set(port.id,landing);return landing;
  }
  let all;
  const every=()=>all||=(global.SeaChart?.ports||[]).map(of).filter(Boolean);
  // The height of the ramp at a point, or nothing where there is none.
  function height(x,y){for(const q of every())if(q.within(x,y))return q.floor(x,y);return null;}
  global.TackFerryLanding={of,height,within:(x,y)=>height(x,y)!==null};
})(globalThis);
