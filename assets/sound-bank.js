/* The recordings. Small files in assets/sound, fetched one or two at a time once
 * the game is running and only when a boat needs them. Nothing waits for them:
 * until they are there, or if they never come, the synthesis goes on by itself.
 *
 * A loop's file begins with a little of its own end and closes with a little of
 * its start. The player turns round at `start` and `start + loop`, inside that
 * overlap, so a coder's silence at the ends is never heard.
 * Loops lie at -20 dB rms. Single sounds peak at -3 dB.
 * Every entry names who made the sound and under which licence; see
 * docs/LYDKILDER.md, and the small print under Om spillet.
 */
(function(global){
'use strict';
const BASE=global.document?.currentScript?.src?new URL('sound/',global.document.currentScript.src).href:'assets/sound/';
const START=.06,clips=new Map(),sources=new Map(),queue=[];let busy=0;
// source: {by,title,licence,link}. clip: {file,loop?,from?,rpm?,gain?}
const cite=list=>{for(const [id,v] of Object.entries(list))sources.set(id,{id,...v});};
const add=list=>{for(const [name,v] of Object.entries(list))clips.set(name,{name,gain:1,...v,buffer:null,promise:null});};
function next(){
 while(busy<2&&queue.length){
  const {clip,ctx,done}=queue.shift();busy++;
  fetch(BASE+clip.file,{priority:'low'}).then(r=>{if(!r.ok)throw Error(r.status);return r.arrayBuffer();}).then(b=>ctx.decodeAudioData(b))
   .then(b=>{clip.buffer=b;done(clip);},()=>{clip.failed=true;done(null);}).then(()=>{busy--;next();});
 }
}
// Resolves with the clip, or with null if it can't be had. Asking twice is free.
// first: it goes to the head of the line.
function load(ctx,name,first){
 const clip=clips.get(name);if(!clip)return Promise.resolve(null);
 return clip.promise??=new Promise(done=>{queue[first?'unshift':'push']({clip,ctx,done});next();});
}
const get=name=>{const c=clips.get(name);return c?.buffer?c:null;};
const loadAll=(ctx,names)=>Promise.all(names.map(n=>load(ctx,n))).then(all=>all.every(Boolean)?all:null);
// A source for a clip that is there. Loops go round; start them where you like.
function source(ctx,name){
 const c=typeof name==='string'?get(name):name;if(!c?.buffer)return null;
 const node=ctx.createBufferSource();node.buffer=c.buffer;
 if(c.loop){node.loop=true;node.loopStart=c.start??START;node.loopEnd=node.loopStart+c.loop;}
 return node;
}
// One stroke of a single sound. It cleans up after itself.
function shot(ctx,name,out,{gain=1,rate=1,at=0,pan=0}={}){
 const node=source(ctx,name),c=get(name);if(!node)return null;
 const g=ctx.createGain();g.gain.value=gain*c.gain;node.playbackRate.value=rate;node.connect(g);let end=g;
 if(pan&&ctx.createStereoPanner){end=ctx.createStereoPanner();end.pan.value=pan;g.connect(end);}
 end.connect(out);node.onended=()=>end.disconnect();node.start(Math.max(ctx.currentTime,at));node.level=g.gain;node.full=c.gain;return node;
}
// A turning knob on an AudioParam. It glides, and stays quiet while the value does.
class Knob{
 constructor(param,value,slack=.004){this.param=param;this.slack=slack;this.last=value??param.value;if(value!==undefined)param.value=value;}
 to(value,seconds,t){
  if(!Number.isFinite(value))return;const gap=Math.abs(value-this.last);
  if(gap<=this.slack*Math.abs(this.last)||gap===0)return;
  this.last=value;this.param.setTargetAtTime(value,t,seconds);
 }
 // A blow: up fast, then away.
 hit(value,rise,fall,t){this.param.cancelScheduledValues(t);this.param.setTargetAtTime(value,t,rise);this.param.setTargetAtTime(0,t+rise*4,fall);this.last=NaN;}
}
// A loop at a level that comes and goes. It is fetched the first time it is to be
// heard, starts at a new place every time, and is taken away when it is silent.
let turn=0;
class Bed{
 constructor(ctx,name,out,{rate=1}={}){
  this.ctx=ctx;this.name=name;this.gain=ctx.createGain();this.gain.gain.value=0;this.gain.connect(out);this.level=new Knob(this.gain.gain,0,.02);this.start=rate;this.node=null;this.idle=0;
 }
 get here(){return !!this.node;}
 to(level,rate,seconds,t){
  if(level<.0015){
   if(!this.node)return;this.level.to(0,seconds,t);
   if(!this.idle)this.idle=t+seconds*6+.5;else if(t>this.idle){this.node.stop();this.node.disconnect();this.node=null;this.idle=0;}
   return;
  }
  this.idle=0;
  if(!this.node){
   if(!get(this.name)){load(this.ctx,this.name);return;}
   const node=this.node=source(this.ctx,this.name);this.speed=new Knob(node.playbackRate,rate,.012);node.connect(this.gain);
   turn=(turn*7+3)%29;node.start(0,node.loopStart+turn/29*(node.loopEnd-node.loopStart));
  }
  this.level.to(level*clips.get(this.name).gain,seconds,t);this.speed.to(rate,seconds,t);
 }
 stop(){this.node?.stop();this.node?.disconnect();this.node=null;this.gain.disconnect();}
}
// Sets a value only when it has moved. For the many that mostly stand still.
function ease(slack=.004){
 const held=new WeakMap();
 return (param,value,seconds,t)=>{const was=held.get(param);if(was!==undefined&&Math.abs(value-was)<=slack*Math.abs(was))return;held.set(param,value);param.setTargetAtTime(value,t,seconds);};
}
// Numbers that never come in the same order as anything else, and the same way each time.
function dice(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295;};}
const credits=()=>{const used=new Set([...clips.values()].flatMap(c=>c.from||[]));return [...sources.values()].filter(s=>used.has(s.id));};
// Who recorded what, in small print: only the sounds whose licence asks for it. CC BY asks for
// title, maker, link, licence, and to say that it was changed. docs/LYDKILDER.md keeps them all.
const CC='https://creativecommons.org/',TERMS={'CC BY 4.0':CC+'licenses/by/4.0/deed.da','CC BY 3.0':CC+'licenses/by/3.0/deed.da'};
function sign(node){
 if(node.childElementCount)return;
 const link=(text,href)=>{if(!href)return text;const a=document.createElement('a');a.href=href;a.target='_blank';a.rel='noopener';a.textContent=text;return a;};
 node.append('Lyd, klippet og bearbejdet til spillet:');
 for(const s of credits().filter(s=>TERMS[s.licence])){const row=document.createElement('span');row.append(link(s.title,s.link),' af '+s.by+' (',link(s.licence,TERMS[s.licence]),')');node.append(row);}
}
global.TackSoundBank={add,cite,load,loadAll,get,source,shot,credits,sign,Knob,Bed,ease,dice,START,get names(){return [...clips.keys()];}};
})(globalThis);
