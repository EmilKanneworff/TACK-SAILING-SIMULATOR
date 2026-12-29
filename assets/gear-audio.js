/* Sound of the anchor gear, and of the hull and her fenders against something
   hard. Recordings of a chain, of blows on wood and of a creaking hull lie over
   what is synthesised, which is all there is until they are fetched. Nothing is connected while it is quiet,
   so a boat that neither anchors nor touches costs nothing. The volume comes
   from the player's own setting, by way of the caller. */
(function(){
'use strict';
const Bank=globalThis.TackSoundBank,BLOWS=['stoed-1','stoed-2','stoed-3','stoed-4','stoed-5'],CREAKS=['knirk-1','knirk-2'];
// One anchor sound for every boat: chain, rope, windlass or hands, splash, the
// blow on the bottom and the catch. Each boat bends it to her own gear.
const ANCHORING=['anker-ud','anker-tov','anker-hal','anker-haand','anker-hal-lille','anker-plask','anker-bund','anker-laas'];
// Loudness and pitch from the anchor's mass and the chain's mass per metre; the
// recordings are made for Turbaad 43's 20 kg and 2.3 kg. What hauls it in
// stands with the anchor in SailingGear.ANCHOR.
function fit(boat){
 const k=globalThis.SailingGear?.ANCHOR[boat]??{mass:20,chainMass:2.3,windlass:'big'};
 return {loud:clamp(.35+.65*Math.cbrt(k.mass/20),.6,1.25),tone:clamp((20/k.mass)**(1/6),.78,1.45),links:clamp(Math.cbrt(k.chainMass/2.3),.6,1.2),
  pitch:clamp((2.3/k.chainMass)**.35,.75,1.6),line:clamp((10/k.mass)**.15,.8,1.3),windlass:k.windlass??'hands'};
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),number=x=>Number.isFinite(x)?x:0,mix=(a,b,t)=>a+(b-a)*t;
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};}
// Links of chain over a roller: sharp, ringing knocks at uneven times.
function chain(rate){
 const out=new Float32Array(rate*2),noise=random(3301),links=46;
 for(let k=0;k<links;k++){
  const at=Math.round((k+.32*noise())*out.length/links),strength=.6+.4*Math.abs(noise()),ring=1500+900*noise();
  for(let i=0;i<rate*.06;i++){
   const t=i/rate,v=strength*(Math.exp(-t*95)*Math.sin(6.283*ring*t)*.5+Math.exp(-t*60)*Math.sin(6.283*(ring*.37)*t)*.5+Math.exp(-t*240)*noise()*.8);
   out[(at+i+out.length)%out.length]+=v;
  }
 }
 return level(out,.16);
}
// Rough noise with slow lumps in it, for water, wood and scraping.
function rough(rate){
 const out=new Float32Array(rate*2),noise=random(7717);let low=0,slow=0;
 for(let i=0;i<out.length;i++){const n=noise();low=.93*low+.07*n;slow=.9993*slow+.0007*n;out[i]=(.55*n+1.6*low)*(1+22*slow);}
 return level(out,.2);
}
function level(samples,to){let power=0;for(const v of samples)power+=v*v/samples.length;const gain=to/Math.sqrt(power);for(let i=0;i<samples.length;i++)samples[i]*=gain;return samples;}

