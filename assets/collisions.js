/* Conservative 2D hull contact for the host. Metres and SI masses.
 * Each pair is resolved once per world step. Ellipses approximate the hull
 * envelope; foils, rig and crew do not trigger contact. */
(function(root){
'use strict';
const STEP=1/60;
function radius(boat,nx,ny,c){const fx=Math.cos(boat.theta),fy=Math.sin(boat.theta),forward=nx*fx+ny*fy,side=nx*fy-ny*fx,a=Math.max(.2,c.length*.48),b=Math.max(.2,c.beam*.47);return 1/Math.sqrt((forward/a)**2+(side/b)**2);}
// Where on the hull a push in the direction nx, ny comes from.
function place(boat,c,nx,ny){
 const fx=Math.cos(boat.theta),fy=Math.sin(boat.theta),across=nx*fy-ny*fx;
 return {x:-radius(boat,nx,ny,c)*(nx*fx+ny*fy),z:0,side:across>0?-1:1,nx,ny,across};
}
// `gear` presses the fenders in between, and writes down who was hit and where.
function resolve(entries,models,gear){const touched=new Set(),pairs=[];for(let i=0;i<entries.length;i++)for(let j=i+1;j<entries.length;j++){
 const a=entries[i].state,b=entries[j].state,ca=models.get(a.boatId),cb=models.get(b.boatId);if(!ca||!cb||!Number.isFinite(a.x)||!Number.isFinite(b.x)||a.recovering||b.recovering)continue;
 if(Math.abs((a.heave||0)-(b.heave||0))>Math.max(2,ca.hullDepth+cb.hullDepth))continue;
 const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(gear&&(a.gear?.fenders||b.gear?.fenders)&&d<(ca.length+cb.length)/2+1)gear.fendOff(a,ca,b,cb,STEP);
 const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0,overlap=radius(a,nx,ny,ca)+radius(b,nx,ny,cb)-d;if(overlap<=0)continue;
 const ma=ca.mass*(a.massScale||1),mb=cb.mass*(b.massScale||1),ia=1/ma,ib=1/mb,inv=ia+ib,relative=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
 // Inelastic impulse can only remove normal kinetic energy; no speed bonus.
 const impulse=relative<0?-(1+.08)*relative/inv:0;a.vx-=impulse*ia*nx;a.vy-=impulse*ia*ny;b.vx+=impulse*ib*nx;b.vy+=impulse*ib*ny;
 if(gear){
  // The hulls take up what the blow loses, half each.
  const work=relative<0?.25*(1-.08**2)*relative*relative/inv:0,slide=(b.vy-a.vy)*nx-(b.vx-a.vx)*ny,hit={against:'boat',hull:true,work,force:impulse/STEP,closing:-relative,slide};
  gear.knock(a,ca,{...hit,...place(a,ca,-nx,-ny)},STEP);gear.knock(b,cb,{...hit,...place(b,cb,nx,ny)},STEP);
 }
 // Limit position correction per step to prevent sudden large displacement.
 const correction=Math.min(.5,Math.max(0,overlap-.02)*.6)/inv;a.x-=correction*ia*nx;a.y-=correction*ia*ny;b.x+=correction*ib*nx;b.y+=correction*ib*ny;
 touched.add(entries[i].id);touched.add(entries[j].id);pairs.push({a:entries[i].id,b:entries[j].id,overlap,impulse});
 }return {touched,pairs};}
const api={resolve,radius};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.FriVindCollisions=api;
})(typeof globalThis!=='undefined'?globalThis:window);
