/* All that is heard on board. No sound before the player has touched the game. */
(function(global){
'use strict';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
class SeaAudio{
  constructor(game){this.ctx=null;this.game=game;}
  start(){
    try{
      if(!this.ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return;this.ctx=new C();const c=this.ctx;
        const buffer=c.createBuffer(1,c.sampleRate*3,c.sampleRate),data=buffer.getChannelData(0);let seed=92831,low=0;
        for(let i=0;i<data.length;i++){seed=(Math.imul(seed,1664525)+1013904223)|0;const n=((seed>>>0)/4294967295)*2-1;low=.985*low+.015*n;data[i]=.62*n+low*2;}
        this.source=c.createBufferSource();this.source.buffer=buffer;this.source.loop=true;
        const wind=c.createBiquadFilter();wind.type='bandpass';wind.frequency.value=440;wind.Q.value=.55;this.windGain=c.createGain();this.windGain.gain.value=0;
        const sea=c.createBiquadFilter();sea.type='lowpass';sea.frequency.value=1400;this.seaGain=c.createGain();this.seaGain.gain.value=0;
        const flap=c.createBiquadFilter();flap.type='lowpass';flap.frequency.value=170;this.flapGain=c.createGain();this.flapGain.gain.value=0;
        const rain=c.createBiquadFilter();rain.type='highpass';rain.frequency.value=1900;this.rainGain=c.createGain();this.rainGain.gain.value=0;
        const foil=c.createBiquadFilter();foil.type='bandpass';foil.frequency.value=2200;foil.Q.value=.7;this.foilGain=c.createGain();this.foilGain.gain.value=0;
        const impact=c.createBiquadFilter();impact.type='lowpass';impact.frequency.value=240;this.impactGain=c.createGain();this.impactGain.gain.value=0;
        this.master=c.createGain();this.master.gain.value=.38;this.master.connect(c.destination);
        this.source.connect(wind);wind.connect(this.windGain);this.windGain.connect(this.master);
        this.source.connect(sea);sea.connect(this.seaGain);this.seaGain.connect(this.master);
        this.source.connect(flap);flap.connect(this.flapGain);this.flapGain.connect(this.master);
        this.source.connect(rain);rain.connect(this.rainGain);this.rainGain.connect(this.master);this.source.start();
        this.source.connect(foil);foil.connect(this.foilGain);this.foilGain.connect(this.master);
        this.source.connect(impact);impact.connect(this.impactGain);this.impactGain.connect(this.master);
        const pawl=c.createBiquadFilter();pawl.type='bandpass';pawl.frequency.value=2900;pawl.Q.value=2.4;this.pawlGain=c.createGain();this.pawlGain.gain.value=0;
        this.source.connect(pawl);pawl.connect(this.pawlGain);this.pawlGain.connect(this.master);
      }
      if(this.ctx.state==='suspended')this.ctx.resume().catch(()=>{});
    }catch(e){console.warn('Lyd er ikke tilgængelig:',e.message);}
  }
  update(s,active){if(!this.ctx)return;const t=this.ctx.currentTime,on=active?this.game.volume():0;
    this.windGain.gain.setTargetAtTime(on*clamp(s.wind.aws/13,0,1)*.32,t,.18);
    const flight=s.foiling,hullWet=flight?clamp(flight.hullWetFraction||0,0,1):1;
    this.seaGain.gain.setTargetAtTime(on*clamp(s.speed/(flight?14:5),0,1)*(.22+.04*Math.sin(s.time*2))*hullWet,t,.14);
    const rig=s.rig,loose=Math.max(rig?.mainDraftLoose??0,rig?.midDraftLoose??0,rig?.headDraftLoose??0,rig?.jibDraftLoose??0);
    const cloth=Math.max(rig?.flutter??0,rig?.jibFlutter??0,(s.spinnaker?.flutter??0)*.32,.052*loose*(rig?.rippleWind??0));
    const flutter=cloth*(.48+.52*Math.sin(rig?.flutterPhase??0)**2);
    this.flapGain.gain.setTargetAtTime(on*flutter,t,.048);
    this.rainGain.gain.setTargetAtTime(on*this.game.rain(s)*.19,t,.35);
    this.foilGain.gain.setTargetAtTime(on*(flight?clamp(s.speed/30,0,1)*clamp(flight.liftFraction||0,0,1)*.21:0),t,.22);
    const impact=Math.max(clamp(s.hydro?.slamSeverity||0,0,1)*.45,(s.rig?.gybeImpact??0)*.60);
    this.impactGain.gain.setTargetAtTime(on*impact,t,.055);
    if(s.boatId==='ferry')this.ferry??=global.TackFerryAudio?.create(this.ctx,this.master);
    this.ferry?.update(s,on);
    if(['rib','jetski','mahogni'].includes(s.boatId))this.craft??=global.TackOutboardAudio?.create(this.ctx,this.master);
    this.craft?.update(s,on);
    if(s.boatId==='windsurfer')this.board??=global.TackWindsurfAudio?.create(this.ctx,this.master);
    this.board?.update(s,on);
    this.game.launch()?.sound(this.ctx,this.master,on);
    // The yacht's small diesel is the same engine, only quieter.
    const engine=global.SailingGearView?.engineVoice(s,this.game.env());
    if(engine)this.engine??=global.TackFerryAudio?.create(this.ctx,this.master);
    this.engine?.update(engine||{boatId:null},engine?on*.45:0);
    // Anchor chain, splash, knocks on the hull and creaking fenders.
    this.gear??=global.TackGearAudio?.create(this.ctx,this.master);this.gear?.update(s,on);
    // Hauling a sheet turns a winch, or the ratchet block on the Laser. It
    // clicks once per tooth and louder under load. Easing runs silently.
    const hauled=clamp(s.sheet-(this.sheet??s.sheet),0,.05);this.sheet=s.sheet;
    this.teeth=flight||s.recovering?0:(this.teeth||0)+hauled*46;
    if(this.teeth>=1){
      this.teeth%=1;const pull=clamp(Math.abs((s.sail?.main?.pressurePa||0)*(s.sail?.main?.area||0))/(global.SailPhysics.configFor(s).mass*4),0,1);
      this.pawlGain.gain.setValueAtTime(on*(.16+.34*pull),t);this.pawlGain.gain.setTargetAtTime(0,t+.003,.009);
    }
  }
}
global.TackSeaAudio=SeaAudio;
})(globalThis);
