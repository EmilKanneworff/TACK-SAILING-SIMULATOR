/* The player's hand on the tiller. A rudder angle that has been chosen stays
   chosen: the keys move it, letting go leaves it where it is. The physics still
   moves the blade at its own speed and decides how far the water lets it go. */
(function(root){
'use strict';
// Share of the travel there is now for one tap, and the speed of a held key in
// travels a second, from the first moment to a firm pull. The angle stays, so a
// short press must be a small correction. Easing back to amidships is quicker.
const TAP=.02,SLOW=.12,FAST=1.1,GROWTH=.6,RETURN=4,AMIDSHIPS=.13,DETENT=.07;
// Handlebars are shoved over at once; a craft can say so with its own speeds.
const hand=c=>c.heldHelm||{slow:SLOW,fast:FAST,growth:GROWTH};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class SailingHeldHelm{
  constructor(physics){this.P=physics;this.centre();}
  centre(){this.angle=0;this.push=0;this.seconds=0;this.rest=0;}
  flow(state){return state.helmFlowSign===-1?-1:1;}
  // One simulation step. push is -1, 0 or 1 towards the side the bow should go.
  step(push,state,env,dt){
    push=Math.sign(push);
    if(!push){this.push=0;this.rest=0;return;}
    const c=this.P.configFor(state),limit=this.P.helmLimit(state,env),side=push*this.flow(state);
    const eager=clamp(env.controlSensitivity??1,.35,1.8)*clamp(env.controlRate??1,.35,2);
    const fresh=push!==this.push;
    if(fresh){this.push=push;this.seconds=0;this.rest=0;}
    this.seconds+=dt;
    this.angle=clamp(this.angle,-limit,limit);
    // Coming back through amidships she pauses, so that it is easy to stop there.
    if(this.rest>0){this.rest-=dt;return;}
    const returning=this.angle*side<0;
    const h=hand(c);
    let rate=(h.slow+(h.fast-h.slow)*(1-Math.exp(-this.seconds/h.growth)))*limit*eager;
    // A wheel cannot be set faster than the steering gear follows.
    rate=Math.min(returning?rate*RETURN:rate,c.rudderRate*1.2);
    const next=this.angle+side*(rate*dt+(fresh?TAP*limit*eager:0));
    if(returning&&next*side>=0){this.angle=0;this.rest=AMIDSHIPS;}
    else this.angle=clamp(next,-limit,limit);
  }
  // The slider on a touch screen: -1 to 1 of the travel there is now.
  set(value,state,env){
    this.push=0;
    this.angle=Math.abs(value)<DETENT?0:clamp(value,-1,1)*this.P.helmLimit(state,env)*this.flow(state);
  }
  // Where the slider stands for the angle now held.
  share(state,env){return clamp(this.angle*this.flow(state)/this.P.helmLimit(state,env),-1,1);}
  // The order that gives this angle at the speed she has. Rounded, so a race
  // does not send a new order for every ripple.
  steer(state,env){return this.angle?Math.round(this.P.steerForHelm(state,this.angle*this.flow(state),env)*500)/500:0;}
}
root.SailingHeldHelm=SailingHeldHelm;
if(typeof module!=='undefined'&&module.exports)module.exports=SailingHeldHelm;
})(typeof globalThis!=='undefined'?globalThis:this);
