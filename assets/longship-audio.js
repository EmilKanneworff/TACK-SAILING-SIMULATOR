/* Sound of the longship on top of the wind, sea and sail every boat has: sixty
 * blades that bite the water together at each stroke, never quite at once, and
 * an oak hull and its oars that creak as they work. The strokes are single oar
 * strokes cut from one recording (aare-1 to aare-6, docs/LYDKILDER.md); they
 * are timed by the stroke the simulation rows, so what is heard is what pulls.
 * The rowers grunt together as they pull (takt-1 to takt-4): at every stroke
 * when they row hard, now and then when they row easy, wearier as they tire.
 */
(function(global){
'use strict';
const Bank=globalThis.TackSoundBank,STROKES=['aare-1','aare-2','aare-3','aare-4','aare-5','aare-6'],CREAKS=['knirk-1','knirk-2'],CALLS=['takt-1','takt-2','takt-3','takt-4'];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
const pick=list=>list[Math.floor(Math.random()*list.length)];
function create(ctx,destination){
 let output=null,phase=null,pace=0,creakedAt=-9,loaded=false,called=null;
 function build(){
  output=ctx.createGain();output.gain.value=0;output.connect(destination);
  if(!loaded){for(const name of [...STROKES,...CREAKS,...CALLS])Bank.load(ctx,name);loaded=true;}
 }
 function stop(){if(output){output.disconnect();output=null;}phase=null;pace=0;}
 function update(s,volume){
  if(s?.boatId!=='longship')return stop();
  if(!output)build();
  const t=ctx.currentTime,r=s.oars||{},on=clamp(number(volume)),out=number(r.out),rate=number(r.rate);
  output.gain.setTargetAtTime(on,t,.08);
  // The catch is where the stroke begins: the blades go in together. Thirty a
  // side are heard as a few close bites, spread over a tenth of a second, the
  // aft oars a little after the stroke oars they follow.
  const now=number(r.phase);
  // The first stroke after a rest is a catch as well.
  if(phase!==null&&(now<phase||pace<=4&&rate>4)&&out>.6&&rate>4){
   const hard=smooth(10,32,rate)*(.55+.45*number(r.fresh??1)),level=(.22+.30*hard)*out;
   for(let i=0;i<4;i++)Bank.shot(ctx,pick(STROKES),output,{gain:level*(i?.7:1),rate:.86+.18*Math.random()-.06*hard,at:t+i*.028+Math.random()*.02,pan:(i%2?1:-1)*(.25+.35*Math.random())});
   // The crew's grunt as they pull: every stroke at a hard pace, now and then
   // at an easy one. Never the same voice twice running.
   if(Math.random()<.15+.85*smooth(16,26,rate)){
    const tired=1-number(r.fresh??1),voice=pick(CALLS.filter(n=>n!==called));called=voice;
    Bank.shot(ctx,voice,output,{gain:(.20+.22*smooth(14,30,rate))*out,rate:.97+.06*Math.random()-.06*tired,at:t+.04,pan:(Math.random()-.5)*.3});
   }
   // Oars working in their ports, now and then.
   if(t-creakedAt>2.5&&Math.random()<.35*hard+.12){creakedAt=t;Bank.shot(ctx,pick(CREAKS),output,{gain:.05+.06*hard,rate:.75+.2*Math.random(),at:t+.15,pan:(Math.random()-.5)*.8});}
  }
  phase=now;pace=rate;
  // Under sail the long hull creaks as she rolls and works in a sea.
  const work=Math.abs(number(s.heelRate))+.5*Math.abs(number(s.pitchRate));
  if(t-creakedAt>3.5&&work>.06&&Math.random()<work*.6){creakedAt=t;Bank.shot(ctx,pick(CREAKS),output,{gain:clamp(work*.5,.03,.12),rate:.65+.15*Math.random(),pan:(Math.random()-.5)*.6});}
 }
 return {update,stop};
}
global.TackLongshipAudio={create};
})(globalThis);