function create(ctx,destination){
 const roll=Bank.dice(2707);let g=null,connected=false,quietAt=0,last=null,creakAt=0,turn=0;
 function build(){
  const sources=[],gain=(to,value=0)=>{const n=ctx.createGain();n.gain.value=value;n.connect(to);return n;};
  const filter=(type,frequency,q,to)=>{const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=frequency;f.Q.value=q;f.connect(to);return f;};
  const loop=(samples,rate,...to)=>{const b=ctx.createBuffer(1,samples.length,rate);b.copyToChannel(samples,0);const n=ctx.createBufferSource();n.buffer=b;n.loop=true;for(const t of to)n.connect(t);n.start();sources.push(n);return n;};
  const tone=(type,frequency,to)=>{const o=ctx.createOscillator();o.type=type;o.frequency.value=frequency;o.connect(to);o.start();sources.push(o);return o;};
  const output=ctx.createGain();output.gain.value=0;
  const rattle=gain(output),links=loop(chain(22050),22050,filter('highpass',420,.6,rattle));
  const motor=gain(output),hum=tone('sawtooth',88,filter('lowpass',380,1.1,motor));
  const rope=gain(output),ropeTone=filter('bandpass',900,.8,rope);
  const water=gain(output),waterTone=filter('lowpass',1500,.6,water);
  const knock=gain(output),knockTone=filter('lowpass',210,1.4,knock);
  const scrape=gain(output),scrapeTone=filter('bandpass',760,1.1,scrape);
  // Sand and gravel under a keel: broad, dull and grinding.
  const sand=gain(output),sandTone=filter('lowpass',520,.7,filter('highpass',70,.6,sand));
  loop(rough(22050),22050,ropeTone,waterTone,knockTone,scrapeTone,sandTone);
  const body=gain(output),bodyTone=tone('sine',74,body),clank=gain(output);
  tone('triangle',412,clank);tone('triangle',1033,clank);
  // Rubber on a wet hull: a tone that sticks and slips, never quite steady.
  const squeak=gain(output),rubber=tone('sawtooth',520,filter('bandpass',760,3.2,squeak)),wobble=gain(rubber.detune,170);tone('sine',11.3,wobble);
  const chain2=new Bank.Bed(ctx,'kaede',output),[cable,rode,windlass,hands,whine]=ANCHORING.slice(0,5).map(n=>new Bank.Bed(ctx,n,output));
  return {chain2,cable,rode,windlass,hands,whine,output,rattle,links,motor,hum,rope,ropeTone,water,waterTone,knock,knockTone,scrape,scrapeTone,sand,sandTone,body,bodyTone,clank,squeak,rubber,sources};
 }
 const to=(param,value,seconds,t=ctx.currentTime)=>param.setTargetAtTime(value,t,seconds);
 function hit(param,strength,rise,fall,t=ctx.currentTime){param.cancelScheduledValues(t);to(param,strength,rise,t);to(param,0,fall,t+rise*4);}
 // What there is to hear in this picture of the boat.
 function listen(s){
  const a=s.gear?.anchor,t=s.touch,k=a&&globalThis.SailingGear?.ANCHOR[s.boatId],ground=s.ground||{};
  const water=a?.fall!=null&&globalThis.SailPhysics?a.fall>globalThis.SailPhysics.bodyPoint(s,globalThis.SailingGear.bowPoint(globalThis.SailPhysics.configFor(s))).z:null;
 const landed=a&&a.fall==null;
  // Aground: how much of her weight the bed carries, and how fast she drags over it.
  const bed=ground.contact&&ground.point?.bedHeight!=null&&!ground.dockId&&(!s.tow||s.tow.off)?clamp(number(ground.peak)/(9.81*(globalThis.SailPhysics?.configFor(s).mass||1e3))*4,.25,1):0;
  return {bed,going:Math.hypot(number(s.vx),number(s.vy)),boat:s.boatId,time:number(s.time),run:number(a?.run),chain:a?clamp((number(k?.chain)-number(a.rode))/2+.5,0,1):0,out:!!a,water,landed,
   mass:number(k?.mass),heavy:number(k?.pull)>2000,touches:number(t?.n),blow:t?.last||null,
   tube:!!s.gear?.tube,fallen:number(s.gear?.tube?.fallen),rub:t&&Math.abs(number(s.time)-t.hull)<.1?clamp(number(t.slide),0,3):0,press:number(t?.load),fender:ground.fenders?number(ground.fenders.load):0,roll:number(ground.fenders?.slide)};
 }
 function silence(t){
  if(!connected)return;
  if(!quietAt){to(g.output.gain,0,.06,t);quietAt=t+.5;}
  else if(t>=quietAt){g.output.disconnect();connected=false;quietAt=0;}
 }
 let heardAt=-9,groundAt=-9;
 function update(s,volume){
  // The anchor's recordings are fetched as soon as there is a boat that carries
  // one, ahead of the other sounds, so that they are there the first time it goes.
  if(s&&globalThis.SailingGear?.ANCHOR[s.boatId])for(const name of ANCHORING)Bank.load(ctx,name,true);
  const t=ctx.currentTime,on=clamp(number(volume),0,1),before=last,now=last=s?listen(s):null;
  if(!now||!on)return silence(t);
  const same=before&&before.boat===now.boat&&now.time>=before.time&&now.time-before.time<1;
  const running=Math.abs(now.run)>.05,splash=same&&before.water===false&&now.water===true,surfaced=same&&before.water===true&&now.water===false,landed=same&&before.water!==null&&now.landed&&!before.landed;
  const fell=same&&now.fallen>before.fallen,home=same&&before.out&&!now.out,struck=same&&now.touches>before.touches?now.blow:null;
  const dragged=now.bed*clamp((now.going-.08)/1.5,0,1),aground=same&&now.bed&&!before.bed&&now.going>.35&&t-groundAt>.6;if(now.bed)groundAt=t;
  if(fell||running||splash||surfaced||landed||home||struck||now.rub||now.fender>40||dragged||aground)heardAt=t;
  if(t-heardAt>1.6)return silence(t);
  g??=build();
  if(!connected){g.output.gain.cancelScheduledValues(t);g.output.gain.setValueAtTime(0,t);g.output.connect(destination);connected=true;}
  quietAt=0;to(g.output.gain,on,.03);
  // Chain rattles over the roller; rope only whispers through the fairlead.
  const speed=Math.abs(now.run),size=clamp(.35+Math.cbrt(now.mass/20)*.45,.4,1);
  // The anchor's own recordings take over once they are all there. Chain is
  // heard as long as chain runs over the roller, then the rope.
  const own=ANCHORING.every(Bank.get),f=fit(now.boat),pace=clamp(speed/2.4,0,1),eased=clamp(pace,.3,1),hauling=now.run<-.05,paying=now.run>.05,quick=mix(.88,1.08,pace);
  g.cable.to(own&&running?now.chain*eased*f.links*(hauling?.9:1.3):0,f.pitch*quick,running?.04:.07,t);
  g.rode.to(own&&running?(1-now.chain)*eased*f.loud*.6:0,f.line*quick,running?.06:.08,t);
  g.windlass.to(own&&hauling&&f.windlass==='big'?clamp(pace,.45,1)*f.loud*.9:0,Math.sqrt(f.tone)*quick,hauling?.06:.08,t);
  // A small windlass hums higher and more quietly than the big one.
  g.whine.to(own&&hauling&&f.windlass==='small'?clamp(pace,.45,1)*f.loud*.6:0,quick,hauling?.06:.08,t);
  g.hands.to(own&&hauling&&f.windlass==='hands'?clamp(pace,.45,1)*f.loud*.9:0,f.line*quick,hauling?.06:.08,t);
  const clatter=running&&!own?now.chain*size*clamp(speed/2.6,.15,1):0,real=g.chain2.here&&clatter>0;
  g.chain2.to(clatter*1.5,clamp(.74+.15*speed,.74,1.2),running?.05:.09,t);
  to(g.rattle.gain,clatter*(real?.12:.85),running?.05:.09);
  to(g.links.playbackRate,clamp(.35+speed*.3,.35,1.5),.1);
  to(g.rope.gain,running&&!own?(1-now.chain)*clamp(speed/3,.1,1)*.32:0,.08);
  to(g.motor.gain,now.run<-.05&&now.heavy&&!own?.16:0,.1);to(g.hum.frequency,72+13*speed,.15);
  if(splash&&own)Bank.shot(ctx,'anker-plask',g.output,{gain:.6*f.loud,rate:f.tone});
  else if(splash){Bank.shot(ctx,size>.75?'plask-1':'plask-2',g.output,{gain:.75*size,rate:mix(1.2,.85,size)});hit(g.water.gain,1.5*size,.012,.24,t);g.waterTone.frequency.cancelScheduledValues(t);g.waterTone.frequency.setValueAtTime(2600,t);to(g.waterTone.frequency,500,.18,t+.03);hit(g.knock.gain,.8*size,.008,.09,t);}
  if(now.out||now.tube)for(const name of ['plask-1','plask-2','plask-3'])Bank.load(ctx,name);
  // Someone thrown off the towed tube, some twenty metres astern.
  if(fell){Bank.shot(ctx,'plask-1',g.output,{gain:.55,rate:mix(.9,1.05,roll())});hit(g.water.gain,.8,.015,.3,t);}
  if(surfaced){Bank.shot(ctx,'plask-3',g.output,{gain:.4*size,rate:.95});hit(g.water.gain,.5*size,.04,.2,t);}
  if(landed){if(own)Bank.shot(ctx,'anker-bund',g.output,{gain:.72*f.loud,rate:f.tone});else hit(g.knock.gain,.5*size,.01,.12,t);}
  if(home&&own)Bank.shot(ctx,'anker-laas',g.output,{gain:.85*f.loud,rate:f.tone});
  else if(home){hit(g.clank.gain,.22*size,.002,.05,t);hit(g.knock.gain,.7*size,.004,.05,t);}
  if(struck)strike(struck,t);
  if(aground){const push=clamp(now.going/5,.12,1);for(const name of BLOWS)Bank.load(ctx,name);Bank.shot(ctx,BLOWS[Math.floor(roll()*BLOWS.length)],g.output,{gain:1.1*push,rate:mix(.55,.65,roll())});hit(g.knock.gain,3.4*push,.012,.16,t);}
  to(g.sand.gain,2.6*Math.sqrt(dragged)*now.bed,dragged?.05:.15);
  to(g.sandTone.frequency,clamp(300+230*now.going,300,1500),.1);
  // The hull rubs with a harsh, dry noise. Fenders only creak.
  to(g.scrape.gain,now.rub>.03?clamp(now.rub/.8,0,1)*clamp(now.press/4,.15,1)*.8:0,.05);
  to(g.scrapeTone.frequency,560+500*clamp(now.rub,0,1.2),.1);
  const creak=now.fender>40?clamp(now.fender/9000,.08,1)*clamp(Math.abs(now.roll)/.25,.04,1):0;
  to(g.squeak.gain,creak*.10,.07);
  // Wood and rubber working against each other, never twice alike.
  if(creak>.03){for(const name of CREAKS)Bank.load(ctx,name);if(t>creakAt){if(creakAt)Bank.shot(ctx,CREAKS[roll()<.5?0:1],g.output,{gain:clamp(.10+.55*creak,0,.5)*mix(.6,1,roll()),rate:mix(.82,1.12,roll()),pan:mix(-.4,.4,roll())});creakAt=t+mix(1.8,6.5,roll());}}
  to(g.rubber.frequency,380+260*clamp(now.fender/16000,0,1)+140*clamp(Math.abs(now.roll),0,1),.12);
 }
 // A blow: dull and long from a heavy hull, sharp from a light one. Against
 // fenders there is only the push of air and rubber.
 function strike(blow,t){
  const force=clamp(Math.sqrt(number(blow.energy)/9000),.05,1);
  for(const name of BLOWS)Bank.load(ctx,name);turn=(turn+1+Math.floor(roll()*3))%BLOWS.length;
  const weight=clamp(Math.cbrt(number(blow.mass)/9000),.2,1.5),rubber=blow.soft||last?.boat==='rib'||last?.boat==='gummi'||blow.material==='tube'||blow.material==='rubber';
  // The rig rings, and a buoy is a hollow drum.
  const rig=/^(mast|boom|sprit|arch|windscreen)$/.test(blow.part||''),hollow=blow.material==='plastic'||blow.against==='buoy';
  if(rig)hit(g.clank.gain,.30*force+.03,.002,.09,t);
  // A light hull answers high and short, a heavy one low. Rubber only thuds.
  Bank.shot(ctx,BLOWS[turn],g.output,{gain:(rubber?.45:rig||hollow?.60:1.15)*force,rate:clamp((rubber?.80:rig||hollow?1.45:1.16)/weight**.32,.70,1.60)*mix(.94,1.06,roll()),pan:mix(-.25,.25,roll())});
  if(rig||hollow)return;
  if(blow.soft){hit(g.knock.gain,.35*force,.03,.12,t);hit(g.squeak.gain,.10*force+.02,.03,.16,t);return;}
  const heavy=clamp(Math.cbrt(number(blow.mass)/9000),.2,1.5);
  g.bodyTone.frequency.cancelScheduledValues(t);g.bodyTone.frequency.setValueAtTime(105/heavy**.5,t);to(g.bodyTone.frequency,52/heavy**.4,.07,t);
  hit(g.body.gain,1.5*force,.004,.11*heavy,t);hit(g.knock.gain,2.4*force,.003,.07*heavy,t);hit(g.scrape.gain,1.1*force,.005,.10,t);
 }
 function stop(){if(!g)return;for(const n of g.sources)n.stop();g.output.disconnect();g=null;connected=false;quietAt=0;last=null;}
 return {update,stop};
}
globalThis.TackGearAudio={create};
})();
