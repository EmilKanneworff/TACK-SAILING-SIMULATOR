/* The small sounds of a launch: the ratchet of the hand brake and the clunk
   when it lets go, buckles, the winch, and a soft warning when the trailer is
   about to fold. Synthesised, one short burst at a time. */
(function(global){
  'use strict';
  function create(ctx,out){
    const gain=ctx.createGain();gain.gain.value=0;gain.connect(out);
    const noise=ctx.createBuffer(1,Math.round(ctx.sampleRate*.25),ctx.sampleRate),data=noise.getChannelData(0);let seed=9187;
    for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;data[i]=seed/2147483648;}
    // Metal on metal: a short burst through a narrow band.
    const tick=(at,pitch,level,length=.035,q=5)=>{
      const source=ctx.createBufferSource(),band=ctx.createBiquadFilter(),env=ctx.createGain();source.buffer=noise;band.type='bandpass';band.frequency.value=pitch;band.Q.value=q;
      env.gain.setValueAtTime(level,at);env.gain.exponentialRampToValueAtTime(.0008,at+length);source.connect(band).connect(env).connect(gain);source.start(at,Math.abs(seed%150)/1000,length+.02);source.onended=()=>env.disconnect();seed=(Math.imul(seed,1664525)+1013904223)|0;
    };
    const thud=(at,pitch,level,length)=>{
      const tone=ctx.createOscillator(),env=ctx.createGain();tone.frequency.setValueAtTime(pitch,at);tone.frequency.exponentialRampToValueAtTime(pitch*.55,at+length);
      env.gain.setValueAtTime(level,at);env.gain.exponentialRampToValueAtTime(.0008,at+length);tone.connect(env).connect(gain);tone.start(at);tone.stop(at+length+.02);tone.onended=()=>env.disconnect();
    };
    const PLAY={
      brakeOn(t){for(let i=0;i<7;i++)tick(t+i*.042,2300+i*70,1.5,.026,7);thud(t+.31,120,.35,.10);},
      brakeOff(t){tick(t,1500,1.6,.03,4);thud(t+.05,95,.65,.16);tick(t+.06,700,.9,.07,2);},
      buckle(t){tick(t,1900,1.3,.05,6);tick(t+.12,1200,1.1,.07,3);thud(t+.12,170,.25,.08);},
      winch(t){tick(t,2700,.9,.020,8);},
      warn(t){for(const d of [0,.16]){const o=ctx.createOscillator(),e=ctx.createGain();o.frequency.value=880;e.gain.setValueAtTime(0,t+d);e.gain.linearRampToValueAtTime(.16,t+d+.012);e.gain.setValueAtTime(.16,t+d+.08);e.gain.linearRampToValueAtTime(0,t+d+.11);o.connect(e).connect(gain);o.start(t+d);o.stop(t+d+.13);o.onended=()=>e.disconnect();}},
      bump(t){thud(t,70,1.1,.22);tick(t,420,1.2,.12,1.2);}
    };
    let heard=null;
    return {
      // Listens to what changed on the car and the trailer since last time.
      update(t,level){
        gain.gain.setTargetAtTime(level,ctx.currentTime,.03);const now=ctx.currentTime+.01;
        if(!t||level<=0||heard?.from!==t){heard=t&&{from:t,park:t.car.park,work:t.work?.id,winch:0,sharp:t.sharp,bumps:t.bumps,again:0};return;}
        const h=heard,play=name=>{PLAY[name](now);h.last=name;};
        if(t.car.park!==h.park)play(t.car.park?'brakeOn':'brakeOff');
        if(t.work?.id!==h.work&&(t.work?.id==='lashings'||h.work==='lashings'||h.work==='strap'))play('buckle');
        if(t.work?.id==='strap'&&now>h.winch){play('winch');h.winch=now+.085;}
        if(t.sharp&&!t.aboard&&now>h.again){play('warn');h.again=now+1.1;}
        if(t.bumps>h.bumps)play('bump');
        Object.assign(h,{park:t.car.park,work:t.work?.id,sharp:t.sharp,bumps:t.bumps});
      },
      get last(){return heard?.last;}
    };
  }
  global.TackLaunchAudio={create};
})(globalThis);
