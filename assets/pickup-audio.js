/* Sound of the pickup: a four-cylinder turbodiesel from recordings, its exhaust
 * above and under water, and the tyres on dry concrete, on the wet ramp and in
 * the water. Every level follows a number from the physics. Until the
 * recordings are there, and if they never come, the engine is worked out.
 */
(function(global){
'use strict';
const IDLE=760,RATE=22050,PIPE={x:-1.06,y:.41,bore:.10};
// The revolutions the loops of whole working cycles are made at.
const STEPS=[760,1250,1750,2600],NAMES=STEPS.map(rpm=>'pickup-'+rpm);
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
// What there is to hear, from the state of the car alone.
function heed(car){
 const S=global.SailingSlipway,c=Math.cos(car.theta),s=Math.sin(car.theta),A=global.SailingPickup.CAR,G=(x,y)=>{const h=S.height(x,y);return h>-Infinity?h:S.top;};
 // The tail pipe hangs behind the rear axle; the water stands at nought.
 const pipe=clamp(.5-((car.heave||0)+PIPE.y+PIPE.x*Math.sin(car.pitch||0))/PIPE.bore,0,1);
 let wet=0,wade=0;for(const x of [0,A.wheelbase]){const z=G(car.x+x*c,car.y+x*s);wet+=smooth(.42,.12,z)/2;wade+=clamp(-z/.30,0,1)/2;}
 const speed=Math.hypot(car.speed||0,car.side||0),slip=Math.max(0,...(car.slip||[]).map(Math.abs));
 return {beat:Math.max(0,car.rpm||0)/30,share:clamp(((car.rpm||0)-IDLE)/2300,0,1),load:clamp(car.load||0,0,1),running:car.stalled?0:smooth(60,500,car.rpm||0),pipe,wet,wade,speed,slip};
}
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};}
function level(out,rms){let mean=0,power=0;for(const v of out)mean+=v/out.length;for(const v of out)power+=(v-mean)**2/out.length;const k=rms/Math.sqrt(power||1);for(let i=0;i<out.length;i++)out[i]=(out[i]-mean)*k;return out;}
// Twelve working cycles at idle, four strokes in each. No two are alike, so the
// repeat is not heard, and the tail wraps round so there is no seam.
function strokes(kind){
 const cycle=Math.round(RATE*120/IDLE),out=new Float32Array(cycle*12),noise=random(kind==='push'?611:2203),strength=[1,.86,.96,.90],tail=Math.round(RATE*(kind==='push'?.085:.018));
 for(let k=0;k<48;k++){
  const at=Math.round((k+noise()*.022)*cycle/4)+out.length,power=strength[k%4]*(1+noise()*.10),pitch=1+noise()*.05;let low=0;
  for(let i=0;i<tail;i++){
   const t=i/RATE;let v;
   if(kind==='push')v=(1-Math.exp(-t*700))*(Math.exp(-t*46)*Math.sin(2*Math.PI*58*pitch*t)+.45*Math.exp(-t*80)*Math.sin(2*Math.PI*131*pitch*t+.6)+.22*Math.exp(-t*120)*Math.sin(2*Math.PI*263*pitch*t));
   // The knock of the injection: a dry rap from the block itself.
   else{low+=.5*(noise()-low);v=(1-Math.exp(-t*5000))*(Math.exp(-t*420)*(.6*low+.5*Math.sin(2*Math.PI*1650*pitch*t))+.4*Math.exp(-t*300)*Math.sin(2*Math.PI*870*pitch*t));}
   out[(at+i)%out.length]+=power*v;
  }
 }
 return level(out,.22);
}
// Gas let out under water comes up in gulps: big low bubbles with small ones
// around them, each rising a little in pitch as it goes.
function bubbles(){
 const out=new Float32Array(RATE*4),noise=random(7717),add=(at,pitch,size,length)=>{const n=Math.round(length*4*RATE);let phase=0;for(let i=0;i<n;i++){const t=i/RATE;phase+=2*Math.PI*pitch*(1+.5*t/length*.35)/RATE;out[(at+i)%out.length]+=size*(1-Math.exp(-t*600))*Math.exp(-t/length)*Math.sin(phase);}};
 for(let k=0;k<44;k++){
  const at=Math.round((k+.35*noise())*out.length/44+out.length)%out.length,big=1+.35*noise();add(at,mix(105,190,.5+.5*noise()),big,.032);add((at+700)%out.length,mix(210,340,.5+.5*noise()),.55*big,.020);
  for(let j=0;j<4;j++)add((at+Math.round((.5+.5*noise())*1900))%out.length,mix(420,1250,(.5+.5*noise())**2),.10+.12*Math.abs(noise()),.009);
 }
 return level(out,.22);
}
function hiss(){const out=new Float32Array(RATE*3),noise=random(90211);for(let i=0;i<out.length;i++)out[i]=noise();return level(out,.22);}
function create(ctx,destination){
 let g=null,quiet=0;const LOOPS={},Bank=global.TackSoundBank;
 Bank?.loadAll(ctx,NAMES);
 function build(){
  const sources=[],nodes=[],put=n=>{nodes.push(n);return n;};
  const gain=(to,value=0)=>{const n=put(ctx.createGain());n.gain.value=value;n.connect(to);return n;};
  const filter=(type,frequency,q,to)=>{const n=put(ctx.createBiquadFilter());n.type=type;n.frequency.value=frequency;n.Q.value=q;n.connect(to);return n;};
  const run=(name,make,...to)=>{const samples=LOOPS[name]??=make(),buffer=ctx.createBuffer(1,samples.length,RATE);buffer.copyToChannel(samples,0);const n=ctx.createBufferSource();n.buffer=buffer;n.loop=true;for(const x of to)n.connect(x);n.start();sources.push(n);return n;};
  const output=put(ctx.createGain());output.gain.value=0;
  // The exhaust is heard through its pipe, the knock straight from the block.
  const exhaust=gain(output),muffle=filter('lowpass',420,.7,exhaust),knock=gain(output),block=filter('highpass',500,.6,knock);
  const push=run('push',()=>strokes('push'),muffle),rap=run('knock',()=>strokes('knock'),block);
  const gulp=gain(output),blow=run('bubbles',bubbles,gulp);
  const roll=gain(output),tread=filter('bandpass',420,.8,roll),spray=gain(output),film=filter('highpass',2300,.5,spray),wash=gain(output),surge=filter('lowpass',620,.6,wash),turbo=gain(output),wheel=filter('bandpass',2600,9,turbo);
  run('hiss',hiss,tread,film,surge,wheel);
  // The recordings are heard past a lid that the load opens and the water shuts.
  const engine=gain(output),lid=filter('lowpass',4000,.5,engine);
  return {layers:null,engine,lid,gain,output,exhaust,muffle,knock,push,rap,gulp,blow,roll,tread,spray,wash,surge,turbo,wheel,sources,nodes};
 }
 const to=(param,value,seconds)=>param.setTargetAtTime(value,ctx.currentTime,seconds);
 // Recordings in place of the worked-out engine, once all of them have come.
 function fit(){
  if(g.layers||!Bank||!NAMES.every(n=>Bank.get(n)))return;
  g.layers=NAMES.map((name,i)=>{const source=Bank.source(ctx,name),level=g.gain(g.lid);source.connect(level);source.start(0,source.loopStart);g.sources.push(source);return {source,level,rpm:STEPS[i],scale:Bank.get(name).gain};});
  for(const s of [g.push,g.rap])s.stop(ctx.currentTime+.4);
 }
 function stop(){if(!g)return;for(const s of g.sources)s.stop();for(const n of [...g.sources,...g.nodes])n.disconnect();g=null;quiet=0;}
 return {
  update(car,volume){
   const now=ctx.currentTime;
   // Faded out, it is taken apart, and costs nothing until it is needed again.
   if(!car||!(volume>0)){if(!g)return;if(!quiet){to(g.output.gain,0,.06);quiet=now+.5;}else if(now>quiet)stop();return;}
   if(!g){g=build();g.output.connect(destination);}quiet=0;
   fit();
   const h=heed(car),dry=1-h.pipe,beat=Math.max(.35,h.beat*30/IDLE)*(1+.006*Math.sin(now*3.1)+.004*Math.sin(now*7.7)),made=g.layers?0:h.running;
   if(g.layers){
    // The two loops nearest the revs, so the firing tone is the one of the panel.
    const rpm=beat*IDLE,last=STEPS.length-1;let i=0;while(i<last-1&&rpm>STEPS[i+1])i++;
    const q=smooth(.15,.85,Math.log(rpm/STEPS[i])/Math.log(STEPS[i+1]/STEPS[i]))*Math.PI/2;
    g.layers.forEach((l,n)=>{to(l.source.playbackRate,rpm/l.rpm,.05);to(l.level.gain,l.scale*(n===i?Math.cos(q):n===i+1?Math.sin(q):0),.06);});
    to(g.engine.gain,h.running*(1.25+.25*h.share+.75*h.load)*mix(.45,1,dry),.05);to(g.lid.frequency,mix(280,1900+1500*h.share+2600*h.load,dry),.05);
   }
   to(g.output.gain,volume,.06);
   to(g.push.playbackRate,beat,.05);to(g.rap.playbackRate,beat,.05);
   // Under water the pulses are choked: dull and weak, and the gulps take over.
   to(g.exhaust.gain,made*(.62+.20*h.share+.42*h.load)*mix(.38,1,dry),.05);to(g.muffle.frequency,mix(170,380+420*h.share+480*h.load,dry),.05);
   to(g.knock.gain,made*(.13+.05*h.share+.10*h.load),.08);
   to(g.gulp.gain,h.running*h.pipe*(.62+.35*h.share+.30*h.load),.04);to(g.blow.playbackRate,.85+.45*h.share+.25*h.load,.08);
   to(g.turbo.gain,h.running*.55*h.share*(.35+.65*h.load),.25);to(g.wheel.frequency,1700+2600*h.share,.25);
   // Tyres: a hum on dry concrete, a hiss where it is wet, and a wash in water.
   const pace=clamp(h.speed/6,0,1.5);
   to(g.roll.gain,.55*pace*(1-.5*h.wet)*(1-h.wade)+.5*clamp(h.slip,0,1)*(1-h.wet),.07);to(g.tread.frequency,260+420*pace,.1);
   to(g.spray.gain,.34*Math.sqrt(pace)*h.wet*(1-.6*h.wade)*clamp(h.speed*3,0,1),.07);
   to(g.wash.gain,1.1*Math.sqrt(pace)*h.wade*clamp(h.speed*2,0,1),.09);to(g.surge.frequency,420+700*pace,.12);
  },
  stop
 };
}
global.TackPickupAudio={create,heed};
})(globalThis);
