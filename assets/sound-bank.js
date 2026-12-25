/* The recordings. Small files in assets/sound, fetched one or two at a time once
 * the game is running and only when a boat needs them. Nothing waits for them:
 * until they are there, or if they never come, the synthesis goes on by itself.
 *
 * A loop's file begins with a little of its own end and closes with a little of
 * its start. The player turns round at `start` and `start + loop`, inside that
 * overlap, so a coder's silence at the ends is never heard.
 * Loops lie at -20 dB rms. Single sounds peak at -3 dB.
 * Every entry names who made the sound and under which licence; see
 * docs/LYDKILDER.md, and the list under Personlig in the game.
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
function load(ctx,name){
 const clip=clips.get(name);if(!clip)return Promise.resolve(null);
 return clip.promise??=new Promise(done=>{queue.push({clip,ctx,done});next();});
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
 end.connect(out);node.onended=()=>end.disconnect();node.start(Math.max(ctx.currentTime,at));return node;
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
const credits=()=>{const used=new Set([...clips.values()].flatMap(c=>c.from||[]));return [...sources.values()].filter(s=>used.has(s.id));};
global.TackSoundBank={add,cite,load,loadAll,get,source,shot,credits,Knob,START,get names(){return [...clips.keys()];}};
})(globalThis);
