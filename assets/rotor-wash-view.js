/* The rotor's wash on the drawn sea (simulation/rotor-wash.js): a shallow
 * hollow under the rotor, dark ruffled water running out from it, and a ring of
 * torn spray about 1.75 radii out. The sea's own shader draws the surface, and
 * the spray is the game's own (scene.shedDrops), as behind the boats. With no
 * rotor near nothing is reckoned or drawn.
 */
(function(root){
'use strict';
const W=root.TackRotorWash,TAU=2*Math.PI,n=v=>v.toFixed(3);
const [[HIGH,LONG,SPEED],[HIGH2,LONG2,SPEED2]]=W.RIPPLES;
// At: the middle (x, z south), rotor radius and strength. Way: her way forward
// (x, z), how far the pattern is drawn out astern, and the time.
const uniforms=T=>({rotorAt:{value:new T.Vector4()},rotorWay:{value:new T.Vector4(1,0,0,0)}});
// The same pattern as the physics reads (place, profile and pulse).
const common=`
  uniform vec4 rotorAt,rotorWay;
  // Radii from the middle, share of the sheet's speed there with its gusts, angle.
  vec3 rotorPlace(vec2 p){
    vec2 d=p-rotorAt.xy;float along=dot(d,rotorWay.xy),across=rotorWay.y*d.x-rotorWay.x*d.y;
    along=along>0.?along*(1.+.8*rotorWay.z):along/(1.+.5*rotorWay.z);
    float rho=length(vec2(along,across))/rotorAt.z,a=atan(across,along),t=rotorWay.w;
    float sheet=rho<${n(W.PEAK)}?pow(smoothstep(0.,${n(W.PEAK)},rho),1.2):pow(${n(W.PEAK)}/rho,1.6)*(1.-smoothstep(3.6,5.,rho));
    float gust=1.+.24*sin(a*3.+t*7.1)*sin(t*2.3+1.)+.15*sin(a*5.-t*11.3)+.11*sin(t*4.7+a);
    return vec3(rho,sheet*gust,a);
  }
`;
const vertex=common+`
  float rotorLift(vec2 p){
    if(rotorAt.w<=0.)return 0.;
    vec2 d=p-rotorAt.xy;if(dot(d,d)>rotorAt.z*rotorAt.z*90.)return 0.;
    vec3 q=rotorPlace(p);float r=q.x*rotorAt.z,t=rotorWay.w,bend=1.3*sin(3.*q.z+t*.9);
    return rotorAt.w*(-${n(W.DENT)}*exp(-q.x*q.x/.81)+q.y*(${n(HIGH)}*cos(${n(TAU/LONG)}*(r-${n(SPEED)}*t)+bend)+${n(HIGH2)}*cos(${n(TAU/LONG2)}*(r-${n(SPEED2)}*t)+bend)));
  }
`;
// Needs wavelets2 and tornWater of the sea's shader.
const fragment=common+`
  // Slope of the ruffled water. dark: how much it takes of the sky's light.
  // mist: how white the torn water lies on the ring.
  vec2 rotorRuffle(vec2 p,float away,out float dark,out float mist){
    dark=0.;mist=0.;
    vec2 d=p-rotorAt.xy;float far=length(d);if(far>rotorAt.z*9.5||away>320.)return vec2(0.);
    vec3 q=rotorPlace(p);vec2 out_=d/max(.01,far);float t=rotorWay.w,s=rotorAt.w,r=q.x*rotorAt.z;
    float w=s*clamp(q.y+.55*(1.-smoothstep(.9,1.9,q.x)),0.,1.3);if(w<=.004)return vec2(0.);
    // Short cat's paws that run out with the sheet: two sets take turns, so
    // none is carried so far that it winds into rings.
    float beat=t*1.6,one=fract(beat),two=fract(beat+.5),k=abs(1.-2.*one),run=5.*s;
    vec2 a=p-out_*run*(one-.5)/1.6+floor(beat)*3.7,b=p-out_*run*(two-.5)/1.6+floor(beat+.5)*3.7+1.9;
    vec2 paw=mix(wavelets2(a*2.6,-.2).xy+.6*wavelets2(a.yx*6.1,-.3).xy,wavelets2(b*2.6,-.2).xy+.6*wavelets2(b.yx*6.1,-.3).xy,k);
    float fine=1.-smoothstep(60.,150.,away);
    float ripple=sin(${n(TAU/LONG)}*(r-${n(SPEED)}*t)+1.3*sin(3.*q.z+t*.9)+tornWater(p,7.,0.).x*.5);
    vec2 slope=paw*.46*w*fine-out_*ripple*.10*w*(1.-smoothstep(25.,70.,away));
    // The hollow's side slopes down toward the middle.
    slope+=out_*s*${n(W.DENT)}*2.*q.x/(.81*rotorAt.z)*exp(-q.x*q.x/.81);
    // Dark and ruffled from just inside the ring and outward, in patches.
    float patches=smoothstep(-.6,.9,tornWater(p-out_*t*3.,5.3,0.).x+.5*tornWater(p-out_*t*2.,1.7,0.).y);
    // Squalls in the sheet: tongues of rough water reach further out than the rest.
    vec4 tongue=tornWater(p-out_*t*4.,11.,0.);
    w=s*clamp(max(w/max(s,.01),(.75+.35*tongue.x)*smoothstep(1.,1.8,q.x)*(1.-smoothstep(2.6+.8*tongue.y,3.8+1.1*tongue.y,q.x))),0.,1.3);
    dark=clamp(w*(.75+.5*patches),0.,1.);
    // Torn up in arcs and tufts, never a painted circle: the ring's radius
    // wanders and whole stretches of it are thin for a moment.
    vec4 swirl=tornWater(p-out_*t*2.5,9.,0.),lace=tornWater(p-out_*t*6.,1.6,0.);
    float ring=exp(-pow((q.x-${n(W.PEAK)}+.26*swirl.x+.1*lace.y)/.36,2.))*s*clamp(q.y,0.,1.4);
    float arcs=smoothstep(-.2,1.5,swirl.y+.7*tornWater(p-out_*t*5.+7.,3.7,0.).x);
    mist=clamp(ring*arcs*(.12+.75*smoothstep(.0,1.8,lace.x)),0.,.6);
    return slope;
  }
`;

// Each drawn picture: the sea's uniforms and the spray of the ring.
function show(scene,state,env){
  const u=scene.waterUniforms,time=state.time||0,s=W.sources.size?W.live(time):null;
  if(!s?.water){if(u.rotorAt)u.rotorAt.value.w=0;scene.rotorTime=null;return;}
  u.rotorAt.value.set(s.x,-s.y,s.radius,s.strength);u.rotorWay.value.set(s.cos,-s.sin,s.way,time%600);
  const dt=Math.max(0,Math.min(.06,time-(scene.rotorTime??time)));scene.rotorTime=time;
  if(!dt||!scene.shedDrops||Math.hypot(scene.camera.position.x-s.x,scene.camera.position.z+s.y)>220)return;
  const random=Math.random,low=scene.quality==='low'||scene.quality==='minimum';
  const wind=scene.P.windAt(s.x,s.y,time,{...env,noWash:true}),spray={time,theta:0,vx:0,vy:0,wind};
  // Spray is only torn off where the sheet runs hard.
  let count=(low?550:2200)*s.strength*s.strength*dt;count=Math.floor(count)+(random()<count%1?1:0);
  for(let i=0;i<count;i++){
    const angle=random()*TAU,gust=W.pulse(angle,time);
    if(random()*1.45>gust*gust*.8)continue;
    // Round the middle of the pattern, drawn out astern as it is.
    const rho=W.PEAK+(random()+random()-1)*.45+.22*Math.sin(3*angle+time*1.3)*Math.sin(5*angle-time*.7),r=rho*s.radius,c=Math.cos(angle),d=Math.sin(angle);
    const along=c*r/(c>0?1+.8*s.way:1/(1+.5*s.way)),across=d*r;
    const x=s.x+along*s.cos-across*s.sin,y=s.y+along*s.sin+across*s.cos,l=Math.hypot(x-s.x,y-s.y)||1;
    const out=s.out*(.3+.45*random())*gust;
    scene.shedDrops(spray,{x,y,h:scene.P.waveHeightAt(x,y,time,env)+.04,vx:(x-s.x)/l*out,vy:(y-s.y)/l*out,
      vh:(1.5+4.5*random()*random())*s.strength,ax:wind.vx*.12,ay:wind.vy*.12,strength:.3+.6*s.strength*random(),heft:1.1,drops:random()<.55,life:1.6},1,.7,dt);
  }
}
root.TackRotorWashView={uniforms,vertex,fragment,show};
})(globalThis);
