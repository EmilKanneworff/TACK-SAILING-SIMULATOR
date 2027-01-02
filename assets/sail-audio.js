/* The wind, and what it does to sails and rig. The wind is the apparent one: it
 * grows and rises in tone as she gains speed against it, and sinks when she runs
 * before it. Each flap of a sail is a sound of its own, at the moment the cloth
 * the player sees swings over, as hard as it swings. A sail that fills with a
 * jerk cracks. In hard wind the stays whistle and the halyards tap the mast.
 * A sail that is real cloth is heard as it moves: it flaps when its leech swings
 * back, and the sheet hums with the pull in it. No beat is laid on top.
 */
(function(global){
'use strict';
const Bank=global.TackSoundBank,{Knob,Bed}=Bank,clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t,number=x=>Number.isFinite(x)?x:0;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a));return x*x*(3-2*x);};
// rig: wires for the wind to whistle in. halyard: lines that can tap the mast.
// pitch: small sails flap high and quick, big ones low. strain: a sheet that
// creaks when the load comes on. pawl: tone of the winch or the ratchet block, Hz.
// A motor boat has no wires to sing in the wind: the register says which she is.
const motorboat=id=>global.SailingBoats?.CONFIGS[id]?.kind==='motor';
const RIGS={
 laser:{rig:.30,halyard:0,pitch:1.14,flap:.95,strain:0,pawl:3200},
 optimist:{rig:.24,halyard:0,pitch:1.30,flap:.80,strain:0,pawl:3600},
 skiff:{rig:.55,halyard:0,pitch:1.04,flap:1,strain:.3,pawl:3000},
 folkboat:{rig:.62,halyard:.5,pitch:1.0,flap:.95,strain:.6,pawl:2800},
 '29er':{rig:.50,halyard:0,pitch:1.12,flap:.95,strain:.28,pawl:3000},
 dinghy:{rig:.70,halyard:.5,pitch:.96,flap:1,strain:.8,pawl:2700},
 yacht:{rig:1,halyard:1,pitch:.86,flap:1.05,strain:1,pawl:2400},
 ac75:{rig:.55,halyard:0,pitch:.78,flap:1.15,strain:.9,pawl:0},
 ac72:{rig:.75,halyard:0,pitch:.80,flap:1.05,strain:.9,pawl:0},
 // A wool square sail on rope stays and a wooden mast: little to whistle in,
 // nothing to tap, no winch; the big cloth flaps low and the sheets creak.
 longship:{rig:.25,halyard:0,pitch:.78,flap:1.1,strain:.8,pawl:0}
};
// A boat's card (simulation/boat-cards.js) may bring her own, under 'rig'.
Object.assign(RIGS,global.SailingBoatCards?.table('rig'));
// Motor boats have no stays to whistle in, and their wind is a deep buffeting.
const FLAPS=['dug-1','dug-2','dug-3','dug-4','dug-5'],CRACKS=['smaeld-1','smaeld-2'];
// A wire or a shackle against a hollow mast, worked out from the notes such
// masts have in a harbour: about 560 and 1420 Hz.
function tap(ctx){
 const rate=22050,b=ctx.createBuffer(1,rate*.4,rate),d=b.getChannelData(0),roll=Bank.dice(733);
 for(let i=0;i<d.length;i++){const t=i/rate;d[i]=.5*Math.exp(-t*16)*Math.sin(3519*t)+.42*Math.exp(-t*28)*Math.sin(8922*t)+.20*Math.exp(-t*60)*Math.sin(17600*t)+.5*Math.exp(-t*900)*(roll()*2-1);}
 return b;
}
function create(ctx,out,{noise,breeze=out}){
 const gain=(to,value=0)=>{const g=ctx.createGain();g.gain.value=value;g.connect(to);return g;};
 const lane=(type,f,q,to=out)=>{const g=gain(to),b=ctx.createBiquadFilter();b.type=type;b.frequency.value=f;b.Q.value=q;noise.connect(b);b.connect(g);return {level:g,tone:b.frequency};};
 const air=lane('bandpass',440,.55,breeze),flap=lane('lowpass',170,1),boom=lane('lowpass',240,1),taut=lane('bandpass',430,6),pawl=lane('bandpass',2900,2.4);
 const wires=[lane('bandpass',300,11,breeze),lane('bandpass',440,13,breeze)],wind=new Bed(ctx,'vind',breeze),stays=new Bed(ctx,'rig',out),cloth=new Bed(ctx,'dug',out);
 const k={air:new Knob(air.level.gain,0,.02),tone:new Knob(air.tone,undefined,.02),flap:new Knob(flap.level.gain,0,.03),boom:new Knob(boom.level.gain,0),taut:new Knob(taut.level.gain,0,.02),howl:wires.map(w=>new Knob(w.level.gain,0,.03)),note:wires.map(w=>new Knob(w.tone,undefined,.008))};
 const roll=Bank.dice(9203);let at=0,last_=-1,heardRustle=0,audible=false,boat=null,sheet=null,teeth=0,gybe=0,snatch=0,strain=0,creaked=-9,last=-1,tapAt=0,mast=null,calls=0,heard=null,pulled=0;
 // One sail. `turn` counts how often its cloth has swung over.
 const sail=late=>({late,turn:null,slack:0});let main=sail(0),top=sail(0),jib=sail(1.9),light=sail(.7);
 const crack=(force,rate)=>Bank.shot(ctx,CRACKS[roll()<.5?0:1],out,{gain:force*mix(.8,1.1,roll()),rate:rate*mix(.93,1.08,roll()),pan:mix(-.2,.2,roll())});
 // Real cloth: its leech, across the boom, has swung `end` far and turns back.
 function swung(q,net,row){
  const l=row*global.SailingCloth.WIDE,n=l+global.SailingCloth.COLS,way=(net.x[n]-net.x[l])*Math.sin(net.boom)+(net.z[n]-net.z[l])*Math.cos(net.boom);
  if(q.end===undefined){q.end=q.from=way;q.side=1;}
  if(q.side*(way-q.end)>0)q.end=way;
  else if(Math.abs(way-q.end)>.05){const far=Math.abs(q.end-q.from);q.from=q.end;q.end=way;q.side=-q.side;return far;}
  return 0;
 }
 // A sail of real cloth is heard as it moves. Every node's speed across the
 // sail is followed from step to step; where a fold snaps through, its speed
 // turns over hard. The cloth's mass times that change squared, summed over the
 // sail, is the snap's strength. A slap is heard at each peak of it, at the step
 // the picture shows it, as hard as it is, and a big one cracks as well. In
 // between, the cloth rustles only as fast as it actually moves.
 function snaps(q,t,time,r,big){
  const W=global.SailingCloth.WIDE,rows=t.area.length,N=t.x.length,si=Math.sin(t.boom),co=Math.cos(t.boom),h=time-(q.time??-1);
  if(!q.d||q.d.length!==N||!(h>1e-4&&h<.12)){q.d=new Float64Array(N);q.v=new Float64Array(N);q.ready=0;q.e=[0,0];}
  q.time=time;let energy=0,turn=0,moving=0,area=0;
  for(let k=0;k<N;k++){
   const l=Math.min(k-k%W,rows*W),j=Math.min(rows-1,(k/W)|0),d=(t.x[k]-t.x[l])*si+(t.z[k]-t.z[l])*co,v=(d-q.d[k])/h,a=t.area[j]/W;q.d[k]=d;
   if(q.ready>1){const was=q.v[k],dv=Math.abs(v-was);moving+=a*Math.abs(v);area+=a;if(was*v<0&&dv>.3){energy+=a*dv*dv;turn=Math.max(turn,dv);}}
   q.v[k]=v;
  }
  if(q.ready<3){q.ready++;return 0;}
  // The step before was a peak: louder than the one before it and this one.
  const [before,last]=q.e;q.e=[last,energy];
  if(last>.08&&last>=before&&last>energy&&time-(q.at??-9)>.06){
   q.at=time;const hit=before*.5+last+energy*.5,force=r.flap*clamp(.10+.22*Math.log10(1+hit*6),0,1.15);
   let n=Math.floor(roll()*FLAPS.length);if(n===last_)n=(n+1+Math.floor(roll()*3))%FLAPS.length;last_=n;
   for(const name of [...FLAPS,...CRACKS])Bank.load(ctx,name);
   Bank.shot(ctx,FLAPS[n],out,{gain:force,rate:r.pitch*big*mix(.92,1.08,roll())*(1+.04*clamp(q.spd??0,0,4)),pan:mix(-.18,.18,roll())});
   if(hit>2.5)crack(r.flap*clamp(.25+.2*Math.log10(hit/2.5+1)*3,0,1.1),r.pitch*big);
  }
  q.spd=turn;
  return area?moving/area:0;
 }
 function flog(q,swing,loose,phase,press,r,big,dt,net,row){
  const turn=net?0:Math.floor((phase+q.late)/Math.PI),far=net?swung(q,net,row):0;
  if(q.turn===null||Math.abs(turn-q.turn)>4)q.turn=turn;
  if(far||turn!==q.turn){
   q.turn=turn;const force=r.flap*Math.pow(clamp(swing/.045,0,1.7),1.1)*(net?.95*clamp(far/.35,.2,1.2):1)*mix(.62,1.15,roll());
   if(force>.03){
    for(const name of FLAPS)Bank.load(ctx,name);
    let n=Math.floor(roll()*FLAPS.length);if(n===last)n=(n+1+Math.floor(roll()*3))%FLAPS.length;last=n;
    Bank.shot(ctx,FLAPS[n],out,{gain:force,rate:r.pitch*big*mix(.90,1.10,roll()),at:ctx.currentTime+.045*roll(),pan:mix(-.25,.25,roll())});
   }
  }
  // Loose a moment ago and tight now: that is a crack.
  // The quicker it filled, the sharper.
  q.slack=Math.max(loose,q.slack-.70*dt);
  if(q.slack>.45&&loose<.25&&press>.08){const force=smooth(.35,.95,q.slack);q.slack=0;crack((.35+.75*force)*Math.sqrt(press)*r.flap,r.pitch*big);}
  else if(loose>.4)for(const name of CRACKS)Bank.load(ctx,name);
 }
 const tack={};let ran='saet';
 return {
  // The hardest pull in the sheet since last time.
  // Every frame: the cloth is followed here, so no snap falls between two updates.
  feel(s){
   const net=global.SailingCloth?.of(s);if(net&&net.strain>pulled)pulled=net.strain;
   const r=RIGS[s.boatId];if(!net||!r||!s.rig){heardRustle=0;return;}
   if(boat!==s.boatId){boat=s.boatId;main=sail(0);top=sail(0);jib=sail(1.9);light=sail(.7);sheet=s.sheet;teeth=0;gybe=9;strain=9;}
   if(s.capsized||s.recovering||!audible){main.d=null;jib.d=null;heardRustle=0;return;}
   let rustle=snaps(main,net,number(s.time),r,1);if(net.jib&&!net.jib.away)rustle=Math.max(rustle,snaps(jib,net.jib,number(s.time),r,1.12));
   heardRustle=rustle;
  },
  // `winch`: 1 while a sailor turns the one for the jib.
  update(s,on,winch=0){
   audible=!!on&&!!RIGS[s.boatId];
   const t=ctx.currentTime,pull=pulled;pulled=0;if(!on){k.air.to(0,.1,t);k.flap.to(0,.05,t);k.taut.to(0,.05,t);for(const b of [wind,stays,cloth])b.to(0,1,.1,t);for(const h of k.howl)h.to(0,.1,t);sheet=s.sheet;return;}
   // The old jib sheet runs out round its winch when it is let go in a tack.
   // Flagline on a mast is the running rope at hand; the anchor warp uses it too.
   const c=global.SailingBoats.get(s.boatId);
   if(c.winchX&&global.TackPhase){
    const {phase}=global.TackPhase.read(tack,s);
    if(phase==='klar'||phase==='drejer')Bank.load(ctx,'anker-tov');
    if(phase==='slip'&&ran!=='slip'){
     Bank.load(ctx,'anker-tov');
     const run=Bank.shot(ctx,'anker-tov',out,{gain:.35,rate:1.5});
     if(run){run.level.setTargetAtTime(0,t+.5,.12);run.stop(t+1);}
    }
    ran=phase;
   }
   const dt=clamp(t-at,0,.2);at=t;const aws=number(s.wind?.aws),r=RIGS[s.boatId],rig=s.rig,phase=number(rig?.flutterPhase);
   if(boat!==s.boatId){boat=s.boatId;main=sail(0);top=sail(0);jib=sail(1.9);light=sail(.7);sheet=s.sheet;teeth=0;gybe=9;strain=9;}
   const slow=calls++%4===0||boat!==heard;heard=boat;
   if(slow){const open=motorboat(s.boatId);k.air.to((open?.17:.25)*Math.pow(clamp(aws/13,0,1.7),1.25),.18,t);k.tone.to(open?260+8*aws:300+24*aws,.3,t);
   const pace=open?.72:clamp(.86+.018*aws,.86,1.16);
   wind.to((open?.4:.62)*smooth(2.5,16,aws),pace,.25,t);
   // Air that tears off a wire sings, and the note is the speed of the wind over
   // the thickness of the wire. A gust is heard before it is felt.
   const wires=open?0:r?.rig??.35,time=number(s.time),hum=smooth(7,19,aws);
   for(let i=0;i<2;i++){const wander=1+.030*Math.sin(time*(.83+.37*i))+.022*Math.sin(time*(2.11+.6*i)+i);k.note[i].to((i?38:25)*aws*wander,.10,t);k.howl[i].to((i?.62:1)*1.5*wires*hum*(.72+.28*Math.sin(time*(.47+.23*i)+2*i)),.15,t);}
   stays.to(r&&rig?.34*r.rig*smooth(8,18,aws):0,clamp(.78+.02*aws,.84,1.16),.3,t);}
   if(!r||!rig){k.flap.to(0,.05,t);k.taut.to(0,.05,t);cloth.to(0,1,.1,t);sheet=s.sheet;return;}
   const press=smooth(2,12,aws),down=s.capsized||s.recovering;
   const mainLoose=(number(rig.mainDraftLoose)+number(rig.midDraftLoose)+number(rig.headDraftLoose))/3,sp=s.spinnaker,spin=number(sp?.flutter)*.5;
   const net=global.SailingCloth?.of(s),a=number(rig.flutter),b=s.sail?.jib?number(rig.jibFlutter):0;
   const rustle=heardRustle;
   if(!down&&net){flog(main,0,mainLoose,phase,press,r,1,dt);if(!net.jib&&s.sail?.jib)flog(jib,b,number(rig.jibDraftLoose),phase,press,r,1.12,dt);if(sp)flog(light,spin,0,phase,press,r,.86,dt);}
   else if(!down){flog(main,a,mainLoose,phase,press,r,1,dt);if(s.sail?.jib)flog(jib,b,number(rig.jibDraftLoose),phase,press,r,1.12,dt);if(sp)flog(light,spin,0,phase,press,r,.86,dt);}
   const loose=Math.max(mainLoose,number(rig.jibDraftLoose)),swing=Math.max(a,b,spin),beat=net?clamp(.35+.65*net.beat/(net.beat+900),0,1):.5+.5*Math.abs(Math.sin(phase));
   // Cloth: the rustle is the cloth's own speed across the sail, nothing else.
   if(net)cloth.to(down?0:.9*r.flap*smooth(.15,1.6,rustle),r.pitch*mix(.92,1.12,clamp(aws/18)),.05,t);
   else cloth.to(down?0:1.25*r.flap*(.75*clamp(swing/.05,0,1.5)+.25*loose*number(rig.rippleWind)*press)*beat,r.pitch*mix(.92,1.12,clamp(aws/18)),.05,t);
   k.flap.to(down?0:net?.10*smooth(.15,1.6,rustle):.8*Math.max(a,b,spin*.64,.052*loose*number(rig.rippleWind))*beat,.048,t);
   k.taut.to(net&&!down?.22*clamp(pull/2500):0,.03,t);
   // The boom fetches up on the other side, and the light sail opens with a bang.
   const hit=number(rig.gybeImpact);if(hit>gybe+.06){k.boom.hit(.75*hit,.006,.09,t);for(const name of CRACKS)Bank.load(ctx,name);crack(.9*hit*(.35+.65*press),r.pitch);}gybe=hit;
   const open=number(sp?.snatch);if(open>.10&&snatch<=.10){for(const name of CRACKS)Bank.load(ctx,name);crack(clamp(open*2.4)*(.3+.7*press),.80*r.pitch);}snatch=open;
   // The sheet takes the load of a gust and creaks.
   if(r.strain){
    const pull=number(s.sail?.load)*aws*aws;if(pull>strain*1.35+12&&t-creaked>4.5&&aws>4){creaked=t;Bank.load(ctx,'knirk-2');Bank.shot(ctx,'knirk-2',out,{gain:.11*r.strain*clamp(pull/160,.3,1),rate:mix(1.15,1.4,roll()),pan:mix(-.3,.3,roll())});}
    strain+=(pull-strain)*(1-Math.exp(-1.2*dt));
   }
   if(r.halyard&&aws>8.5&&t>tapAt){
    if(tapAt){mast??=tap(ctx);const node=ctx.createBufferSource(),g=gain(out,.22*r.halyard*smooth(7.5,18,aws)*mix(.4,1,roll()));node.buffer=mast;node.playbackRate.value=mix(.94,1.07,roll());node.connect(g);node.onended=()=>g.disconnect();node.start();}
    tapAt=t+mix(.18,1.9,roll()**2)*mix(1.6,.7,smooth(8,20,aws));
   }
   // Hauling a sheet turns a winch, or the ratchet block on the Laser. It
   // clicks once per tooth and louder under load. Easing runs silently.
   const hauled=clamp(Math.max(s.sheet-(sheet??s.sheet),.10*dt*winch),0,.05);sheet=s.sheet;teeth=!r.pawl||s.recovering?0:teeth+hauled*46;
   if(teeth>=1){
    teeth%=1;const pull=clamp(Math.abs(number(s.sail?.main?.pressurePa)*number(s.sail?.main?.area))/(global.SailPhysics.configFor(s).mass*4));
    pawl.tone.setValueAtTime(r.pawl*mix(.93,1.08,roll()),t);pawl.level.gain.setValueAtTime((.16+.34*pull)*mix(.8,1.1,roll()),t);pawl.level.gain.setTargetAtTime(0,t+.003,.009);
   }
  }
 };
}
global.TackSailAudio={create,RIGS};
})(globalThis);
