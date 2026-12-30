/* The slipway in Faaborg: a concrete ramp built out from the wide quay, with a
 * wall on each side and a timber jetty along the one that faces the waves.
 * One set of measurements for the ground, the collisions, the drive and the
 * drawing, so nothing can pass through it. SI units.
 * u runs from the edge of the quay out over the water, v to the right of it.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const length=Math.hypot(.649,.761),OUT={x:.649/length,y:-.761/length};
const S={
 id:'faaborg-slip',x:55,y:-38.2,
 // The way out, and the heading of a car that backs down it.
 out:OUT,bearing:Math.atan2(OUT.y,OUT.x),heading:Math.atan2(-OUT.y,-OUT.x),
 // Quay height, fall, and how far the concrete runs. It ends 2.9 m down: deep
 // enough for a car that is backed too far to float.
 top:1.5,fall:.13,end:34,half:3,
 wall:{half:.2,at:3.2,top:1.5,to:13,kerb:-.80},
 jetty:{from:0,to:22,at:4.7,half:1,deck:.98},
 // Where a car may drive on the quay.
 yard:{from:-45,to:.4,left:-39,right:24},
 // Lamps and bollards that stand there: u, v and how thick they are.
 posts:[[-3.1,11.1,.15],[-3.2,-20.9,.15],[-44.9,-5.2,.15],[-.45,22.1,.25],[-.45,11.1,.25],[-.5,-10.9,.25],[-.5,-21.9,.25],[-.5,-32.9,.25]]
};
// Cleats on the jetty, u and v. The first takes the bow line.
S.cleats=[[21.65,3.82],[17.80,3.82],[14.00,3.82],[20.80,5.56],[15.60,5.56],[9.50,5.56]];
S.waterline=S.top/S.fall;S.angle=Math.atan(S.fall);
S.local=(x,y)=>{const a=x-S.x,b=y-S.y;return {u:a*OUT.x+b*OUT.y,v:a*OUT.y-b*OUT.x};};
S.world=(u,v)=>({x:S.x+u*OUT.x+v*OUT.y,y:S.y+u*OUT.y-v*OUT.x});
// Height of the concrete at a point, or nothing where there is none.
S.height=(x,y)=>{
 const a=x-S.x,b=y-S.y;if(a*a+b*b>1225)return -Infinity;
 const u=a*OUT.x+b*OUT.y,v=a*OUT.y-b*OUT.x;
 if(u<0||u>S.end||Math.abs(v)>S.wall.at+S.wall.half)return -Infinity;
 const ramp=S.top-S.fall*u;
 return Math.abs(v)<=S.half?ramp:Math.max(ramp,u<=S.wall.to?S.wall.top:S.wall.kerb);
};
S.near=(x,y,reach)=>{const {u,v}=S.local(x,y);return u>-reach&&u<S.end+reach&&Math.abs(v)<S.wall.at+reach;};
// The gap in the quay, where nothing else can stand.
S.over=(x,y)=>{const {u,v}=S.local(x,y);return Math.abs(v)<S.wall.at+1.2&&u>-8&&u<3;};
// What a hull meets at the surface: the walls, and the jetty from end to end.
S.edges=()=>{
 const w=S.wall,j=S.jetty,line=(id,u,v,p,q,half,what)=>[id,...Object.values(S.world(u,v)),...Object.values(S.world(p,q)),half,what];
 return [line('slip',0,-w.at,w.to,-w.at,w.half,'mole'),line('slip',0,w.at,w.to,w.at,w.half,'mole'),line('slip-jetty',j.from+j.half,j.at,j.to-j.half,j.at,j.half,'pier')];
};
// The edge of the quay is open where the ramp goes down through it.
S.opening=(a,b)=>{
 const p=S.local(a.x,a.y),q=S.local(b.x,b.y),run=q.v-p.v;
 if(Math.abs(p.u)>1.5||Math.abs(q.u)>1.5||!run||Math.max(p.v,q.v)<S.wall.at||Math.min(p.v,q.v)>-S.wall.at)return [[a,b]];
 const at=v=>{const t=(v-p.v)/run;return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t};},near=Math.sign(run);
 return [[a,at(-near*S.wall.at)],[at(near*S.wall.at),b]];
};
// The ramp is Faaborg's. On another map it lies out of reach until one is drawn there.
if(g.TackRegion?.world)S.x=S.y=1e6;
g.SailingSlipway=S;
});
