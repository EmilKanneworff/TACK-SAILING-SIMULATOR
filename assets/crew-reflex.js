/* On Svær the sailor hikes out, comes in and changes side by reflex until the
   player takes over. Every move is an ordinary crew order, so it obeys the same
   reach and speed limits as the keys and works in shared races. */
(function(root){
'use strict';
// Going out must be quick; coming in can wait until the lull is real.
const SETTLE_OUT=.25, SETTLE_IN=.80, REACH=.80;
class SailingCrewReflex{
  constructor(physics){this.P=physics;this.reset();}
  reset(){this.memory={};this.held=null;this.wait=0;this.clock=null;}
  // Planing, the sailor slides aft in quarter steps to keep the bow up.
  aft(state,c){
    if(!c.planingTrim)return 0;
    const t=Math.max(0,Math.min(1,(Math.hypot(state.vx,state.vy)-2.6)/1.6)),old=this.held?.foreAft??0;
    return Math.abs(-t-old)>.3?-Math.round(t*4)/4+0:old;
  }
  // Returns a new order as {side,pose,foreAft}, or null when the sailor stays put.
  step(state,controls,env,dt){
    if(state.capsized||state.recovering){this.reset();return null;}
    const advice=this.P.balanceAdvice(state,controls,env,this.memory),now=this.held,foreAft=this.aft(state,this.P.configFor(state));
    if(!now)return this.held={side:advice.side,pose:Math.round(advice.pose),foreAft};
    this.wait-=dt;
    // A stance is kept until the balance clearly asks for the next one.
    const pose=Math.abs(advice.pose-now.pose)>REACH?Math.round(advice.pose):now.pose;
    const moves=pose!==now.pose&&this.wait<=0;
    if(advice.side===now.side&&!moves&&foreAft===now.foreAft)return null;
    if(moves||advice.side!==now.side)this.wait=pose>now.pose?SETTLE_IN:SETTLE_OUT;
    return this.held={side:advice.side,pose:moves||advice.side!==now.side?pose:now.pose,foreAft};
  }
}
root.SailingCrewReflex=SailingCrewReflex;
if(typeof module!=='undefined'&&module.exports)module.exports=SailingCrewReflex;
})(typeof globalThis!=='undefined'?globalThis:this);
