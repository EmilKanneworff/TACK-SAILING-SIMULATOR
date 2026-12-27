/* Driving down through Faaborg with a boat behind the car: the map in the panel,
 * the words that show the way, and a camera that keeps out of the houses. The
 * streets and the route are in simulation/town.js. */
(function(global){
  'use strict';
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
  const Town=()=>global.SailingTown,Slip=()=>global.SailingSlipway;
  // Off the yard by the slipway, out among the houses.
  const out=t=>{const S=Slip(),{u,v}=S.local(t.car.x,t.car.y);return !!Town()?.port&&(u<S.yard.from+6||v>S.yard.right+6||v<S.yard.left-6)&&Town().inside(t.car.x,t.car.y);};
  // The map lies as the plan of the slipway does, with the water at the top.
  function plan(group){
    const T=Town(),P=T?.port,S=Slip();if(!P)return;
    const at=(x,y)=>{const q=S.local(P.cx+x,P.cy+y);return q.v.toFixed(1)+' '+(-q.u).toFixed(1);},line=p=>{let d='';for(let i=0;i<p.length;i+=2)d+=(i?'L':'M')+at(p[i],p[i+1]);return d;};
    const land=global.SailingWorld.ISLANDS.filter(i=>i.id==='fyn'||i.id==='faaborg-havnekvarter').map(island=>island.points.map((p,i)=>(i?'L':'M')+at(p.x-P.cx,p.y-P.cy)).join('')+'Z').join(''),houses=[];
    for(const [,,,,a,...p] of [...P.buildings,...P.town])for(let k=0;k<p.length;k+=4){const c=Math.cos(a),s=Math.sin(a),l=p[k+2]/2,w=p[k+3]/2;houses.push([[l,w],[l,-w],[-l,-w],[-l,w]].map(([u,v],i)=>(i?'L':'M')+at(p[k]+u*c-v*s,p[k+1]+u*s+v*c)).join('')+'Z');}
    group.innerHTML=`<path class="land" d="${land}"/><g class="streets">${P.roads.filter(r=>r[0]>=4).map(([w,...p])=>`<path d="${line(p)}" stroke-width="${w}"/>`).join('')}</g><path class="houses" d="${houses.join('')}"/><path class="way" d="${line(T.WAY.flat())}"/>`;
  }
  // What to look for next, and how far it is to the slipway.
  function advice(t){
    const g=Town().guide(t.car.x,t.car.y);if(!g)return null;
    const left='Rampen er '+Math.max(10,Math.round(g.toRamp/10)*10)+' m væk';
    if(g.aside>16)return ['Find tilbage til ruten',left,false];
    const m=g.turn&&Math.round(g.turn.in/10)*10;
    return [g.turn&&m<=80?(g.turn.hand==='left'?'Til venstre':'Til højre')+(m>=10?` om ${m} m`:' nu'):'Følg vejen ned til havnen',left,false];
  }
  function hint(t){
    const g=Town().guide(t.car.x,t.car.y),v=Math.abs(t.car.speed);
    if(t.car.park&&v<.05)return ['town',(matchMedia('(pointer:coarse)').matches?'Tryk på Håndbremse':'Mellemrum slipper håndbremsen')+'. Følg den gule streg på kortet.'];
    if(t.hitched&&g?.turn&&g.turn.in<26)return ['corner','Tag hjørnet i en stor bue. Traileren skærer det af.'];
    return v*3.6>45?['fast','Traileren er tung. Brems i god tid.']:null;
  }
  // The eye is drawn in towards the car until no house stands in between.
  let near=1;
  function room(eye,target,dt){
    const T=Town();if(!T?.roof)return eye;let free=1;
    for(let k=1;k>.35;k-=.08){
      let clear=true;for(let q=k;q>.3&&clear;q-=.12){const x=mix(target.x,eye.x,q),y=mix(target.y,eye.y,q),z=mix(target.z,eye.z,q);if(T.roof(x,-z)>y-.5)clear=false;}
      if(clear){free=k;break;}free=k-.08;
    }
    near+=(free-near)*(1-Math.exp(-Math.max(dt,1/120)*(free<near?9:1.6)));
    const y=eye.y;eye.lerp(target,1-near);eye.y=mix(eye.y,y,.45);return eye;
  }
  // Behind and above the trailer, so the road is seen over the boat.
  function behind(at,car,trailer,push,fit,dt){
    const back=trailer?trailer.hitch.x-trailer.tail+7.5:8.5,up=trailer?3.3+.29*(trailer.hitch.x-trailer.tail):3.4;
    const target=at(car,6,0,0),eye=room(at(car,-(back*fit)+push*.13,0,up*fit),at(car,0,0,2),dt);return {pos:eye,target,fov:50};
  }
  // Seen from the street in front of the car.
  function ahead(at,car,fit){return {pos:at(car,3.2+10*fit,2.6,2.3),target:at(car,-1,0,.9),fov:50};}
  global.TackTownDrive={out,plan,advice,hint,behind,ahead,span:70};
})(globalThis);
