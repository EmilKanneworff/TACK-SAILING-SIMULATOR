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
// A propeller's: hub (x, z), length of the stream and its strength; the way
// the nose points (x, z), the disc's radius and the time; hub height and drop.
const uniforms=T=>({rotorAt:{value:new T.Vector4()},rotorWay:{value:new T.Vector4(1,0,0,0)},
  jetAt:{value:new T.Vector4()},jetWay:{value:new T.Vector4(1,0,1,0)},jetAxis:{value:new T.Vector2()},
  trailEnds:{value:new T.Vector4()},trailAt:{value:new T.Vector2()}});
// The same pattern as the physics reads (place, profile and pulse).
const common=`
#ifdef TACK_ROTOR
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
#endif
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
    // The dark field, as on a lake under a light helicopter: one solid disc of
    // rough water with a ragged edge, squalls reaching further out than the rest.
    // Drawn out from the middle by at most a few metres, two copies taking
    // turns: carried on for ever, the noise would be combed into radial hairs.
    vec2 pa=p-out_*(one-.5)*3.+floor(beat)*3.7,pb=p-out_*(two-.5)*3.+floor(beat+.5)*3.7+1.9;
    vec4 tongue=tornWater(p+vec2(.5,-.3)*t,11.,0.),torn=mix(tornWater(pa,3.1,0.),tornWater(pb,3.1,0.),k);
    float edge=(q.x<${n(W.PEAK)}?0.:q.x)+.55*tongue.x+.3*torn.y;
    dark=clamp(s*(1.-smoothstep(2.7,3.6,edge))*(.86+.16*torn.x)*smoothstep(0.,.9,q.x+.4),0.,1.);
    w=max(w,.7*dark);
    // Torn up in arcs and tufts, never a painted circle: the ring's radius
    // wanders and whole stretches of it are thin for a moment.
    vec4 swirl=mix(tornWater(pa,9.,0.),tornWater(pb,9.,0.),k),lace=mix(tornWater(pa,1.6,0.),tornWater(pb,1.6,0.),k);
    float ring=exp(-pow((q.x-${n(W.PEAK)}+.26*swirl.x+.1*lace.y)/.36,2.))*s*clamp(q.y,0.,1.4);
    float arcs=smoothstep(-.2,1.5,swirl.y+.7*tornWater(p+vec2(-.8,.6)*t+7.,3.7,0.).x);
    mist=clamp(ring*(.2+.8*arcs)*(.2+.3*smoothstep(-.8,1.8,lace.x)),0.,.45);
    return slope;
  }
  // A propeller's blast on the water (the same wedge as TackRotorWash.blast):
  // short seas drawn out astern and racing that way, and the water darker.
  uniform vec4 jetAt,jetWay;uniform vec2 jetAxis;
  // And the strip she has left: from where it began to its newest end.
  uniform vec4 trailEnds;uniform vec2 trailAt;
  vec2 trailRuffle(vec2 p,float away,out float dark){
    dark=0.;
    vec2 a=trailEnds.xy,line=trailEnds.zw-a;float len=length(line);if(len<2.||away>320.)return vec2(0.);
    vec2 f=line/len,side=vec2(-f.y,f.x),d=p-a;float along=dot(d,f),aside=dot(d,side);
    if(along<0.||along>len||abs(aside)>9.)return vec2(0.);
    // Older water has spread wider and lies flatter.
    float old=1.-along/len,half_=1.3+2.2*old;
    vec4 torn=tornWater(vec2(along,aside*1.6),3.1,0.);
    float across=(aside+.6*half_*torn.y)/half_;
    float w=trailAt.x*smoothstep(0.,14.,along)*(1.-smoothstep(len-5.,len,along))*(1.-.45*old)*exp(-across*across);
    if(w<=.004)return vec2(0.);
    vec2 q=vec2(along*1.1-trailAt.y*1.5,aside*2.8);
    vec2 paw=wavelets2(q,-.2).xy+.6*wavelets2(q.yx*2.2,-.3).xy;
    dark=clamp(w*(1.7+.35*torn.x),0.,1.);
    return (f*paw.x+side*paw.y)*.5*w*(1.-smoothstep(60.,150.,away));
  }
  vec2 jetRuffle(vec2 p,float away,out float dark){
    dark=0.;
    vec2 d=p-jetAt.xy,f=jetWay.xy,side=vec2(-f.y,f.x);float back=-dot(d,f),r=jetWay.z;
    if(back<=0.||back>=jetAt.z||away>320.)return vec2(0.);
    float aside=dot(d,side),half_=.8*r+.12*back,t=jetWay.w;
    // Ragged in the edge, the tears running out with the stream.
    vec4 torn=tornWater(vec2(back-t*7.,aside*1.7),3.1,0.);
    float over=max(0.,jetAxis.x-back*jetAxis.y)/(1.6*half_),across=(aside+.45*half_*torn.y)/half_;
    float w=jetAt.w*smoothstep(0.,2.*r,back)*min(1.,9.*r/back)*(1.-smoothstep(.6*jetAt.z,jetAt.z,back))*exp(-over*over-across*across);
    if(w<=.004)return vec2(0.);
    vec2 q=vec2((back-t*5.)*1.1,aside*2.8);
    vec2 paw=wavelets2(q,-.2).xy+.6*wavelets2(q.yx*2.2,-.3).xy;
    dark=clamp(w*(1.25+.35*torn.x),0.,1.);
    return (-f*paw.x+side*paw.y)*.55*w*(1.-smoothstep(60.,150.,away));
  }
#endif
`;

