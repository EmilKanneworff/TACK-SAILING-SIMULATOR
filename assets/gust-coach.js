/* Teaches the sailor to see wind coming (owner, 1 January): a short message
   before a puff or a squall reaches the boat, and a button that sends a puff to
   practise on. Only reads the wind the physics uses; the one thing it adds to
   it is `env.puff`, and only for a sailor who is alone. */
(function(root){
'use strict';
const TEXT=Object.freeze({
  pust:'Pust på vej – se det mørke vand til luv.',
  byge:'Byge på vej – mere vind, og den drejer til højre.',
  calm:'Der er ingen vind at sende et pust med.'
});
// A puff is told when the wind here will be this much more than now, a squall
// when it is this many seconds off.
const RISE=.16,MORE=.7,AHEAD=Object.freeze([4,6,8,10]),QUIET=60,SQUALL_NOTICE=45;
// A puff matters to whoever has a sail up in it.
const sails=model=>model.kind!=='motor'||!!model.sailboard;
function puffComing(boat,env,windAt){
  const now=windAt(boat.x,boat.y,boat.time,env).speed;
  let strong=0;
  for(const t of AHEAD){
    const w=windAt(boat.x+(boat.vx||0)*t,boat.y+(boat.vy||0)*t,boat.time+t,env);
    // Two looks in a row, so a flicker is not called a puff.
    strong=w.speed>now*(1+RISE)&&w.speed>now+MORE&&(w.gust>.3||w.puff>.4)?strong+1:0;
    if(strong>1)return true;
  }
  return false;
}
class Coach{
  constructor(wind){this.wind=wind;this.reset();}
  reset(){this.puffAfter=-Infinity;this.front=null;this.last=null;}
  // What to tell now, if anything.
  watch(boat,env,windAt){
    // A new trip starts the clock again.
    if(this.last!==null&&boat.time<this.last-1)this.reset();
    this.last=boat.time;
    if(this.wind.squallStrength(env)>.25){
      const q=this.wind.squallAhead(boat.x,boat.y,boat.time,env);
      if(q.distance>0&&q.seconds<=SQUALL_NOTICE&&q.front!==this.front){this.front=q.front;this.puffAfter=boat.time+q.seconds+20;return TEXT.byge;}
    }
    if(boat.time>=this.puffAfter&&puffComing(boat,env,windAt)){this.puffAfter=boat.time+QUIET;return TEXT.pust;}
    return null;
  }
  // The button: a puff on its way to this boat, or why there is none.
  send(boat,env){
    if((env.speed??0)<1)return TEXT.calm;
    env.puff=this.wind.sendPuff(boat,env);
    this.puffAfter=boat.time+QUIET;this.last=boat.time;
    return TEXT.pust;
  }
}
const api={Coach,puffComing,sails,TEXT};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.TackGustCoach=api;
})(globalThis);
