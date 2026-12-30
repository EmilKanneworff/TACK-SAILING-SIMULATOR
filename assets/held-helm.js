/* The player's hand on the tiller. A rudder angle that has been chosen stays
   chosen: the keys move it, letting go leaves it where it is. The physics still
   moves the blade at its own speed and decides how far the water lets it go. */
(function(root){
'use strict';
// Share of the travel there is now for one tap, and the speed of a held key in
// travels a second, from the first moment to a firm pull. The angle stays, so a
// short press must be a small correction. Easing back to amidships is quicker.
const TAP=.02,SLOW=.12,FAST=1.1,GROWTH=.6,RETURN=4,AMIDSHIPS=.13,DETENT=.07;
// Short taps in quick succession are a helmsman putting the wheel over for a
// tack: the second and third lay the blade to these shares of the travel. One
// tap alone stays a small correction. A second tap back puts it amidships.
const SHORT=.35,AGAIN=1.5,OVER=[.55,.85],LAID=8*Math.PI/180,UPWIND=60*Math.PI/180,HEAD=20*Math.PI/180;
// Handlebars are shoved over at once; a craft can say so with its own speeds.
const hand=c=>c.heldHelm||{slow:SLOW,fast:FAST,growth:GROWTH};
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class SailingHeldHelm{
  constructor(physics){this.P=physics;this.centre();}
  centre(){this.angle=0;this.push=0;this.seconds=0;this.rest=0;this.last=0;this.quiet=0;this.taps=0;this.tacking=false;}
  flow(state){return state.helmFlowSign===-1?-1:1;}
  // One simulation step. push is -1, 0 or 1 towards the side the bow should go.
  step(push,state,env,dt){
    push=Math.sign(push);
    if(!push){
      if(this.push){this.last=this.push;this.quiet=0;}
      this.push=0;this.rest=0;this.quiet+=dt;return;
    }
    const c=this.P.configFor(state),limit=this.P.helmLimit(state,env),side=push*this.flow(state);
    const eager=clamp(env.controlSensitivity??1,.35,1.8)*clamp(env.controlRate??1,.35,2);
    const fresh=push!==this.push;
    if(fresh){
      const again=!this.push&&push===this.last&&this.quiet<=AGAIN&&this.seconds<SHORT;
      this.taps=again?this.taps+1:1;this.tacking=again&&this.tacking||this.towardsWind(c,push,state);
      this.push=push;this.seconds=0;this.rest=0;
    }
    this.seconds+=dt;
    this.angle=clamp(this.angle,-limit,limit);
    // Coming back through amidships she pauses, so that it is easy to stop there.
    if(this.rest>0){this.rest-=dt;return;}
    const returning=this.angle*side<0;
    const h=hand(c);
    let rate=(h.slow+(h.fast-h.slow)*(1-Math.exp(-this.seconds/h.growth)))*limit*eager;
    // A wheel cannot be set faster than the steering gear follows.
    rate=Math.min(returning?rate*RETURN:rate,c.rudderRate*1.2);
    let next=this.angle+side*(rate*dt+(fresh?TAP*limit*eager:0));
    if(fresh&&c.tackTaps&&this.taps>1){
      if(returning&&Math.abs(this.angle)>LAID)next=0;
      else if(!returning&&this.tacking)next=side*Math.max(side*next,OVER[Math.min(this.taps,OVER.length+1)-2]*limit*Math.min(eager,1));
    }
    if(returning&&next*side>=0){this.angle=0;this.rest=AMIDSHIPS;}
    else this.angle=clamp(next,-limit,limit);
  }
  // Sailing upwind with the key that takes the bow towards the wind, or so
  // near head to wind that either key is part of a tack.
  towardsWind(c,push,state){
    const twa=state.wind?.twa;
    return !!c.tackTaps&&Math.abs(twa)<UPWIND&&(Math.sign(twa)===push||Math.abs(twa)<HEAD);
  }
  // The slider on a touch screen: -1 to 1 of the travel there is now.
  set(value,state,env){
    this.push=0;this.last=0;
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