// The propeller of the craft that flies, if she has one: nothing for her to
// call, her state and card say it all.
function blow(scene,mode,s,time){
  const p=s&&s.card?.engine?.prop;
  if(!p||s.crashed){if(scene.jetId){W.clear(scene.jetId);scene.jetId=null;}return null;}
  const A=root.TackAir,world=mode.mode.world,angle=A.angles(s.q),hub=A.pointWorld(s,p.at);
  const g=world.ground?.(hub[0],hub[1]),h=world.water(hub[0],hub[1],time);
  scene.jetId='prop:'+s.card.id;
  W.prop(scene.jetId,{x:hub[0],y:hub[1],agl:hub[2]-h,thrust:s.engineOn&&s.rpm>720?s.thrust:0,radius:p.radius,speed:Math.hypot(s.vx,s.vy),heading:angle.theta,pitch:angle.pitch,time,water:g==null||g<h});
  return W.jet(time);
}

// Each drawn picture: the sea's uniforms and the spray of the ring.
function show(scene,state,env){
  const u=scene.waterUniforms,time=state.time||0,s=W.sources.size?W.live(time):null;
  // The sea with the wash in it is its own drawing program, chosen only while
  // there is one. It is built as a craft with a rotor comes in, not as her
  // rotor first blows.
  const craft=root.TackAirMode,flying=craft?.active&&craft.state,near=flying&&(flying.card?.rotor||flying.card?.engine?.prop);
  const ready=!!near&&!scene.rotorTried;if(ready)scene.rotorTried=true;
  const j=blow(scene,craft,flying,time),t=flying?W.trail(time):null;
  if(!s?.water&&!j&&!t){if(!!scene.rotorSea!==ready){u.rotorAt.value.w=0;u.jetAt.value.w=0;u.trailAt.value.x=0;scene.seaWithRotor(ready);}scene.rotorTime=null;return;}
  if(!scene.rotorSea)scene.seaWithRotor(true);
  if(j){u.jetAt.value.set(j.x,-j.y,j.length,j.strength);u.jetWay.value.set(j.cos,-j.sin,j.radius,time%600);u.jetAxis.value.set(j.agl,j.drop);}
  else u.jetAt.value.w=0;
  if(t){u.trailEnds.value.set(t.ax,-t.ay,t.bx,-t.by);u.trailAt.value.set(t.strength,time%600);}
  else u.trailAt.value.x=0;
  if(!s?.water){u.rotorAt.value.w=0;scene.rotorTime=null;return;}
  u.rotorAt.value.set(s.x,-s.y,s.radius,s.strength);u.rotorWay.value.set(s.cos,-s.sin,s.way,time%600);
  const dt=Math.max(0,Math.min(.06,time-(scene.rotorTime??time)));scene.rotorTime=time;
  if(!dt||!scene.shedDrops||Math.hypot(scene.camera.position.x-s.x,scene.camera.position.z+s.y)>220)return;
  const random=Math.random,low=scene.quality==='low'||scene.quality==='minimum';
  const wind=scene.P.windAt(s.x,s.y,time,{...env,noWash:true}),spray={time,theta:0,vx:0,vy:0,wind};
  // Spray is only torn off where the sheet runs hard.
  let count=(low?500:2000)*s.strength*s.strength*dt;count=Math.floor(count)+(random()<count%1?1:0);
  for(let i=0;i<count;i++){
    const angle=random()*TAU,gust=W.pulse(angle,time);
    if(random()*1.45>gust*gust*.8)continue;
    // Round the middle of the pattern, drawn out astern as it is.
    const rho=W.PEAK+(random()+random()-1)*.45+.22*Math.sin(3*angle+time*1.3)*Math.sin(5*angle-time*.7),r=rho*s.radius,c=Math.cos(angle),d=Math.sin(angle);
    const along=c*r/(c>0?1+.8*s.way:1/(1+.5*s.way)),across=d*r;
    const x=s.x+along*s.cos-across*s.sin,y=s.y+along*s.sin+across*s.cos,l=Math.hypot(x-s.x,y-s.y)||1;
    // Flung up and hanging more than shot outward, and not all dead radial:
    // straight fast threads drew a fur collar round her.
    const out=s.out*(.1+.25*random())*gust,aside=s.out*.3*(random()-.5);
    scene.shedDrops(spray,{x,y,h:scene.P.waveHeightAt(x,y,time,env)+.04,vx:((x-s.x)*out-(y-s.y)*aside)/l,vy:((y-s.y)*out+(x-s.x)*aside)/l,
      vh:(1+3*random()*random())*s.strength,ax:wind.vx*.12,ay:wind.vy*.12,strength:.04+.16*s.strength*random(),heft:1.8,drops:random()<.12,life:1.5},1,1.1,dt);
  }
}
root.TackRotorWashView={uniforms,vertex,fragment,show};
})(globalThis);
