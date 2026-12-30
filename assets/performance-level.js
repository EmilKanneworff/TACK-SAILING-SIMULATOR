/* How much is drawn on Auto. The boat sails the same whatever is chosen here:
   the physics never asks. The extra sharpness of High (`sharp`) goes first and
   comes back last. Then comes what costs no new shader: `small` draws a smaller
   picture, and `detail` trims the processor's work (drops of water, what stands
   far off). Only then does `tier` change (reflections, shadows), which can
   freeze a slow computer while the new shaders are built. */
(function(root,factory){
  const api=factory();
  if(typeof module==='object'&&module.exports)module.exports=api;else root.TackPerformance=api;
})(typeof globalThis==='object'?globalThis:this,function(){
'use strict';
const TIERS=['high','balanced','low','minimum'],MOST_DETAIL_OFF=2;
const LIMITS=[30,60,0];                       // pictures a second; 0 is as many as the screen shows
const FIRST_WAIT=10,LONGEST_WAIT=900;         // seconds of calm before something is turned up again
const PROOF=60;                               // a step up has to last this long to count as a good one
const SMALL=.8;                               // each side of the smaller picture
const FREEZE=.5,MOST_FREEZES=2;               // a stall this long says nothing about the level
const known=level=>TIERS.includes(level?.tier)&&[0,1,2].includes(level?.detail)?{tier:level.tier,detail:level.detail,sharp:level.sharp!==false,small:level.small===true}:null;

class AutoLevel{
  // `tried` is for a level this computer ended on before: no hurry to leave it.
  constructor(start,tried=false){this.reset(start,tried);}
  reset(start,tried=false){
    const at=known(start)??{tier:'balanced',detail:0,sharp:true,small:false};
    this.tier=at.tier;this.detail=at.detail;this.sharp=at.sharp;this.small=at.small;this.load='waiting';this.fps=60;
    this.work=0;this.wait=tried?FIRST_WAIT*3:FIRST_WAIT;this.trial=0;this.screen=Infinity;this.fall=null;this.pause();
  }
  // Nothing learnt over a break may be mixed with what comes after it.
  pause(){this.frames=this.seconds=this.slow=this.calm=0;this.physicsMs=this.drawMs=0;this.freezes=0;this.running=false;}
  get step(){return (TIERS.indexOf(this.tier)*(MOST_DETAIL_OFF+1)+this.detail)*4+(this.small?2:0)+(this.sharp?0:1);}
  get scale(){return this.small?SMALL:1;}
  /* One picture, `seconds` after the one before. `choose` is false when the
     sailor has picked a level; the rate is still counted. True when a second
     has been counted up. `built` is true when new shaders have been built since
     the last picture. */
  frame(seconds,{choose=true,limit=0,gpuMs=null,debt=0,built=false}={}){
    if(!this.running){this.running=true;return false;}
    // A freeze, or a wait for shaders, is not the level's rate: the second it
    // fell in starts again. A machine that stalls over and over is slow.
    const freeze=seconds>FREEZE&&seconds>4/this.fps;
    if((freeze||built)&&this.freezes<MOST_FREEZES){
      this.freezes++;this.frames=this.seconds=this.physicsMs=this.drawMs=0;return false;
    }
    this.frames++;this.seconds+=seconds;
    if(this.seconds<1)return false;
    this.fps=this.frames/this.seconds;
    const physics=this.physicsMs/(this.seconds*1000),draw=this.drawMs/(this.seconds*1000);
    this.frames=this.seconds=this.physicsMs=this.drawMs=this.freezes=0;
    if(choose)this.judge(physics,draw,gpuMs,Math.min(60,limit||60,this.screen),debt);
    return true;
  }
  judge(physics,draw,gpu,goal,debt){
    // Milliseconds of known work behind one picture.
    this.work=Math.max((physics+draw)*1000/this.fps,gpu??0);
    this.load=physics>.52?'physics':gpu>=12?'gpu':draw>.46?'scene':gpu==null?'unmeasured':'headroom';
    this.slow=this.fps<goal*.78?this.slow+1:0;
    this.calm=this.fps>=goal*.92&&debt<.034?this.calm+1:0;
    if(this.trial>0&&--this.trial===0)this.wait=FIRST_WAIT;
    if(this.fps>this.screen*1.2)this.screen=Infinity;
    if(this.slow>=2){
      if(!this.fall)this.fall={fps:this.fps,tier:this.tier,detail:this.detail,sharp:this.sharp,small:this.small,steps:0};
      if(this.screenIsSlow())return;
      // Far from the goal it takes two steps at once, so the first seconds are enough.
      const moved=this.down(gpu)+(this.fps<goal*.4?this.down(gpu):0);
      if(!moved)return;
      this.fall.steps+=moved;
      if(this.trial>0)this.wait=Math.min(LONGEST_WAIT,this.wait*3);
      this.trial=this.slow=this.calm=0;
    }else if(this.calm){
      this.fall=null;
      if(this.calm>=this.wait&&this.up()){this.calm=0;this.trial=PROOF;}
    }
  }
  down(gpu){
    // Sharpness is the dearest of what High adds and the least missed.
    if(this.tier==='high'&&this.sharp){this.sharp=false;return 1;}
    const tier=TIERS.indexOf(this.tier),last=tier===TIERS.length-1;
    // Some drivers have no clock on the graphics card, or stop answering. When
    // less work for the processor did not help, a smaller picture is next.
    const smaller=this.load==='gpu'||this.load==='unmeasured'||this.detail===MOST_DETAIL_OFF;
    // Fewer points only helps the graphics card.
    if((this.load==='gpu'||this.load==='unmeasured')&&!this.small)this.small=true;
    else if(smaller&&!last)this.tier=TIERS[tier+1];
    else if(this.detail<MOST_DETAIL_OFF)this.detail++;
    else return 0;
    return 1;
  }
  up(){
    const tier=TIERS.indexOf(this.tier);
    if(this.detail>0)this.detail--;else if(tier>0)this.tier=TIERS[tier-1];else if(this.small)this.small=false;else if(!this.sharp)this.sharp=true;else return false;
    return true;
  }
  /* A laptop that saves its battery shows 30 pictures a second however little
     is drawn. When two steps down changed nothing and the work fills less than
     half of a picture at 60, the screen is the reason: put back what was taken
     away. Without a clock on the graphics card it takes every step to be sure. */
  screenIsSlow(){
    const f=this.fall,idle=this.load==='headroom'&&this.work<8;
    const sure=idle?2:this.load==='unmeasured'?4:Infinity;
    if(f.steps<sure||this.fps<20||Math.abs(this.fps-f.fps)>f.fps*.06)return false;
    this.tier=f.tier;this.detail=f.detail;this.sharp=f.sharp;this.small=f.small;this.screen=Math.max(20,this.fps);this.fall=null;this.slow=this.calm=0;return true;
  }
}

/* When the next picture is due under a limit. It counts from when the last one
   should have come, so 60 stays 60 on a screen that shows 144. */
class Pace{
  constructor(){this.next=0;}
  due(now,limit){
    if(!limit){this.next=0;return true;}
    const gap=1000/limit;
    if(now<this.next-1)return false;
    this.next=now-this.next>gap?now+gap:this.next+gap;return true;
  }
}

// The rate and the slowest hundredth over the last ten seconds, for the meter.
class Meter{
  constructor(){this.times=[];this.total=0;}
  clear(){this.times.length=0;this.total=0;}
  add(ms){
    this.times.push(ms);this.total+=ms;
    while(this.total>10_000&&this.times.length>1)this.total-=this.times.shift();
  }
  read(){
    if(this.times.length<20)return null;
    const slowest=[...this.times].sort((a,b)=>b-a),n=Math.max(1,Math.round(slowest.length*.01));
    let sum=0;for(let i=0;i<n;i++)sum+=slowest[i];
    return {fps:this.times.length*1000/this.total,low:n*1000/sum};
  }
}
return {TIERS,LIMITS,AutoLevel,Pace,Meter,known};
});
