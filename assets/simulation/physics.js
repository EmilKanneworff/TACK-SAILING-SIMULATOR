/* FRI VIND / deterministic coupled dinghy and keel-yacht model, SI and radians.
 * World x=east,y=north,z=UP. Body x=forward,y=UP,z=starboard.
 * Body orientation is Rz(pitch)*Rx(heel), then heading Ry(theta) in Three.
 * Positive heel lowers starboard; positive pitch lifts bow.
 * Buoyancy is quadrature of submerged sealed hull volume, using the exact
 * shared hull shape and same waveAt as the ocean. Heave/pitch/roll have
 * inertia; gravity of hull, rig, gear and articulated sailor is counted once.
 * Empirical drag/added inertia, strip aerodynamics and recovery assistance
 * are transparent GAME approximations, not validated ILCA performance data.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
'use strict';
const B=root.SailingBoats;
if(!B)throw Error('Bådmodellerne er ikke indlæst.');
const SEA=root.SailingSea;
if(!SEA)throw Error('Havet er ikke indlæst.');
const PI=Math.PI,DEG=PI/180,EPS=1e-8,CONFIG=B.get('laser');
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),wrap=x=>Math.atan2(Math.sin(x),Math.cos(x)),wrap360=x=>((x%360)+360)%360;
const smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);},move=(a,b,d)=>a+clamp(b-a,-d,d);
const configFor=s=>{let c=B.get(typeof s==='string'?s:s?.boatId||s?.id);if(c.loads&&s.load)c=c.loads[s.load]??c;if(c.ballast&&s?.wakeBallast)c=B.ballasted(c,s.wakeBallast/c.ballast.max);c=B.engined(c);const guests=s?.guests&&root.TackGuests.aboard(s);if(guests)c=root.TackGuests.load(c,guests);return s?.ashore?B.ashore(c):c;};
// The ferry has a shaft and a rudder; a powerboat has outboards and a V-bottom.
const engineRoom=c=>c.sailboard?root.SailingBoard:c.jet?root.SailingJet:c.vee?root.SailingPowerboat:c.azimuth?root.SailingAzimuth:root.SailingFerry;
const DEFAULT_ENV=Object.freeze({speed:5,direction:0,gusts:.20,waves:.35,autoBalance:true,crewPose:2,ironsHelp:false,helmHold:false,boatId:'laser',controlSensitivity:1,controlRate:1,motionDamping:1});
  // Each train has two shapes. The first is the original reference sea, still
  // used by dimensionless physics probes. The managed one is the sea a player
  // selects: a fetch-limited JONSWAP spectrum (peak enhancement 3.3) cut into
  // trains close enough to meet in groups, where shorter waves spread further
  // from the wind (cos^2s law). A train that only the managed sea has gives
  // its length, height and bearing once.
  const dominant=Math.atan2(.105,.075);
  const band=(windSea,entries)=>entries.map(([length,amplitude,offset,phase,managedLength=length,managedAmplitude=amplitude,managedOffset=offset],i,list)=>{
    const k=2*PI/length,angle=dominant+offset*DEG,managedOnly=list[i].length<5;
    return Object.freeze({windSea,managedOnly,amplitude,spreadAngle:offset*DEG,k,kx:k*Math.cos(angle),ky:k*Math.sin(angle),
      omega:Math.sqrt(9.82*k),phase,managedPeriod:Math.sqrt(managedLength/length),managedGain:managedAmplitude/amplitude,
      managedAngle:managedOffset*DEG});
  });
  const WAVE_COMPONENTS=Object.freeze([
    ...band(false,[[27,.161,0,.2,27,.0865,0],[34,.098,3.2,2.1,36.5,.0618,-9],[22.5,.070,-4.2,4.7,22.7,.0783,11],[9.4,.075,.8,3.4,18.1,.0633,-21],
      [32,.0687,14,5.3],[29.3,.0796,4,1.4],[25,.0864,-13,3.0],[20.4,.0657,-7,.9],[15.2,.0662,24,4.2],[12,.0791,-16,2.6]]),
    ...band(true,[[7.9,.052,3.5,1.1,8.4,.0265,0],[5.6,.025,-5,3.9,6.3,.0215,19],[4.0,.010,2,5.1,4.7,.0183,-24],
      [11.2,.0187,-8,2.8],[9.7,.0240,16,4.9],[7.2,.0240,-27,.4],[5.4,.0200,8,2.2],[3.7,.0200,34,5.5]])
  ]);
  const CREST_BEND=.22,SWELL_BEND=.48,PROFILE_SECONDS=1.8,WIND_WAVE_SECONDS=6,SEA_GROWTH_SECONDS=10,MAX_WAVE_HEIGHT=root.SailingSettings.MAX_WAVE_HEIGHT;
  const CHOP_PERIOD=.77,CHOP_HEIGHT=.40,SWELL_SPREAD=.10;
  const DEFAULT_CHOP=root.SailingSettings.defaults.chop;
  const FIRST_CHOP=WAVE_COMPONENTS.findIndex(w=>w.windSea);
  const waveBlendAt=(time,profile)=>profile?smooth(0,1,(time-profile.start)/PROFILE_SECONDS):1;
  // Taking a key out of an object makes all later look-ups in it slow.
  const {waves:_,...MEASURED_ENV}=DEFAULT_ENV;
  function environment(env) {
    if(!hasWaveHeight(env))return {...DEFAULT_ENV,...env};
    const merged={...MEASURED_ENV,...env};
    if('waves' in merged)delete merged.waves;
    return merged;
  }
  // Direct physics probes can still supply their dimensionless wave forcing.
  const hasWaveHeight=env=>Number.isFinite(env?.waveHeight);
  const independentSea=env=>hasWaveHeight(env)&&Number.isFinite(env.chop);
  const seaShape=env=>hasWaveHeight(env)?root.SailingSettings.seaShape(env.waveHeight):null;
  const BASE_WAVE_DIRECTION=wrap360(Math.atan2(-WAVE_COMPONENTS[0].kx,-WAVE_COMPONENTS[0].ky)/DEG);
  const BASE_WAVE_PERIOD=2*PI/WAVE_COMPONENTS[0].omega;
  const waveHeightUnit=(short=1)=>4*Math.sqrt(WAVE_COMPONENTS.reduce((sum,w)=>sum+(w.managedOnly?0:w.amplitude*(w.windSea?short:1))**2,0)/2);
  const WAVE_HEIGHT_UNIT=waveHeightUnit();
  const LONG_HEIGHT_UNIT=4*Math.sqrt(WAVE_COMPONENTS.reduce((sum,w)=>sum+(w.windSea?0:(w.amplitude*w.managedGain)**2),0)/2);
  const SHORT_HEIGHT_UNIT=4*Math.sqrt(WAVE_COMPONENTS.reduce((sum,w)=>sum+(w.windSea?(w.amplitude*w.managedGain)**2:0),0)/2);
  const CHOP_SCALE=CHOP_HEIGHT/SHORT_HEIGHT_UNIT;
  // As short seas build, transfer variance from the strongest train
  // to the crossing trains. Sum of squared amplitudes stays constant.
  const primaryPower=(WAVE_COMPONENTS[FIRST_CHOP].amplitude*WAVE_COMPONENTS[FIRST_CHOP].managedGain)**2;
  const tailPower=(SHORT_HEIGHT_UNIT**2)/8-primaryPower;
  function windSeaShape(p){
    const rough=p.managed?smooth(.30,.50,p.short/CHOP_SCALE):0;
    const main=1-.16*rough;
    return {main,tail:Math.sqrt(1+(1-main*main)*primaryPower/tailPower),bend:CREST_BEND+.19*rough};
  }
  function windWaveTarget(env){
    const wind=Number.isFinite(env?.speed)?env.speed:DEFAULT_ENV.speed;
    const strength=wind<5?Math.sqrt(Math.max(0,wind)/5):1+clamp((wind-5)/15,0,1)*.51;
    // The manually specified short sea includes residual motion. Limit its
    // open-water steepness at high winds before applying the shoal limit.
    return independentSea(env)?clamp(strength,.45,1.40):strength;
  }
  function waveGrowthAt(time,growth,seconds,fallback){
    if(!growth)return {scale:fallback,rate:0};
    const difference=growth.from-growth.to;
    const remainder=difference?difference*Math.exp(-Math.max(0,time-growth.start)/seconds):0;
    return {scale:growth.to+remainder,rate:time>=growth.start?-remainder/seconds:0};
  }
  const windGrowthAt=(time,profile,env)=>waveGrowthAt(time,profile?.wind,WIND_WAVE_SECONDS,windWaveTarget(env));
  // A sea made from a spectrum has one height, which its short waves follow too.
  function windWaveAt(time,profile,env){
    return profile?.to?.sea?{scale:env?.waveCurrent??seaTarget(env),rate:env?.waveCurrentRate||0}:windGrowthAt(time,profile,env);
  }
  // Peak period of a wind sea from its significant height. The twelve sea states
  // COWI gives for Faaborg Fjord (project A267743, table 3: .40 m and 2.4 s once
  // a month, .92 m and 3.0 s every ten years) follow T = 3.17 H^(1/3) within
  // 14 per cent. Above .8 m the sea is no steeper than H = .06 wavelengths.
  const windSeaPeriod=height=>Math.max(3.17*Math.cbrt(height),3.27*Math.sqrt(height));
  // The sea a player sails in. Its height is the one chosen, its period the one a
  // sea of that height has, and the chosen chop says how young it is: a little
  // leaves long even waves, much a short steep sea with everything in it.
  // The same sea asked for again is the same profile, so everything worked out
  // from it once (the trains, their heights per level) is found again. Remote
  // boats and the picture ask with a fresh env each time, and without this the
  // whole spectrum was laid out anew for every water sample they took.
  const seaProfiles=new Map();
  function seaProfileFor(env,wind){
    const key=env.swellDirection+'|'+wind+'|'+env.waveHeight+'|'+env.chop+'|'+env.speed+'|'+env.windSeed;
    let profile=seaProfiles.get(key);
    if(!profile){
      profile=Object.freeze(newSeaProfile(env,wind));
      if(seaProfiles.size>32)seaProfiles.delete(seaProfiles.keys().next().value);
      seaProfiles.set(key,profile);
    }
    return profile;
  }
  function newSeaProfile(env,wind){
    const incoming=Number.isFinite(env.swellDirection)?env.swellDirection:wind;
    const height=clamp(env.waveHeight,0,MAX_WAVE_HEIGHT),chop=clamp(env.chop,0,1),own=SEA.natural(env.speed??DEFAULT_ENV.speed).height;
    // A sea higher than this wind can raise has come from somewhere else and is
    // longer. A low one in a hard wind is young and short.
    const older=clamp(Math.cbrt(height/Math.max(.01,own)),.80,1.45),young=chop-DEFAULT_CHOP;
    const wanted=older*(young<0?1+.30*(young/-DEFAULT_CHOP)**1.4:1-.22*young/(1-DEFAULT_CHOP));
    // No wave in these waters is much over sixty metres from crest to crest.
    // However short the chop slider asks for, the sea is no steeper than a wind
    // can raise it, H = .06 wavelengths. Steeper waves would have broken. More
    // chop than the wind gives therefore adds only short waves on top.
    const natural=SEA.periodOf(height),period=Math.max(1.15,3.27*Math.sqrt(height),Math.min(natural*wanted,SEA.LONGEST)),age=period/natural;
    const spread=.28+.72*smooth(0,DEFAULT_CHOP,chop),tail=young<0?(chop/DEFAULT_CHOP)**1.3:1+1.1*young/(1-DEFAULT_CHOP);
    const seeded=root.SailingWind.seedPhase(env.windSeed)-root.SailingWind.seedPhase(root.SailingWind.CONFIG.seed);
    return {angle:wrap((BASE_WAVE_DIRECTION-incoming)*DEG),windAngle:wrap((BASE_WAVE_DIRECTION-wind)*DEG),coupled:false,
      period:period/BASE_WAVE_PERIOD,short:CHOP_SCALE*chop,shortPeriod:CHOP_PERIOD,swellBend:SWELL_BEND,spread,seed:seeded,managed:true,
      sea:true,height,age,tail};
  }
  function waveProfileFor(env={}){
    const wind=Number.isFinite(env.direction)?env.direction:BASE_WAVE_DIRECTION;
    // A single train, or a sea of a given period, is still cut to measure.
    if(independentSea(env)&&!Number.isInteger(env.waveComponent)&&env.wavePeriod==null)return seaProfileFor(env,wind);
    const sea=seaShape(env),managed=independentSea(env),separateSwell=Number.isFinite(env.swellDirection);
    const incoming=separateSwell?env.swellDirection:wind;
    const chop=managed?clamp(env.chop,0,1):0;
    const natural=managed?Math.max(1.6,windSeaPeriod(env.waveHeight)):sea?.period??BASE_WAVE_PERIOD;
    const period=clamp(env.wavePeriod??natural,managed&&env.wavePeriod==null?1.6:3,12);
    // At about half chop the sea has the length the wind gives it. Less makes
    // an old, long sea and more a steeper one, at the same height.
    const roughness=managed?chop-DEFAULT_CHOP:0;
    // Only infer a period from chop when no swell period was specified.
    const periodScale=Number.isFinite(env.wavePeriod)?1:.86+.48*(1-chop)**1.6;
    const swellBend=SWELL_BEND+roughness*(roughness<0?.70:.14);
    // A growing wind sea gets longer as it gets higher (Toba: H ~ T^1.5), so
    // its steepness stays near .05 instead of rising into rounded lumps.
    const shortPeriod=CHOP_PERIOD*(1+.74*roughness);
    const short=managed?CHOP_SCALE*chop:clamp(env.shortSea??sea?.short??1,0,2);
    // Pure swell keeps long, even fronts. The trains of a wind sea cross at
    // about 20 degrees rms, which leaves crests two to three wavelengths wide,
    // as they stand in the films from the Baltic. The main bearing is fixed.
    const spread=(sea?.spread??1)*(1+19*smooth(0,.60,chop));
    const seeded=root.SailingWind.seedPhase(env.windSeed)-root.SailingWind.seedPhase(root.SailingWind.CONFIG.seed);
    return {angle:wrap((BASE_WAVE_DIRECTION-incoming)*DEG),windAngle:wrap((BASE_WAVE_DIRECTION-wind)*DEG),
      coupled:!managed&&(env.speed??DEFAULT_ENV.speed)>.05&&!separateSwell,
      period:period/BASE_WAVE_PERIOD*periodScale,short,shortPeriod,swellBend,spread,seed:managed?seeded:0,managed};
  }
  function advanceWaveProfile(s,env){
    const desired=waveProfileFor(env),p=s.waveProfile;
    const target=windWaveTarget(env);
    const wind=p?.wind?.to===target?p.wind:{from:windGrowthAt(s.time,p,env).scale,to:target,start:s.time};
    if(!p){s.waveProfile={from:desired,to:desired,start:s.time-PROFILE_SECONDS,wind};return;}
    const finished=s.time-p.start>=PROFILE_SECONDS;
    const changed=Math.abs(wrap(desired.angle-p.to.angle))>1e-5
      ||Math.abs(wrap(desired.windAngle-(p.to.windAngle??p.to.angle)))>1e-5||desired.coupled!==p.to.coupled
      ||Math.abs(desired.spread-(p.to.spread??1))>1e-5||Math.abs(desired.period-p.to.period)>1e-5
      ||Math.abs(desired.shortPeriod-(p.to.shortPeriod??CHOP_PERIOD))>1e-5||Math.abs(desired.swellBend-(p.to.swellBend??SWELL_BEND))>1e-5
      ||Math.abs(desired.short-p.to.short)>1e-5||desired.seed!==(p.to.seed??0)||desired.managed!==!!p.to.managed
      ||!!desired.sea!==!!p.to.sea||desired.sea&&(Math.abs(desired.age-p.to.age)>1e-5||Math.abs(desired.tail-p.to.tail)>1e-5);
    if(finished&&changed)s.waveProfile={from:p.to,to:desired,start:s.time,wind};
    else if(wind!==p.wind)s.waveProfile={...p,wind};
  }

  function seaTarget(env={}){
    if(independentSea(env))return clamp(env.waveHeight,0,MAX_WAVE_HEIGHT)/LONG_HEIGHT_UNIT;
    if(hasWaveHeight(env)){
      const short=clamp(env.shortSea??seaShape(env).short,0,2);
      // Significant height is four standard deviations of the wave spectrum.
      return clamp(env.waveHeight,0,MAX_WAVE_HEIGHT)/waveHeightUnit(short*windWaveTarget(env));
    }
    const speed=env?.speed??DEFAULT_ENV.speed,waves=env?.waves??DEFAULT_ENV.waves;
    const scale=clamp(CONFIG.seaBaseFraction+CONFIG.seaWindFraction*Math.sqrt(Math.max(0,speed)/CONFIG.seaWindReference),
      CONFIG.seaBaseFraction,CONFIG.seaMaxScale);
    return waves*scale;
  }
  function advanceSea(s,env,dt){
    if(env.sharedSea){
      s.seaState=env.sharedSea.seaState;
      s.seaStateRate=env.sharedSea.seaStateRate;
      s.waveProfile=env.sharedSea.waveProfile;
      return;
    }
    advanceWaveProfile(s,env);
    const target=seaTarget(env),response=s.waveProfile.to.sea?SEA_GROWTH_SECONDS:configFor(s).seaTimeConstant;
    s.seaState+=(target-s.seaState)*(1-Math.exp(-dt/response));
    if(independentSea(env)&&Math.abs(target-s.seaState)*LONG_HEIGHT_UNIT<.0005)s.seaState=target;
    s.seaStateRate=(target-s.seaState)/response;
  }
  const openWind=root.TackFieldSamplers?.wind??root.SailingWind.at;
  // `lee` lists the sails to windward that take some of the wind.
  const windAt=(x,y,time,env,z)=>{let w=openWind(x,y,time,env,z);if(env?.lee?.length)w=root.SailingCloth.inLee(w,env.lee,x,y,z??2,time);
    // A rotor near (rotor-wash.js) blows on everything but the craft that carries it.
    return washed(env,time)?root.TackRotorWash.wind(w,x,y,z??2,time):w;};
  const washed=(env,time)=>!env?.noWash&&root.TackRotorWash?.sources.size>0&&root.TackRotorWash.live(time);
  // The water the hulls have made, with a rotor's on it.
  const feltWater=(env,time)=>washed(env,time)?root.TackRotorWash.join(env?.hullWater,time):env?.hullWater;
  const injectedWater=root.TackFieldSamplers?.water;
  const seaAt=injectedWater??analyticWaveAt;
  // The sea with the waves and currents of the hulls on it (boat-water.js).
  // `env.hullWater` reads them for one boat, and is absent where there are none.
  const waveAt=(x,y,time,env,depth,...rest)=>{
    const sea=seaAt(x,y,time,env,depth,...rest),hulls=feltWater(env,time)?.(x,y);
    return hulls?root.SailingBoatWater.add(sea,hulls):sea;
  };
  const waveHeightAt=(x,y,time,env,depth)=>{
    const hulls=feltWater(env,time);
    return (injectedWater?injectedWater(x,y,time,env,depth).height:analyticWaveAt(x,y,time,env,0,true))+(hulls?hullRise(hulls,x,y):0);
  };
  // How much higher the water stands for the hulls' waves.
  function hullRise(hulls,x,y){return hulls.height?hulls.height(x,y):hulls(x,y)?.height??0;}
  function withHulls(water,hulls){
    if(!water||!(hulls.water.crest>0||hulls.water.streams.some(c=>c.live)))return water;
    const {add}=root.SailingBoatWater;
    const wet=(sample,x,y)=>{const w=hulls(x,y);return w?add(sample,w):sample;};
    const height=(x,y,t,field)=>water.height(x,y,t,field)+hullRise(hulls,x,y);
    return {
      crest:water.crest+hulls.water.crest,
      cell:(x,y,t,field,depth)=>wet(water.cell(x,y,t,field,depth),x,y),
      sample:(x,y,t,field,depth)=>wet(water.sample(x,y,t,field,depth),x,y),
      height,
      dry:(x,y,t,field,z)=>{const rise=hullRise(hulls,x,y);return rise?water.height(x,y,t,field)+rise<=z:water.dry(x,y,t,field,z);}
    };
  }
  const waveBands=new WeakMap(),openWater={v:1,dx:0,dy:0},openPath={v:0,dx:0,dy:0};
  // How far the second-order part of a sea is bent, and which wave stands for it
  // over a bottom, is decided by the sea the wind is on its way to. Only the
  // height of each train changes while it grows, so nothing jumps.
  const seaBands=new WeakMap(),SEA_CUT=.0006;
  function seaHome(profile){
    let home=seaBands.get(profile);
    if(home)return home;
    const full=SEA.amplitudes(Math.max(.02,profile.height),profile),power=[0,0],curved=[0,0];
    for(const w of SEA.TRAINS){const part=w.windSea?1:0,a=full[w.index];power[part]+=a*a;curved[part]+=a*a*w.k;}
    const lead=[curved[0]/Math.max(1e-12,power[0])||SEA.TRAINS[SEA.SPLIT-1].k,curved[1]/Math.max(1e-12,power[1])||SEA.TRAINS[SEA.SPLIT].k];
    const trains=SEA.laid([dominant+profile.angle,dominant+profile.windAngle],profile.spread);
    for(const w of trains)w.phase+=profile.seed*(w.index+1);
    home={trains,lead,bend:[.5*lead[0],.5*lead[1]],periods:lead.map(k=>2*PI/Math.sqrt(9.82*k)),levels:[]};
    seaBands.set(profile,home);
    return home;
  }
  function seaBand(profile,scale){
    const home=seaHome(profile),level=scale??profile.height/LONG_HEIGHT_UNIT;
    for(const band of home.levels)if(band.level===level)return band;
    // Heights per unit of the sea's own scale, and how they change with it.
    const s=Math.max(1e-4,Math.abs(level)),step=s*1e-5,low=SEA.amplitudes((s-step)*LONG_HEIGHT_UNIT,profile),high=SEA.amplitudes((s+step)*LONG_HEIGHT_UNIT,profile);
    const terms=[],units=[0,0],climbs=[0,0];let split=0;
    for(const w of home.trains){
      const a=low[w.index],b=high[w.index],tall=.5*(a+b);
      if(tall<SEA_CUT&&tall*w.k<.004)continue;
      const amplitude=tall/s,driven=.5*(b-a)/step,part=w.windSea?1:0;
      terms.push({...w,directionLength:1,amplitude,driven,image:0});units[part]+=amplitude*amplitude;climbs[part]+=amplitude*driven;
      if(!part)split=terms.length;
    }
    for(const part of [0,1]){const root=Math.sqrt(units[part]);climbs[part]=root?Math.sqrt(8)*climbs[part]/root:0;units[part]=Math.sqrt(8)*root;}
    const band={angle:profile.angle,windAngle:profile.windAngle,sea:true,managed:true,short:1,level,terms,split,bend:home.bend,lead:home.lead,periods:home.periods,
      units,climbs,exposure:home.exposure||null,path:home.path||null,travel:home.travel||null,home};
    home.levels.unshift(band);if(home.levels.length>4)home.levels.pop();
    return band;
  }
  function waveBand(profile,scale){
    if(profile.sea)return seaBand(profile,scale);
    const old=waveBands.get(profile);
    const {angle,windAngle=angle,period,short,shortPeriod=CHOP_PERIOD,swellBend=SWELL_BEND,spread=1,seed=0,managed=false}=profile;
    if(old&&old.angle===angle&&old.windAngle===windAngle&&old.period===period&&old.short===short
      &&old.shortPeriod===shortPeriod&&old.swellBend===swellBend&&old.spread===spread&&old.seed===seed&&old.managed===managed)return old;
    const chop=windSeaShape(profile);
    const terms=WAVE_COMPONENTS.map((w,i)=>{
      const stretch=(w.windSea?(managed?shortPeriod:1):period)*(managed?w.managedPeriod:1);
      const k=w.k/(stretch*stretch),omega=w.omega/stretch;
      const offset=managed?w.managedAngle*(w.windSea?1:SWELL_SPREAD*spread):w.spreadAngle*spread;
      const rotation=(w.windSea?windAngle:angle)+offset-w.spreadAngle;
      const c=Math.cos(rotation),s=Math.sin(rotation);
      const forwardX=(w.kx*c-w.ky*s)/w.k,forwardY=(w.kx*s+w.ky*c)/w.k;
      const amplitude=w.managedOnly&&!managed?0:w.amplitude*(managed?w.managedGain:1)*(w.windSea?short*(i===FIRST_CHOP?chop.main:chop.tail):1);
      return {index:w.windSea?SEA.SPLIT+i-FIRST_CHOP:i,k,omega,forwardX,forwardY,directionLength:Math.hypot(forwardX,forwardY),
        amplitude,driven:amplitude,phase:w.phase+seed*(i+1),windSea:w.windSea,image:0};
    });
    // The second-order part of a narrow sea is the bend times s^2 - c^2, where
    // s is the sum of all its trains and c the same trains a quarter wave on.
    // So the highest waves of a group get the sharpest crests, as Stokes found
    // for one train alone.
    const bend=[(managed?swellBend:CREST_BEND)*terms[0].k,chop.bend*terms[FIRST_CHOP].k];
    const prepared={angle,windAngle,period,short,shortPeriod,swellBend,spread,seed,managed,terms,bend,split:FIRST_CHOP,
      lead:[terms[0].k,terms[FIRST_CHOP].k],units:[LONG_HEIGHT_UNIT,SHORT_HEIGHT_UNIT*short],climbs:[LONG_HEIGHT_UNIT,SHORT_HEIGHT_UNIT*short],
      periods:[BASE_WAVE_PERIOD*period,2*PI*shortPeriod*(managed?WAVE_COMPONENTS[FIRST_CHOP].managedPeriod:1)/WAVE_COMPONENTS[FIRST_CHOP].omega],exposure:null,path:null,travel:null};
    waveBands.set(profile,prepared);
    return prepared;
  }
  // Near a quay every train has its image in the wall, a train like the others
  // that comes from behind it. The long ones still stand before the short.
  const imageBands=new WeakMap();
  function withImages(band,quays){
    let known=imageBands.get(band);if(!known)imageBands.set(band,known=new Map());
    const key=quays.map(q=>q.quay.id).join(':');let made=known.get(key);
    if(made)return made;
    const all=[band.terms,...quays.map(({quay:{nx,ny,ax,ay}},i)=>band.terms.map(w=>{
      const into=w.forwardX*nx+w.forwardY*ny;
      return {...w,forwardX:w.forwardX-2*into*nx,forwardY:w.forwardY-2*into*ny,phase:w.phase+2*w.k*into*(ax*nx+ay*ny),image:i+1};
    }))];
    made={terms:[...all.flatMap(t=>t.slice(0,band.split)),...all.flatMap(t=>t.slice(band.split))],split:band.split*all.length};
    known.set(key,made);return made;
  }
  // The trains at a place, how strong each set of images is there, and how far
  // each has come over shallow water. `own` are the paths of the waves themselves.
  // Where next to nothing comes in, nothing worth a thought goes out.
  function seaAround(p,band,x,y,ownLong,ownShort,reaching){
    if(reaching<=.02)return null;
    const shelter=root.SailingShelter,worth=smooth(.02,.06,reaching);
    if(!band.travel){const b=shelter.waveDirection(band.windAngle)*Math.PI/180;band.travel=[-Math.sin(b),-Math.cos(b)];if(band.home)band.home.travel=band.travel;}
    const quays=shelter.echoes(x,y,band.travel[0],band.travel[1]);
    if(!quays.length)return null;
    const {terms,split}=withImages(band,quays),coast=root.SailingWaterDepth,path=band.path||wavePathField(p,band),long=[ownLong],short=[ownShort],gains=[1];
    for(const {quay:q,gain} of quays){
      // An image starts from the foot of the wall with the phase the wave had there.
      const d=(x-q.ax)*q.nx+(y-q.ay)*q.ny,at=[0,1].map(part=>{const f=coast.samplePath(path,x-d*q.nx,y-d*q.ny,part),g=f.dx*q.tx+f.dy*q.ty;return {v:f.v,dx:g*q.tx,dy:g*q.ty};});
      gains.push(gain*worth);long.push(at[0]);short.push(at[1]);
    }
    return {terms,split,gains,long,short};
  }
  // Root-mean-square height and curvature of the open sea. Rendering compares
  // each crest with them, so only the sharpest waves of any sea carry foam.
  function crestScale(profile,scale,windScale){
    let height=0,curvature=0;const slopes=[0,0];
    for(const w of waveBand(profile,scale).terms){
      const a=w.amplitude*(w.windSea?(profile.managed?1:scale)*windScale:scale);
      height+=a*a/2;slopes[w.windSea?1:0]+=(a*w.k)**2/2;curvature+=(a*w.k*w.k)**2/2;
    }
    return {height:Math.sqrt(height),slopes,steepness:Math.sqrt(slopes[0]+slopes[1]),curvature:Math.sqrt(curvature)};
  }
  function waveExposureField(p,band=waveBand(p)){
    const shelter=root.SailingShelter;
    if(!band.exposure){
      band.exposure=shelter.combinedField(shelter.waveDirection(p.angle),shelter.waveDirection(band.windAngle));
      if(band.home)band.home.exposure=band.exposure;
    }
    return band.exposure;
  }
  function wavePathField(p,band=waveBand(p)){
    const shelter=root.SailingShelter;
    if(!band.path){
      band.path=root.SailingWaterDepth.pathField(shelter.waveDirection(p.angle),shelter.waveDirection(band.windAngle),...band.periods);
      if(band.home)band.home.path=band.path;
    }
    return band.path;
  }
  function waveExposureAt(p,x,y){
    const shelter=root.SailingShelter,field=waveExposureField(p);
    return {long:shelter.sampleGradient(field,x,y,p.coupled&&!p.managed?2:0),short:shelter.sampleGradient(field,x,y,1),
      fetch:shelter.sample(field,x,y,3)*shelter.fetchLimit};
  }
  function depthBreaking(swell,chop,site,scale,rate,wind,windRate,{units,climbs}){
    const coast=root.SailingWaterDepth,inv=1/(coast.breakingRatio*site.depth);
    const hLong=scale*units[0]*inv,hShort=wind*units[1]*inv;
    const long=hLong*swell.v,short=hShort*chop.v,norm=long*long+short*short;
    if(norm<=coast.breakingOnset**2)return null;
    const r=Math.sqrt(norm),{gain,derivative}=coast.breakingLimit(r);
    const depthWeight=norm/site.depth;
    return {gain,
      dx:derivative*(long*hLong*swell.dx+short*hShort*chop.dx-depthWeight*site.dx)/r,
      dy:derivative*(long*hLong*swell.dy+short*hShort*chop.dy-depthWeight*site.dy)/r,
      rate:derivative*(long*climbs[0]*rate*swell.v+short*climbs[1]*windRate*chop.v)*inv/r};
  }
  function waveContext(time,inputEnv){
    const scale=inputEnv?.waveCurrent??seaTarget(inputEnv),scaleRate=inputEnv?.waveCurrentRate||0;
    const component=Number.isInteger(inputEnv?.waveComponent)?inputEnv.waveComponent:-1;
    const profile=inputEnv?.waveProfile,from=profile?.from||waveProfileFor(inputEnv),to=profile?.to||from;
    const blend=waveBlendAt(time,profile);
    const flat=!scale&&!scaleRate&&!((from.managed&&!from.sea&&from.short)||(to.managed&&!to.sea&&to.short));
    // Reuse the prepared spectrum for all samples taken at this instant.
    const fromBand=flat||blend===1?null:waveBand(from,scale);
    const toBand=flat||blend===0?null:waveBand(to,scale);
    return {time,scale,scaleRate,component,profile,from,to,blend,flat,fromBand,toBand,
      wind:flat?null:to.sea?{scale,rate:scaleRate}:windGrowthAt(time,profile,inputEnv)};
  }
  // Sine and cosine of one angle in full double precision (fdlibm kernels).
  // Every water sample needs both for each wave train, on every machine.
  const trig=new Float64Array(2);
  function waveAngle(q){
    const n=Math.round(q*.6366197723675814),r=(q-n*1.5707963267341256)-n*6.077100506506192e-11,z=r*r;
    const s=r+r*z*(-1.66666666666666324348e-1+z*(8.33333333332248946124e-3+z*(-1.98412698298579493134e-4
      +z*(2.75573137070700676789e-6+z*(-2.50507602534068634195e-8+z*1.58969099521155010221e-10)))));
    const c=1-z*.5+z*z*(4.16666666666666019037e-2+z*(-1.38888888888741095749e-3+z*(2.48015872894767294178e-5
      +z*(-2.75573143513906633035e-7+z*(2.08757232129817482790e-9-z*1.13596475577881948265e-11)))));
    switch(n&3){
      case 0:trig[0]=s;trig[1]=c;break;
      case 1:trig[0]=c;trig[1]=-s;break;
      case 2:trig[0]=-s;trig[1]=-c;break;
      default:trig[0]=-c;trig[1]=s;
    }
  }
  // Elevation only, for the settled managed sea. It accounts for most water
  // lookups, and follows the same steps as the complete sampler below.
  function settledHeight(x,y,time,env,prepared){
    const band=prepared.toBand,shelter=root.SailingShelter,coast=root.SailingWaterDepth;
    const windScale=prepared.wind.scale;
    let long=1,short=1,longPath=0,shortPath=0,around=null;
    if(env?.shelter!==false&&shelter.contains(x,y)){
      const site=coast.sample(x,y),depth=site.depth,field=band.exposure||waveExposureField(prepared.to,band);
      long=shelter.sample(field,x,y,0);short=shelter.sample(field,x,y,1);
      if(depth*band.lead[0]<5||depth<coast.swellDepth)long*=coast.waveGain(depth,coast.swellDepth,band.lead[0]);
      if(depth*band.lead[1]<5||depth<coast.chopDepth)short*=coast.waveGain(depth,coast.chopDepth,band.lead[1]);
      if(depth>0){
        const inv=1/(coast.breakingRatio*depth),a=prepared.scale*band.units[0]*inv*long,b=windScale*band.units[1]*inv*short;
        const norm=a*a+b*b;
        if(norm>coast.breakingOnset**2){const gain=coast.breakingLimit(Math.sqrt(norm)).gain;long*=gain;short*=gain;}
      }
      const path=band.path||wavePathField(prepared.to,band);
      const own=[coast.samplePath(path,x,y,0),coast.samplePath(path,x,y,1)];longPath=own[0].v;shortPath=own[1].v;
      around=seaAround(prepared.to,band,x,y,own[0],own[1],Math.max(long,short));
    }
    let height=0;const {terms,split}=around||band;
    for(let part=prepared.scale?0:1,parts=band.short&&windScale?2:1;part<parts;part++){
      const gain=part?windScale*short:prepared.scale*long,path=part?shortPath:longPath;
      let sum=0,quarter=0;
      if(gain)for(let i=part?split:0,end=part?terms.length:split;i<end;i++){
        const w=terms[i],n=w.image,a=w.amplitude*gain*(n?around.gains[n]:1);
        waveAngle(w.k*(x*w.forwardX+y*w.forwardY+(n?(part?around.short:around.long)[n].v:path))-w.omega*time+w.phase);
        sum+=a*trig[0];quarter+=a*trig[1];
      }
      height+=sum+band.bend[part]*(sum*sum-quarter*quarter);
    }
    return height;
  }
  // Shelter, depth and refraction change over tens of metres, a hull cell over
  // centimetres. Resolve each train once per patch of water at one instant,
  // then follow its phase and depth decay exactly at every cell.
  const PATCH=1.5,ROW=9,EVEN=4;
  // Under EVEN metres a patch answers for its water only where the bottom is
  // level across it: a surveyed flat, not a beach that shelves within the patch.
  // The bottom does not move, so each patch is judged once.
  const LEVEL=.04,levels=new Map(); // share of the depth that the bottom may differ by at the patch corners
  function levelBottom(coast,x,y,depth){
    if(depth>EVEN)return true;
    if(!(depth>.3))return false;
    const key=Math.round(x/PATCH)*1048576+Math.round(y/PATCH);let level=levels.get(key);
    if(level===undefined){
      level=true;
      for(const [ox,oy] of [[-1,-1],[1,-1],[-1,1],[1,1]])if(Math.abs(coast.sample(x+ox*PATCH,y+oy*PATCH).depth-depth)>LEVEL*depth){level=false;break;}
      if(levels.size>50000)levels.clear();
      levels.set(key,level);
    }
    return level;
  }
  // Plain rows of numbers are copied faster than typed arrays of this size.
  const numbers=length=>{const list=[];while(list.length<length)list.push(.5);return list;};
  const MOST=Math.max(WAVE_COMPONENTS.length,SEA.TRAINS.length),blankRows=numbers(MOST*ROW),blankPhases=numbers(MOST*2);
  // Two quays give two images of each.
  const wideRows=numbers(3*MOST*ROW),widePhases=numbers(6*MOST);
  // A hull asks for hundreds of patches of water in every instant. They are
  // written over those of an older instant instead of being made anew. An
  // instant that has lost its patches makes them again when next asked.
  const shelves=Array.from({length:4},()=>({owner:null,patches:[],used:0}));
  let turn=0;
  function sparePatch(prepared){
    let shelf=prepared.shelf;
    if(!shelf){
      shelf=prepared.shelf=shelves[turn=(turn+1)%shelves.length];
      const old=shelf.owner;
      if(old)old.patches=old.patch=old.shelf=null;
      shelf.owner=prepared;shelf.used=0;
    }
    return shelf.patches[shelf.used++]??={rows:null,phases:null,end:0,first:0,depth:0,bend:null,x:0,y:0,height:0,dx:0,dy:0,round:0,ix:0,iy:0,
      short:0,shortX:0,shortY:0,shortRound:0,steepest:0,slip:0,even:null,asked:0,narrow:null,wide:null};
  }
  // One row per train, the long sea first. Everything but its phase, which
  // belongs to the middle of the patch.
  function waveRows({toBand:band,scale,scaleRate,wind},long,short,longRate,shortRate,depth,longPath,shortPath,around=null){
    const rows=(around?wideRows:blankRows).slice(),terms=[];
    let end=0,first=0,all=0,round=0,shortAll=0,shortRound=0,steepest=0,mean=0,shortMean=0,slip=0;
    for(const w of around?around.terms:band.terms){
      const n=w.image,share=n?around.gains[n]:1,gain=(w.windSea?short:long)*share,strength=w.windSea?wind.scale:scale;
      const path=n?(w.windSea?around.short:around.long)[n]:w.windSea?shortPath:longPath;
      const a=w.amplitude*strength*gain,driven=w.driven*gain*(w.windSea?wind.rate:scaleRate)+w.amplitude*strength*(w.windSea?shortRate:longRate)*share;
      if(!a&&!driven)continue;
      const gx=w.forwardX+path.dx,gy=w.forwardY+path.dy,length=Math.sqrt(gx*gx+gy*gy);
      const shallow=depth>0&&depth*w.k<5,k=shallow?root.SailingWaterDepth.waveNumber(w.k,depth):w.k*length;
      const push=a*w.omega*w.omega/Math.max(1e-8,length);
      rows[end]=w.k*gx;rows[end+1]=w.k*gy;rows[end+2]=a;rows[end+3]=k;
      rows[end+4]=shallow?Math.exp(-2*k*depth):-1;rows[end+5]=driven;rows[end+6]=w.omega;rows[end+7]=push*gx;rows[end+8]=push*gy;
      terms.push(w);end+=ROW;if(!w.windSea)first=end;
      const turned=Math.abs(a)*(w.k*length)**2;
      all+=Math.abs(a);round+=turned;mean+=.5*turned*turned;
      if(w.windSea){shortAll+=Math.abs(a);shortRound+=turned;shortMean+=.5*turned*turned;}else{const far=w.k*length*PATCH*Math.SQRT1_2;steepest=Math.max(steepest,w.k*length);slip+=Math.abs(a)*far**5/120;}
    }
    // All trains never crest at once. Over three million points of every sea the
    // surface rose at most 1.8 mean curvatures above its tangent.
    return {rows,terms,end,first,round:Math.min(.5*round*(1+4*Math.max(band.bend[0],band.bend[1])*all),2.6*Math.sqrt(mean)),
      shortRound:Math.min(.5*shortRound*(1+4*band.bend[1]*shortAll),2.6*Math.sqrt(shortMean)),steepest,slip:slip*(1+4*band.bend[0]*all)+1e-9};
  }
  function waterPatch(ix,iy,env,prepared){
    const x=ix*PATCH,y=iy*PATCH,band=prepared.toBand,shelter=root.SailingShelter,coast=root.SailingWaterDepth;
    const {scale,scaleRate,wind}=prepared;
    let long=1,short=1,longRate=0,shortRate=0,depth=Infinity,longPath=openPath,shortPath=openPath,train,around=null;
    if(env?.shelter!==false&&shelter.contains(x,y)){
      const site=coast.sample(x,y),field=band.exposure||waveExposureField(prepared.to,band);
      depth=site.depth;
      long=shelter.sample(field,x,y,0);short=shelter.sample(field,x,y,1);
      if(depth*band.lead[0]<5||depth<coast.swellDepth)long*=coast.waveGain(depth,coast.swellDepth,band.lead[0]);
      if(depth*band.lead[1]<5||depth<coast.chopDepth)short*=coast.waveGain(depth,coast.chopDepth,band.lead[1]);
      if(depth>0){
        const flat={dx:0,dy:0};
        const breaking=depthBreaking({v:long,...flat},{v:short,...flat},{depth,...flat},scale,scaleRate,wind.scale,wind.rate,band);
        if(breaking){longRate=long*breaking.rate;shortRate=short*breaking.rate;long*=breaking.gain;short*=breaking.gain;}
      }
      const path=band.path||wavePathField(prepared.to,band);
      longPath=coast.samplePath(path,x,y,0);shortPath=coast.samplePath(path,x,y,1);
      around=seaAround(prepared.to,band,x,y,longPath,shortPath,Math.max(long,short));
      train=waveRows(prepared,long,short,longRate,shortRate,depth,longPath,shortPath,around);
    }else{
      // In open water the trains differ from patch to patch by phase alone.
      train=prepared.open??=waveRows(prepared,1,1,0,0,Infinity,openPath,openPath);
    }
    // Sine and cosine of each train in the middle of the patch.
    const patch=sparePatch(prepared),{rows,terms,end,first,round,shortRound,steepest,slip}=train,bend=band.bend;
    const phases=around?patch.wide??=widePhases.slice():patch.narrow??=blankPhases.slice();
    // From the middle the surface follows its slope there, and no point can
    // stand higher above that than the roundest crest allows.
    let height=0,dx=0,dy=0,sum=0,quarter=0,sumX=0,sumY=0,quarterX=0,quarterY=0,longHeight=0,longX=0,longY=0;
    for(let i=0,n=0;i<=end;i+=ROW,n++){
      if(i===first||i===end){
        const b=bend[i===first?0:1],twice=2*b;
        height+=sum+b*(sum*sum-quarter*quarter);
        dx+=sumX+twice*(sum*sumX-quarter*quarterX);dy+=sumY+twice*(sum*sumY-quarter*quarterY);
        if(i===first){longHeight=height;longX=dx;longY=dy;}
        sum=quarter=sumX=sumY=quarterX=quarterY=0;
        if(i===end)break;
      }
      const w=terms[n],path=w.image?(w.windSea?around.short:around.long)[w.image]:w.windSea?shortPath:longPath;
      waveAngle(w.k*(x*w.forwardX+y*w.forwardY+path.v)-w.omega*prepared.time+w.phase);
      const sin=trig[0],cos=trig[1],high=rows[i+2]*sin,far=rows[i+2]*cos,kx=rows[i],ky=rows[i+1];
      phases[2*n]=sin;phases[2*n+1]=cos;
      sum+=high;quarter+=far;sumX+=far*kx;sumY+=far*ky;quarterX-=high*kx;quarterY-=high*ky;
    }
    patch.rows=rows;patch.phases=phases;patch.end=end;patch.first=first;patch.depth=depth;patch.bend=bend;
    patch.x=x;patch.y=y;patch.height=height;patch.dx=dx;patch.dy=dy;patch.round=round;patch.ix=ix;patch.iy=iy;
    patch.short=height-longHeight;patch.shortX=dx-longX;patch.shortY=dy-longY;patch.shortRound=shortRound;
    patch.steepest=steepest;patch.slip=slip;patch.even=null;patch.asked=0;
    patch.level=depth===Infinity||levelBottom(coast,x,y,depth);
    return patch;
  }
  // The long sea is even over a patch: no train in it is under seven metres.
  // There its trains together make one surface of the fourth degree, however
  // many they are. It is right to a fraction of a millimetre, the slip, and only
  // tells which points are clear of the water. Within the slip every train is asked.
  const EVEN_TERMS=15,EVEN_STEEPEST=.95,blankEven=numbers(2*EVEN_TERMS);
  function evenSea({rows,phases,first}){
    const c=blankEven.slice();c.fill(0);
    for(let i=0,n=0;i<first;i+=ROW,n+=2){
      const x=rows[i],y=rows[i+1],a=rows[i+2];
      for(let part=0;part<2;part++){
        const o=part*EVEN_TERMS,s=a*phases[n+part],t=part?-a*phases[n]:a*phases[n+1];
        const s2=-.5*s,t3=-t/6,s4=s/24,xx=x*x,xy=x*y,yy=y*y;
        c[o]+=s;c[o+1]+=t*x;c[o+2]+=t*y;
        c[o+3]+=s2*xx;c[o+4]+=2*s2*xy;c[o+5]+=s2*yy;
        c[o+6]+=t3*xx*x;c[o+7]+=3*t3*xx*y;c[o+8]+=3*t3*x*yy;c[o+9]+=t3*yy*y;
        c[o+10]+=s4*xx*xx;c[o+11]+=4*s4*xx*xy;c[o+12]+=6*s4*xx*yy;c[o+13]+=4*s4*xy*yy;c[o+14]+=s4*yy*yy;
      }
    }
    return c;
  }
  function evenHeight(patch,x,y){
    if(!patch.first)return 0;
    // Making the formula costs as much as asking a dozen points train by train.
    if(patch.steepest>EVEN_STEEPEST||patch.asked<12){patch.asked++;return partHeight(patch,0,patch.first,patch.bend[0],x,y);}
    const c=patch.even??=evenSea(patch);
    const sum=c[0]+x*(c[1]+x*(c[3]+x*(c[6]+x*c[10])))+y*(c[2]+x*(c[4]+x*(c[7]+x*c[11]))+y*(c[5]+x*(c[8]+x*c[12])+y*(c[9]+x*c[13]+y*c[14])));
    const quarter=c[15]+x*(c[16]+x*(c[18]+x*(c[21]+x*c[25])))+y*(c[17]+x*(c[19]+x*(c[22]+x*c[26]))+y*(c[20]+x*(c[23]+x*c[27])+y*(c[24]+x*c[28]+y*c[29])));
    return sum+patch.bend[0]*(sum*sum-quarter*quarter);
  }
  // Does the water stay at or below z here? The long sea is known at once, and
  // the short one is mostly too small to matter.
  function dryPatch(patch,px,py,z){
    if(z>=highestAt(patch,px,py))return true;
    const x=px-patch.x,y=py-patch.y,left=z-evenHeight(patch,x,y),slip=patch.slip;
    const near=patch.short+patch.shortX*x+patch.shortY*y,give=patch.shortRound*(x*x+y*y)+1e-6+slip;
    if(left>=near+give)return true;
    if(left<near-give)return false;
    const over=left-shortHeight(patch,x,y);
    return over>slip||over>=-slip&&patchHeight(patch,px,py)<=z;
  }
  function highestAt(patch,px,py){
    const dx=px-patch.x,dy=py-patch.y;return patch.height+patch.dx*dx+patch.dy*dy+patch.round*(dx*dx+dy*dy)+1e-6;
  }
  function patchAt(x,y,env,prepared){
    const ix=Math.round(x/PATCH),iy=Math.round(y/PATCH),last=prepared.patch;
    if(last&&last.ix===ix&&last.iy===iy)return last;
    const patches=prepared.patches??=new Map(),key=ix*1048576+iy;
    let patch=patches.get(key);
    if(!patch)patches.set(key,patch=waterPatch(ix,iy,env,prepared));
    return prepared.patch=patch;
  }
  // Inside a patch the phase of a train differs little from the middle, so its
  // sine and cosine there are turned by a small angle instead of found anew.
  function shortHeight(patch,dx,dy){return partHeight(patch,patch.first,patch.end,patch.bend[1],dx,dy);}
  function partHeight({rows,phases},from,to,bend,dx,dy){
    let sum=0,quarter=0;
    for(let i=from,n=2*from/ROW;i<to;i+=ROW,n+=2){
      const q=rows[i]*dx+rows[i+1]*dy;let s,c;
      if(q<1.6&&q>-1.6){
        const z=q*q;
        s=q*(1+z*(-.16666666666666666+z*(.008333333333333333+z*(-.0001984126984126984+z*(2.7557319223985893e-6-z*2.505210838544172e-8)))));
        c=1+z*(-.5+z*(.041666666666666664+z*(-.001388888888888889+z*(2.48015873015873e-5+z*(-2.755731922398589e-7+z*2.08767569878681e-9)))));
      }else{waveAngle(q);s=trig[0];c=trig[1];}
      const a=rows[i+2],sin=phases[n]*c+phases[n+1]*s,cos=phases[n+1]*c-phases[n]*s;
      sum+=a*sin;quarter+=a*cos;
    }
    return sum+bend*(sum*sum-quarter*quarter);
  }
  function patchHeight(patch,px,py){
    const x=px-patch.x,y=py-patch.y;
    return partHeight(patch,0,patch.first,patch.bend[0],x,y)+shortHeight(patch,x,y);
  }
  function settledCell(x,y,env,depth,prepared){
    const patch=patchAt(x,y,env,prepared),{rows,phases,end,first,bend}=patch,dx=x-patch.x,dy=y-patch.y,below=Math.max(0,depth);
    let height=0,waterVz=0,waterAx=0,waterAy=0,waterAz=0;
    let sum=0,quarter=0,sumDown=0,quarterDown=0,rise=0,quarterRise=0,lift=0,quarterLift=0;
    for(let i=0,n=0;i<=end;i+=ROW,n+=2){
      if(i===first||i===end){
        const b=bend[i===first?0:1];
        height+=sum+b*(sum*sum-quarter*quarter);waterVz+=rise+2*b*(sumDown*rise-quarterDown*quarterRise);
        waterAz+=2*b*(rise*rise-quarterRise*quarterRise-sumDown*lift+quarterDown*quarterLift)-lift;
        sum=quarter=sumDown=quarterDown=rise=quarterRise=lift=quarterLift=0;
        if(i===end)break;
      }
      const q=rows[i]*dx+rows[i+1]*dy;let s,c;
      if(q<1.6&&q>-1.6){
        const z=q*q;
        s=q*(1+z*(-.16666666666666666+z*(.008333333333333333+z*(-.0001984126984126984+z*(2.7557319223985893e-6-z*2.505210838544172e-8)))));
        c=1+z*(-.5+z*(.041666666666666664+z*(-.001388888888888889+z*(2.48015873015873e-5+z*(-2.755731922398589e-7+z*2.08767569878681e-9)))));
      }else{waveAngle(q);s=trig[0];c=trig[1];}
      const a=rows[i+2],sin=phases[n]*c+phases[n+1]*s,cos=phases[n+1]*c-phases[n]*s;
      let side=1,up=1;
      const floor=rows[i+4];
      if(floor>=0){
        const down=Math.exp(-rows[i+3]*Math.min(patch.depth,below)),reflected=floor/down;
        side=below<=patch.depth?(down+reflected)/(1-floor):0;up=(down-reflected)/(1-floor);
      }else if(below)side=up=decay(rows[i+3]*below);
      const high=a*sin,far=a*cos,omega=rows[i+6],driven=rows[i+5];
      sum+=high;quarter+=far;sumDown+=up*high;quarterDown+=up*far;
      rise+=up*(driven*sin-omega*far);quarterRise+=up*(driven*cos+omega*high);
      lift+=omega*omega*up*high;quarterLift+=omega*omega*up*far;
      waterAx-=rows[i+7]*cos*side;waterAy-=rows[i+8]*cos*side;
    }
    return {height,waterVz,waterAx,waterAy,waterAz};
  }
  // Everything about the water at one point, where the patch is even.
  function settledSample(patch,x,y,depth){
    const {rows,phases,end,first,bend}=patch,ox=x-patch.x,oy=y-patch.y,below=Math.max(0,depth);
    let height=0,dx=0,dy=0,velocity=0,curvature=0,waterVx=0,waterVy=0,waterVz=0,waterAx=0,waterAy=0,waterAz=0;
    let sum=0,quarter=0,sumX=0,sumY=0,quarterX=0,quarterY=0,sumRate=0,quarterRate=0,sumBend=0,quarterBend=0;
    let sumDown=0,quarterDown=0,rise=0,quarterRise=0,lift=0,quarterLift=0;
    for(let i=0,n=0;i<=end;i+=ROW,n+=2){
      if(i===first||i===end){
        const b=bend[i===first?0:1],twice=2*b;
        height+=sum+b*(sum*sum-quarter*quarter);
        dx+=sumX+twice*(sum*sumX-quarter*quarterX);dy+=sumY+twice*(sum*sumY-quarter*quarterY);
        velocity+=sumRate+twice*(sum*sumRate-quarter*quarterRate);
        curvature+=sumBend+twice*(sum*sumBend-quarter*quarterBend+quarterX*quarterX+quarterY*quarterY-sumX*sumX-sumY*sumY);
        waterVz+=rise+twice*(sumDown*rise-quarterDown*quarterRise);
        waterAz+=twice*(rise*rise-quarterRise*quarterRise-sumDown*lift+quarterDown*quarterLift)-lift;
        sum=quarter=sumX=sumY=quarterX=quarterY=sumRate=quarterRate=sumBend=quarterBend=sumDown=quarterDown=rise=quarterRise=lift=quarterLift=0;
        if(i===end)break;
      }
      const kx=rows[i],ky=rows[i+1],q=kx*ox+ky*oy;let s,c;
      if(q<1.6&&q>-1.6){
        const z=q*q;
        s=q*(1+z*(-.16666666666666666+z*(.008333333333333333+z*(-.0001984126984126984+z*(2.7557319223985893e-6-z*2.505210838544172e-8)))));
        c=1+z*(-.5+z*(.041666666666666664+z*(-.001388888888888889+z*(2.48015873015873e-5+z*(-2.755731922398589e-7+z*2.08767569878681e-9)))));
      }else{waveAngle(q);s=trig[0];c=trig[1];}
      const a=rows[i+2],sin=phases[n]*c+phases[n+1]*s,cos=phases[n+1]*c-phases[n]*s,floor=rows[i+4];
      let side=1,up=1;
      if(floor>=0){
        const down=Math.exp(-rows[i+3]*Math.min(patch.depth,below)),reflected=floor/down;
        side=below<=patch.depth?(down+reflected)/(1-floor):0;up=(down-reflected)/(1-floor);
      }else if(below)side=up=decay(rows[i+3]*below);
      const high=a*sin,far=a*cos,omega=rows[i+6],driven=rows[i+5],square=kx*kx+ky*ky,rate=driven*sin-omega*far,late=driven*cos+omega*high;
      sum+=high;quarter+=far;sumX+=far*kx;sumY+=far*ky;quarterX-=high*kx;quarterY-=high*ky;
      sumRate+=rate;quarterRate+=late;sumBend+=high*square;quarterBend+=far*square;
      sumDown+=up*high;quarterDown+=up*far;rise+=up*rate;quarterRise+=up*late;
      lift+=omega*omega*up*high;quarterLift+=omega*omega*up*far;
      waterVx+=rows[i+7]/omega*sin*side;waterVy+=rows[i+8]/omega*sin*side;
      waterAx-=rows[i+7]*cos*side;waterAy-=rows[i+8]*cos*side;
    }
    return {height,dx,dy,velocity,waterVx,waterVy,waterVz,waterAx,waterAy,waterAz,curvature};
  }
  // e^-x for the fading of a wave with depth, within one part in ten thousand,
  // the same on every machine.
  function decay(x){
    if(x>9)return 0;
    let y=x/64;y=1-y*(1-y*(.5-y*(.16666666666666666-y*.041666666666666664)));
    y*=y;y*=y;y*=y;y*=y;y*=y;return y*y;
  }
  // No surface point can stand higher than all trains cresting together over
  // the strongest shoal. Dry hull points above it need no water lookup.
  function highestCrest({scale,blend,fromBand,toBand,wind,flat}){
    if(flat)return 0;
    const reach=band=>{
      if(!band)return 0;
      const all=[0,0];
      for(const w of band.terms)all[w.windSea?1:0]+=Math.abs(1.55*w.amplitude*(w.windSea?(band.managed?1:scale)*wind.scale:scale));
      return all[0]+band.bend[0]*all[0]**2+all[1]+band.bend[1]*all[1]**2;
    };
    return (1-blend)*reach(fromBand)+blend*reach(toBand);
  }
  // The same around one boat. Before a quay the waves stand twice as high, and
  // the part of a wave that is bent, four times.
  function crestAt(water,s,env){
    const open=water?.crest??Infinity;
    return env?.shelter!==false&&root.SailingShelter?.nearQuay(s.x,s.y)?4*open:open;
  }
  // One sampler belongs to one sea state and one integration instant.
  // Body points still supply their own coordinates and immersion.
  // The parts of one step ask for the same instant, and share its answers.
  let latest=null;
  function waterForInstant(time,env){
    if(injectedWater)return null;
    const water=seaForInstant(time,env),hulls=feltWater(env,time);
    return hulls?withHulls(water,hulls):water;
  }
  function seaForInstant(time,env){
    const profile=env?.waveProfile,known=latest;
    if(known&&profile?.wind&&known.time===time&&known.profile===profile&&known.scale===env.waveCurrent&&known.rate===env.waveCurrentRate
      &&known.component===env.waveComponent&&known.shelter===env.shelter)return known.water;
    const water=instantWater(time,env);
    latest=profile?.wind?{time,profile,scale:env.waveCurrent,rate:env.waveCurrentRate,component:env.waveComponent,shelter:env.shelter,water}:null;
    return water;
  }
  // Everything about the water at one point of a hull. The hull has asked for
  // the same instant all along, so most of the work is done.
  function waterAt(x,y,time,env,depth){
    const water=waterForInstant(time,env);
    return water?water.sample(x,y,time,env,depth):waveAt(x,y,time,env,depth);
  }
  function instantWater(time,env){
    const prepared=waveContext(time,env);
    const settled=!prepared.flat&&prepared.blend===1&&prepared.component<0&&prepared.to.managed;
    // On a shoal the waves change within a patch, and every point counts.
    const height=(x,y,t,field)=>{
      const patch=settled&&t===time?patchAt(x,y,field,prepared):null;
      return patch?.level?patchHeight(patch,x,y):analyticWaveAt(x,y,t,field,0,true,undefined,prepared);
    };
    return {
      crest:highestCrest(prepared),
      // Volume cells only need displacement, vertical damping and pressure.
      cell:(x,y,t,field,depth)=>settled&&t===time?settledCell(x,y,field,depth,prepared):analyticWaveAt(x,y,t,field,depth,false,undefined,prepared,true),
      sample:(x,y,t,field,depth)=>{
        const patch=settled&&t===time?patchAt(x,y,field,prepared):null;
        return patch?.level?settledSample(patch,x,y,depth||0):analyticWaveAt(x,y,t,field,depth,false,undefined,prepared);
      },
      height,
      // Does the water stay at or below this height here? Most dry points of a
      // hull are so far up that the patch below them answers.
      dry:(x,y,t,field,z)=>{
        if(!settled||t!==time)return height(x,y,t,field)<=z;
        const patch=patchAt(x,y,field,prepared);
        return patch.level?dryPatch(patch,x,y,z):height(x,y,t,field)<=z;
      }
    };
  }
  function analyticWaveAt(x,y,time,inputEnv,depth=0,heightOnly=false,searchPoint,prepared=waveContext(time,inputEnv),cellOnly=false){
    const {scale,scaleRate,component,profile,from,to,blend,flat,wind}=prepared;
    if(heightOnly&&!flat&&blend===1&&component<0&&to.managed)return settledHeight(x,y,time,inputEnv,prepared);
    let height=0,dx=0,dy=0,velocity=0,waterVx=0,waterVy=0,waterVz=0,waterAx=0,waterAy=0,waterAz=0,curvature=0;
    if(flat)
      return heightOnly?height:{height,dx,dy,velocity,waterVx,waterVy,waterVz,waterAx,waterAy,waterAz,curvature};
    const transition=blend>0&&blend<1;
    const bands=searchPoint?[]:null;
    const shelter=root.SailingShelter,covered=inputEnv?.shelter!==false&&shelter.contains(x,y),below=Math.max(0,depth);
    const coast=root.SailingWaterDepth,site=covered?coast.sample(x,y):null;
    const swellDepth=site&&site.depth<coast.swellDepth?coast.damp(site.depth,coast.swellDepth):null;
    const chopDepth=site&&site.depth<coast.chopDepth?coast.damp(site.depth,coast.chopDepth):null;
    const attenuate=(local,gain,xSlope,ySlope)=>({
      v:local.v*gain,dx:local.dx*gain+local.v*xSlope,dy:local.dy*gain+local.v*ySlope
    });
    const addBand=(p,band,weight)=>{
      const terms=bands?[]:null;
      if(terms)bands.push({terms,managed:p.managed,bend:band.bend});
      const field=covered?band.exposure||waveExposureField(p,band):null;
      let swell=field?shelter.sampleGradient(field,x,y,p.coupled&&!p.managed?2:0):openWater;
      let chop=field?shelter.sampleGradient(field,x,y,1):openWater;
      const dampen=(local,depth)=>depth?attenuate(local,depth.value,depth.slope*site.dx,depth.slope*site.dy):local;
      if(site&&p.managed){
        const acrossDepth=(local,limit,k)=>{
          if(site.depth*k>=5&&site.depth>=limit)return local;
          const gain=coast.waveGain(site.depth,limit,k);
          const slope=heightOnly||cellOnly?0:(coast.waveGain(site.depth+.02,limit,k)-coast.waveGain(site.depth-.02,limit,k))*25;
          return attenuate(local,gain,slope*site.dx,slope*site.dy);
        };
        swell=acrossDepth(swell,coast.swellDepth,band.lead[0]);
        chop=acrossDepth(chop,coast.chopDepth,band.lead[1]);
      }else{
        swell=dampen(swell,swellDepth);chop=dampen(chop,chopDepth);
      }
      const path=covered&&p.managed?wavePathField(p,band):null;
      const swellPath=path?coast.samplePath(path,x,y,0):openPath,chopPath=path?coast.samplePath(path,x,y,1):openPath;
      const waveScale=scale,waveRate=scaleRate;
      const windScale=p.managed?wind.scale:scale*wind.scale,windScaleRate=p.managed?wind.rate:scaleRate*wind.scale+scale*wind.rate;
      const breaking=p.managed&&site?.depth>0?depthBreaking(swell,chop,site,waveScale,waveRate,windScale,windScaleRate,band):null;
      const swellRate=breaking?swell.v*breaking.rate:0,chopRate=breaking?chop.v*breaking.rate:0;
      if(breaking){
        const {gain,dx,dy}=breaking;
        swell=attenuate(swell,gain,dx,dy);
        chop=attenuate(chop,gain,dx,dy);
      }
      let profileHeight=0,profileDepth=0;
      const around=path&&component<0?seaAround(p,band,x,y,swellPath,chopPath,Math.max(swell.v,chop.v)):null,{terms:trains,split}=around||band;
      const start=component>=0?component:waveScale||waveRate?0:split;
      const count=trains.length;
      const end=component>=0?Math.min(component+1,count):band.short&&(windScale||windScaleRate)?count:split;
      // Per part, the long and the short sea: the sum of the trains, the same a
      // quarter wave on, and how each changes along x, along y, in time and
      // with depth.
      let part=-1,sum=0,quarter=0,sumX=0,sumY=0,quarterX=0,quarterY=0,sumRate=0,quarterRate=0,sumBend=0,quarterBend=0;
      let sumDown=0,quarterDown=0,rise=0,quarterRise=0,lift=0,quarterLift=0;
      // Sums that a closure writes to get a new number object for every write,
      // so a part is closed inside the loop and the point's own sums wait here.
      let speedX=waterVx,speedY=waterVy,pushX=waterAx,pushY=waterAy;
      for(let i=start;;i++){
        const w=i<end?trains[i]:null,local=w?.windSea?chop:swell,n=w?w.image:0,travel=n?(w.windSea?around.short:around.long)[n]:w?.windSea?chopPath:swellPath;
        const share=n?around.gains[n]:1,amplitude=w?w.amplitude*(w.windSea?windScale:waveScale)*share:0,a=amplitude*local.v;
        const driven=heightOnly||!w?0:w.driven*share*local.v*(w.windSea?windScaleRate:waveRate)+amplitude*(w.windSea?chopRate:swellRate);
        if(w&&!a&&!driven)continue;
        const kind=w?w.windSea?1:0:-1;
        if(kind!==part&&part>=0){
          const bend=band.bend[part],h=sum+bend*(sum*sum-quarter*quarter);
          height+=weight*h;
          if(!heightOnly){
            waterVz+=weight*(rise+2*bend*(sumDown*rise-quarterDown*quarterRise));
            waterAz+=weight*(2*bend*(rise*rise-quarterRise*quarterRise-sumDown*lift+quarterDown*quarterLift)-lift);
            if(!cellOnly){
              dx+=weight*(sumX+2*bend*(sum*sumX-quarter*quarterX));dy+=weight*(sumY+2*bend*(sum*sumY-quarter*quarterY));
              velocity+=weight*(sumRate+2*bend*(sum*sumRate-quarter*quarterRate));
              curvature+=weight*(sumBend+2*bend*(sum*sumBend-quarter*quarterBend+quarterX*quarterX+quarterY*quarterY-sumX*sumX-sumY*sumY));
            }
            if(transition){profileHeight+=h;profileDepth+=sumDown+bend*(sumDown*sumDown-quarterDown*quarterDown);}
          }
          sum=quarter=sumX=sumY=quarterX=quarterY=sumRate=quarterRate=sumBend=quarterBend=sumDown=quarterDown=rise=quarterRise=lift=quarterLift=0;
        }
        if(!w)break;
        part=kind;
        const {forwardX,forwardY}=w;
        const q=w.k*(x*forwardX+y*forwardY+travel.v)-w.omega*time+w.phase;waveAngle(q);
        const sin=trig[0],cos=trig[1];
        sum+=a*sin;quarter+=a*cos;
        if(heightOnly)continue;
        const gx=forwardX+travel.dx,gy=forwardY+travel.dy;
        const directionLength=travel.dx===0&&travel.dy===0?w.directionLength:Math.sqrt(gx*gx+gy*gy),localK=w.k*directionLength;
        if(terms)terms.push({w,a,sin,cos,driven,weight,gx,gy,directionLength,localK});
        let sideDecay,verticalDecay;
        if(p.managed&&site&&site.depth>0&&site.depth*w.k<5){
          // Finite-depth orbital motion at a solid bottom. Horizontal
          // motion remains parallel to it and vertical motion goes to zero.
          const k=coast.waveNumber(w.k,site.depth),relativeDepth=Math.min(site.depth,below);
          const down=Math.exp(-k*relativeDepth),up=Math.exp(-k*(2*site.depth-relativeDepth));
          const column=-Math.expm1(-2*k*site.depth);
          sideDecay=below<=site.depth?(down+up)/column:0;
          verticalDecay=(down-up)/column;
        }else sideDecay=verticalDecay=below?Math.exp(-localK*below):1;
        const normalizer=w.omega/Math.max(1e-8,directionLength);
        if(!cellOnly){
          const along=a*cos*w.k,back=-a*sin*w.k;
          sumX+=along*gx+amplitude*sin*local.dx;sumY+=along*gy+amplitude*sin*local.dy;
          quarterX+=back*gx+amplitude*cos*local.dx;quarterY+=back*gy+amplitude*cos*local.dy;
          sumBend+=a*sin*localK*localK;quarterBend+=a*cos*localK*localK;
          sumRate+=sin*driven-w.omega*a*cos;quarterRate+=cos*driven+w.omega*a*sin;
          const orbital=weight*a*sin*sideDecay;
          speedX+=orbital*gx*normalizer;speedY+=orbital*gy*normalizer;
        }
        // First-order incident pressure follows the horizontal acceleration
        // of the water particles. Its phase is independent of the hull.
        const acceleration=-weight*a*w.omega*cos*sideDecay*normalizer;
        pushX+=acceleration*gx;pushY+=acceleration*gy;
        sumDown+=verticalDecay*a*sin;quarterDown+=verticalDecay*a*cos;
        rise+=verticalDecay*(sin*driven-w.omega*a*cos);quarterRise+=verticalDecay*(cos*driven+w.omega*a*sin);
        lift+=w.omega*w.omega*verticalDecay*a*sin;quarterLift+=w.omega*w.omega*verticalDecay*a*cos;
      }
      waterVx=speedX;waterVy=speedY;waterAx=pushX;waterAy=pushY;
      return {height:profileHeight,depth:profileDepth};
    };
    if(blend===1)addBand(to,prepared.toBand,1);
    else if(blend===0)addBand(from,prepared.fromBand,1);
    else{
      const a=addBand(from,prepared.fromBand,1-blend),b=addBand(to,prepared.toBand,blend);
      if(heightOnly)return height;
      const phase=(time-profile.start)/PROFILE_SECONDS,rate=6*phase*(1-phase)/PROFILE_SECONDS;
      velocity+=(b.height-a.height)*rate;waterVz+=(b.depth-a.depth)*rate;
    }
    if(heightOnly)return height;
    if(cellOnly)return {height,waterVz,waterAx,waterAy,waterAz};
    const surface={height,dx,dy,velocity,waterVx,waterVy,waterVz,waterAx,waterAy,waterAz,curvature};
    if(searchPoint)searchPoint.atDepth=depth=>resolveHeaveWater(surface,bands,site,coast,transition,(time-(profile?.start??0))/PROFILE_SECONDS,depth);
    return surface;
  }
  // Reevaluate orbital motion at the trial depth. The elevation, slope,
  // surface velocity and per-band phase are fixed for this point and instant.
  function resolveHeaveWater(surface,bands,site,coast,transition,phase,depth){
    if(!depth)return surface;
    const below=Math.max(0,depth);
    let waterVx=0,waterVy=0,waterVz=0,waterAx=0,waterAy=0,waterAz=0,transitionDepth=0;
    for(const [index,{terms,managed,bend}] of bands.entries()){
      let profileDepth=0,part=-1,share=0,sumDown=0,quarterDown=0,rise=0,quarterRise=0,lift=0,quarterLift=0;
      const close=()=>{
        if(part<0)return;
        waterVz+=share*(rise+2*bend[part]*(sumDown*rise-quarterDown*quarterRise));
        waterAz+=share*(2*bend[part]*(rise*rise-quarterRise*quarterRise-sumDown*lift+quarterDown*quarterLift)-lift);
        if(transition)profileDepth+=sumDown+bend[part]*(sumDown*sumDown-quarterDown*quarterDown);
        sumDown=quarterDown=rise=quarterRise=lift=quarterLift=0;
      };
      for(const {w,a,sin,cos,driven,weight,gx,gy,directionLength,localK} of terms){
        if((w.windSea?1:0)!==part){close();part=w.windSea?1:0;share=weight;}
        const decay=Math.exp(-localK*below);
        let sideDecay=decay,verticalDecay=decay;
        if(managed&&site&&site.depth>0&&site.depth*w.k<5){
          const k=coast.waveNumber(w.k,site.depth),relativeDepth=Math.min(site.depth,below);
          const down=Math.exp(-k*relativeDepth),up=Math.exp(-k*(2*site.depth-relativeDepth)),column=-Math.expm1(-2*k*site.depth);
          sideDecay=below<=site.depth?(down+up)/column:0;
          verticalDecay=(down-up)/column;
        }
        const orbital=weight*a*sin*sideDecay,normalizer=w.omega/Math.max(1e-8,directionLength);
        waterVx+=orbital*gx*normalizer;waterVy+=orbital*gy*normalizer;
        const acceleration=-weight*a*w.omega*cos*sideDecay*normalizer;
        waterAx+=acceleration*gx;waterAy+=acceleration*gy;
        sumDown+=verticalDecay*a*sin;quarterDown+=verticalDecay*a*cos;
        rise+=verticalDecay*(sin*driven-w.omega*a*cos);quarterRise+=verticalDecay*(cos*driven+w.omega*a*sin);
        lift+=w.omega*w.omega*verticalDecay*a*sin;quarterLift+=w.omega*w.omega*verticalDecay*a*cos;
      }
      close();
      if(transition)transitionDepth=index===0?-profileDepth:profileDepth+transitionDepth;
    }
    if(transition)waterVz+=transitionDepth*(6*phase*(1-phase)/PROFILE_SECONDS);
    return {...surface,waterVx,waterVy,waterVz,waterAx,waterAy,waterAz};
  }
  // Hundreds of points on a boat share one course, heel and pitch, so their
  // sines and cosines are kept until the boat turns.
  const course={theta:0,cos:1,sin:0},attitude={heel:0,pitch:0,ch:1,sh:0,cp:1,sp:0};
  function axes(theta) {
    if(!Object.is(theta,course.theta)){course.theta=theta;course.cos=Math.cos(theta);course.sin=Math.sin(theta);}
    return { fx: course.cos, fy: course.sin, rx: course.sin, ry: -course.cos };
  }
  function attitudeOf(s){
    const heel=s.heel||0,pitch=s.pitch||0;
    if(heel!==attitude.heel||pitch!==attitude.pitch){
      attitude.heel=heel;attitude.pitch=pitch;
      attitude.ch=Math.cos(heel);attitude.sh=Math.sin(heel);attitude.cp=Math.cos(pitch);attitude.sp=Math.sin(pitch);
    }
    return attitude;
  }
  function windForState(s, env, overrideWind) {
    const w = overrideWind || windAt(s.x, s.y, s.time, env), a = axes(s.theta);
    const tvx = w.vx, tvy = w.vy, avx = tvx - s.vx, avy = tvy - s.vy;
    const tws = Math.hypot(tvx, tvy), aws = Math.hypot(avx, avy);
    const twa = tws < 1e-6 ? null : Math.atan2(-tvx * a.rx - tvy * a.ry, -tvx * a.fx - tvy * a.fy);
    const awa = aws < 1e-6 ? null : Math.atan2(-avx * a.rx - avy * a.ry, -avx * a.fx - avy * a.fy);
    return { vx: tvx, vy: tvy, avx, avy, tws, twd: tws < 1e-6 ? null : wrap360(Math.atan2(-tvx, -tvy) / DEG), twa, aws, awa, gust: w.gust || 0, meanSpeed:w.meanSpeed??tws, exposure:w.exposure??1 };
  }
function bodyOffset(s,p){
 const {ch,sh,cp,sp}=attitudeOf(s),uy=ch*p.y-sh*p.z,r=sh*p.y+ch*p.z;
 return {f:cp*p.x-sp*uy,r,up:sp*p.x+cp*uy,dHeel:-cp*r,dPitch:cp*p.x-sp*uy};
}
function bodyPoint(s,p){const q=bodyOffset(s,p),a=axes(s.theta);return {x:s.x+q.f*a.fx+q.r*a.rx,y:s.y+q.f*a.fy+q.r*a.ry,z:(s.heave||0)+q.up};}
function pointMotion(s,q,a=axes(s.theta)){
 const pitch=s.pitchRate||0,heel=s.heelRate||0,yaw=s.omega||0;
 const f=s.vx*a.fx+s.vy*a.fy-pitch*q.up+(yaw+heel*Math.sin(s.pitch||0))*q.r;
 const r=s.vx*a.rx+s.vy*a.ry-yaw*q.f+heel*(Math.cos(s.pitch||0)*q.up-Math.sin(s.pitch||0)*q.f);
 return {f,r,x:f*a.fx+r*a.rx,y:f*a.fy+r*a.ry,z:(s.heaveVelocity||0)+pitch*q.f-heel*Math.cos(s.pitch||0)*q.r};
}
function waterVelocity(s,w={}){
 return {x:(s.waterX||0)+(w.waterVx||0),y:(s.waterY||0)+(w.waterVy||0),z:w.waterVz||0};
}
function waterContact(s,p,env,joint){
 const a=axes(s.theta),q=bodyOffset(s,p),motion=pointMotion(s,q,a);
 const wp={x:s.x+q.f*a.fx+q.r*a.rx,y:s.y+q.f*a.fy+q.r*a.ry,z:(s.heave||0)+q.up};
 if(joint){const j=bodyOffset(s,joint);motion.x+=j.f*a.fx+j.r*a.rx;motion.y+=j.f*a.fy+j.r*a.ry;motion.z+=j.up;}
 const w=waterAt(wp.x,wp.y,s.time,env,Math.max(0,-wp.z));
 const depth=w.height-wp.z,closing=w.velocity+w.dx*motion.x+w.dy*motion.y-motion.z;
 const water=waterVelocity(s,w);
 const entry=smooth(-.04,.04,depth)*(1-smooth(.09,.23,depth));
 return {x:wp.x,y:wp.y,z:wp.z,height:w.height,depth,closing,entry,dx:w.dx,dy:w.dy,point:p,
   waterX:water.x,waterY:water.y,waterAx:w.waterAx,waterAy:w.waterAy,
   relativeX:motion.x-water.x,relativeY:motion.y-water.y,relativeZ:motion.z-water.z};
}
function bowWaterContact(s,c,env,offset=0){
 const along=c.length*.38;
 return waterContact(s,{x:along,y:B.hullBottom(c,along,0),z:offset},env);
}
const resistanceSamples=new WeakMap();
const resistanceStations=[[-.28,.28],[.01,.46],[.29,.26]];
function wettedGirth(perimeter,depthAt){
 let length=0,y=0,z=0;
 for(let i=1;i<perimeter.length;i++){
  const a=perimeter[i-1],b=perimeter[i],da=depthAt(a),db=depthAt(b);
  if(da<=0&&db<=0)continue;
  const from=da>=0?0:da/(da-db),to=db>=0?1:da/(da-db);
  const wet=(to-from)*Math.hypot(b.y-a.y,b.z-a.z),mid=(from+to)*.5;
  length+=wet;y+=wet*(a.y+(b.y-a.y)*mid);z+=wet*(a.z+(b.z-a.z)*mid);
 }
 return {length,point:{x:perimeter[0].x,y:y/(length||1),z:z/(length||1)}};
}
// The hulls of a multihull, by how far each lies from the middle. A foiler's
// are worked out in foils.js.
const ONE_HULL=[0];
const hullsOf=c=>c.kind!=='foiler'&&c.hullOffsets||ONE_HULL;
function loadedWaterline(c){
 const {points}=hullSamples(c);
 let lo=c.deckY-c.hullDepth,hi=c.deckY;
 const displacement=c.mass/c.waterDensity-(c.ballastVolume??0);
 for(let i=0;i<30;i++){
  const level=(lo+hi)*.5;
  const volume=points.reduce((sum,p)=>sum+p.volume*clamp(.5+(level-p.y)/p.dy,0,1),0);
  if(volume<displacement)lo=level;else hi=level;
 }
 return (lo+hi)*.5;
}
function hullDragSamples(c){
 let data=resistanceSamples.get(c);
 if(data)return data;
 const sections=[],waterline=loadedWaterline(c);
 const hullStart=c.hullSections[0][0],hullEnd=c.hullSections.at(-1)[0];
 const keelboat=c.kind==='keelboat'||c.kind==='motor',sectionCount=8;
 const stations=keelboat?Array.from({length:sectionCount},(_,i)=>[
  hullStart+(i+.5)*(hullEnd-hullStart)/sectionCount,1/sectionCount
 ]):resistanceStations.map(([station,share])=>[station*c.length,share]);
 let referenceArea=0;
 const hulls=hullsOf(c);
 for(const offset of hulls)for(const [x,share] of stations){
  const beam=B.halfBeamAt(c,x);
  const deck=B.deckAt(c,x),perimeter=[{x,y:deck,z:-beam}];
  for(const fraction of [-.93,-.69,-.40,0,.40,.69,.93]){
   const z=beam*fraction;
   perimeter.push({x,y:B.hullBottom(c,x,z),z});
  }
  perimeter.push({x,y:deck,z:beam});
  if(offset)for(const p of perimeter)p.z+=offset;
  const levelGirth=wettedGirth(perimeter,p=>waterline-p.y).length;
  const length=share*(keelboat?hullEnd-hullStart:(c.referenceWaterline??c.length*.91));
  const levelWeight=smooth(-.07,.09,waterline-B.hullBottom(c,x,.38*beam)-c.hullDepth*.16);
  sections.push({perimeter,share:share/hulls.length,length,girthScale:keelboat||c.residuary?length:share*levelWeight/(levelGirth||1)});
  referenceArea+=levelGirth*length;
 }
 // The tuned coefficients refer to the entire upright wetted area.
 // Normalize against that area once, then let heel, heave and waves change it.
 if((keelboat||c.residuary)&&referenceArea>0)for(const section of sections)section.girthScale/=referenceArea;
 sections.wettedArea=referenceArea;
 resistanceSamples.set(c,sections);
 return sections;
}
function addSwayWaterMass(water, mass, forward, acceleration){
 water.sway+=mass;
 water.firstMoment+=mass*forward;
 water.secondMoment+=mass*forward*forward;
 const reaction=mass*acceleration;
 water.incidentSway+=reaction;
 water.incidentFirstMoment+=reaction*forward;
}
function hullCrossflow(s,c,a,env,sections,rigFactor,waterInertia){
 let side=0,roll=0,yaw=0;
 const longitudinal=[];
 // The projected lateral area is the immersed height of each hull section
 // times its longitudinal width. It remains present when only the leeward
 // bilge is in the water. Force uses sideways water speed at mid-draft.
 const upAxis=bodyOffset(s,{x:0,y:1,z:0}),sideAxis=bodyOffset(s,{x:0,y:0,z:1});
 const vertical={x:Math.sin(s.pitch),y:upAxis.up,z:sideAxis.up};
 for(const {perimeter,share,length,girthScale} of sections){
  const centre=perimeter[4],surface=waterContact(s,centre,env);
  const slopeF=surface.dx*a.fx+surface.dy*a.fy,slopeR=surface.dx*a.rx+surface.dy*a.ry;
  const depthY=slopeF*upAxis.f+slopeR*upAxis.r-upAxis.up;
  const depthZ=slopeF*sideAxis.f+slopeR*sideAxis.r-sideAxis.up;
  const depthAt=point=>surface.depth+depthY*(point.y-centre.y)+depthZ*(point.z-centre.z);
  const girth=wettedGirth(perimeter,depthAt);
  if(girth.length>0)longitudinal.push({...girth.point,w:girth.length*girthScale});
  let lowest=centre,deepest=surface.depth,shallowest=surface.depth;
  for(const point of perimeter){
   const depth=depthAt(point);
   if(depth>deepest){deepest=depth;lowest=point;}
   shallowest=Math.min(shallowest,depth);
  }
  const draft=deepest-Math.max(0,shallowest);
  if(draft<=0)continue;
  const midDraft=draft*.5;
  const point={x:lowest.x+vertical.x*midDraft,y:lowest.y+vertical.y*midDraft,z:lowest.z+vertical.z*midDraft};
  const contact=waterContact(s,point,env),cross=contact.relativeX*a.rx+contact.relativeY*a.ry;
  const area=draft*length,wet=clamp(draft/(.28*c.hullDepth),0,1);
  const drag=-(.5*c.waterDensity*c.hullCrossflowCD*area*Math.abs(cross)+c.hullLateralLinear*share*wet)*cross*rigFactor;
  const moment=forceMoment(s,point,0,drag);
  side+=drag;roll+=moment.roll;yaw+=moment.yaw;
  // Approximate the partly immersed section by half of an ellipse
  // mirrored at the surface. The transverse inertia scales with draft².
  if(waterInertia)addSwayWaterMass(waterInertia,.5*c.waterDensity*PI*draft*draft*length,
    bodyOffset(s,point).f,contact.waterAx*a.rx+contact.waterAy*a.ry);
 }
 return {side,roll,yaw,longitudinal};
}
// Turbulent friction on the upright wetted area: the friction line, length and
// form factor of the ORC VPP documentation 2023, section 6.1.1. Reynolds
// number uses sea water at 15 degrees.
function hullFriction(c,u,wettedArea){
 const speed=Math.abs(u);
 if(speed<1e-4)return 0;
 const reynolds=Math.max(1e5,.85*c.referenceWaterline*speed/1.161e-6);
 return .5*c.waterDensity*wettedArea*1.05*.066/(Math.log10(reynolds)-2.03)**2*u*speed;
}
// Residuary resistance per thousand of the weight, read off a towing curve
// that starts at Froude .125. Beyond the last point its slope continues.
function residuaryShare(curve,froude){
 const at=(froude-.125)/.025,last=curve.length-1;
 if(at<=0)return curve[0]*(froude/.125)**2;
 const i=Math.min(last-1,Math.floor(at));
 return curve[i]+(curve[i+1]-curve[i])*(at-i);
}
// Wave-making part of the hull drag on a fully wet hull at speed u. The drawn
// wake takes its height from the same force, so sight and resistance agree.
function hullWaveForce(c,u,froude,displacementDrag){
 if(c.residuary)return displacementDrag*Math.sign(u)*residuaryShare(c.residuary,froude)*c.mass*c.gravity/1000;
 const rise=c.hullWaveRise,speed=Math.abs(u);
 const waveDrag=displacementDrag*(c.hullWaveDrag*(.68+.32*smooth(.12,.44,froude))+(rise?rise.extra*smooth(rise.from,rise.to,froude):0));
 // Past the hump of her own wave a hull driven harder no longer climbs a wall:
 // the wave grows no longer than she is, and its drag rises no faster than the
 // speed. Only a hull with that set ever gets there, on a bigger engine.
 const past=c.hullWaveRelease&&froude>c.hullWaveRelease?(c.hullWaveRelease/froude)**3:1;
 return waveDrag*u*speed**3*past;
}
// Total drag of the floating hull upright on flat water, along its own way.
function hullDrag(model,u){
 const c=configFor(model),froude=Math.abs(u)/Math.sqrt(c.gravity*(c.referenceWaterline??c.length*.91));
 const friction=c.residuary?hullFriction(c,u,hullDragSamples(c).wettedArea):c.hullLinearDrag*u+c.hullQuadraticDrag*u*Math.abs(u);
 return friction+hullWaveForce(c,u,froude,1);
}
// Bow-up moment per radian of the floating hull: the second moment of the
// loaded waterplane about its own centre.
const trimStiffness=new WeakMap();
function pitchStiffness(c){
 let stiffness=trimStiffness.get(c);
 if(stiffness!=null)return stiffness;
 const level=loadedWaterline(c),step=.02;
 let area=0,first=0,second=0;
 for(const p of hullSamples(c).points){
  const share=y=>clamp(.5+(y-p.y)/p.dy,0,1),plane=p.volume*(share(level+step)-share(level-step))/(2*step);
  area+=plane;first+=plane*p.x;second+=plane*p.x*p.x;
 }
 stiffness=c.waterDensity*c.gravity*(second-first*first/(area||1));
 trimStiffness.set(c,stiffness);
 return stiffness;
}
// A hull near hull speed lies on the back of its own bow wave and squats by
// the stern. The slope follows the wave drag over the weight. For the sailing
// boats the share is read from the towing tests of Sysser 85, a TP52 hull
// without sail moment (Kleijweg, TU Delft 2016, tables 8.1 and 8.3): no trim
// at Froude 0.35, then .56 to .67 times residuary drag over weight. The
// steepest measured slope is 2.4 degrees, so nothing is assumed far beyond it.
function waveTrim(s,c,force,froude){
 const drag=-force/(c.mass*c.gravity),upright=Math.cos(s.heel)**2;
 if(c.kind==='motor')return c.waterDensity*c.gravity*.055*c.beam*c.length**3*clamp(.45*drag,-.03,.03)*upright;
 return pitchStiffness(c)*clamp(.6*drag*smooth(.33,.47,froude),0,.045)*upright;
}
function hullResistance(s,c,a,env,rigWet,planingSupport,waterInertia){
 const fDrag=1+rigWet*c.hullWetRigDrag,rDrag=1+rigWet*c.hullWetRigLateralDrag;
 const cross=hullCrossflow(s,c,a,env,hullDragSamples(c),rDrag,waterInertia);
 const referenceSpeed=Math.sqrt(c.gravity*(c.referenceWaterline??c.length*.91));
 // Heel changes the shape of the displacement wave. Keep the keelboats'
 // existing empirical heel correction here; skin friction uses wetted area.
 const heelWaveDrag=1+(c.hullWaveHeelDrag??0)*Math.sin(s.heel)**2;
 // Towing tests already contain the lift a hull gets from its own speed.
 const displacementDrag=(c.residuary?1:(1-planingSupport)**2)*heelWaveDrag;
 const wettedArea=hullDragSamples(c).wettedArea;
 // A light flat hull that planes lifts her forefoot, and less of her is wet.
 const wetted=1-(c.planingDry??0)*planingSupport;
 let f=0,roll=cross.roll,pitch=0,yaw=cross.yaw,skinF=0,ownWaveF=0,fastest=0;
 for(const p of cross.longitudinal){
  const q=bodyOffset(s,p),point=bodyPoint(s,p),velocity=pointMotion(s,q,a);
  const w=waterAt(point.x,point.y,s.time,env,Math.max(0,-point.z));
  const water=waterVelocity(s,w),u=velocity.f-water.x*a.fx-water.y*a.fy;
  const wet=p.w;
  const speed=Math.abs(u);
  const froude=speed/referenceSpeed;
  fastest=Math.max(fastest,u/referenceSpeed);
  const skin=-(c.residuary?hullFriction(c,u,wettedArea):c.hullLinearDrag*u+c.hullQuadraticDrag*u*speed)*wet*fDrag*wetted;
  // Fore-and-aft weight matters: a dragging transom at low speed and a buried
  // bow at high speed both cost speed. Measure trim against the local surface.
  const trimError=c.trimDrag?s.pitch-Math.atan(w.dx*a.fx+w.dy*a.fy)-(-.004+.02*smooth(.34,.66,froude)):0;
  const trimFactor=1+Math.min(.35,(c.trimDrag??0)*trimError*trimError);
  const ownWave=-trimFactor*hullWaveForce(c,u,froude,displacementDrag)*wet*fDrag;
  const along=skin+ownWave;
  const moment=forceMoment(s,p,along,0);
  f+=along;roll+=moment.roll;pitch+=moment.pitch;yaw+=moment.yaw;skinF+=skin;ownWaveF+=ownWave;
 }
 pitch+=waveTrim(s,c,ownWaveF,fastest);
 return {f,r:cross.side,roll,pitch,yaw,skinF,ownWaveF};
}
const planingStations=[[-.20,.54],[.12,.46]];
const planingPatches=new WeakMap();
function bottomPatches(c){
 let patches=planingPatches.get(c);
 if(patches)return patches;
 patches=[];
 for(const [station,lengthShare] of planingStations)for(const [across,widthShare] of c.planingStrips){
  const x=station*c.length,beam=B.halfBeamAt(c,x),z=across*beam;
  const bottom=B.hullBottom(c,x,z),delta=beam*.01;
  const slope=(B.hullBottom(c,x,z+delta)-B.hullBottom(c,x,z-delta))/(2*delta);
  const dx=c.length*.002;
  const rocker=(B.hullBottom(c,x+dx,z)-B.hullBottom(c,x-dx,z))/(2*dx);
  const norm=Math.hypot(rocker,1,slope);
  patches.push({point:{x,y:bottom+.04*c.hullDepth,z},normal:{x:-rocker/norm,y:1/norm,z:-slope/norm},
   area:c.length*c.beam*c.planingAreaFraction*lengthShare*widthShare});
 }
 planingPatches.set(c,patches);return patches;
}
function planingLoad(s,c,a,env,hydro){
 const referenceSpeed=Math.sqrt(c.gravity*c.length);
 const immersion=clamp(hydro.submergedVolume/(c.mass/c.waterDensity),0,1);
 let lift=0,drag=0,surge=0,sway=0,power=0,weightedRise=0,pressure=0,roll=0,pitch=0,yaw=0;
 for(const patch of bottomPatches(c)){
  const contact=waterContact(s,patch.point,env),forward=contact.relativeX*a.fx+contact.relativeY*a.fy;
  const fn=forward/referenceSpeed;
  if(fn<=.50||contact.depth<=-.035)continue;
  const rise=contact.relativeZ,side=contact.relativeX*a.rx+contact.relativeY*a.ry;
  const speed=Math.hypot(forward,side,rise),u=forward/speed,v=side/speed,w=rise/speed;
  const n=bodyOffset(s,patch.normal),normalFlow=n.f*u+n.r*v+n.up*w;
  if(n.up<=0)continue;
  // Mean running trim is a hull calibration. Heel, pitch, leeway and the
  // incident wave act on each wetted patch through its own relative stream.
  const incidence=clamp(.10-Math.asin(clamp(normalFlow,-1,1)),0,.12);
  const wet=smooth(-.035,.09,contact.depth)*immersion;
  const load=.5*c.waterDensity*forward*forward*patch.area*c.planingLiftSlope*incidence*wet*u*u*smooth(.50,.85,fn);
  // Project the local bottom normal perpendicular to the stream. Only
  // profile drag does work in the water frame, including during a turn.
  const f=n.f-normalFlow*u,r=n.r-normalFlow*v,h=n.up-normalFlow*w;
  const scale=load/Math.max(.001,Math.hypot(f,r,h)),resistance=.045*load;
  const fx=scale*f-resistance*u,fy=scale*r-resistance*v,fz=scale*h-resistance*w;
  const m=forceMoment(s,patch.point,fx,fy,fz);
  pressure+=load;lift+=fz;drag+=resistance*u;surge+=fx;sway+=fy;weightedRise+=rise*load;
  power+=fx*forward+fy*side+fz*rise;roll+=m.roll;pitch+=m.pitch;yaw+=m.yaw;
 }
 const limit=Math.min(1,c.mass*c.gravity*c.planingMaxWeightFraction/Math.max(1e-8,pressure));
 return {lift:lift*limit,drag:drag*limit,surge:surge*limit,side:sway*limit,rise:weightedRise/(pressure||1),power:power*limit,
  moment:{roll:roll*limit,pitch:pitch*limit,yaw:yaw*limit}};
}
// Air velocity is in world coordinates and points TO where air moves. The
// instruments report wind FROM; each sail point sees the boat's translation,
// yaw, roll and pitch plus the movement of the boom about its mast pivot.
function sailAirAt(s,env,p,overrideWind,boomRate=0){
 const a=axes(s.theta),q=bodyOffset(s,p),motion=pointMotion(s,q,a);
 if(boomRate){
  const joint=bodyOffset(s,{x:(p.z||0)*boomRate,y:0,z:(configFor(s).mastX-p.x)*boomRate});
  motion.x+=joint.f*a.fx+joint.r*a.rx;motion.y+=joint.f*a.fy+joint.r*a.ry;motion.z+=joint.up;
 }
 const wp={x:s.x+q.f*a.fx+q.r*a.rx,y:s.y+q.f*a.fy+q.r*a.ry,z:(s.heave||0)+q.up};
 const wind=overrideWind||windAt(wp.x,wp.y,s.time,env,wp.z);
 const x=wind.vx-motion.x,y=wind.vy-motion.y,z=-motion.z;
 return {x,y,z,speed:Math.hypot(x,y,z),trueSpeed:wind.speed??Math.hypot(wind.vx,wind.vy),point:wp};
}
// Air drag of the topsides and the people on them. Topsides: drag coefficient
// .816 on freeboard times beam or length (ORC VPP 2023, table 5.10). A hiking
// sailor: .30 m² to a wind from ahead, which meets the side of the body, and
// .50 m² to a wind from abeam (Day 2017, equations 8 and 9, for 80 kg and
// 1.83 m). Folded up inside the cockpit the body shows about half of that.
const topsides=new WeakMap();
function hullWindage(s,c,a,env){
 let shape=topsides.get(c);
 if(!shape){
  const waterline=loadedWaterline(c),freeboard=c.deckY-waterline;
  shape={front:.816*freeboard*(c.hullBeam??c.beam)*hullsOf(c).length,side:.816*freeboard*c.length,
   point:{x:(c.hullSections[0][0]+c.hullSections.at(-1)[0])/2,y:waterline+.66*freeboard,z:0}};
  topsides.set(c,shape);
 }
 const total={forward:0,side:0,roll:0,pitch:0,yaw:0};
 const add=(point,front,abeam)=>{
  const air=sailAirAt(s,env,point),along=air.x*a.fx+air.y*a.fy,across=air.x*a.rx+air.y*a.ry;
  const pressure=.5*c.airDensity*Math.hypot(along,across),forward=pressure*front*along,side=pressure*abeam*across;
  const moment=forceMoment(s,point,forward,side);
  total.forward+=forward;total.side+=side;
  total.roll+=moment.roll;total.pitch+=moment.pitch;total.yaw+=moment.yaw;
 };
 // Heel lifts the side out of the wind's way; bottomWindage takes over there.
 add(shape.point,shape.front,shape.side*Math.max(0,Math.cos(s.heel)));
 if(!s.capsized&&!s.crewOut){
  const crew=(c.crewOffsets?.length??1)*(.5+.5*clamp((s.crewPoseBlend??2)-1,0,1));
  add((s.crewJoints||B.crewPoseAt(s)).cg,.30*crew,.50*crew);
 }
 return total;
}
// A drawing sail fairs its mast, and sailProfileCD holds that drag. Feathered
// into the wind the sail leaves the mast bare: mastDragArea is the extra Cd × area
// (.8 against .4, or .15 inside the Laser's sleeve; ORC VPP 2023 and Day 2017),
// with the sprayhood added on the cruiser.
function mastWindage(s,c,a,env,wet,exposure){
 const point={x:c.mastX,y:c.mastTop*.5,z:0},air=sailAirAt(s,env,point);
 const pressure=.5*c.airDensity*c.mastDragArea*(1-wet)*exposure*air.speed;
 const forward=pressure*(air.x*a.fx+air.y*a.fy),side=pressure*(air.x*a.rx+air.y*a.ry);
 return {forward,side,...forceMoment(s,point,forward,side)};
}
// One damped mode per height, in signed depth/chord. A pressure reversal
// first empties the pocket, then accelerates the fabric onto the other tack.
// Integrate on the physics clock so rendering and mesh resolution do not
// change the motion. Normal pressure already acts on the boat in aero().
function advancePanel(rig,key,section,flow,cut,aws,frequency,dt){
 const pressure=section?.pressurePa??flow?.pressurePa??0;
 const speed=section?.localAirSpeed??flow?.localAirSpeed??aws;
 const loose=smooth(.14,.93,section?.luff??flow?.luff??0);
 const unsupported=loose*smooth(.12,1.6,speed);
 const target=cut*Math.tanh(pressure/5)*(1-.78*loose);
 const omega=frequency*(1+.28*smooth(0,20,Math.abs(pressure)));
 let x=rig[key]??0,velocity=rig[key+'Rate']??0;
 const steps=Math.max(1,Math.ceil(dt*60)),h=dt/steps;
 for(let i=0;i<steps;i++){
  velocity=(velocity+h*omega*omega*(target-x))/(1+h*1.35*omega);
  x+=h*velocity;
 }
 rig[key]=x;
 rig[key+'Rate']=velocity;
 const previous=rig[key+'Loose']??0;
 rig[key+'Loose']=previous+(unsupported-previous)*(-Math.expm1(-dt/(unsupported>previous?.075:.14)));
}
function sailPanelAt(lower,middle,upper,v){
 if(middle==null)return lower+(upper-lower)*smooth(.25,.82,v);
 return v<13/27?lower+(middle-lower)*smooth(7/45,13/27,v)
                :middle+(upper-middle)*smooth(13/27,7/9,v);
}
function mainDraftAt(rig,height){
 if(rig?.mainDraft==null)return undefined;
 return sailPanelAt(rig.mainDraft,rig.midDraft,rig.headDraft??rig.mainDraft,height);
}
// Cloth response is stepped with the forces and shared with the rendered sail.
function updateRig(s,c,dt,lively=false){
 const previous=s.sail?.main||s.sail||{},wind=s.sail?.wind||s.wind||{},old=s.rig||(s.rig={side:Math.sign(s.boom)||-1,camber:c.camber,twist:c.baseTwist||0,fill:.7});
 if(s.boom>.035)old.side=1;else if(s.boom<-.035)old.side=-1;
 old.sideBlend=move(old.sideBlend??old.side,old.side,2.5*dt);
 const load=clamp(previous.load||0,0,1),luff=clamp(previous.luff||0,0,1),speed=wind.aws||0,fill=(1-luff)*smooth(.08,1.4,speed);
 // Pressure bends the mast: the sail flattens and the upper leech opens.
 const pressed=c.pressureTwist?smooth(c.pressureTwistFrom??9**2,c.pressureTwistFull??15**2,speed**2)*load*(c.id==='laser'?smooth(.12,.45,s.sheet):1)+(s.crewSpill||0):0;
 let targetCamber=c.camber*(.88+.12*(1-s.sheet))/(1+.20*load+pressed*(c.pressureFlattening??0));
 // Under aerodynamic load the Racer's upper leech opens, especially with an eased sheet.
 // The Laser's mast is bent by the sheet, and straightens when it runs out.
 const pressureTwist=pressed*(c.pressureTwist??0)*(1-.55*s.sheet);
 const twistTravel=c.kind==='foiler'?.60:c.id==='laser'?.40*(1-c.vang):.40;
 const baseTwist=c.kind==='foiler'?1.2:1;
 let targetTwist=(c.baseTwist||0)*(baseTwist-twistTravel*s.sheet)+pressureTwist;
 if(s.gear)({camber:targetCamber,twist:targetTwist}=root.SailingGear.leech(s,c,targetCamber,targetTwist));
 const blend=1-Math.exp(-dt/0.7);old.camber+=(targetCamber-old.camber)*blend;old.twist+=(targetTwist-old.twist)*blend;old.fill+=(fill-old.fill)*(1-Math.exp(-dt/.45));
 if(!c.rigidWing){
  const cut=old.camber,sections=previous.sections;
  // Lower panels load first. Local wind shear and twist can also leave the
  // head feathered while the lower sail continues to draw.
  advancePanel(old,'mainDraft',sections?.[0],previous,cut,speed,19,dt);
  advancePanel(old,'midDraft',sections?.[1],previous,cut,speed,16,dt);
  advancePanel(old,'headDraft',sections?.at(-1),previous,cut,speed,13,dt);
 }
 if(c.jibArea){
  const jib=s.sail?.jib;
  advancePanel(old,'jibDraft',null,jib,jib?.cutCamber??c.camber,speed,21,dt);
 }
 const mean=old.apparentSpeed??speed;
 old.apparentSpeed=mean+(speed-mean)*(1-Math.exp(-dt/.52));
 const gust=smooth(.25,2.1,Math.abs(speed-mean)),pressure=smooth(2,11,speed);
 const flexibility=c.id==='yacht'?.66:c.kind==='foiler'?.52:.86;
 const motionScale=s.capsized||s.recovering?0:lively?1:.55;
 const gybe=lively&&s.gybeTarget ? .14 : 0;
 const advanceCloth=(field,flow,flex,impact)=>{
  // A stalled but loaded sail can hold its shape. Luffing means cloth
  // is losing tension, so only it and a real boom crossing drive large waves.
  const loose=smooth(.30,.84,flow.luff??0);
  const tension=clamp(flow.load??0,0,1);
  const stall=.16*smooth(.43,.93,flow.stall??0)*(1-.60*tension);
  const leech=.004*(1-.48*tension);
  const shake=motionScale*flex*pressure*(leech+.083*Math.max(loose,stall)+.030*gust*(.10+.90*loose)+impact);
  const before=old[field]??0,seconds=shake>before?(impact?.12:.22):.36;
  old[field]=before+(shake-before)*(1-Math.exp(-dt/seconds));
 };
 if(c.rigidWing)old.flutter=0;
 else advanceCloth('flutter',previous,flexibility,gybe);
 if(s.sail?.jib){
  advanceCloth('jibFlutter',s.sail.jib,flexibility*.84,gybe*.30);
  const prior=old.jibFill??fill,target=s.sail.jib.area>0?(1-s.sail.jib.luff)*smooth(.08,1.4,speed):0;
  old.jibFill=prior+(target-prior)*(1-Math.exp(-dt/.40));
 }
 old.flutterPhase=(old.flutterPhase??0)+dt*(7.5+.52*Math.min(21,speed));
 // Short folds are convected by the apparent wind, even in a light breeze.
 // They travel faster than the whole leech oscillates. Do not wrap the
 // angle here: the renderer interpolates it between consecutive states.
 old.ripplePhase=(old.ripplePhase??0)+dt*(6+2.6*Math.min(11,speed));
 const breeze=s.capsized||s.recovering?0:smooth(.10,2,speed)*(.48+.52*smooth(1,8,speed));
 old.rippleWind=(old.rippleWind??0)+(breeze-(old.rippleWind??0))*(-Math.expm1(-dt/.10));
 return old;
}
function sailFlutter(rig,height,jib=false){
 const amplitude=(jib?rig?.jibFlutter:rig?.flutter)||0;
 return amplitude?amplitude*Math.sin(rig.flutterPhase-height*9+(jib?1.9:0))*Math.sin(PI*height):0;
}
function forceMoment(s,p,forward,side,up=0){
 const q=bodyOffset(s,p),cp=Math.cos(s.pitch||0),sp=Math.sin(s.pitch||0),yaw=q.r*forward-q.f*side;
 return {roll:cp*q.up*side+sp*yaw+q.dHeel*up,pitch:-q.up*forward+q.dPitch*up,yaw};
}
function rotationFrame(s,a=axes(s.theta)){
 const cp=Math.cos(s.pitch),sp=Math.sin(s.pitch),ch=Math.cos(s.heel),sh=Math.sin(s.heel);
 const x={x:cp*a.fx,y:cp*a.fy,z:sp};
 const y={x:-ch*sp*a.fx+sh*a.rx,y:-ch*sp*a.fy+sh*a.ry,z:ch*cp};
 const z={x:sh*sp*a.fx+ch*a.rx,y:sh*sp*a.fy+ch*a.ry,z:-sh*cp};
 return {x,y,z,cp,sp};
}
const dot3=(a,b)=>a.x*b.x+a.y*b.y+a.z*b.z;
const cross3=(a,b)=>({x:a.y*b.z-a.z*b.y,y:a.z*b.x-a.x*b.z,z:a.x*b.y-a.y*b.x});
const toLocal=(frame,v)=>({x:dot3(frame.x,v),y:dot3(frame.y,v),z:dot3(frame.z,v)});
const toWorld=(frame,v)=>({
 x:frame.x.x*v.x+frame.y.x*v.y+frame.z.x*v.z,
 y:frame.x.y*v.x+frame.y.y*v.y+frame.z.y*v.z,
 z:frame.x.z*v.x+frame.y.z*v.y+frame.z.z*v.z
});
function multiplyInertia({roll,yaw,pitch,xy=0,xz=0,yz=0},v){
 return {x:roll*v.x+xy*v.y+xz*v.z,y:xy*v.x+yaw*v.y+yz*v.z,z:xz*v.x+yz*v.y+pitch*v.z};
}
function inverseInertia({roll,yaw,pitch,xy,xz,yz}){
 const xx=yaw*pitch-yz*yz,yy=roll*pitch-xz*xz,zz=roll*yaw-xy*xy;
 const cxy=xz*yz-xy*pitch,cxz=xy*yz-xz*yaw,cyz=xy*xz-roll*yz;
 const det=roll*xx+xy*cxy+xz*cxz;
 return {roll:xx/det,yaw:yy/det,pitch:zz/det,xy:cxy/det,xz:cxz/det,yz:cyz/det};
}
// Store poses as the usual sailing angles. Advance the orientation using
// spatial angular velocity, then read the angles back from the rotated axes.
function advanceAttitude(s,frame,velocity,dt){
 const angle=Math.hypot(velocity.x,velocity.y,velocity.z)*dt;
 if(angle===0)return;
 const first=dt*(angle<1e-5?1:Math.sin(angle)/angle);
 const half=dt*(angle<1e-5?.5:Math.sin(angle*.5)/angle),second=2*half*half;
 const rotate=v=>{
  const u=cross3(velocity,v),w=cross3(velocity,u);
  return {x:v.x+first*u.x+second*w.x,y:v.y+first*u.y+second*w.y,z:v.z+first*u.z+second*w.z};
 };
 const bow=rotate(frame.x),up=rotate(frame.y);
 s.theta=Math.atan2(bow.y,bow.x);
 s.pitch=Math.atan2(bow.z,Math.hypot(bow.x,bow.y));
 const a=axes(s.theta),along=up.x*a.fx+up.y*a.fy;
 const heel=Math.atan2(up.x*a.rx+up.y*a.ry,up.z*Math.cos(s.pitch)-along*Math.sin(s.pitch));
 s.heel+=wrap(heel-s.heel);
}
const addScaled=(a,b,k)=>({x:a.x+k*b.x,y:a.y+k*b.y,z:a.z+k*b.z});
// The reduced added-water inertia is a symmetric sway/yaw block. Transport
// its coupled linear and angular momentum as the local basis rotates.
function advanceAddedWater(s,h,mass,offset,water,frame,axis,inverse,initial,spin,angular,torque,force,internal){
 const {sway,firstMoment,secondMoment,attached=1}=water;
 const current={x:s.waterX||0,y:s.waterY||0,z:0};
 initial=addScaled(initial,current,-1);
 const coupling=offset.f*sway-firstMoment, moment=secondMoment-offset.f*(2*firstMoment-offset.f*sway);
 const mSide=mass+sway,addedYaw=moment-coupling*coupling/mSide;
 const starboard={x:axis.rx,y:axis.ry,z:0},sideSpeed=dot3(initial,starboard),initialYaw=spin.z;
 const p0=addScaled(addScaled({x:0,y:0,z:0},initial,mass),starboard,sway*sideSpeed+coupling*initialYaw);
 const hydro0=coupling*sideSpeed+moment*initialYaw;
 const h0={...angular,z:angular.z+hydro0};
 const incident=water.incidentSway??0,incidentYaw=offset.f*incident-(water.incidentFirstMoment??0);
 const externalForce=addScaled(force,starboard,incident),externalTorque={...torque,z:torque.z+incidentYaw};
 const decode=(basis,currentAxis,linear,H)=>{
  const starboard={x:currentAxis.rx,y:currentAxis.ry,z:0},up={x:basis.x.z,y:basis.y.z,z:basis.z.z};
  const pSide=dot3(linear,starboard),local=addScaled(toLocal(basis,H),internal,-1);
  const free=multiplyInertia(inverse,addScaled(local,up,-coupling*pSide/mSide)),response=multiplyInertia(inverse,up);
  const yaw=dot3(up,free)/(1+addedYaw*dot3(up,response));
  const spin=toWorld(basis,addScaled(free,response,-addedYaw*yaw));
  const side=(pSide-coupling*yaw)/mSide;
  const drift={x:linear.x/mass,y:linear.y/mass,z:linear.z/mass};
  return {spin,velocity:addScaled(drift,starboard,side-pSide/mass),waterYaw:coupling*side+moment*yaw};
 };
 const middle={theta:s.theta,pitch:s.pitch,heel:s.heel};
 advanceAttitude(middle,frame,spin,h*.5);
 // In ideal flow the sway water closes behind the hull and turns it across the
 // stream. Behind a transom and a centreboard it sheds instead, and only the
 // attached share of that moment remains while the boat moves ahead.
 const shed=(velocity,basis)=>{
  const ahead=velocity.x*basis.fx+velocity.y*basis.fy,across=velocity.x*basis.rx+velocity.y*basis.ry;
  return ahead>0?(1-attached)*sway*ahead*across:0;
 };
 const halfTorque={...externalTorque,z:externalTorque.z-cross3(initial,p0).z-shed(initial,axis)};
 const pMid=addScaled(p0,externalForce,h*.5),hMid=addScaled(h0,halfTorque,h*.5);
 const mid=decode(rotationFrame(middle),axes(middle.theta),pMid,hMid);
 const transport=cross3(mid.velocity,pMid).z+shed(mid.velocity,axes(middle.theta)),totalTorque={...externalTorque,z:externalTorque.z-transport};
 advanceAttitude(s,frame,mid.spin,h);
 const end=decode(rotationFrame(s),axes(s.theta),addScaled(p0,externalForce,h),addScaled(h0,totalTorque,h));
 return {spin:end.spin,velocity:addScaled(end.velocity,current,1),
  positionVelocity:addScaled(mid.velocity,current,1),yawWater:incidentYaw-transport+(hydro0-end.waterYaw)/h};
}
function internalAngularMomentum(points,before,cg,dt,boomMomentum=0){
 const momentum={x:0,y:boomMomentum,z:0};
 if(!points||!before)return momentum;
 for(let i=0;i<points.length;i++){
  const {p,mass}=points[i],old=before[i].p;
  const angular=cross3({x:p.x-cg.x,y:p.y-cg.y,z:p.z-cg.z},{x:p.x-old.x,y:p.y-old.y,z:p.z-old.z});
  momentum.x+=angular.x*mass/dt;momentum.y+=angular.y*mass/dt;momentum.z+=angular.z*mass/dt;
 }
 return momentum;
}
// How hard the blades hold back a turn about the centre of mass, Nm per rad/s.
function bladeYawDamping(c,cg,parts){
 return parts.reduce((sum,[blade,load])=>sum+.5*c.waterDensity*blade.area*load.wet*load.speed*c.foilLiftSlope*(1-load.stall)*(blade.x-cg.x)**2,0);
}
// Translate and rotate about the instantaneous centre of mass. Forces and
// moments arrive about the hull origin in the same convention as pointMotion.
// Heel and heading are the same turn for a boat that stands on her bow or stern.
// Closer to upright than this, the cosine of 75.5 degrees, the split between them
// grew without limit and her numbers ran away within a second.
const ON_END=.25;
function integrateMass(s,dt,mass,cg,originInertia,force,moment,waterInertia,balance,motion){
 // A sailor in the water or climbing the hull pushes on the sea, not on the
 // boat. Their weight still counts, but their movement gives it no speed.
 const own=configFor(s),adrift=own.sailboard||s.crewSwim>.02&&own.crewSlipAngle;
 // The helm gone ashore or back aboard moves the centre of mass at once. Nothing
 // moved across the boat, so it is no movement and no momentum.
 const switched=!s.massMotion?.ashore!==!s.ashore;
 const previous=adrift||switched?null:s.massMotion,oldCg=adrift||switched?cg:previous?.cg??s.hydro?.cg??cg;
 const rate={x:(cg.x-oldCg.x)/dt,y:(cg.y-oldCg.y)/dt,z:(cg.z-oldCg.z)/dt};
 const axis=axes(s.theta),oldOffset=bodyOffset(s,oldCg),oldDrift=bodyOffset(s,previous?.rate??{x:0,y:0,z:0});
 const velocity=pointMotion(s,oldOffset,axis);
 const initial={x:velocity.x+oldDrift.f*axis.fx+oldDrift.r*axis.rx,
  y:velocity.y+oldDrift.f*axis.fy+oldDrift.r*axis.ry,z:velocity.z+oldDrift.up};
 let endVelocity=addScaled(initial,force,dt/mass),positionVelocity=endVelocity;
 const offset=bodyOffset(s,cg),forward=force.x*axis.fx+force.y*axis.fy,side=force.x*axis.rx+force.y*axis.ry;
 const originMoment=forceMoment(s,cg,forward,side,force.z);
 const inertia={
  roll:originInertia.roll-mass*(cg.y*cg.y+cg.z*cg.z),
  pitch:originInertia.pitch-mass*(cg.x*cg.x+cg.y*cg.y),
  yaw:originInertia.yaw-mass*(cg.x*cg.x+cg.z*cg.z),
  xy:(originInertia.xy??0)+mass*cg.x*cg.y,
  xz:(originInertia.xz??0)+mass*cg.x*cg.z,
  yz:(originInertia.yz??0)+mass*cg.y*cg.z
 };
 const frame=rotationFrame(s,axis),inverse=inverseInertia(inertia);
 const longitudinalSpin=frame.cp*s.heelRate;
 const oldSpin=toLocal(frame,{
  x:axis.fx*longitudinalSpin+axis.rx*s.pitchRate,
  y:axis.fy*longitudinalSpin+axis.ry*s.pitchRate,
  z:s.omega+frame.sp*s.heelRate
 });
 const yawAboutCG=moment.yaw-originMoment.yaw;
 let yawTorque=yawAboutCG;
 if(waterInertia?.yawDamping){
  // The blades meet the turn as it changes within the step. Solving for the
  // yaw rate at its end keeps a light boat calm at speed.
  const w=waterInertia,water=w.secondMoment-cg.x*(2*w.firstMoment-cg.x*w.sway);
  yawTorque/=1+w.yawDamping*dt/(inertia.yaw+Math.max(0,water));
 }
 const pitchAboutCG=moment.pitch-originMoment.pitch,rollAboutCG=moment.roll-originMoment.roll;
 // The heel axis is pitched. Its moment already contains a projection
 // of the vertical moment, which must be removed to recover the spatial torque.
 const along=(rollAboutCG-frame.sp*yawAboutCG)/(Math.sign(frame.cp||1)*Math.max(ON_END,Math.abs(frame.cp)));
 const torque=toLocal(frame,{x:along*axis.fx+pitchAboutCG*axis.rx,y:along*axis.fy+pitchAboutCG*axis.ry,z:yawTorque});
 const zero={x:0,y:0,z:0};
 const internal=motion?internalAngularMomentum(motion.points,adrift?motion.points:motion.before,cg,dt,motion.boomInertia*s.boomRate):zero;
 const oldInternal=previous?.internalMomentum??{x:0,y:(motion?.boomInertia||0)*(motion?.oldBoomRate||0),z:0};
 const angular=addScaled(multiplyInertia(previous?.inertia??inertia,oldSpin),oldInternal,1);
 const verticalAxis={x:frame.x.z,y:frame.y.z,z:frame.z.z};
 let spin,yawWater=0;
 if(waterInertia?.sway>0){
  const wet=advanceAddedWater(s,dt,mass,offset,waterInertia,frame,axis,inverse,initial,
    toWorld(frame,oldSpin),toWorld(frame,angular),toWorld(frame,torque),force,internal);
  spin=wet.spin;endVelocity=wet.velocity;positionVelocity=wet.positionVelocity;yawWater=wet.yawWater;
 }else{
  const momentum=addScaled(angular,torque,dt);
  const worldMomentum=toWorld(frame,momentum);
  advanceAttitude(s,frame,toWorld(frame,multiplyInertia(inverse,addScaled(momentum,internal,-1))),dt);
  const nextFrame=rotationFrame(s);
  spin=toWorld(nextFrame,multiplyInertia(inverse,addScaled(toLocal(nextFrame,worldMomentum),internal,-1)));
 }
 if(balance){
  balance.yawAboutCG=yawAboutCG;balance.yawApplied=yawTorque+yawWater;balance.yawWater=yawWater;
  balance.yawInertia=1/dot3(verticalAxis,multiplyInertia(inverse,verticalAxis));
  balance.inertiaAtCG=inertia;balance.torqueAboutCG=toWorld(frame,torque);
  balance.internalMomentum=internal;
 }
 const nextAxis=axes(s.theta),nextFrame=rotationFrame(s,nextAxis);
 s.heelRate=(spin.x*nextAxis.fx+spin.y*nextAxis.fy)/Math.max(ON_END,nextFrame.cp);
 s.pitchRate=spin.x*nextAxis.rx+spin.y*nextAxis.ry;
 s.omega=spin.z-s.heelRate*nextFrame.sp;
 const next=bodyOffset(s,cg),nextDrift=bodyOffset(s,rate);
 const nextVelocity=pointMotion({vx:0,vy:0,heaveVelocity:0,omega:s.omega,heelRate:s.heelRate,pitchRate:s.pitchRate,pitch:s.pitch},next,nextAxis);
 s.x+=oldOffset.f*axis.fx+oldOffset.r*axis.rx+positionVelocity.x*dt-next.f*nextAxis.fx-next.r*nextAxis.rx;
 s.y+=oldOffset.f*axis.fy+oldOffset.r*axis.ry+positionVelocity.y*dt-next.f*nextAxis.fy-next.r*nextAxis.ry;
 s.heave+=oldOffset.up+positionVelocity.z*dt-next.up;
 s.vx=endVelocity.x-nextVelocity.x-nextDrift.f*nextAxis.fx-nextDrift.r*nextAxis.rx;
 s.vy=endVelocity.y-nextVelocity.y-nextDrift.f*nextAxis.fy-nextDrift.r*nextAxis.ry;
 s.heaveVelocity=endVelocity.z-nextVelocity.z-nextDrift.up;
 s.massMotion={cg,rate,inertia,internalMomentum:internal,...s.ashore&&{ashore:true}};
}
const hullCache=new Map();
function hullSamples(model){
 const c=configFor(model);if(hullCache.has(c.id))return hullCache.get(c.id);
 const points=[],nx=c.hydroNx,nz=c.hydroNz,ny=c.hydroNy,x0=c.hullSections[0][0],x1=c.hullSections.at(-1)[0],dx=(x1-x0)/nx;
 let volume=0,outerVolume=0;
 for(const offset of hullsOf(c))for(let ix=0;ix<nx;ix++){
  const x=x0+(ix+.5)*dx,w=B.halfBeamAt(c,x),dz=2*w/nz;
  for(let iz=0;iz<nz;iz++){
   const z=-w+(iz+.5)*dz,bottom=B.hullBottom(c,x,z),deck=B.deckAt(c,x,z),inside=B.insideCockpit(c,x,z),floor=Math.max(bottom,B.cockpitFloorAt(c,x)),layers=inside?[[bottom,floor,3,false],[floor,deck,2,true]]:[[bottom,deck,ny,false]];
   for(const [low,top,count,dryAir]of layers){if(top<=low)continue;const dy=(top-low)/count;
    for(let iy=0;iy<count;iy++){const v=dx*dy*dz;points.push({x,y:low+(iy+.5)*dy,z:z+offset,dx,dy,dz,volume:v,dryAir,strip:ix});outerVolume+=v;if(!dryAir)volume+=v;}
   }
  }
 }
 if(c.wings){const wings=root.SailingSkiff.floats(c,points,x0,dx);volume+=wings;outerVolume+=wings;}
 const sample={points,volume,outerVolume};c.flotationVolume=volume;c.displacementVolume=outerVolume;
 hullCache.set(c.id,sample);return sample;
}
// A critically damped, acceleration-limited body-motion actuator. The desired
// stance changes immediately, but neither its velocity nor actual CG jumps.
// The scalar blend drives BOTH render joints and the physical mass segments.
function crewMotion(s,positionKey,velocityKey,target,maxSpeed,maxAcceleration,response,dt){
 let x=Number.isFinite(s[positionKey])?s[positionKey]:target,v=Number.isFinite(s[velocityKey])?s[velocityKey]:0;
 if(dt>0){const omega=1/Math.max(.04,response),acceleration=clamp(omega*omega*(target-x)-2*omega*v,-maxAcceleration,maxAcceleration),limitedVelocity=clamp(v+acceleration*dt,-maxSpeed,maxSpeed);v=move(v,limitedVelocity,maxAcceleration*dt);x+=v*dt;
  if(Math.abs(target-x)<1e-5&&Math.abs(v)<1e-4){x=target;v=0;}}
 s[positionKey]=x;s[velocityKey]=v;
}
const crewWindDeadband=5*DEG;
function windwardCrewSide(wind){
 const angle=wind?.twa,offBow=Math.abs(angle);
 return wind?.tws>.6&&offBow>crewWindDeadband&&offBow<PI-crewWindDeadband?Math.sign(angle):0;
}
function crewEpoch(s){
 // A packet sent before righting must remain invalid after it completes.
 return s.recoveryState?.active?s.recoveryState.id*2-1:(s.lastRecovery?.id??0)*2;
}
function updateCrewTarget(s,controls,env){
 const target=s.crewTarget??={side:s.crewSide>0?1:-1,pose:s.crewPose??env.crewPose??2,foreAft:s.crewForeAft??0,order:-1};
 if(s.capsized||s.recovering||s.crewDifficulty==='easy')return target;
 const input=controls.crewInput;
 if(input===undefined&&target.order===-1){
  if(s.reboardedInside){
   if(controls.crewPose===undefined)return target;
   s.reboardedInside=false;
  }
  // Keep direct simulation callers that supply held control values working.
  const side=Math.abs(controls.crew||0)>.2?Math.sign(controls.crew):s.crewSide??-1;
  target.side=side||target.side;
  target.pose=clamp(Math.round(controls.crewPose??s.crewPose??env.crewPose??2),1,3);
  target.foreAft=clamp(controls.foreAft??0,-1,1);
  if(!side)return {...target,side};
 }else if(input&&input.epoch===crewEpoch(s)&&Number.isSafeInteger(input.order)&&input.order>target.order&&
    (input.side===-1||input.side===1)&&[1,2,3].includes(input.pose)&&Number.isFinite(input.foreAft)){
  s.reboardedInside=false;
  Object.assign(target,{order:input.order,side:input.side,pose:input.pose,foreAft:clamp(input.foreAft,-1,1)});
 }
 return target;
}
function manualCrewTarget(s,target){
 s.crewPose=s.recovering||s.reboardedInside?1:target.pose;
 s.crewSide=s.recovering?(s.recoveryState?.plan.side??s.crewSide):target.side;
 if(s.boatId==='laser'){
  // The sailor ducks during a commanded crossing. Zero input holds the side.
  const crossing=Math.abs((s.crewSideBlend??s.crewSide)-s.crewSide)>.15;
  if(crossing)(s.crewTransfer??={}).phase='crossing';
  else s.crewTransfer=null;
 }
 return s.crewPose;
}
const crewRightingMoment=new Map();
// A dinghy is rolled through the wind. As soon as she turns fast enough to be
// through within a second and a half, the sailor hikes on the old side and she
// comes over on top. He stays until the boom is over, crosses, and presses her
// flat. When it blows the sail does the heeling, and he crosses at once.
function rollTack(s,c,wind,side){
 const auto=s.crewAuto,wanted=(c.crewRoll||0)*(1-smooth(4,7,wind.tws||0)),twa=wind.twa??PI,through=Math.sign(twa)===-side,towards=-(s.omega||0)*Math.sign(twa||1);
 if(s.crewSideBlend*side<.5||Math.abs(twa)>50*DEG||!through&&towards<.08)auto.roll=0;
 else if(!auto.roll&&!through&&towards>.2&&Math.abs(twa)<1.5*towards&&wind.tws>.6&&wanted>.12)auto.roll=wanted;
 return auto.roll||0;
}
function automaticCrewSide(s,wind,dt){
 const sides=s.crewAuto??={side:s.crewSide||-1,candidate:0,seconds:0};
 const windward=windwardCrewSide(wind);
 if(!windward||windward===sides.side){
  sides.candidate=0;sides.seconds=0;
 }else{
  if(sides.candidate!==windward){sides.candidate=windward;sides.seconds=0;}
  sides.seconds+=dt;
  if(sides.seconds>=.16&&!(sides.roll&&s.boom*sides.side<.15&&sides.seconds<1)){sides.side=windward;sides.candidate=0;sides.seconds=0;}
 }
 return sides.side;
}
// Project the available change in crew lever onto the horizontal plane.
// The height shared by both stances already contributes to gravity.
function crewTravelMoment(s,c,side){
 let travel=crewRightingMoment.get(c.id);
 if(!travel){
  const stance=pose=>{
   if(c.kind!=='foiler')return B.crewPose(c.id,pose,1).cg;
   const seats=B.foilerCrewPositions({boatId:c.id,crewPoseBlend:pose,crewSideBlend:1});
   return seats.reduce((cg,p)=>{
    cg.y+=p.y*p.mass/c.crewMass;cg.z+=p.z*p.mass/c.crewMass;
    return cg;
   },{y:0,z:0});
  };
  const inside=stance(1),outside=stance(3);
  travel={y:outside.y-inside.y,z:outside.z-inside.z};
  crewRightingMoment.set(c.id,travel);
 }
 const lever=travel.z*Math.cos(s.heel)+side*travel.y*Math.sin(s.heel);
 return c.crewMass*c.gravity*Math.max(0,Math.cos(s.pitch||0)*lever);
}
// The stance that puts this share of the crew's full reach to work.
const crewReach=new Map();
function stanceFor(c,share){
 let reach=crewReach.get(c.id);
 if(!reach){
  const z=Array.from({length:41},(_,i)=>B.crewPose(c.id,1+i/20,1).cg.z),span=z[40]-z[0];
  crewReach.set(c.id,reach=z.map(v=>(v-z[0])/span));
 }
 let i=1;while(i<40&&reach[i]<share)i++;
 return 1+(i-1+clamp((share-reach[i-1])/Math.max(1e-6,reach[i]-reach[i-1]),0,1))/20;
}
// The share of the sailor's reach out to `side` that holds her upright against
// the sail and the roll she already has.
function heldFlat(s,c,sail,side){
 const limit=crewTravelMoment(s,c,side),reach=c.family==='laser'?.73:1;
 return clamp(-side*(.82*(sail?.rollMoment||0)/Math.max(1,limit)+reach*3.7*(wrap(s.heel)+.32*s.heelRate)),0,1);
}
function automaticCrewTarget(s,c,controls,wind,sail,dt){
 const side=automaticCrewSide(s,wind,dt),limit=crewTravelMoment(s,c,side),roll=rollTack(s,c,wind,side);
 // Anticipate roll from the sail and current roll velocity. Correction is
 // applied through the existing crew mass points and their available travel.
 const heel=wrap(s.heel),predicted=heel+.32*s.heelRate;
 // In light air every quick correction rocks the boat along like an oar.
 // The crew then sits still and only answers a lasting heel.
 const alert=roll?1:smooth(1.6,4,wind.tws||0);
 const steady=(calm,brisk)=>calm+(brisk-calm)*alert;
 // The answer to heel is a moment, so a longer reach needs less of it.
 const reach=c.family==='laser'?.73:1;
 // A keelboat's crew needs longer to shift, and the sail eases as she rolls to
 // leeward. They look further ahead, or they would follow the roll around.
 const lead=c.kind==='keelboat'?.6:.32*alert;
 const demand=-(.82*(sail?.rollMoment||0)/Math.max(1,limit)*steady(.3,1)+reach*steady(.4,3.7)*(heel-side*roll+lead*s.heelRate));
 const angle=Math.abs(wind.twa??PI);
 const inTack=wind.tws>.6&&angle<23*DEG&&(Math.abs(controls.steer||0)>.19||Math.abs(s.omega)>.12);
 const crossingEye=!roll&&inTack&&Math.abs(predicted)<19*DEG;
 const crossing=s.crewSideBlend*side<.46;
 const load=clamp(demand*side,0,1),extend=c.family==='laser'||c.racingYacht?stanceFor(c,load):1+2*((load+.05)**.57-.1813)/.8469;
 // The racer's four hang in their trapezes as long as the wind presses from the
 // side. On a run they sit on the rail, where the sheets and the tiller are.
 const outermost=c.racingYacht?3-smooth(100*DEG,125*DEG,angle):3;
 const pose=crossingEye?1:crossing&&Math.abs(predicted)<21*DEG?Math.min(1.25,extend):Math.min(extend,outermost);
 s.crewSide=side;
 s.crewPose=Math.round(pose);
 const under=roll&&(angle<12*DEG||s.crewAuto.candidate);
 if(c.id==='laser'&&(crossingEye||crossing||under))(s.crewTransfer??={}).phase=crossing?'crossing':'prepare';
 else s.crewTransfer=null;
 return pose;
}
// Gravity decides who stays aboard. Falling to leeward, the Laser sailor ends
// up clinging to the high edge; falling to windward, in the water below it.
function updateCrewOverboard(s,c,env,dt){
 if(!c.crewSlipAngle){s.crewSwim=move(s.crewSwim||0,s.capsized&&!s.recovering?1:0,dt*.85);return;}
 const heel=Math.abs(wrap(s.heel)),falling=!!s.crewOut;
 if(!s.recovering){
  // Out of the water a sailor climbs back in only once the boat is nearly flat.
  const slips=s.capsized||heel>(falling?s.crewDry?.7:.35:1)*c.crewSlipAngle;
  if(slips&&!falling){
   s.crewFall=Math.sign(wrap(s.heel))||1;
   s.crewDry=(s.crewSideBlend??-1)*s.crewFall<-.25;
  }
  // After full hiking they land low in the cockpit, and hike again when told to.
  if(falling&&!slips&&!s.crewDry&&s.crewDifficulty==='hard'&&s.crewTarget?.pose===3)s.reboardedInside=true;
  s.crewOut=slips;
  s.crewSwim=move(s.crewSwim||0,slips?1:0,dt*(slips?(s.crewDry?2.6:1.9):s.crewDry?1.2:.7));
  s.crewRight=move(s.crewRight||0,0,dt*(s.crewSwim>0?.5:99));
 }
 else s.crewOut=false;
 if(s.crewSwim>0)s.crewFloat=waveHeightAt(s.x,s.y,s.time,{...env,waveCurrent:s.seaState,waveProfile:s.waveProfile})-(s.heave||0);
}
function updateCrew(s,controls,env,dt,sail){
 const c=configFor(s);
 const wind=sail?.wind??s.wind??windForState(s,env);
 s.crewDifficulty=(controls.difficulty??env.difficulty)==='easy'?'easy':'hard';
 const target=updateCrewTarget(s,controls,env);
 const automatic=s.crewDifficulty==='easy'&&dt>0&&!s.recovering&&!s.capsized;
 if(automatic)s.reboardedInside=false;
 else s.crewAuto=null;
 let poseTarget=automatic?automaticCrewTarget(s,c,controls,wind,sail??s.sail,dt):manualCrewTarget(s,target);
 if(c.wings)poseTarget=root.SailingSkiff.balance(s,c,sail??s.sail,poseTarget,automatic,dt);
 // A dinghy sailor with his hand on the boom is over on that side himself, and
 // leans out as far as it takes to keep her flat, for as long as the key is held
 // (owner, 2 Jan). His own side and stance are kept for when he lets go. Bigger
 // boats carry their people where they were.
 const pusher=c.kind==='dinghy'&&c.boomPush&&!s.capsized&&!s.recovering?Math.sign(controls.boomPush||0):0;
 if(pusher){
  // He crosses sitting in, and leans out only once he is over.
  poseTarget=(s.crewSideBlend??pusher)*pusher<.46?1:stanceFor(c,heldFlat(s,c,sail??s.sail,pusher));
  s.crewTransfer=null;
 }
 const quick=automatic||!!pusher;
 const inward=poseTarget<(s.crewPoseBlend??poseTarget);
 // On Let the crew works by itself, but at the pace of people: about a second
 // from the middle to full hiking, and a tack in the time it takes to cross.
 if(automatic)s.crewEase=(s.crewEase??poseTarget)+(poseTarget-(s.crewEase??poseTarget))*-Math.expm1(-dt/.18);
 else s.crewEase=null;
 crewMotion(s,'crewPoseBlend','crewPoseVelocity',automatic?s.crewEase:poseTarget,c.wings?root.SailingSkiff.pace(s.crewPoseBlend??1,inward):quick?2.4:inward?c.crewPoseReturnRate:c.crewPoseRate,
  quick?9:inward?c.crewPoseReturnAcceleration:c.crewPoseAcceleration,quick?.13:inward?c.crewPoseReturnResponse:c.crewPoseResponse,dt);
 const cross=c.wings?root.SailingSkiff.free(s.crewPoseBlend??1):1;
 crewMotion(s,'crewSideBlend','crewSideVelocity',pusher||s.crewSide,(quick?Math.min(2.15,c.crewCrossRate??2.15):c.crewSideRate)*cross,
  quick?9:c.crewSideAcceleration,quick?.14:c.crewSideResponse,dt);
 // Planing, the crew move aft to keep the bow up: Froude number .42 to .68.
 const foreAft=s.capsized||s.recovering?0:automatic?(c.planingTrim?-smooth(...c.planingTrim,Math.hypot(s.vx,s.vy)):0):target.foreAft;
 crewMotion(s,'crewForeAft','crewForeAftVelocity',foreAft,2.5,10,.18,dt);
 updateCrewOverboard(s,c,env,dt);
 if(c.kind==='foiler'){const people=B.foilerCrewPositions(s),sum=people.reduce((n,p)=>n+p.mass,0);s.crewStations=people;s.crewCG=people.reduce((v,p)=>({x:v.x+p.x*p.mass/sum,y:v.y+p.y*p.mass/sum,z:v.z+p.z*p.mass/sum}),{x:0,y:0,z:0});s.crew=s.crewCG.z;s.crewJoints=null;}
 else{
  // The boom can stop quickly, but the sailor has finite acceleration.
  // Use the same actuated duck for the mass segments and the visible joints.
  const duck=c.id==='laser'?target=>{
   // Quick to go down. He takes his time to sit up while the boom may come back.
   const rate=target>(s.crewDuck??0)?5.6:1.2;
   crewMotion(s,'crewDuck','crewDuckVelocity',target,rate,52,.085,dt);
   return clamp(s.crewDuck,0,1);
  }:undefined;
  s.crewJoints=B.crewPoseAt(s,duck);s.crewCG=s.crewJoints.cg;s.crew=s.crewCG.z;
 }
}
// ---- The water a hull sets in motion ------------------------------------
// Strip theory: every slice of hull that moves up or down through the water
// carries a mass of water with it and sends out waves. For a slice with
// waterline beam B and draught T, per metre of length:
//   carried mass  a = rho pi/8 B² (.60 + .018 B/T)
//   wave damping  b = rho g² A² / w³,  A = 2x/(1+.8 x^.75) e^(-.3 w²T/g),  x = w²B/2g
// Both follow the two-dimensional potential solution for floating sections of
// B/T 2 to 12 within some 8 % (for the semicircle a/(rho pi B²/8) has its known
// minimum of .60 near x = .8). They are taken at the hull's own heave
// frequency w, where the motion is decided by them.
// Together with the water's own speed in the wave they turn the hull from a
// cork on springs into the slow, heavy body measured in the towing tank.
const STRIP_AREAS=24,STRIP_HEELS=7,STRIP_HEEL_STEP=15*DEG;
const stripCache=new Map();
function stripRow(c,x,cells,heel,breadth,draught){
 // Immersed area and the widest wet breadth as the water rises up the slice.
 const LEVELS=64,ch=Math.cos(heel),sh=Math.sin(heel),area=new Float64Array(LEVELS+1);
 let lo=Infinity,hi=-Infinity;
 for(const p of cells){const up=ch*p.y-sh*p.z;lo=Math.min(lo,up-.5*(ch*p.dy+sh*p.dz));hi=Math.max(hi,up+.5*(ch*p.dy+sh*p.dz));}
 const rise=(hi-lo)/LEVELS;
 for(const p of cells){
  const up=ch*p.y-sh*p.z,span=Math.max(rise,ch*p.dy+sh*p.dz),size=p.dy*p.dz;
  for(let i=0;i<=LEVELS;i++)area[i]+=size*clamp(.5+(lo+i*rise-up)/span,0,1);
 }
 let widest=0,i=1;
 const beam=new Float64Array(LEVELS+1);
 for(let n=1;n<=LEVELS;n++)beam[n]=widest=Math.max(widest,(area[n]-area[n-1])/rise);
 for(let n=0;n<=STRIP_AREAS;n++){
  const wanted=area[LEVELS]*(n/STRIP_AREAS)**2;
  while(i<LEVELS&&area[i]<wanted)i++;
  const t=clamp((wanted-area[i-1])/(area[i]-area[i-1]||1),0,1);
  breadth[n]=n?beam[i-1]+(beam[i]-beam[i-1])*t:0;draught[n]=(i-1+t)*rise;
 }
 return area[LEVELS];
}
function hullStrips(model){
 const c=configFor(model);
 let data=stripCache.get(c.id);
 if(data)return data;
 const nx=c.hydroNx,x0=c.hullSections[0][0],dx=(c.hullSections.at(-1)[0]-x0)/nx,strips=[];
 for(let ix=0;ix<nx;ix++){
  const x=x0+(ix+.5)*dx,half=B.halfBeamAt(c,x),cells=[],across=24,layers=16;
  for(let j=0;j<across;j++){
   const dz=2*half/across,z=-half+(j+.5)*dz,bottom=B.hullBottom(c,x,z),deck=B.deckAt(c,x,z),dy=(deck-bottom)/layers;
   if(dy>0)for(const offset of hullsOf(c))for(let k=0;k<layers;k++)cells.push({y:bottom+(k+.5)*dy,z:z+offset,dy,dz});
  }
  const breadth=[],draught=[];let full=0;
  for(let h=0;h<STRIP_HEELS;h++){breadth.push(new Float64Array(STRIP_AREAS+1));draught.push(new Float64Array(STRIP_AREAS+1));full=stripRow(c,x,cells,h*STRIP_HEEL_STEP,breadth[h],draught[h]);}
  strips.push({x,dx,full,breadth,draught});
 }
 // Each hull of a multihull carries the water of its own breadth.
 const hulls=hullsOf(c).length,carried=(b,t)=>b>0?c.waterDensity*PI/8*b*b/hulls*(.60+.018*Math.min(12,b/hulls/Math.max(1e-6,t))):0;
 // The hull's own heave frequency, afloat at rest: waterplane stiffness over
 // hull and carried water.
 const level=loadedWaterline(c),share=(p,h)=>clamp(.5+(h-p.y)/p.dy,0,1);
 let water=0,plane=0;const afloat=new Float64Array(nx);
 for(const p of hullSamples(c).points){afloat[p.strip]+=p.volume*share(p,level);plane+=p.volume*(share(p,level+.02)-share(p,level-.02))/.04;}
 const atRest=(strip,table)=>table[strip.n]*(1-strip.f)+table[strip.n+1]*strip.f;
 strips.forEach((strip,i)=>{const at=Math.sqrt(clamp(afloat[i]/dx/(strip.full||1),0,1))*STRIP_AREAS;
  strip.n=Math.min(STRIP_AREAS-1,Math.floor(at));strip.f=at-strip.n;
  strip.rest={breadth:atRest(strip,strip.breadth[0]),draught:atRest(strip,strip.draught[0])};
  water+=dx*carried(strip.rest.breadth,strip.rest.draught);});
 const w=Math.sqrt(c.waterDensity*c.gravity*plane/(c.mass+water)),k=w*w/c.gravity;
 for(const strip of strips){
  strip.mass=[];strip.growth=[];strip.damping=[];
  for(let h=0;h<STRIP_HEELS;h++){
   const mass=new Float64Array(STRIP_AREAS+1),growth=new Float64Array(STRIP_AREAS+1),damping=new Float64Array(STRIP_AREAS+1),b=strip.breadth[h],t=strip.draught[h];
   for(let n=1;n<=STRIP_AREAS;n++){
    mass[n]=Math.max(mass[n-1],carried(b[n],t[n]));
    const xi=k*b[n]/2/hulls,wave=2*xi/(1+.8*xi**.75)*Math.exp(-.3*k*t[n]);
    damping[n]=c.waterDensity*c.gravity**2*wave*wave/w**3;
   }
   // Growth of the carried mass per metre the slice goes under.
   for(let n=0;n<=STRIP_AREAS;n++){const a=Math.max(0,n-1),z=Math.min(STRIP_AREAS,n+1);growth[n]=Math.max(0,mass[z]-mass[a])/Math.max(1e-3,t[z]-t[a]);}
   strip.mass.push(mass);strip.growth.push(growth);strip.damping.push(damping);
  }
 }
 data={strips,frequency:w,water};
 stripCache.set(c.id,data);
 return data;
}
// Sums over the wet part of each slice: volume, moments of its place and the
// water's own vertical speed and acceleration there.
const SLICE=8;
const sliceSums=new WeakMap();
function sliceBuffer(c){
 let sums=sliceSums.get(c);
 if(!sums)sliceSums.set(c,sums=new Float64Array(c.hydroNx*SLICE));
 return sums.fill(0);
}
// Forces between the hull and the water it moves, solved together with the
// heave, roll and pitch they cause. `load` holds the other forces about the
// centre of mass. Slices carry their water sternwards: what the bow sets in
// motion the stern leaves behind, which damps pitch at speed. A slice on its
// way in also accelerates new water, and that is the blow of a landing bow.
const NO_MOVED_WATER=Object.freeze({x:0,y:0,up:0,roll:0,pitch:0,yaw:0,entry:0});
// One set of working numbers for all boats: a step is over before the next one
// begins, and up to eight boats take sixty steps a second.
const slicePool=[],wet=[],shade=new Float64Array(64),equations=[[0,0,0],[0,0,0],[0,0,0]],loads=[0,0,0];
function coupleSlices(row,column,coefficient){ // force on slice `row` from the motion of slice `column`
 const [m0,m1,m2]=equations,b=coefficient*column.roll,c=coefficient*column.pitch;
 m0[0]+=coefficient;m0[1]+=b;m0[2]+=c;
 m1[0]+=row.roll*coefficient;m1[1]+=row.roll*coefficient*column.roll;m1[2]+=row.roll*coefficient*column.pitch;
 m2[0]+=row.pitch*coefficient;m2[1]+=row.pitch*coefficient*column.roll;m2[2]+=row.pitch*coefficient*column.pitch;
}
function movedWater(s,c,a,slices,cg,inertia,load,h,damping){
 const {strips,frequency}=hullStrips(c),n=strips.length,g=c.gravity,rho=c.waterDensity;
 const heel=Math.abs(wrap(s.heel)),at=Math.min(STRIP_HEELS-1.001,Math.min(heel,PI-heel)/STRIP_HEEL_STEP),hi=Math.floor(at),hf=at-hi;
 const cp=Math.cos(s.pitch),sp=Math.sin(s.pitch);
 const vx=s.vx-(s.waterX||0),vy=s.vy-(s.waterY||0),way=vx*a.fx+vy*a.fy;
 // Past planing speed planingLoad already holds the lift that comes from this
 // stream of water.
 const planes=c.planing?smooth(.50,.85,way/Math.sqrt(g*c.length)):0,flow=Math.max(0,way)*(1-planes);
 // A hull that runs with her bow up presses the water down all along. One that
 // rides down the face of a wave at the wave's own speed does not: the water
 // there rises just as fast as she would press it down.
 const press=Math.max(0,way)*sp;
 const centre=bodyOffset(s,cg);
 // Under a wave its slope and the rise of the water keep step, and their ratio
 // is the wave's speed. Sums over the hull give speed and bearing at any instant.
 let own=0,met=0,steep=0,along=0;
 for(let i=0;i<n;i++){
  const o=i*SLICE,volume=slices[o];if(volume<=1e-7)continue;
  const vz=slices[o+4]/volume,sx=-slices[o+6]/volume/g,sy=-slices[o+7]/volume/g;
  // The surface passing along the hull: the wave's own travel, and the boat's
  // way through it.
  own+=volume*vz*vz;met+=volume*vz*(vz+sx*vx+sy*vy);steep+=volume*(sx*sx+sy*sy);along-=volume*vz*(sx*a.fx+sy*a.fy);
 }
 // The slices that meet a wave first throw part of it aside, so the next ones
 // meet a lower wave. What is left of its energy falls as one over the way it
 // has run along the hull, as in head seas on a long body (Ursell 1968), and
 // less at speed, when new water keeps coming. A wave she rides along with is
 // not thrown aside at all. The push that remains in short waves, a third of
 // what separate slices would give, is what the waves they send out together
 // carry away (Maruo 1960). `pass` is how fast the wave passes her, over its
 // own speed.
 const celerity=Math.sqrt(own/(steep||1)),k=celerity>.05?g/celerity**2:0,bearing=along/(Math.sqrt(own*steep)||1);
 const pass=own?met/own:1,overtaken=Math.max(0,pass)**2;
 const fresh=k*Math.abs(bearing)*(pass>1?1/(1+.6*(pass-1)):overtaken);
 shade.fill(1);
 if(fresh)for(let m=0,run=0;m<n;m++){
  const i=bearing<0?n-1-m:m;if(slices[i*SLICE]<=1e-7)continue;
  shade[i]=1/(1+fresh*(run+.5*strips[i].dx));run+=strips[i].dx;
 }
 for(let i=0;i<n;i++){
  const o=i*SLICE,volume=slices[o];
  if(volume<=1e-7){wet[i]=null;continue;}
  const strip=strips[i],f=slices[o+1]/volume,r=slices[o+2]/volume,up=slices[o+3]/volume;
  const vz=shade[i]*slices[o+4]/volume,az=shade[i]*slices[o+5]/volume,slopeX=-slices[o+6]/volume/g,slopeY=-slices[o+7]/volume/g;
  const j=Math.sqrt(Math.min(1,volume/strip.dx/(strip.full||volume/strip.dx)))*STRIP_AREAS,k=Math.min(STRIP_AREAS-1,Math.floor(j)),t=j-k;
  const read=table=>{const p=table[hi],q=table[hi+1];return (p[k]*(1-t)+p[k+1]*t)*(1-hf)+(q[k]*(1-t)+q[k+1]*t)*hf;};
  const roll=-cp*r,pitch=f,hull=s.heaveVelocity+roll*s.heelRate+pitch*s.pitchRate;
  const mass=read(strip.mass)*strip.dx,closing=vz+slopeX*vx+slopeY*vy-hull;
  const w=wet[i]=slicePool[i]??(slicePool[i]={f:0,r:0,up:0,roll:0,pitch:0,vz:0,az:0,slopeX:0,slopeY:0,mass:0,entry:0,wave:0,still:0,float:0,dx:0,force:0,lift:0,hold:0,stream:0});
  w.f=f;w.r=r;w.up=up;w.roll=roll-centre.dHeel;w.pitch=pitch-centre.dPitch;w.vz=vz;w.az=az;w.slopeX=slopeX;w.slopeY=slopeY;w.mass=mass;
  w.entry=read(strip.growth)*strip.dx*Math.max(0,closing);w.wave=read(strip.damping)*strip.dx*damping;
  w.still=vz-hull+press;w.float=rho*g*volume;w.dx=strip.dx;
 }
 // Waves are only sent out by what changes within about one of her own swings:
 // the damping of a floating body falls to nothing for slow motions.
 let mass=0,inflow=0;
 for(let i=0;i<n;i++){const w=wet[i];if(w){mass+=w.mass;inflow+=w.mass*w.still;}}
 inflow/=mass||1;
 const quiet=s.meanInflow??0;
 s.meanInflow=quiet+(inflow-quiet)*(1-Math.exp(-h*frequency/(2*PI)));
 // Unknowns: acceleration of heave, roll and pitch about the centre of mass.
 const M=equations,Q=loads;
 for(const row of M)row.fill(0);
 M[0][0]=inertia.mass;M[1][1]=inertia.roll;M[2][2]=inertia.pitch;
 Q[0]=load.up;Q[1]=load.roll;Q[2]=load.pitch;
 for(let i=0;i<n;i++){
  const w=wet[i];if(!w)continue;
  const ahead=i+1<n?wet[i+1]:null,stream=flow/w.dx,next=ahead?ahead.vz-w.vz:0;
  const hold=w.entry+w.wave+stream*w.mass;
  w.force=w.mass*(w.az+flow*cp*s.pitchRate)+hold*w.still-w.wave*quiet+stream*w.mass*next-(ahead?stream*ahead.mass*ahead.still:0);
  w.lift=stream*(w.mass-(ahead?ahead.mass:0))*quiet;
  w.hold=hold;w.stream=stream;
  Q[0]+=w.force;Q[1]+=w.force*w.roll;Q[2]+=w.force*w.pitch;
  coupleSlices(w,w,w.mass+h*hold);
  if(ahead)coupleSlices(w,ahead,-h*stream*ahead.mass);
 }
 const [p,q,r]=solve3(M,Q),rate=w=>p+w.roll*q+w.pitch*r;
 // Of what she meets, this much is the wave's own travel. In a following sea
 // the waves the slices send out cancel each other, and next to nothing of
 // their push is left (Maruo 1960).
 const share=pass>1?1/pass:overtaken;
 const total={...NO_MOVED_WATER};
 for(let i=0;i<n;i++){
  const w=wet[i];if(!w)continue;
  const ahead=i+1<n?wet[i+1]:null;
  let up=w.force-(w.mass+h*w.hold)*rate(w)+(ahead?h*w.stream*ahead.mass*rate(ahead):0);
  // A hull on her way up draws the water along, and the pressure under her falls
  // below that of the air until the waterline has run in beneath her (Korobkin
  // 2013). Holding that pull to what the slice floats threw a light boat clear of
  // every other wave. Once she planes, the water leaves her at the chines and the
  // transom, air gets in under her, and the pull cannot be more than she floats.
  up=Math.max(up,(planes*3.05-4)*w.float);
  const blow=Math.max(0,Math.min(up,w.entry*(w.still-h*rate(w))));
  // The pressure stands at right angles to the wave surface for the part of
  // the meeting that is the wave's own travel, and to the hull for the rest.
  // Then the work it takes is exactly the energy that leaves with the waves,
  // which is the added resistance of Gerritsma and Beukelman (1972).
  // The steady lift of a trimmed hull costs half of itself times the angle, as
  // for any slender body (Jones 1946).
  const met=up-w.lift,nose=(1-share)*sp*met+.5*sp*w.lift,x=-share*met*w.slopeX-nose*a.fx,y=-share*met*w.slopeY-nose*a.fy;
  const forward=x*a.fx+y*a.fy,side=x*a.rx+y*a.ry,yaw=w.r*forward-w.f*side;
  total.x+=x;total.y+=y;total.up+=up;total.entry+=blow;
  total.roll+=cp*w.up*side+sp*yaw-cp*w.r*up;total.pitch+=-w.up*forward+w.f*up;total.yaw+=yaw;
 }
 return total;
}
function solve3(M,Q){
 const [[a,b,c],[d,e,f],[g,h,i]]=M,A=e*i-f*h,B=f*g-d*i,C=d*h-e*g,det=a*A+b*B+c*C;
 return [(Q[0]*A+Q[1]*(c*h-b*i)+Q[2]*(b*f-c*e))/det,(Q[0]*B+Q[1]*(a*i-c*g)+Q[2]*(c*d-a*f))/det,(Q[0]*C+Q[1]*(b*g-a*h)+Q[2]*(a*e-b*d))/det];
}
function hydrostatics(s,inputEnv,withDamping=true,searchWater){
 if(configFor(s).kind==='foiler'&&root.FoilingPhysics)return root.FoilingPhysics.hullLoads(s,inputEnv,root.FoilingPhysics.massProperties(s),withDamping,searchWater);
 const c=configFor(s),env={...environment(inputEnv),waveCurrent:s.seaState??seaTarget(inputEnv),waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile},data=hullSamples(c),a=axes(s.theta),ch=Math.cos(s.heel||0),sh=Math.sin(s.heel||0),cp=Math.cos(s.pitch||0),sp=Math.sin(s.pitch||0);
 const instant=searchWater??waterForInstant(s.time,env);
 const sampleWater=instant?.sample??waveAt,surfaceHeight=instant?.height??waveHeightAt,sampleCell=instant?.cell??sampleWater,crest=crestAt(instant,s,env);
 const slices=withDamping?sliceBuffer(c):null;
 // A profile may give plain linear damping of heave instead of carried water.
 const plain=withDamping&&c.heaveDamping?c.heaveDamping*clamp(env.motionDamping??1,.35,2)*c.waterDensity/c.mass:0;
 let buoyancy=0,rollBuoyancy=0,pitchBuoyancy=0,damped=0,rollDamped=0,pitchDamped=0,submergedVolume=0,centerX=0,centerY=0,centerZ=0,waveFx=0,waveFy=0,waveRoll=0,wavePitch=0,waveYaw=0;
 for(const p of data.points){
  const oy=ch*p.y-sh*p.z,rr=sh*p.y+ch*p.z,ff=cp*p.x-sp*oy,up=sp*p.x+cp*oy;
  const x=s.x+ff*a.fx+rr*a.rx,y=s.y+ff*a.fy+rr*a.ry,span=Math.max(.008,Math.abs(sp)*p.dx+Math.abs(cp*ch)*p.dy+Math.abs(cp*sh)*p.dz);
  const low=s.heave+up-span*.5;
  if(low>=crest||low>0&&instant?.dry?.(x,y,s.time,env,low))continue;
  const w=sampleCell(x,y,s.time,env,Math.max(0,-s.heave-up));
  const fraction=clamp(.5+(w.height-s.heave-up)/span,0,1)*(p.dryAir?1-(s.cockpitWet||0):1);if(fraction<=0)continue;
  const volume=p.volume*fraction,dHeel=-cp*rr,dPitch=ff;
  // Under a crest the water itself falls away from the hull, so a deep hull
  // feels less of a short wave than its surface shows. A search for the height
  // where she floats takes the plain weight of the water instead.
  const fb=c.waterDensity*volume*(c.gravity+(withDamping&&w.waterAz||0));
  if(instant?.buoyancyOnly){buoyancy+=fb;continue;}
  buoyancy+=fb;rollBuoyancy+=fb*dHeel;pitchBuoyancy+=fb*dPitch;
  if(plain){
   const relativeV=(s.heaveVelocity||0)+dHeel*(s.heelRate||0)+dPitch*(s.pitchRate||0)-(w.waterVz||0);
   const fd=clamp(-plain*volume*relativeV,-fb*.95,fb*3);
   damped+=fd;rollDamped+=fd*dHeel;pitchDamped+=fd*dPitch;
  }
  if(slices){
   const o=p.strip*SLICE;
   slices[o]+=volume;slices[o+1]+=volume*ff;slices[o+2]+=volume*rr;slices[o+3]+=volume*up;
   slices[o+4]+=volume*(w.waterVz||0);slices[o+5]+=volume*(w.waterAz||0);slices[o+6]+=volume*w.waterAx;slices[o+7]+=volume*w.waterAy;
  }
  // Integrate the incident-wave pressure gradient over displaced water. The
  // resolved wave field provides its direction and depth dependence.
  const mass=c.waterDensity*volume,fx=mass*w.waterAx,fy=mass*w.waterAy;
  // Same moment as forceMoment, reusing this cell's rotated position.
  const forward=fx*a.fx+fy*a.fy,side=fx*a.rx+fy*a.ry,yaw=rr*forward-ff*side;
  waveFx+=fx;waveFy+=fy;waveRoll+=cp*up*side+sp*yaw;wavePitch-=up*forward;waveYaw+=yaw;
  submergedVolume+=volume;centerX+=ff*volume;centerY+=up*volume;centerZ+=rr*volume;
 }
 const hullCenterOfBuoyancy={x:centerX/(submergedVolume||1),y:centerY/(submergedVolume||1),z:centerZ/(submergedVolume||1)};
 const gravity=-c.mass*c.gravity;
 let rollCrew=0,pitchCrew=0,cgX=0,cgY=0,cgZ=0;
 const crew=s.crewJoints||B.crewPoseAt(s);
 for(const m of c.massPoints){
  cgX+=m.mass*m.x/c.mass;cgY+=m.mass*m.y/c.mass;cgZ+=m.mass*m.z/c.mass;
 }
 for(const {mass,p} of crew.segments){
  const q=bodyOffset(s,p),force=-mass*c.gravity;
  rollCrew+=force*q.dHeel;pitchCrew+=force*q.dPitch;
  cgX+=mass*p.x/c.mass;cgY+=mass*p.y/c.mass;cgZ+=mass*p.z/c.mass;
 }
 const cg={x:cgX,y:cgY,z:cgZ};
 const {roll:rollGravity,pitch:pitchGravity}=forceMoment(s,cg,0,0,gravity);
 // Mast/rig flotation and water drag are continuous immersion forces. The
 // sealed mast prevents immediate turtling but does not force a capsize angle.
 let rigBuoyancy=0,rollRigBuoyancy=0,rollRig=0,pitchRig=0,rigWet=0,rigDrag=0;
 for(let i=0;i<7;i++){
  const p={x:c.mastX,y:c.boomY+(i+.5)/7*(c.mastTop-c.boomY),z:0},q=bodyOffset(s,p),wp=bodyPoint(s,p);
  if(wp.z>.04&&instant?.dry?.(wp.x,wp.y,s.time,env,wp.z-.04))continue;
  const w=sampleWater(wp.x,wp.y,s.time,env,Math.max(0,-wp.z)),wet=smooth(-.04,.13,w.height-wp.z);
  rigWet+=wet/7;if(!wet)continue;
  const displaced=wet*c.mastFloatVolume/7,f=displaced*c.waterDensity*c.gravity;rigBuoyancy+=f;rollRigBuoyancy+=q.dHeel*f;rollRig+=q.dHeel*f;pitchRig+=q.dPitch*f;centerX+=q.f*displaced;centerY+=q.up*displaced;centerZ+=q.r*displaced;
  const localV=(s.heaveVelocity||0)+q.dHeel*(s.heelRate||0)+q.dPitch*(s.pitchRate||0)-(w.waterVz||0);
  const drag=withDamping?-wet*(c.rigDragLinear+c.rigDragQuadratic*Math.abs(localV))*localV:0;rigDrag+=drag;rollRig+=q.dHeel*drag;pitchRig+=q.dPitch*drag;
 }
 // The yacht's dense ballast is a distinct gravity point, already counted
 // once above. Its small displaced volume adds buoyancy at that same location.
 let keelBuoyancy=0;if(c.ballastVolume){const p={x:c.ballastX,y:c.ballastY,z:0},q=bodyOffset(s,p),wp=bodyPoint(s,p),water=surfaceHeight(wp.x,wp.y,s.time,env),wet=smooth(-.05,.30,water-wp.z);keelBuoyancy=wet*c.ballastVolume*c.waterDensity*c.gravity;buoyancy+=keelBuoyancy;rollBuoyancy+=keelBuoyancy*q.dHeel;pitchBuoyancy+=keelBuoyancy*q.dPitch;centerX+=q.f*wet*c.ballastVolume;centerY+=q.up*wet*c.ballastVolume;centerZ+=q.r*wet*c.ballastVolume;}
 // Include body and buoyancy-aid volume as each trapeze sailor enters the water.
 const crewCenters=crew.members?.map(member=>member.cg)??[crew.cg];
 const bodyVolume=c.crewFloatVolume/crewCenters.length;
 let crewDisplacement=0,crewWet=0;
 for(const center of crewCenters){
  const q=bodyOffset(s,center),wp=bodyPoint(s,center),water=surfaceHeight(wp.x,wp.y,s.time,env);
  const wet=smooth(-.03,.35,water-wp.z),volume=wet*bodyVolume,force=volume*c.waterDensity*c.gravity;
  crewWet+=wet/crewCenters.length;
  crewDisplacement+=volume;
  buoyancy+=force;rollBuoyancy+=force*q.dHeel;pitchBuoyancy+=force*q.dPitch;
  centerX+=q.f*volume;centerY+=q.up*volume;centerZ+=q.r*volume;
 }
 if(instant?.buoyancyOnly)return {buoyancy:buoyancy+rigBuoyancy,weight:-gravity};
 const totalDisplacedVolume=submergedVolume+(rigBuoyancy+keelBuoyancy)/(c.waterDensity*c.gravity)+crewDisplacement;
 const cc=c.cockpit;let coamingClearance=Infinity,floorClearance=Infinity,deckClearance=Infinity;
 for(let i=0;i<6;i++)for(const side of [-1,1]){const x=cc.minX+(cc.maxX-cc.minX)*i/5,p=bodyPoint(s,{x,y:B.deckAt(c,x,cc.halfWidth),z:side*cc.halfWidth}),water=surfaceHeight(p.x,p.y,s.time,env);coamingClearance=Math.min(coamingClearance,p.z-water);}
 for(const z of [-cc.halfWidth*.65,0,cc.halfWidth*.65]){const p=bodyPoint(s,{x:(cc.minX+cc.maxX)/2,y:cc.floorY,z}),water=surfaceHeight(p.x,p.y,s.time,env);floorClearance=Math.min(floorClearance,p.z-water);}
 for(const x of [c.hullSections[0][0]+.15,0,c.hullSections.at(-1)[0]-.15])for(const side of [-1,1]){const p=bodyPoint(s,{x,y:B.deckAt(c,x),z:side*B.halfBeamAt(c,x)*.95}),water=surfaceHeight(p.x,p.y,s.time,env);deckClearance=Math.min(deckClearance,p.z-water);}
 return {buoyancy:buoyancy+rigBuoyancy,weight:-gravity,vertical:buoyancy+rigBuoyancy+gravity+rigDrag+damped,slamForce:0,slamSeverity:0,
  rollBuoyancy,pitchBuoyancy,rollGravity,pitchGravity,rollCrew,pitchCrew,rollRig,rollRigBuoyancy,pitchRig,
  roll:rollBuoyancy+rollGravity+rollDamped+rollRig+waveRoll,pitch:pitchBuoyancy+pitchGravity+pitchDamped+pitchRig+wavePitch,waveFx,waveFy,waveRoll,wavePitch,waveYaw,
  submergedVolume,totalDisplacedVolume,totalVolume:data.volume,rigWet,crewWet,coamingClearance,floorClearance,deckClearance,cockpitWet:s.cockpitWet||0,hullCenterOfBuoyancy,
  centerOfBuoyancy:{x:centerX/(totalDisplacedVolume||1),y:centerY/(totalDisplacedVolume||1),z:centerZ/(totalDisplacedVolume||1)},cg};
}
// During a static heave search only the reference height changes. The same
// horizontal points meet the same wave phase throughout the bisection.
function waterForHeaveSearch(measure,buoyancyOnly=false){
 if(injectedWater)return null;
 const columns=new Map();
 let instant;
 const pointAt=(x,y,t,env)=>{
  let column=columns.get(x);
  if(!column){column=new Map();columns.set(x,column);}
  let point=column.get(y);
  if(!point){
   if(measure)measure.queries++;
   if(buoyancyOnly){
    instant??=waterForInstant(t,env);
    point={height:instant.height(x,y,t,env)};
   }else{
    point={};
    const surface=analyticWaveAt(x,y,t,env,0,false,point);
    point.height=surface.height;
    point.atDepth??=()=>surface;
   }
   column.set(y,point);
  }
  return point;
 };
 return {
  buoyancyOnly,
  sample:buoyancyOnly?pointAt:(x,y,t,env,depth)=>pointAt(x,y,t,env).atDepth(depth),
  height:(x,y,t,env)=>pointAt(x,y,t,env).height
 };
}
function equilibriumHeave(s,env,measure){
 if(configFor(s).kind==='foiler'&&root.FoilingPhysics)return root.FoilingPhysics.equilibrium(s,env,measure);
 const c=configFor(s),before=s.heave,water=waterForHeaveSearch(measure,true);
 let lo=-Math.max(1.2,c.hullDepth*1.3),hi=Math.max(1.4,c.hullDepth);
 try{
  for(let i=0;i<38;i++){
   s.heave=(lo+hi)/2;
   const h=hydrostatics(s,env,false,water);
   if(h.buoyancy>h.weight)lo=s.heave;
   else hi=s.heave;
  }
  return (lo+hi)/2;
 }finally{s.heave=before;}
}
// With the air from aft, pressure on a soft sail is concentrated in the
// forward part of each section. The twisted, unsupported leech carries less.
function aftSailLoading(forward,speed){return smooth(.42,.88,forward/Math.max(1e-6,speed))*smooth(.9,2,speed);}
function loadedChordArm(c,aft){return c.sailCPChord*(1-(1-(c.runningPressureArm??.46))*aft);}
// A working jib follows the boom. With its sheet let go it streams with the
// wind instead of holding its trimmed angle.
function coupledJib(boom,released,reach){
 const loose=Math.abs(boom)*.78;
 return Math.sign(boom)*Math.max(loose,Math.min(Math.abs(boom)*(.78+.32*released),reach))+1.2*DEG*Math.tanh(boom/(2*DEG));
}
// How far off the centreline the working jib's sheet lets its clew go.
function jibHauled(s,c){
 const sheet=s.cruiserRig?.jibSheet;
 return sheet==null?.78*boomLimit(s.sheet,c):(76-69*sheet)*DEG;
}
// The jib is the last sail to cross in a tack. Its sheet stays made fast on the
// old side while she turns, so when the bow has passed through the wind's eye the
// wind takes the sail from behind and pushes the bow on round. The crew lets go
// once the mainsail draws on the new tack. A boat that only lies head to wind,
// a jib that is loose or rolled in, and a sailor who hauls the jib sheet himself
// are left alone. So is a self-tacking jib, whose sheet runs across on its track.
// AC boats have their own wing and jib trim.
function backJib(s,c,ctrl,awa,h){
 if(!c.jibArea||c.selfTacking)return;
 const lee=-Math.sign(awa??0)||s.jibLee||1,turn=-lee*s.omega,helm=lee*(s.steerIntent||0),ask=ctrl.rig?.jibSheet;
 const hauling=Number.isFinite(ask)&&Math.abs(ask-(s.cruiserRig?.jibSheet??ask))>.01;
 const idle=s.capsized||s.recovering||s.gear?.hove||(s.gear?.furl??0)>.05||(s.sailSet?.jib??1)<.95||jibHauled(s,c)>34*DEG;
 if(!s.jibLee||hauling||idle||Math.abs(awa??PI)>22*DEG)s.jibLee=lee;
 // A jib of cloth in a hard sheet blows her bow round from head to wind by itself, at up to .2 rad/s. That is no tack.
 // A light boat that turns easily is blown round faster: her own jibBlownTurn.
 const back=s.jibLee!==lee,held=back&&(s.jibBack?turn>0||helm>.1:turn>.05&&(helm>.1||turn>(c.jibBlownTurn??(c.cloth?.3:.12))));
 if(s.jibBack&&back&&!held)s.jibLee=lee;
 s.jibBack=held;
 // Up as the wind takes it, and across in most of a second when it is let go.
 if(held)s.jibHeld=move(s.jibHeld||0,s.jibLee,h/.4);
 else if(s.jibHeld)s.jibHeld=move(s.jibHeld,0,h/.8);
}
function sailCoefficients(alpha,model,camber,aft=0){const c=model?configFor(model):CONFIG,shape=clamp((camber??c.camber)/c.camber,.7,1.2),folded=.5*Math.atan2(Math.sin(2*alpha),Math.cos(2*alpha)),aa=Math.abs(folded),stall=smooth(c.stallStart,c.stallEnd,aa),luff=1-smooth(1.5*DEG,7*DEG,aa),attached=c.sailCLMax*Math.tanh(c.sailLiftSlope*folded/c.sailCLMax),separated=.90+(.5*c.sailPlateCD-.90)*aft,cl=((1-stall)*attached+stall*separated*Math.sin(2*alpha))*shape,cd=c.sailProfileCD+c.sailInducedCD*cl*cl+c.sailPlateCD*Math.sin(alpha)**2*stall+(c.sailFloggingCD??0)*luff;return{cl,cd,luff,stall,folded};}
// Freed off the wind, a working jib's sheet no longer pulls its leech down and
// the mainsail takes its wind. By apparent wind angle: the share of the best
// lift it can still reach, and the drag it gains over a jib sheeted hard, both
// from the headsail coefficients of ORC VPP 2023, table 5.4.
const freedJib=[[27,1,0],[50,1,.213],[60,.86,.313],[100,.28,.693],[150,0,.913],[180,0,.863]];
function easedJib(awa){
 const angle=awa/DEG,i=freedJib.findIndex(p=>p[0]>=angle);
 if(i<=0)return i?{lift:0,drag:freedJib.at(-1)[2]}:{lift:1,drag:0};
 const [a,l0,d0]=freedJib[i-1],[b,l1,d1]=freedJib[i],t=(angle-a)/(b-a);
 return {lift:l0+(l1-l0)*t,drag:d0+(d1-d0)*t};
}
function cruiserSailWind(s,c,env,sp,overrideWind){
 const point=B.cruiserSailPoint(c,sp);
 const air=sailAirAt(s,env,point,overrideWind),axis=axes(s.theta);
 const along=bodyOffset(s,{x:1,y:0,z:0}),right=bodyOffset(s,{x:0,y:0,z:1});
 const airF=air.x*axis.fx+air.y*axis.fy,airR=air.x*axis.rx+air.y*axis.ry;
 const forward=along.f*airF+along.r*airR+along.up*air.z,across=right.f*airF+right.r*airR+right.up*air.z;
 const speed=Math.hypot(forward,across),awa=Math.atan2(-across,-forward);
 return {point,speed,awa,angle:Math.abs(awa),trueSpeed:air.trueSpeed,forward,across};
}
// Halyard and furling line. A rigid wing cannot be struck at sea.
function updateSailSet(s,c,rig,dt){
 // A genoa that is changed for a spinnaker comes down once that has been hoisted.
 const under=!!(c.jibDownUnderExtra&&s.spinnaker?.requested&&s.spinnaker.hoist>.6);
 if(!s.sailSet&&!under&&!rig?.mainDown&&!rig?.jibDown)return;
 const set=s.sailSet??(s.sailSet={main:1,jib:1,mainDown:false,jibDown:false});
 if(typeof rig?.mainDown==='boolean')set.mainDown=rig.mainDown&&!c.rigidWing;
 if(typeof rig?.jibDown==='boolean')set.jibDown=rig.jibDown&&!!c.jibArea;
 set.main=move(set.main,set.mainDown?0:1,dt*(set.mainDown?.24:.16));
 set.jib=move(set.jib,set.jibDown||under?0:1,dt*.32);
}
function updateSoftRig(s,control,env,dt){
 const r=s.cruiserRig??(s.cruiserRig={reef:0,headsail:0,jibSheet:null,extraSheet:null});
 const setting=control.rig??control;
 r.reef=move(r.reef??0,clamp(Math.round(setting.reef??r.reefTarget??0),0,2),dt*.55);
 r.headsail=move(r.headsail??0,clamp(Math.round(setting.headsail??r.headsailTarget??0),0,1),dt*.48);
 if(Number.isFinite(setting.reef))r.reefTarget=clamp(Math.round(setting.reef),0,2);
 if(Number.isFinite(setting.headsail))r.headsailTarget=clamp(Math.round(setting.headsail),0,1);
 for(const [key,rate] of [['jibSheet',.56],['extraSheet',.62]]){
  if(!Number.isFinite(setting[key]))continue;
  r[key]=advanceTrimLine(r[key]??(key==='extraSheet'?s.spinnaker?.sheet:null)??s.sheet,setting[key],s,env,dt,rate,key==='extraSheet');
 }
}
function aero(s,inputEnv,overrideWind){
 if(configFor(s).kind==='foiler'&&root.FoilingPhysics)return root.FoilingPhysics.aero(s,inputEnv,overrideWind);
 const c=configFor(s),env={...environment(inputEnv),waveCurrent:s.seaState??seaTarget(inputEnv),waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile},wind=windForState(s,env,overrideWind),a=axes(s.theta),wf=wind.avx*a.fx+wind.avy*a.fy,wr=wind.avx*a.rx+wind.avy*a.ry;
 if(c.cloth)return withExtra(root.SailingCloth.steady(s,c,env,overrideWind),s,c,env,overrideWind);
 const cruiser=s.cruiserRig,areaScale=B.softSailReefScale(c,cruiser?.reef);
 // The Laser wraps sail around the mast. The keelboats shorten the luff at the reef.
 const mainSpread=B.sailSpread(c,'main',s);
 const mainScale=c.id==='laser'?1:areaScale*mainSpread,chordScale=c.id==='laser'?areaScale*mainSpread:1;
 const jibScale=B.headsailScale(cruiser?.headsail),furl=s.gear?.furl??0,jibSpread=B.sailSpread(c,'jib',s)*(1-furl),jibChordScale=jibScale*jibSpread;
 const jibAir=behindExtra(s);
 const aft=aftSailLoading(wf,wind.aws),chordArm=loadedChordArm(c,aft)*chordScale;
 const sailPressure=c.kind==='motor'?0:clamp(s.recoveryAeroScale??1,0,1);
 let forceF=0,forceR=0,forceUp=0,cl=0,cd=0,alpha=0,luff=0,stall=0,lift=0,drag=0,rollMoment=0,pitchMoment=0,yawMoment=0,exposure=0;
 const mainArea=(c.mainArea||c.sailArea)*mainScale*chordScale,jibArea=(c.jibArea??0)*jibScale*jibChordScale,totalArea=mainArea+jibArea;
 const laser=c.id==='laser',along=bodyOffset(s,{x:1,y:0,z:0}),across=bodyOffset(s,{x:0,y:0,z:1});
 const side=s.rig?.side??(Math.abs(s.boom)>.02?Math.sign(s.boom):-1),twist=s.rig?.twist??c.baseTwist*(.6+.4*(1-s.sheet));
 let mainPressure=0,jibPressure=0,boomTorque=0,mainNormalForce=0;
 const sections=[],actualCamber=(s.rig?.camber??c.camber)*(.55+.45*(s.rig?.fill??1)),mainFraction=mainArea/totalArea,strips=c.sailStrips??[[5/9,7/45],[3/9,13/27],[1/9,7/9]];
 for(const [weight,height]of strips){
  const beta=s.boom+(s.rig?.sideBlend??side)*twist*height*height+sailFlutter(s.rig,height)*.56,cp={x:c.mastX-chordArm*(1-height)*1.5*Math.cos(beta),y:c.boomY+c.sailLuff*height*mainScale,z:chordArm*(1-height)*1.5*Math.sin(beta)};
  const air=sailAirAt(s,env,cp,overrideWind,s.boomRate||0),wp=air.point;
  const water=waveHeightAt(wp.x,wp.y,s.time,env),exposed=smooth(-.05,.22,wp.z-water);
  exposure+=exposed*weight;
  const airF=air.x*a.fx+air.y*a.fy,airR=air.x*a.rx+air.y*a.ry;
  // Project onto the plane normal to the actual mast. The fixed cloth area
  // goes with these sectional polars, so there is no second heel correction.
  const localF=along.f*airF+along.r*airR+along.up*air.z;
  const localR=across.f*airF+across.r*airR+across.up*air.z;
  const localSpeed=Math.hypot(localF,localR);
  if(localSpeed<=1e-6)continue;
  const unitF=localF/localSpeed,unitR=localR/localSpeed,cf=-Math.cos(beta),cr=Math.sin(beta);
  const angle=Math.atan2(localF*-cr+localR*cf,localF*cf+localR*cr),coeff=sailCoefficients(angle,c,actualCamber*Math.abs(s.rig?.sideBlend??1),aftSailLoading(localF,localSpeed));
  const q=.5*c.airDensity*localSpeed**2*mainArea*sailPressure*weight*exposed,L=q*coeff.cl,D=q*coeff.cd;
  const sectionF=-unitR*L+unitF*D,sectionR=unitF*L+unitR*D;
  const ff=along.f*sectionF+across.f*sectionR;
  const rr=along.r*sectionF+across.r*sectionR;
  const up=along.up*sectionF+across.up*sectionR,m=forceMoment(s,cp,ff,rr,up);
  const normalForce=sectionF*Math.sin(beta)+sectionR*Math.cos(beta);
  mainNormalForce+=normalForce;
  mainPressure+=q;
  if(laser)boomTorque+=cp.z*sectionF+(c.mastX-cp.x)*sectionR;
  sections.push({height,pressurePa:normalForce/(mainArea*weight),point:cp,drive:ff,sideForce:rr,vertical:up,alpha:coeff.folded,luff:coeff.luff,stall:coeff.stall,
   airForward:unitF,airRight:unitR,localAirSpeed:localSpeed,apparentSpeed:air.speed,trueSpeed:air.trueSpeed,load:Math.hypot(ff,rr,up)});
  forceF+=ff;forceR+=rr;forceUp+=up;rollMoment+=m.roll;pitchMoment+=m.pitch;yawMoment+=m.yaw;cl+=mainFraction*weight*coeff.cl;cd+=mainFraction*weight*coeff.cd;alpha+=mainFraction*weight*coeff.folded;luff+=mainFraction*weight*coeff.luff;stall+=mainFraction*weight*coeff.stall;lift+=L;drag+=D;
 }
 const mainLuff=luff/mainFraction;
 const main={area:mainArea,pressurePa:mainNormalForce/mainArea,luffScale:mainScale,chordScale,trim:s.sheet,centre:{x:c.mastX-chordArm*Math.cos(s.boom),y:c.boomY+(c.sailCPHeight-c.boomY)*mainScale,z:chordArm*Math.sin(s.boom)},angle:s.boom,drive:forceF,sideForce:forceR,vertical:forceUp,rollMoment,alpha:alpha/(mainFraction||1),luff:mainLuff,stall:stall/(mainFraction||1),load:clamp(Math.hypot(forceF,forceR,forceUp)/(190*(c.sailArea/7.06)),0,1),side,twist,camber:actualCamber,fill:s.rig?.fill??0,sections,...(laser?{boomTorque}:{})};let jib=null;
 // The keel yacht has a second, continuously sheeted sail. Its own resultant
 // acts at the configured CP; it does not duplicate the mainsail's area.
 if(c.jibArea){
  const jibSheet=cruiser?.jibSheet??s.sheet;
  const reach=Math.abs(wind.awa??0);
  // The crew lets the working jib go with the mainsheet.
  const coupled=coupledJib(s.boom,1-smooth(.02,.22,s.sheet),reach);
  const windSide=reach<150*DEG&&reach>5*DEG?-Math.sign(wind.awa):Math.sign(s.boom||-1);
  const limit=(76-69*jibSheet)*DEG;
  // A jib is not made fast to the boom. While the sailor's hand holds the boom
  // out, it is left on its own sheet and lies along the wind.
  const trimmed=cruiser?.jibSheet==null?coupled:windSide*Math.min(limit,reach);
  const own=s.jibFree?trimmed+(windSide*Math.min(jibHauled(s,c),reach)-trimmed)*s.jibFree:trimmed;
  const base=s.jibHeld?own+(Math.sign(s.jibHeld)*Math.max(10*DEG,jibHauled(s,c))-own)*smooth(0,1,Math.abs(s.jibHeld)):own;
  const beta=(s.gear?.hove?root.SailingGear.jibAngle(s,base):base)+sailFlutter(s.rig,.60,true)*.42;
  const tackY=c.jibTackY??c.deckY,p={x:c.jibTackX+(c.jibCPX-c.jibTackX)*jibScale,y:tackY+(c.jibCPHeight-tackY)*jibScale,z:.65*jibScale*Math.sin(beta)};
  if(furl)root.SailingGear.furledPoint(c,p,furl);
  const air=sailAirAt(s,env,p,overrideWind),wp=air.point,exposed=smooth(-.05,.22,wp.z-waveHeightAt(wp.x,wp.y,s.time,env));
  const airF=air.x*a.fx+air.y*a.fy,airR=air.x*a.rx+air.y*a.ry;
  const jf=along.f*airF+along.r*airR+along.up*air.z,jr=across.f*airF+across.r*airR+across.up*air.z,js=Math.hypot(jf,jr);
  const angle=js>1e-6?Math.atan2(jf*-Math.sin(beta)+jr*-Math.cos(beta),jf*-Math.cos(beta)+jr*Math.sin(beta)):0;
  const camber=c.camber*(.63+.37*(s.rig?.jibFill??1)),co=sailCoefficients(angle,c,camber,aftSailLoading(jf,js));
  if(furl)root.SailingGear.furledShape(co,furl);
  const eased=easedJib(Math.atan2(Math.abs(jr),-jf));
  // A stalled jib already carries that drag as a plate, and a slack one streams.
  const plate=c.sailPlateCD*Math.sin(angle)**2*co.stall;
  co.cd+=Math.max(0,eased.drag-plate)*(1-co.luff)*(1-furl);
  const q=.5*c.airDensity*js**2*jibArea*exposed*sailPressure*jibAir,L=q*co.cl*eased.lift,Fd=q*co.cd;
  jibPressure=q;
  const sectionF=js>1e-6?(-jr*L+jf*Fd)/js:0,sectionR=js>1e-6?(jf*L+jr*Fd)/js:0;
  const ff=along.f*sectionF+across.f*sectionR,rr=along.r*sectionF+across.r*sectionR,up=along.up*sectionF+across.up*sectionR;
  const m=forceMoment(s,p,ff,rr,up),fraction=jibArea/totalArea;
  forceF+=ff;forceR+=rr;forceUp+=up;rollMoment+=m.roll;pitchMoment+=m.pitch;yawMoment+=m.yaw;cl+=fraction*co.cl;cd+=fraction*co.cd;alpha+=fraction*co.folded;luff+=fraction*co.luff;stall+=fraction*co.stall;exposure=exposure*mainFraction+exposed*fraction;
  jib={area:jibArea,pressurePa:jibArea?(sectionF*Math.sin(beta)+sectionR*Math.cos(beta))/jibArea:0,luffScale:jibScale,chordScale:jibChordScale,nominalArea:c.jibArea,trim:jibSheet,angle:beta,alpha:co.folded,cl:co.cl,cd:co.cd,lift:L,drag:Fd,drive:ff,sideForce:rr,vertical:up,rollMoment:m.roll,localAirSpeed:js,localAwa:Math.atan2(-jr,-jf),luff:co.luff,stall:co.stall,
   load:clamp(Math.hypot(ff,rr)/(190*c.jibArea/7.06),0,1),point:p,camber,fill:jibArea>0?s.rig?.jibFill??0:0,side:Math.sign(beta)||side};
 }
 const extra=extraPull(s,c,env,overrideWind),spinnaker=extra?.sail??null;
 if(extra){forceF+=extra.ff;forceR+=extra.rr;forceUp+=extra.up;rollMoment+=extra.m.roll;pitchMoment+=extra.m.pitch;yawMoment+=extra.m.yaw;}
 const fx=forceF*a.fx+forceR*a.rx,fy=forceF*a.fy+forceR*a.ry,pressure=Math.hypot(forceF,forceR),running=wind.awa!=null&&Math.abs(wind.awa)>125*DEG&&drag>Math.abs(lift)*.55&&forceF>0,flow=wind.aws<.15||luff>.48?'luff':running?'running':stall>.55?'stalled':'attached';
 const qArea=mainPressure+jibPressure;
 return{wind,main,jib,spinnaker,alpha,cl,cd,lift,drag,qArea,fx,fy,fz:forceUp,drive:forceF,sideForce:forceR,side,load:clamp(pressure/190,0,1),luff,stall,flow,twist,camber:actualCamber,fill:s.rig?.fill??0,cpX:c.mastX-chordArm*Math.cos(s.boom),cpR:chordArm*Math.sin(s.boom),rollMoment,pitchMoment,yawMoment,exposure};
}
// The sail before the mast is a sail of its own, whatever stands behind it.
function extraPull(s,c,env,overrideWind){
 if(c.extraSails&&s.spinnaker?.hoist>0){
  const cruiser=s.cruiserRig,sailPressure=c.kind==='motor'?0:clamp(s.recoveryAeroScale??1,0,1),along=bodyOffset(s,{x:1,y:0,z:0}),across=bodyOffset(s,{x:0,y:0,z:1});
  const extraAir=1-.12*(B.sailSpread(c,'jib',s)*(1-(s.gear?.furl??0)))*Math.min(1,B.headsailScale(cruiser?.headsail));
  const sp=s.spinnaker,profile=B.extraSailProfile(c,sp.type),nominalArea=c[profile.area],area=nominalArea*sp.hoist;
  const {point,speed,angle,forward,across:sectionAcross}=cruiserSailWind(s,c,env,sp,overrideWind);
  const wp=bodyPoint(s,point),exposed=smooth(-.05,.22,wp.z-waveHeightAt(wp.x,wp.y,s.time,env));
  const pressure=.5*c.airDensity*speed**2*area*sailPressure*exposed*extraAir;
  // Filling cloth is stopped by its own corners, felt as a short snatch.
  const load=pressure*clamp(sp.fill/sp.hoist,0,1)*(1+(sp.snatch??0));
  // Attached flow drives the sail on a reach. It separates as the wind draws
  // aft, or when the sheet is hauled too far, and leaves mostly drag.
  const separated=smooth(112*DEG,172*DEG,angle),stalled=clamp(sp.stall??0,0,1);
  // A collapsed sail still presents cloth to the flow. It adds aerodynamic
  // drag while the working jib is rolled away, even after lift has fallen off.
  const luff=clamp(sp.luff??0,0,1);
  const flappingDrag=pressure*.21*smooth(.42,.94,luff)*(1+.032*Math.sin(s.time*9));
  let sectionLift=profile.lift*(1-separated),sectionDrag=profile.drag+(profile.runDrag-profile.drag)*separated;
  if(profile.polar){
   const section=B.polarAt(profile.polar,angle);
   sectionLift=section.lift;sectionDrag=section.drag+B.extraSailInducedCD(c,profile)*section.lift**2;
  }
  const drag=(sectionDrag+.22*stalled*(1-separated))*load+flappingDrag;
  // Vortices leave the two leeches of a square sail in turn and roll the boat.
  // An overeased sail wanders most; hauling the sheet steadies it.
  const wander=sp.type==='spinnaker'?.09*separated*smooth(-.10,.16,(sp.ideal??0)-(sp.sheet??0)+.08)*Math.sin(s.time*1.35):0;
  const lift=(sectionLift*(1-.62*stalled)+wander)*load;
  const uf=forward/Math.max(.01,speed),ur=sectionAcross/Math.max(.01,speed);
  const sectionF=uf*drag+Math.abs(ur)*lift,sectionR=ur*drag-Math.sign(ur)*uf*lift;
  const ff=along.f*sectionF+across.f*sectionR,rr=along.r*sectionF+across.r*sectionR,
   // The full shoulders lean over the bow and lift as well as pull.
   up=along.up*sectionF+across.up*sectionR+(sp.type==='code0'?0:.14)*load;
  const m=forceMoment(s,point,ff,rr,up);
  return {ff,rr,up,m,sail:{type:sp.type,area,nominalArea,point,fill:sp.fill,luff,drive:ff,sideForce:rr,vertical:up,rollMoment:m.roll,trim:cruiser?.extraSheet??sp.sheet??s.sheet,ideal:sp.ideal,localAirSpeed:speed,localAwa:Math.atan2(-sectionAcross,-forward),angle}};
 }
 return null;
}
// Sails of cloth bring their own pull; the sail before the mast is added to it.
function withExtra(sail,s,c,env,overrideWind){
 const extra=extraPull(s,c,env,overrideWind);if(!extra)return sail;
 const a=axes(s.theta),{ff,rr,up,m}=extra;
 sail.drive+=ff;sail.sideForce+=rr;sail.fz+=up;sail.fx+=ff*a.fx+rr*a.rx;sail.fy+=ff*a.fy+rr*a.ry;sail.rollMoment+=m.roll;sail.pitchMoment+=m.pitch;sail.yawMoment+=m.yaw;
 sail.load=clamp(Math.hypot(sail.drive,sail.sideForce)/190,0,1);sail.spinnaker=extra.sail;return sail;
}
// The sails are set one by one, as the sailor likes. A jib left standing behind
// a gennaker or a spinnaker lies in its slowed air and spoils some of its flow
// in turn, which is why most crews roll it in. Both shares are estimates.
const behindExtra=s=>1-.60*clamp(s.spinnaker?.fill??0,0,1);
function foil(u,v,angle,area,model,ventilation=0,steering=false){const c=model?configFor(model):CONFIG;
 const speed=Math.hypot(u,v);if(speed<1e-8)return{forward:0,side:0,power:0,speed:0,alpha:0,stall:0};
 const wf=-u/speed,wr=-v/speed,cf=-Math.cos(angle),cr=Math.sin(angle);
 const alpha=Math.atan2(wf*-cr+wr*cf,wf*cf+wr*cr),fold=.5*Math.atan2(Math.sin(2*alpha),Math.cos(2*alpha)),stall=smooth(14*DEG,29*DEG,Math.abs(fold));
 const attached=c.foilCLMax*Math.tanh(c.foilLiftSlope*fold/c.foilCLMax);
 const suction=1-.82*ventilation;
 // At high incidence a wet rudder still deflects water on its pressure
 // face. In separated flow, resolve a single normal pressure into lift
 // and drag. Ventilation removes suction much faster than that pressure.
 const pressure=steering?1-.25*ventilation:suction;
 const separated=stall*.85*Math.sin(2*alpha);
 const cl=steering?(1-stall)*attached*suction+separated*pressure:((1-stall)*attached+separated)*suction;
 const profile=c.foilProfileCD??.008,induced=c.foilInducedCD*cl*cl;
 const stallCD=(steering?1.70*pressure:1.12)*Math.sin(alpha)**2*stall,cd=profile+induced+stallCD;
 const q=.5*c.waterDensity*area*speed*speed,forward=q*(-wr*cl+wf*cd),side=q*(wf*cl+wr*cd);
 return{forward,side,power:forward*u+side*v,speed,alpha:fold,stall,profileDrag:q*profile,inducedDrag:q*induced,stallDrag:q*stallCD};
}
// Clip a blade's two-dimensional mid-plane against a signed distance.
function clipBladePolygon(points,distance){
 const polygon=[];
 let p=points.at(-1),before=distance(p);
 for(const q of points){
  const after=distance(q);
  if((before>=0)!==(after>=0)){
   const t=before/(before-after);
   polygon.push({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t});
  }
  if(after>=0)polygon.push(q);
  p=q;before=after;
 }
 return polygon;
}
function bladePolygonArea(points){
 if(points.length<3)return {area:0};
 let sum=0,x=0,y=0,lo=Infinity,hi=-Infinity,p=points.at(-1);
 for(const q of points){
  const cross=p.x*q.y-q.x*p.y;
  sum+=cross;x+=(p.x+q.x)*cross;y+=(p.y+q.y)*cross;
  lo=Math.min(lo,q.y);hi=Math.max(hi,q.y);p=q;
 }
 if(Math.abs(sum)<1e-10)return {area:0};
 return {area:Math.abs(sum)/2,x:x/(3*sum),y:y/(3*sum),span:hi-lo};
}
const laserRudderSections=new WeakMap();
function laserRudderShape(blade){
 let shape=laserRudderSections.get(blade);
 if(shape)return shape;
 const outline=B.laserRudderOutline(blade),floor=Math.min(...outline.map(p=>p.y));
 const band=(blade.root-floor)/4;
 const sections=Array.from({length:4},(_,i)=>{
  const low=floor+i*band,high=low+band;
  const points=clipBladePolygon(clipBladePolygon(outline,p=>p.y-low),p=>high-p.y);
  return {points,...bladePolygonArea(points)};
 });
 shape={outline,sections,area:blade.whole?laserRudderShape(blade.whole).area:sections.reduce((sum,p)=>sum+p.area,0)};
 laserRudderSections.set(blade,shape);
 return shape;
}
function laserRudderContact(s,a,blade,angle,env,diagnostics){
 const shape=laserRudderShape(blade),cos=Math.cos(angle),sin=Math.sin(angle);
 const pivotZ=blade.z??0,rate=s.rudderRate||0;
 const local=p=>({x:blade.x+p.x*cos,y:p.y,z:pivotZ-p.x*sin});
 const contactAt=p=>{
  const point=local(p);
  // Differentiate the actual blade rotation around the hinge in boat axes.
  const motion=rate?{x:(point.z-pivotZ)*rate,y:0,z:-(point.x-blade.x)*rate}:undefined;
  return waterContact(s,point,env,motion);
 };
 const chord=bodyOffset(s,{x:cos,y:0,z:-sin}),span=bodyOffset(s,{x:0,y:1,z:0});
 const slope=(v,w)=>v.up-w.dx*(v.f*a.fx+v.r*a.rx)-w.dy*(v.f*a.fy+v.r*a.ry);
 const sections=shape.sections.map(section=>{
  const centre=contactAt(section);
  const dx=slope(chord,centre),dy=slope(span,centre);
  const depthAt=p=>centre.depth-dx*(p.x-section.x)-dy*(p.y-section.y);
  const allWet=section.points.every(p=>depthAt(p)>=0);
  const wet=allWet?section:bladePolygonArea(clipBladePolygon(section.points,depthAt));
  return {centre,contact:allWet?centre:wet.area?contactAt(wet):centre,
   areaFraction:wet.area/shape.area,area:section.area,wetArea:wet.area,span:wet.span??0};
 });
 return {sections,diagnostic:diagnostics?{
  outline:shape.outline.map(p=>bodyPoint(s,local(p))),geometryArea:shape.area,nominalArea:blade.area,
  root:bodyPoint(s,B.rudderPoint(blade,0,angle)),tip:bodyPoint(s,local(shape.outline.reduce((a,p)=>p.y<a.y?p:a)))
 }:undefined};
}
function rudderContacts(s,inputEnv){
 const c=s.gear?root.SailingGear.rudderModel(s,configFor(s)):configFor(s);
 if(c.id!=='laser')return null;
 const env={...environment(inputEnv),waveCurrent:s.seaState,waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile};
 const {geometry}=appendageBlade(s,axes(s.theta),c,c.waterBlades.rudder,s.rudder,{...env,forceDiagnostics:true},0,s.forces?.rudder);
 return geometry;
}
// The keel or centreboard turns the water it lifts on. The rudder behind it
// meets only part of the boat's leeway. In undisturbed flow a rudder amidships
// would push the stern to windward and give every boat lee helm.
function keelDownwash(s,model){
 const board=s.forces?.board;
 if(!model.keelDownwash||!(board?.wet>0)||!(board.axialFlow>.15))return 0;
 const angle=clamp(board.crossFlow/board.axialFlow,-.35,.35);
 return model.keelDownwash*angle*(1-board.stall)*Math.min(1,board.wet)*smooth(.15,.6,board.axialFlow);
}
// A blade that is swung quickly gets part of its lift at once. The rest builds
// up as the water passes the chord (R. T. Jones, NACA 681, aspect ratio 3).
// Returns the part of the angle of attack that has not yet become lift.
const LIFT_LAG={share:.283,rate:.540},STALL_ONSET=14*DEG;
function bladeLiftLag(sections,axis,blade,angle,dt,previous){
 let ahead=0,over=0;
 for(const {contact,areaFraction} of sections){
  const f=contact.relativeX*axis.a.fx+contact.relativeY*axis.a.fy,r=contact.relativeX*axis.a.rx+contact.relativeY*axis.a.ry,up=contact.relativeZ;
  ahead+=areaFraction*(axis.along.f*f+axis.along.r*r+axis.along.up*up);
  over+=areaFraction*(axis.across.f*f+axis.across.r*r+axis.across.up*up);
 }
 const wet=sections.reduce((sum,section)=>sum+section.areaFraction,0);
 if(!wet)return {flowAngle:null,lag:0};
 const fold=x=>x-PI*Math.round(x/PI);
 const flowAngle=fold(Math.atan2(over,ahead)+angle),old=previous?.flowAngle??flowAngle;
 const passed=2*Math.hypot(ahead,over)/wet*dt/blade.chord;
 const lag=(previous?.liftLag||0)*Math.exp(-LIFT_LAG.rate*passed)+LIFT_LAG.share*fold(flowAngle-old);
 // Attached flow cannot owe more lift than it can carry before it stalls.
 return {flowAngle,lag:clamp(lag,-STALL_ONSET,STALL_ONSET)};
}
function appendageBlade(s,a,model,blade,angle,env,dt,previous,waterInertia){
 const along=bodyOffset(s,{x:1,y:0,z:0}),across=bodyOffset(s,{x:0,y:0,z:1}),span=bodyOffset(s,{x:0,y:1,z:0});
 const verticalSpan=blade.root-blade.tip,band=verticalSpan/4,moment={roll:0,pitch:0,yaw:0};
 const rake=blade.rake??0;
 const stripSpan=rake?bodyOffset(s,{x:rake/verticalSpan*Math.cos(angle),y:1,z:-rake/verticalSpan*Math.sin(angle)}):span;
 const load={forward:0,side:0,vertical:0,power:0,speed:0,wet:0,alpha:0,stall:0,axialSpeed:0,axialFlow:0,crossFlow:0,steeringPressure:0,ventilation:0,profileDrag:0,inducedDrag:0,stallDrag:0};
 const laser=blade.steering&&model.id==='laser'
  ?laserRudderContact(s,a,model.waterBlades.rudder,angle,env,env.forceDiagnostics):null;
 const geometry=laser?.diagnostic;
 if(geometry)geometry.sections=[];
 let airSupply=0,wetSpan=0,wetCentre=0,wetAcceleration=0;
 const build=laser&&bladeLiftLag(laser.sections,{a,along,across},blade,angle,dt,previous),lagSlope=build?Math.tan(build.lag):0;
 // The player's steering setting on a sailing boat: the rudder grips harder.
 const grip=blade.steering?root.SailingPowerboat?.rudderGrip(model)??1:1;
 const downwash=blade.steering?keelDownwash(s,model):0,race=blade.steering?(model.propulsion?root.SailingFerry.race(s):s.gear?.engine?root.SailingGear.race(s):0):0;
 for(let i=0;i<4;i++){
  const fraction=(i+.5)/4;
  const section=laser?.sections[i];
  let contact,immersed,areaFraction;
  if(section){
   ({contact,areaFraction}=section);
   immersed=section.wetArea/section.area;
  }else{
   const p=blade.steering?B.rudderPoint(blade,fraction,angle):{x:blade.x,y:blade.root-fraction*verticalSpan,z:blade.z??0};
   contact=waterContact(s,p,env);
   const surfaceSpan=stripSpan.up-contact.dx*(stripSpan.f*a.fx+stripSpan.r*a.rx)-contact.dy*(stripSpan.f*a.fy+stripSpan.r*a.ry);
   immersed=clamp(.5+contact.depth/Math.max(.036,band*Math.abs(surfaceSpan)),0,1);
   areaFraction=immersed*(1+(blade.taper-1)*fraction)/(2*(1+blade.taper));
  }
  const trace=geometry?{centre:section.centre,contact,wetArea:section.wetArea,areaFraction}:null;
  if(trace)geometry.sections.push(trace);
  if(!immersed)continue;
  const p=contact.point;
  const f=contact.relativeX*a.fx+contact.relativeY*a.fy,r=contact.relativeX*a.rx+contact.relativeY*a.ry,up=contact.relativeZ;
  const own=along.f*f+along.r*r+along.up*up,u=own+race,v=across.f*f+across.r*r+across.up*up-downwash*own-lagSlope*u;
  const nearSurface=1-smooth(blade.chord*.35,blade.chord*1.5,contact.depth);
  // An outboard's leg drags air down with it when it comes in from a jump.
  const ventilation=Math.max((previous?.ventilation||0)*(.30+.70*nearSurface),blade.steering&&s.motor?.air||0);
  const force=foil(u,v,angle,blade.area*areaFraction*grip,model,ventilation,blade.steering);
  const forward=along.f*force.forward+across.f*force.side,side=along.r*force.forward+across.r*force.side,vertical=along.up*force.forward+across.up*force.side;
  const q=bodyOffset(s,p),m=forceMoment(s,p,forward,side);
  if(waterInertia){
   const length=section?.span??immersed*band;
   wetSpan+=length;wetCentre+=q.f*length;
   wetAcceleration+=(contact.waterAx*a.rx+contact.waterAy*a.ry)*length;
  }
  if(trace)Object.assign(trace,{u,v,force:{forward,side,vertical},alpha:force.alpha,stall:force.stall,ventilation,
   moment:{yaw:m.yaw,roll:m.roll+q.dHeel*vertical,pitch:m.pitch+q.dPitch*vertical}});
  moment.yaw+=m.yaw;moment.roll+=m.roll+q.dHeel*vertical;moment.pitch+=m.pitch+q.dPitch*vertical;
  load.forward+=forward;load.side+=side;load.vertical+=vertical;load.power+=force.power;load.wet+=areaFraction;
  load.profileDrag+=force.profileDrag??0;load.inducedDrag+=force.inducedDrag??0;load.stallDrag+=force.stallDrag??0;
  load.axialSpeed+=Math.abs(u)*areaFraction;load.speed+=force.speed*areaFraction;load.stall+=force.stall*areaFraction;load.alpha+=force.alpha*areaFraction;
  load.axialFlow+=u*areaFraction;load.crossFlow+=v*areaFraction;
  load.steeringPressure+=u*u*areaFraction*(1-.82*ventilation)*(1-.55*force.stall)*Math.abs(across.r);
  airSupply=Math.max(airSupply,immersed*nearSurface*force.stall*smooth(.65,2.1,force.speed));
 }
 if(load.wet>0){load.axialSpeed/=load.wet;load.speed/=load.wet;load.stall/=load.wet;load.axialFlow/=load.wet;load.crossFlow/=load.wet;load.alpha/=load.wet;}
 // Surface air spreads quickly under high incidence. Rewetting restores lift
 // over several steps, even after the pressure/immersion has improved.
 const air=previous?.ventilation||0;
 load.ventilation=air+(airSupply-air)*(1-Math.exp(-dt/(airSupply>air?.09:.37)));
 if(wetSpan>0){
  // Broadside added mass of a thin plate with an end correction for a short wet span.
  const normal=across.r*Math.cos(angle)+along.r*Math.sin(angle);
  const mass=model.waterDensity*PI*(blade.chord*.5)**2*wetSpan**2/(wetSpan+blade.chord*.5)*normal**2;
  addSwayWaterMass(waterInertia,mass,wetCentre/wetSpan,wetAcceleration/wetSpan);
 }
 if(build){load.flowAngle=build.flowAngle;load.liftLag=build.lag;}
 return {load,moment,geometry};
}
// Each soft rig sets the curvature of its control scale. Solver, replay and
// network values all stay in physical actuator travel, with linear wing trim.
function sheetFromTrim(trim,model){
 const t=clamp(trim,0,1);
 return t+(configFor(model).sheetCurve??0)*t*(1-t);
}
function trimFromSheet(sheet,model){
 const s=clamp(sheet,0,1);
 const curve=configFor(model).sheetCurve??0;
 if(!curve||s===0||s===1)return s;
 const b=1+curve;
 return 2*s/(b+Math.sqrt(b*b-4*curve*s));
}
// Pace player adjustments in displayed trim before converting to line travel.
// Both directions use the same fine control above 50%.
function limitSheetTravel(sheet,model,travel,dt,linear=false){
 if(!travel)return 0;
 const trim=linear?sheet:trimFromSheet(sheet,model);
 const looseRate=travel<0?.82:.58;
 const rate=looseRate+(.20-looseRate)*smooth(.35,.50,trim);
 const next=clamp(trim+Math.sign(travel)*rate*dt,0,1);
 const limit=(linear?next:sheetFromTrim(next,model))-sheet;
 return travel<0?Math.max(travel,limit):Math.min(travel,limit);
}
function advanceTrimLine(sheet,target,model,env,dt,rate=.56,linear=false){
 const time=clamp(env.controlRate??1,.35,2)*dt;
 const step=limitSheetTravel(sheet,model,clamp(target,0,1)-sheet,time,linear);
 return sheet+clamp(step,-rate*dt,rate*dt);
}
function boomLimit(sheet,model){
 const c=configFor(model);
 return c.boomMax+(c.boomMin-c.boomMax)*clamp(sheet,0,1);
}
function sheetRateFor(c,trim,fast,difficulty){
 if(trim<0&&fast)return c.sheetReleaseKeyRate??.5;
 if(trim<0&&difficulty!=='easy'&&c.sheetReleaseRate)return c.sheetReleaseRate;
 return fast?.5:c.sheetRate;
}
// A help on easy, not physics: when the Laser is pressed over, her sailor lets
// some sheet run by himself, and hauls it in again as she stands up. The racer's
// trimmer does the same with the gennaker sheet. He never hauls further than the
// player asks for. The player's own hand comes first: the help stops as soon as
// he takes the sheet, and stays away for a while after he has hauled in.
const HELP={from:30*DEG,until:25*DEG, // heel at which he eases, and at which that is enough
 most:.34,out:.62,wait:.6,home:.17,rest:2}; // as the racer's; the last three are choices
const asked=new WeakMap();
// `sheetRun` is above nought while the player lets the sheet run. The help keeps
// its place below: down to -1 the sailor has eased, and under that he rests.
function sailorEases(s,c,control,dt){
 const key=control.trimKey||0,goal=clamp(control.sheetTarget,0,1),before=asked.get(s);
 if(key)asked.delete(s);else asked.set(s,goal);
 let run=Math.min(0,s.sheetRun||0);
 if(key<0||s.capsized){if(run<0)s.sheetRun=0;return false;}
 const over=s.heel*(s.rig?.side||Math.sign(s.boom)||1);
 if((key>0||goal>before+1e-6)&&over>HELP.until)run=-1-HELP.rest;
 else if(run<=-1){run+=dt;if(run>-1)run=0;}
 else if(key>0)run=0;
 else if(over>HELP.from||run===-HELP.wait&&over>HELP.until)run=-HELP.wait;
 else if(run<0)run=Math.min(-.01,run+dt);
 s.sheetRun=run;
 if(!(run<0&&run>-1))return false;
 const out=run===-HELP.wait,home=run===-.01;
 if(!out&&s.sheet>goal)return false;
 const gap=(out?Math.min(s.sheet,Math.max(0,goal-HELP.most)):home?goal:s.sheet)-s.sheet;
 // Out fast, in slowly, and slower still while she leans. Both ends are soft.
 const rate=out?HELP.out:HELP.home*(1-smooth(12*DEG,HELP.until,over));
 s.sheet+=clamp(gap,-1,1)*Math.min(1,dt*Math.min(6,rate/Math.max(1e-9,Math.abs(gap))));
 if(home&&s.sheet>goal-.002)s.sheetRun=0;
 return true;
}
// A help on easy, not physics: the AC75's trimmer never holds the wing in a
// stall. He eases it until it draws and hauls on toward what the player asked
// for, kept in `sheetWish` while the sheet itself is further out. Whoever slacks
// gets the sheet at once, at the usual speed.
function trimmerHolds(s,c,control,env,dt){
 const key=control.trimKey||0;
 if(key<0||s.capsized||s.recovering||(control.difficulty??env.difficulty)!=='easy'||!Number.isFinite(control.sheetTarget)){s.sheetWish=null;return false;}
 const time=clamp(env.controlRate??1,.35,2)*dt,rate=sheetRateFor(c,1,control.trimFast,'easy');
 let wish=clamp(control.sheetTarget,0,1);
 if(key>0){const from=Math.max(s.sheetWish??s.sheet,s.sheet);wish=from+limitSheetTravel(from,c,rate*time,time);}
 s.sheetWish=wish;
 if(wish<s.sheet-1e-9)return false;
 const alpha=Math.abs(s.sail?.main?.alpha??0)/DEG;
 if(alpha>13)s.sheet=Math.max(0,s.sheet-Math.min(.3,(alpha-13)*.02)*time);
 else s.sheet+=limitSheetTravel(s.sheet,c,Math.min(wish-s.sheet,rate*time*Math.min(1,(13-alpha)/4)),time);
 s.sheetRun=Math.min(0,s.sheetRun||0);
 return true;
}
// Two blades as one for the books: forces added, the rest averaged.
function joinBlades(blades){
 const load={parts:blades.map(b=>b.load)},moment={roll:0,pitch:0,yaw:0};
 for(const key of Object.keys(blades[0].load)){
  const total=blades.reduce((sum,b)=>sum+b.load[key],0);
  load[key]=['forward','side','vertical','power','profileDrag','inducedDrag','stallDrag'].includes(key)?total:total/blades.length;
 }
 for(const b of blades)for(const axis of ['roll','pitch','yaw'])moment[axis]+=b.moment[axis];
 return {load,moment};
}
function updateSheet(s,c,control,env,dt){
 if(c.sheetTrimmer&&trimmerHolds(s,c,control,env,dt))return;
 if(c.sheetHelp&&(control.difficulty??env.difficulty)==='easy'&&Number.isFinite(control.sheetTarget)&&sailorEases(s,c,control,dt))return;
 if(Number.isFinite(control.sheetTarget)){
  const travel=clamp(control.sheetTarget,0,1)-s.sheet;
  // A tap eases a little. Keep easing and the crew lets the sheet run, fast
  // enough to spill a gust before the boat is past saving.
  s.sheetRun=control.trimKey<0&&control.sheetTarget<=0&&travel<0?(s.sheetRun||0)+dt:Math.min(0,s.sheetRun||0);
  const running=1+(c.sheetRunFactor??0)*smooth(.16,.50,s.sheetRun);
  const time=clamp(env.controlRate??1,.35,2)*dt*running;
  const rate=sheetRateFor(c,travel,control.trimFast,control.difficulty??env.difficulty);
  s.sheet+=limitSheetTravel(s.sheet,c,clamp(travel,-rate*time,rate*time),time);
  return;
 }
 const trim=clamp(control.trim||0,-1,1);
 const rate=sheetRateFor(c,trim,control.trimFast,control.difficulty??env.difficulty);
 s.sheet=clamp(s.sheet+trim*rate*clamp(env.controlRate??1,.35,2)*dt,0,1);
}
// The sheet only pulls toward the centre. It becomes taut outside its stop;
// a small bounded stretch and outward damping avoid snapping the rig on trim.
function sheetTorque(s,limit,c){
 const side=Math.sign(s.boom)||1,stretch=Math.max(0,Math.abs(s.boom)-limit);
 if(!stretch)return 0;
 const outward=Math.max(0,side*(s.boomRate||0));
 const damping=c.rigidWing?1:smooth(0,DEG,stretch);
 return -side*c.boomInertia*(120*stretch+15*outward*damping);
}
// A right input turns the bow to starboard while moving forward. The actual
// blade keeps its speed and travel limits on both difficulty settings.
function steeringDiagnostic(s,cg,ctrl,env,dt,blades,ledger,received=ctrl.steer||0){
 const a=axes(s.theta);
 const yawAtCg=({force,moment})=>moment.yaw-forceMoment(s,cg,force.x*a.fx+force.y*a.fy,force.x*a.rx+force.y*a.ry,force.z).yaw;
 const yawMoments=Object.fromEntries(Object.entries(ledger).map(([name,load])=>[name,yawAtCg(load)]));
 return {time:s.time,dt,received,effective:ctrl.steer||0,target:s.helmTarget||0,actual:s.rudder,maximum:s.helmMaximum??null,
  meanForward:s.steering?.meanForward??null,localForward:s.steering?.localForward??null,flowSign:s.helmFlowSign??1,
  sensitivity:env.controlSensitivity??1,controlRate:env.controlRate??1,difficulty:ctrl.difficulty??env.difficulty??'hard',
  recovery:s.recoveryState?.phase??null,ironsHelp:!!s.helmAssist?.active,foilTrim:!!s.foiling?.autopilot,
  cg:{...cg},omegaBefore:s.omega,verticalOmegaBefore:s.omega+s.heelRate*Math.sin(s.pitch),blades:blades.map(b=>({...b,yawAtCg:yawAtCg(b)})),
  yawMoments,yawExternal:Object.values(yawMoments).reduce((sum,value)=>sum+value,0),rudderRate:s.rudderRate??null,
  heading:wrap360(90-s.theta/DEG),sheet:s.sheet,boom:s.boom,crewSide:s.crewSide,heel:s.heel};
}
function finishSteeringDiagnostic(s,record,balance){
 if(!record)return;
 record.omegaAfter=s.omega;
 record.verticalOmegaAfter=s.omega+s.heelRate*Math.sin(s.pitch);
 record.angularAcceleration=(record.verticalOmegaAfter-record.verticalOmegaBefore)/record.dt;
 record.yawWater=balance?.yawWater??0;
 record.yawTotal=record.yawExternal+record.yawWater;
 s.forces.steering=record;
}
// With no steering input the helmsman first stops the turn, then keeps the
// boat on the heading she has settled on. He uses the same blade, travel and
// speed of hand as the player, and carries any weather helm on the tiller.
// A boat thrown far off by a broach gets a new course, not a haul back.
function steadyHelm(s,steer,forward,env,dt){
 // A heavy hull with slow steering gear needs small, early counter-helm.
 const gain=configFor(s).helmGain??1;
 // On the ferry the skipper has the ship while the bow thruster runs, with
 // the engine stopped or going astern. With the propeller ahead its race over
 // the rudder lets the helmsman meet a swing even at a crawl.
 const manoeuvring=Math.abs(s.gear?.engine?.bow||0)>.03||!!s.motor&&(Math.abs(s.motor.bow)>.03||s.motor.throttle<=0||s.motor.shaft<.1);
 if(manoeuvring||!env.helmHold||steer||s.capsized||s.recovering||forward<(s.motor?.05:.35)){s.helmCourse=null;s.helmTrim=0;s.helmSettleSeconds=0;s.helmTurn=null;return 0;}
 // A light boat answers the blade within a frame, a hand does not. Without
 // this delay the tiller of a planing Laser shook thirty times a second.
 const turn=s.helmTurn=gain<1?s.omega:(s.helmTurn??s.omega)+(s.omega-(s.helmTurn??s.omega))*-Math.expm1(-dt/.1);
 if(s.helmCourse!=null&&Math.abs(wrap(s.theta-s.helmCourse))>20*DEG){s.helmCourse=null;s.helmSettleSeconds=0;}
 s.helmTrim=s.helmTrim||0;
 if(s.helmCourse==null){
  s.helmSettleSeconds=(s.helmSettleSeconds||0)+dt;
  if(Math.abs(turn)>(gain<1?.5:1.5)*DEG&&s.helmSettleSeconds<1.5/gain){
   if(gain===1)s.helmTrim=clamp(s.helmTrim+1.6*turn*dt,-.7,.7);
   return clamp((s.motor?4.5:2.6)*turn+s.helmTrim,-1,1);
  }
  s.helmCourse=s.theta;
 }
 const error=wrap(s.theta-s.helmCourse);
 s.helmTrim=clamp(s.helmTrim+2.4*gain*gain*error*dt,-.8,.8);
 return clamp(4.5*gain*error+2.2*turn+s.helmTrim,-1,1);
}
function helmFlight(s,c){
 return c.kind==='foiler'?(1-smooth(.015,.30,s.foiling?.hullWetFraction??1))*smooth(-.05,.22,s.foiling?.clearance??-.2):0;
}
// How far the blade can be laid over at this speed.
function helmTravel(c,o){
 // A hand on a wheel or bars goes by the speed of the boat, not of the race.
 if(c.hand&&o.steer)return root.SailingPowerboat.travel(c,o.forward,o.motor);
 const travel=bladeTravel(c,o),more=c.hand?1:root.SailingPowerboat?.steerFactor(c,o.forward)??1;
 // The player's steering setting, short of laying a blade across the stream.
 return more===1?travel:Math.min(travel*more,Math.max(travel,root.SailingPowerboat?.lockOf(c)??60*DEG));
}
function bladeTravel(c,{steer,digital,easy,flight,speed,forward,heldSeconds,engine}){
 const waterborneMax=c.waterborneRudderMax??c.rudderMax;
 const flightMax=c.flightRudderMax??c.rudderMax;
 let flightTravel=flightMax;
 if(flight&&c.helmFlightFineTravel!=null){
  // A held key or a large analogue deflection makes the full travel
  // available. Short corrections retain the same authority in waves.
  const largeTurn=digital?smooth(.28,.70,heldSeconds):smooth(.65,1,Math.abs(steer));
  flightTravel=c.helmFlightFineTravel+(flightMax-c.helmFlightFineTravel)*largeTurn;
 }
 // Give the player extra blade travel to finish a slow turn after touching down.
 const slowMax=(easy?c.easySlowRudderMax:c.waterborneSlowRudderMax)??waterborneMax;
 const slowTravel=(1-flight)*(1-smooth(3.8,8.5,speed))*(slowMax-waterborneMax);
 const travel=waterborneMax+flight*(flightTravel-waterborneMax)+slowTravel;
 // In Hard, use the hull's way through the mean current for the progressive
 // helm travel. Water at an individual blade can change its force abruptly
 // without taking the selected travel away during a turn or wave passage.
 const given=travel*(c.helmMinimumFraction+(1-c.helmMinimumFraction)/(1+(forward/c.helmSpeedReference)**2));
 // In the harbour, under engine, the wheel goes all the way to its stops.
 if(!engine||!c.harbourRudderMax)return given;
 return given+(c.harbourRudderMax-given)*(1-smooth(1.5,3,Math.abs(forward)));
}
// The blade angle an analogue order between 0 and 1 gives her now.
function helmAngle(s,steer,env){
 const c=configFor(s),flight=helmFlight(s,c),flow=waterVelocity(s),easy=env.difficulty==='easy';
 const forward=(easy&&!c.hand?s.steering?.localForward:s.steering?.meanForward)??0;
 return Math.min(1,Math.pow(steer,1.25-.37*flight)*clamp(env.controlSensitivity??1,.35,1.8))*
  helmTravel(c,{steer,digital:false,easy,flight,speed:Math.hypot(s.vx-flow.x,s.vy-flow.y),forward,heldSeconds:0,motor:s.motor,engine:s.gear?.engine});
}
const helmLimit=(s,env)=>helmAngle(s,1,env);
// The order that holds a chosen blade angle, whatever her speed is.
function steerForHelm(s,angle,env){
 const wanted=Math.abs(angle);
 if(wanted>=helmLimit(s,env))return Math.sign(angle);
 let low=0,high=1;
 for(let i=0;i<14;i++){const middle=(low+high)/2;if(helmAngle(s,middle,env)<wanted)low=middle;else high=middle;}
 return Math.sign(angle)*(low+high)/2;
}
function updateHelm(s,controls,inputEnv,dt){
 const c=configFor(s),env=environment(inputEnv),a=axes(s.theta);
 const p={x:c.rudderX,y:c.rudderY??(c.deckY-c.rudderDepth*.62),z:0},flow=waterVelocity(s);
 const meanForward=(s.vx-flow.x)*a.fx+(s.vy-flow.y)*a.fy;
 let u=pointMotion(s,bodyOffset(s,p),a).f-flow.x*a.fx-flow.y*a.fy;
 if(c.waterBlades){
  const previous=s.forces?.rudder;
  if(previous?.wet>.04&&Number.isFinite(previous.axialFlow))u=previous.axialFlow;
  else{
   const blade=c.waterBlades.rudder;
   const stream=waterContact(s,B.rudderPoint(blade,.65,s.rudder),
    {...env,waveCurrent:s.seaState,waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile});
   const along=bodyOffset(s,{x:1,y:0,z:0});
   const f=stream.relativeX*a.fx+stream.relativeY*a.fy,r=stream.relativeX*a.rx+stream.relativeY*a.ry;
   u=along.f*f+along.r*r+along.up*stream.relativeZ;
  }
 }
 // A wave or a pitching stern can briefly reverse the blade's local flow.
 // Switch the controls only when the hull makes sustained way the other way
 // through the mean current. The blade still feels the instantaneous flow.
 const direction=meanForward < -c.helmReverseThreshold?-1:meanForward>c.helmForwardThreshold?1:0;
 if(s.helmFlowSign!==1&&s.helmFlowSign!==-1)s.helmFlowSign=direction||1;
 s.helmFlowChangeSeconds=direction&&direction!==s.helmFlowSign?(s.helmFlowChangeSeconds||0)+dt:0;
 if(s.helmFlowChangeSeconds>=.25){
  s.helmFlowSign=direction;
  s.helmFlowChangeSeconds=0;
 }
 // A ship's wheel stays the wheel. Going astern, wheel to starboard still lays
 // the rudder to starboard and pulls the stern that way, as when a car reverses.
 // That goes for a sailing yacht with a wheel too; a tiller boat keeps the
 // bow turning the way the key points.
 if(c.propulsion||c.wheel)s.helmFlowSign=1;
 const steer=clamp(controls.steer||0,-1,1),sign=Math.sign(steer),previousSign=Math.sign(s.steerIntent||0),digital=controls.steerDigital!==false;
 s.helmHoldSeconds=sign&&sign===previousSign?(s.helmHoldSeconds||0)+dt:sign?dt:0;s.steerIntent=steer;
 const sensitivity=clamp(env.controlSensitivity??1,.35,1.8),rate=clamp(env.controlRate??1,.35,2);
 const flight=helmFlight(s,c);
 const initial=c.helmInitialFraction+flight*((c.helmFlightInitialFraction??c.helmInitialFraction)-c.helmInitialFraction);
 const growth=c.helmGrowthSeconds+flight*((c.helmFlightGrowthSeconds??c.helmGrowthSeconds)-c.helmGrowthSeconds);
 const progressive=1-(1-initial)*Math.exp(-s.helmHoldSeconds/growth);
 const asked=digital?steer*progressive:sign*Math.pow(Math.abs(steer),1.25-.37*flight);
 const steady=steadyHelm(s,steer,meanForward,env,dt),demand=sign?asked:steady;
 const easy=(controls.difficulty??env.difficulty)==='easy',speed=Math.hypot(s.vx-flow.x,s.vy-flow.y);
 const available=helmTravel(c,{steer,digital,easy,flight,speed,forward:easy&&!c.hand?u:meanForward,heldSeconds:s.helmHoldSeconds,motor:s.motor,engine:s.gear?.engine});
 s.helmTarget=clamp(demand*(sign?sensitivity:1),-1,1)*available*s.helmFlowSign;
 s.helmMaximum=available;s.helmDigital=digital;
 s.rudder=move(s.rudder,s.helmTarget,(sign||steady?c.rudderRate:c.rudderCenterRate)*rate*(root.SailingPowerboat?.steerFactor(c,meanForward)??1)*dt);
 s.steering={mode:'rudder',input:steer,targetRudder:s.helmTarget,localForward:u,meanForward,flowSign:s.helmFlowSign};

 // Backing the sail is a separate, opt-in manoeuvre for getting out of irons.
 let gate=0,angle=PI;
 if(easy&&env.ironsHelp&&!s.capsized&&!s.recovering&&Math.abs(steer)>.08){
  const wind=windForState(s,env);
  angle=Math.abs(wind.twa??PI);
  if(wind.tws>.6)gate=(1-smooth(c.ironsSpeed*.45,c.ironsSpeed,speed))*(1-smooth(c.ironsAngle-12*DEG,c.ironsAngle,angle));
 }
 const level=gate?move(s.helmAssist?.level||0,gate,dt/.65):0,active=level>.025;
 s.helmAssist={active,level,backAngle:active?steer*Math.min(c.ironsBackAngle,boomLimit(s.sheet,c))*(1-smooth(15*DEG,30*DEG,angle)):0};
}
function backingBoomTorque(s,c){const h=s.helmAssist;if(!h?.active||Math.abs(s.wind?.twa||0)>30*DEG)return 0;return clamp((h.backAngle-s.boom)*c.boomInertia*20-s.boomRate*c.boomInertia*4,-c.mass*1.2,c.mass*1.2)*h.level;}
// The crew brings the boom over once the wind has come round to its side.
// Returns whether it crosses at full speed.
function startGybe(s,c,wind,limit,lively){
 const awa=wind.awa,side=Math.sign(s.boom),rig=s.rig;
 const hardBoom=lively&&!c.rigidWing&&wind.aws>1;
 const sternMargin=hardBoom?4*DEG:c.gybeHysteresis;
 // The wing can cross at an ordinary running trim, where the sheet stops
 // it well before the fixed opening used for a soft boom.
 const gybeOpening=c.rigidWing?clamp(.75*limit,5*DEG,35*DEG):(hardBoom?28:35)*DEG;
 const openEnough=Math.abs(s.boom)>gybeOpening;
 if(!s.capsized&&!s.recovering&&awa!=null&&Math.abs(awa)>120*DEG&&
   Math.abs(awa)<PI-sternMargin&&openEnough&&Math.sign(awa)===side&&!s.gybeTarget&&!s.gear?.preventer){
  s.gybeTarget=-side;s.gybeCount++;
  if(hardBoom){rig.gybeSide=-side;rig.gybeUntil=s.time+2.2;}
 }
 if(s.gybeTarget&&s.boom*s.gybeTarget>Math.min(.8*limit,42*DEG))s.gybeTarget=0;
 // The helmsman came back up before the boom went over: the wind is on the old
 // side again, so the crew stops hauling and lets the boom go back out. Without
 // this the cloth sail was held on the centreline with the sheet all out.
 if(s.gybeTarget&&s.boom*s.gybeTarget<=0&&awa!=null&&Math.sign(awa)===s.gybeTarget&&Math.abs(awa)<PI-Math.max(sternMargin,10*DEG))s.gybeTarget=0;
 return hardBoom;
}
// The sailor's hand on the boom, as long as the player holds a key: push -1
// puts it out to port, 1 to starboard. It is how a boat stuck head to wind is
// brought round. `boomPush` is what that boat's people can push with, in N; the
// hand is no further out than the boom and an arm reach, and it cannot follow a
// boom that already swings at a hand's speed. The sheet stops it as ever.
const HAND_REACH=1.5,HAND_SPEED=1.5;
function boomPushTorque(s,c,push){
 const side=Math.sign(push||0);
 if(!side||!c.boomPush||s.capsized||s.recovering)return 0;
 const arm=Math.min(.6*c.boomLength,HAND_REACH);
 return side*c.boomPush*arm*clamp(1-side*(s.boomRate||0)*arm/HAND_SPEED,0,1);
}
function updateBoom(s,c,sail,env,dt,lively,hand=0){
 const limit=s.gear?root.SailingGear.boomLimit(s,c,boomLimit(s.sheet,c)):boomLimit(s.sheet,c),rig=s.rig;
 const hardBoom=startGybe(s,c,sail.wind,limit,lively);
 const swing=hardBoom&&(rig.gybeUntil??0)>s.time;
 const main=sail.main??sail,oldRate=s.boomRate;
 const chordScale=main.chordScale??1,arm=(c.kind==='foiler'?2.4:.84)*chordScale;
 const airTorque=main.boomTorque??arm*(main.drive*Math.sin(s.boom)+main.sideForce*Math.cos(s.boom));
 const across=s.gybeTarget||0;
 // The old pressure on the belly collapses as air hits the back of the cloth.
 const attached=hardBoom&&airTorque*across<0?.30:1;
 const backPressure=c.gybeTorqueCoefficient+(swing&&c.kind==='foiler'?c.boomLength*.16:0);
 const gybeTorque=across*sail.qArea*backPressure*chordScale;
 const damping=c.boomDamping*(swing?(c.kind==='foiler'?.70:.46):1);
 const lineTorque=sheetTorque(s,limit,c);
 const torque=attached*airTorque+gybeTorque+backingBoomTorque(s,c)+hand+lineTorque
  -damping*oldRate+(root.SailingRecovery?.boomTorque(s,env)||0)+(s.gear?root.SailingGear.boomTorque(s,c):0);
 const rateLimit=c.boomSwingRate??5.5;
 const speed=clamp(oldRate+torque/c.boomInertia*dt,-rateLimit,rateLimit);
 const boomMax=s.gear?root.SailingGear.boomStop(s,c):c.boomMax,stop=Math.min(boomMax,limit+5*DEG);
 let stopTorque=0;
 if(c.rigidWing){
  // The rigid wing retains its own rotation stops and flap actuator.
  const next=s.boom+speed*dt;
  s.boom=clamp(next,-stop,stop);
  s.boomRate=next!==s.boom&&speed*next>0?0:speed;
 }else{
  // Limit angular velocity at the moving stop. Releasing the line cannot
  // accelerate the boom outwards. A haul that takes up slack moves it with
  // the stop, so the actual rotation also reaches the sectional wind model.
  // A restored position may already be outside the current stop. Bring it
  // back at the rig's maximum rotation speed instead of jumping in one tick.
  s.boomRate=clamp(clamp(speed,(-stop-s.boom)/dt,(stop-s.boom)/dt),-rateLimit,rateLimit);
  s.boom+=s.boomRate*dt;
  stopTorque=c.boomInertia*(s.boomRate-speed)/dt;
  const lineMoment=Math.abs(lineTorque+(stop<boomMax?stopTorque:0));
  s.sheetLoad={limit,stop,taut:lineMoment>1e-6,momentNm:lineMoment,mechanicalStop:stop===c.boomMax&&stopTorque!==0};
 }
 rig.gybeImpact=(rig.gybeImpact??0)*Math.exp(-dt/.30);
 if(swing&&rig.gybeSide&&s.boom*rig.gybeSide>=limit&&speed*rig.gybeSide>.36){
  rig.gybeImpact=Math.max(rig.gybeImpact,smooth(.36,2.3,Math.abs(speed)));
  rig.gybeSide=0;
 }
 // Report the joint reaction for telemetry. integrateMass transports the
 // boom momentum internally; the aerodynamic moment is applied at the sail.
 const reaction=-c.boomInertia*(s.boomRate-oldRate)/dt;
 return {torque:torque+stopTorque,reaction,limit};
}
// The Laser's sail is cloth on a mast, a boom and ropes. It moves the boom
// itself, and in a gybe the sailor takes the sheet and pulls: HAUL is about
// 200 N in the middle of the boom (estimate). On the Racer one man pulls 400 N in a
// tackle of four parts that loses a third, 3.7 m from the mast (estimate), as long
// as the boom does not outrun his hands.
const HAUL=280;
function sailCloth(s,c,env,dt,lively,hand=0){
 const wind=windForState(s,env),limit=s.gear?root.SailingGear.boomLimit(s,c,boomLimit(s.sheet,c)):boomLimit(s.sheet,c),rig=s.rig,oldRate=s.boomRate;
 const hardBoom=startGybe(s,c,wind,limit,lively),across=s.gybeTarget||0;
 // Cloth can stay full for some seconds by the lee, so the clock starts as the boom comes over.
 if(rig.gybeSide*s.boom<0)rig.gybeUntil=s.time+2.2;
 // In still air there is no gybe to help: with .4 m/s over the deck he lets the boom be.
 const hands=c.gybeHaul?c.gybeHaul*(1-smooth(1,2.4,across*s.boomRate)):HAUL,haul=across*s.boom<0?across*hands*smooth(.4,1.5,wind.aws):0;
 const {sail,moment}=root.SailingCloth.sail(s,c,env,dt,haul+backingBoomTorque(s,c)+hand+(root.SailingRecovery?.boomTorque(s,env)||0),wind);
 withExtra(sail,s,c,env);
 rig.gybeImpact=(rig.gybeImpact??0)*Math.exp(-dt/.30);
 // The sheet catches the boom on the new side at the speed it came with.
 if(hardBoom&&rig.gybeUntil>s.time&&rig.gybeSide*s.boom>0&&moment>0){rig.gybeImpact=Math.max(rig.gybeImpact,smooth(.36,2.3,Math.abs(oldRate)));rig.gybeSide=0;}
 return {sail,boom:{torque:moment,reaction:-c.boomInertia*(s.boomRate-oldRate)/dt,limit}};
}
function refresh(s,env){if(configFor(s).kind==='foiler'&&root.FoilingPhysics)return root.FoilingPhysics.refresh(s,env);s.sail=aero(s,env);s.wind=s.sail.wind;s.speed=Math.hypot(s.vx,s.vy);return s;}
function createState(overrides,inputEnv){
 if(configFor(overrides?.boatId||inputEnv?.boatId).kind==='foiler'){if(!root.FoilingPhysics)throw Error('Foilmodellen er ikke indlæst.');return root.FoilingPhysics.createState(overrides,inputEnv);}
 const env=environment(inputEnv),o=overrides||{},boatId=B.get(o.boatId||env.boatId).id,c=configFor(boatId),theta=(90-env.direction)*DEG-90*DEG,sheet=.35,boom=boomLimit(sheet,c),a=axes(theta),pose=env.crewPose??2;
 const way=c.kind==='motor'?0:1.5;
 const s=Object.assign({boatId,x:0,y:0,vx:way*a.fx,vy:way*a.fy,theta,omega:0,heel:0,heelRate:0,pitch:0,pitchRate:0,heave:0,heaveVelocity:0,rudder:0,sheet,boom,boomRate:0,crewPose:pose,crewPoseBlend:pose,crewSide:-1,crewSideBlend:-1,crewSwim:0,time:0,capsized:false,recovering:false,recovery:0,cockpitWet:0,seaState:seaTarget(env),gybeTarget:0,gybeCount:0,tackCount:0,lastTackSide:0,waterX:0,waterY:0,forces:{}},o);
 const wind=windForState(s,env);
 if(o.crew!=null){s.crewSide=Math.sign(o.crew);s.crewSideBlend=s.crewSide;}
 if(env.difficulty==='easy'&&o.crew==null&&o.crewSide==null)s.crewSide=windwardCrewSide(wind)||s.crewSide;
 if(o.crewSideBlend==null)s.crewSideBlend=s.crewSide;
 if(o.boom==null){
  const from=wind.awa??0,side=Math.abs(from)>7*DEG&&Math.abs(from)<175*DEG?Math.sign(from):Math.sign(s.crewSide)||-1;
  s.boom=-side*Math.min(boomLimit(s.sheet,c),Math.abs(from));
 }
 advanceWaveProfile(s,env);updateCrew(s,{crewPose:s.crewPose}, {...env,autoBalance:false},0);
 if(o.heave==null)s.heave=equilibriumHeave(s,env);s.hydro=hydrostatics(s,env);s.massMotion=null;refresh(s,env);return s;
}
function updateCruiserSail(s,controls,env,c,dt){
 const sails=c.extraSails,usual=sails[sails.length-1];
 const sp=s.spinnaker||(s.spinnaker={type:usual,hoist:0,fill:0,luff:0,side:-1,sideBlend:-1,unsafe:0,phase:'down'});
 const easy=(controls.difficulty??env.difficulty)==='easy';
 const choice=controls.downwindType==null?usual:sails.includes(controls.downwindType)?controls.downwindType:null;
 const selected=s.capsized||s.recovering?null:typeof controls.spinnaker==='boolean'
  ?(controls.spinnaker?choice:null):(sp.selected??(sp.requested?sp.type:null));
 const wasDown=sp.hoist===0;
 if(wasDown){
  // The racer has one such sail. The crew takes its sheet again at each hoist.
  if(selected&&s.cruiserRig&&(sp.type!==selected||c.racingYacht))s.cruiserRig.extraSheet=null;
  if(selected&&sp.type!==selected){sp.type=selected;sp.fill=0;sp.luff=0;}
  sp.dousing=false;
 }
 const profile=B.extraSailProfile(c,sp.type),asymmetric=sp.type!=='spinnaker';
 const {speed,awa,angle,trueSpeed}=cruiserSailWind(s,c,env,sp);
 const tooStrong=speed>profile.maxWind||trueSpeed>(profile.maxTrueWind??Infinity);
 const wait=speed<.65||trueSpeed<.65?'wind':tooStrong?'strong':angle<profile.open*DEG?'course':null;
 const wantedHere=selected===sp.type;
 if(!easy)sp.dousing=false;
 const holding=wantedHere&&sp.requested&&!wasDown&&!sp.dousing;
 // A sail whose sheet has to be let run again and again is too much for her.
 const pressed=profile.maxHeel&&Math.abs(wrap(s.heel))>profile.maxHeel*DEG||sp.run>0;
 const unsafe=tooStrong||pressed||angle<profile.close*DEG||trueSpeed<.4;
 // A crew laid over again and again takes it down, even if she comes up for a
 // moment between the waves: the count forgets at the rate it grows.
 sp.unsafe=easy&&holding?(unsafe?(sp.unsafe||0)+dt:Math.max(0,(sp.unsafe||0)-dt)):0;
 if(sp.unsafe>=4)sp.dousing=true;
 sp.requested=Boolean(wantedHere&&!sp.dousing&&(!easy||holding||!wait));
 sp.selected=selected;
 sp.waitingFor=easy&&wantedHere&&!sp.requested?wait:null;
 sp.hoist=move(sp.hoist,sp.requested?1:0,dt/(c.extraHoistSeconds??4));

 // The asymmetric sails set to leeward, with a deadband on a dead run. Once
 // set, a gennaker goes over only when the wind has been clearly on the other
 // side for more than half a second: where the sail flies, the roll and pitch
 // of a light boat in waves swing the wind across for a moment, and the sail
 // used to flip with it for a frame or two.
 if(speed>.5&&Math.abs(Math.sin(awa))>.08){
  if(asymmetric){const lee=-Math.sign(awa);sp.other=lee!==sp.side&&Math.abs(Math.sin(awa))>.25?(sp.other||0)+dt:0;if(lee!==sp.side&&(wasDown||sp.other>.6)){sp.side=lee;sp.other=0;}}
  else if(angle>100*DEG&&angle<165*DEG)sp.side=Math.sign(awa);
 }
 if(wasDown&&asymmetric)sp.sideBlend=sp.side;
 else sp.sideBlend+=(sp.side-sp.sideBlend)*(1-Math.exp(-dt/1.5));
 const swing=B.cruiserSailSwing(sp.type,angle,asymmetric?sp.side:-sp.side);
 sp.swing=wasDown||sp.swing==null?swing:sp.swing+(swing-sp.swing)*(1-Math.exp(-dt/1.1));

 // The crew tends the sheet until the sailor takes it. The best length follows
 // the wind: too long and the luff curls, too short and the flow separates.
 const manualSheet=s.cruiserRig?.extraSheet,ideal=B.cruiserSailSheet(sp.type,angle,c);
 // Pressed over, the trimmer lets the luff curl to spill wind. The racer's lets
 // the whole sheet run, on easy when he sees her going, on hard when the sailor
 // eases, and hauls in again when she has stood up. Held in a strong gust she broaches.
 const over=asymmetric?s.heel*sp.side:0;
 let spill=c.racingYacht&&!easy?0:(easy&&profile.spill||.20)*smooth((easy&&profile.spillFrom||15)*DEG,(easy&&profile.spillTo||28)*DEG,over),rate=.30;
 if(c.racingYacht&&asymmetric){
  const word=easy?over>30*DEG:over>20*DEG&&(controls.trimKey<0||controls.sheetTarget<s.sheet-.02);
  sp.run=word?1.5:over>25*DEG&&sp.run>0?sp.run:Math.max(0,(sp.run||0)-dt);
  if(sp.run>0){spill=.34;rate=.62;}
 }
 sp.ideal=ideal;
 sp.sheet=manualSheet??(wasDown||sp.sheet==null?ideal:move(sp.sheet,Math.max(.05,ideal-spill),rate*dt));
 const selectedSheet=sp.sheet,eased=ideal-selectedSheet,hauled=selectedSheet-ideal;
 const retainedTension=manualSheet==null?1:smooth(0,.10,selectedSheet);
 const trim=retainedTension*(1-.80*smooth(.09,.34,eased))*(1-.42*smooth(.10,.60,hauled));
 sp.stall=smooth(.08,.42,hauled);
 const shadow=1-profile.shadowLoss*smooth(profile.shadow*DEG,178*DEG,angle);
 // During a gybe the cloth briefly collapses as the clew crosses the bow.
 const settled=smooth(.12,.76,sp.side*sp.sideBlend);
 const angleSupport=smooth(profile.close*DEG,profile.full*DEG,angle);
 const support=angleSupport*trim*shadow*settled;
 // It goes up as a narrow streamer in the lee of the mainsail and opens near
 // the masthead. Before lowering, the crew lets the sheet run.
 const opened=sp.requested?smooth(.50,.94,sp.hoist):0;
 // A collapsed sail wraps on itself and needs a clearly better angle to refill.
 const held=sp.collapsed?.22:1;
 // The wind lifts the cloth once its pressure outweighs it: light spinnaker
 // nylon weighs about 45 g per square metre, .44 Pa.
 const pressure=.5*c.airDensity*speed**2,filled=pressure/Math.hypot(pressure,.44);
 const fill=sp.hoist*support*opened*held*filled,filledBefore=sp.fill;
 const timeConstant=fill>=sp.fill?.80:.38;
 sp.fill=sp.hoist>0?sp.fill+(fill-sp.fill)*(1-Math.exp(-dt/timeConstant)):0;
 const opening=Math.max(0,sp.fill-filledBefore)/dt*smooth(.35,.8,sp.fill);
 sp.snatch=move(sp.snatch??0,Math.min(.45,opening*.75),dt*(opening*.75>(sp.snatch??0)?4:.9));
 // A modest trim or shadow loss reduces drive without making a loaded sail
 // flog. Luffing builds when the sail is too close to the wind or loses tension.
 const slack=smooth(.10,.32,eased),blanketed=smooth(.22,.65,1-shadow);
 const luff=Math.max(1-retainedTension,1-angleSupport*settled,.84*slack,.72*blanketed)*smooth(.25,2,speed);
 if(luff>.76)sp.collapsed=true;else if(luff<.46)sp.collapsed=false;
 // The windward edge folds first and warns the sailor before the collapse.
 sp.curl=sp.hoist>0?(sp.curl??0)+(smooth(.04,.16,eased)*(1-smooth(.5,.9,luff))-(sp.curl??0))*(1-Math.exp(-dt/.35)):0;
 sp.luff=sp.hoist>0?(sp.luff??0)+(luff-(sp.luff??0))*(1-Math.exp(-dt/.27)):0;
 const curl=sp.type==='code0'?.007:sp.type==='gennaker'?.012:.048;
 const loose=sp.type==='code0'?.10:sp.type==='gennaker'?.145:.19;
 const flutter=sp.hoist*smooth(.65,9,speed)*(curl+loose*smooth(.30,.93,sp.luff));
 sp.flutter=sp.hoist>0?(sp.flutter??0)+(flutter-(sp.flutter??0))*(1-Math.exp(-dt/.28)):0;
 sp.phase=sp.requested?(sp.hoist>=.999?'up':'raising'):sp.hoist>0?'lowering':sp.waitingFor?'waiting':'down';
}
// Water entry of the main. Use two points across each of three strips so
// the leech can touch before the mast. Drag opposes relative normal flow.
// Limit the impulse by the effective translating/rotating mass of the boat.
function immersedMain(s,c,env,main,h){
 if(!main||s.recovering||Math.max(Math.abs(wrap(s.heel)),Math.abs(wrap(s.pitch)))<45*DEG)return null;
 const a=axes(s.theta),sin=Math.sin(s.boom),cos=Math.cos(s.boom);
 const n=bodyOffset(s,{x:sin,y:0,z:cos}),nx=n.f*a.fx+n.r*a.rx,ny=n.f*a.fy+n.r*a.ry;
 const area=main.area??c.mainArea??c.sailArea,span=c.sailLuff*(main.luffScale??1);
 const chord=c.boomLength*(main.chordScale??1),density=c.waterDensity;
 const result={area:0,forward:0,side:0,vertical:0,roll:0,pitch:0,yaw:0,power:0};
 for(let i=0;i<3;i++){
  const u=(i+.5)/3,share=(1-u)/3;
  for(const fraction of [.25,.75]){
   const arm=chord*(1-u)*fraction;
   const p={x:c.mastX-arm*cos,y:c.boomY+u*span,z:arm*sin};
   const q=bodyOffset(s,p),wp=bodyPoint(s,p),water=waveAt(wp.x,wp.y,s.time,env,Math.max(0,-wp.z));
   const wet=smooth(-.035,.13,water.height-wp.z);
   if(wet<=0)continue;
   const v=pointMotion(s,q,a),flow=waterVelocity(s,water);
   const speed=(v.x-flow.x)*nx+(v.y-flow.y)*ny+(v.z-flow.z)*n.up+arm*(s.boomRate||0);
   // Use surface crossing for spray, local particle flow for drag.
   const closing=water.velocity+water.dx*v.x+water.dy*v.y-v.z;
   if(wp.z>water.height-.17&&closing>.4&&closing>(result.entry?.closing||0)){
    result.entry={x:wp.x,y:wp.y,height:water.height,depth:water.height-wp.z,closing,
     waterX:flow.x,waterY:flow.y,relativeX:v.x-flow.x,relativeY:v.y-flow.y};
   }
   const m=forceMoment(s,p,n.f,n.r,n.up),dA=area*share*wet;
   const invMass=1/c.mass+m.roll*m.roll/c.rollInertia+m.pitch*m.pitch/c.pitchInertia+m.yaw*m.yaw/c.yawInertia;
   const drag=.5*density*dA*Math.abs(speed)*(c.rigidWing?1.05:.68);
   const force=-drag*speed/(1+drag*h*invMass/share);
   result.area+=dA;result.power+=force*speed;
   result.forward+=force*n.f;result.side+=force*n.r;result.vertical+=force*n.up;
   result.roll+=force*m.roll;result.pitch+=force*m.pitch;result.yaw+=force*m.yaw;
  }
 }
 return result.area>0?result:null;
}
// Wind on the bottom of a heeled boat. Upright topsides are part of the
// tuned sailing balance; this is only the area that heel lifts into the air.
function bottomWindage(s,c,a,env){
 const lift=Math.sin(s.heel),area=.62*c.length*c.beam*smooth(42*DEG,75*DEG,Math.abs(wrap(s.heel)))*Math.abs(lift);
 if(area<.01)return null;
 const point={x:-.03*c.length,y:c.deckY-.5*c.hullDepth,z:-Math.sign(lift)*c.beam*.27},air=sailAirAt(s,env,point);
 const across=air.x*a.rx+air.y*a.ry,force=.5*c.airDensity*1.1*area*Math.abs(across)*across;
 return {side:force,...forceMoment(s,point,0,force)};
}
// A dinghy on her side is a blunt thing to push: water stands against the edge of
// her deck, the open cockpit and, going astern, the flat transom. Her sailor is in
// the water too, and he is half of all the weight there is to stop. The shares and
// his .22 m2 are estimates. He lets go of what his hands cannot hold, some 600 N.
function lyingDrag(s,c,a,env,hydro){
 const lying=smooth(45*DEG,70*DEG,Math.abs(wrap(s.heel))),adrift=clamp(s.crewSwim||0,0,1)*hydro.crewWet;
 if(s.recovering||!lying&&!adrift)return null;
 const total={forward:0,side:0,roll:0,pitch:0,yaw:0};
 const add=(p,forward,side)=>{
  const m=forceMoment(s,p,forward,side);
  total.forward+=forward;total.side+=side;total.roll+=m.roll;total.pitch+=m.pitch;total.yaw+=m.yaw;
 };
 if(lying){
  const p={x:-.08*c.length,y:.7*c.deckY,z:(Math.sign(wrap(s.heel))||1)*c.beam*.3},w=waterContact(s,p,env);
  const u=w.relativeX*a.fx+w.relativeY*a.fy,area=1.4*hydro.submergedVolume/c.length;
  add(p,-.5*c.waterDensity*(u<0?1:.6)*area*lying*u*Math.abs(u),0);
 }
 if(adrift){
  const p=(s.crewJoints||B.crewPoseAt(s)).cg,w=waterContact(s,p,env),speed=Math.hypot(w.relativeX,w.relativeY);
  const hold=Math.min(.5*c.waterDensity*.22*speed*speed,600)*adrift/Math.max(.01,speed);
  add(p,-hold*(w.relativeX*a.fx+w.relativeY*a.fy),-hold*(w.relativeX*a.rx+w.relativeY*a.ry));
 }
 return total;
}
function together(a,b){
 if(!a||!b)return a??b;
 const sum={...b};for(const key of ['forward','side','roll','pitch','yaw'])sum[key]+=a[key];
 return sum;
}
// A keelboat with her rail under drags deck, coaming and winches through the
// water, and the lopsided hull steers her up into the wind. The rudder has to
// hold her; when it lifts out, she broaches.
function knockdownLoad(s,c,a,env){
 const heel=wrap(s.heel),amount=smooth(47*DEG,64*DEG,Math.abs(heel));
 if(!c.railDragArea||amount<=0)return null;
 const side=Math.sign(heel),rail={x:-.08*c.length,y:c.deckY,z:side*c.beam*.36};
 const contact=waterContact(s,rail,env),u=contact.relativeX*a.fx+contact.relativeY*a.fy;
 const pressure=.5*c.waterDensity*u*Math.abs(u),wet=smooth(-.10,.35,contact.depth);
 const drag=-pressure*c.railDragArea*amount*wet,moment=forceMoment(s,rail,drag,0);
 return {forward:drag,roll:moment.roll,pitch:moment.pitch,
  yaw:moment.yaw+side*pressure*c.broachYaw*c.length**3*amount};
}
// The lightest craft, struck by something heavy, fly off faster than they ever
// sail. The water then brakes them so hard that a sixtieth of a second is too
// long to reckon with one force, and the speeds would grow without end.
const HURLED={laser:12,optimist:7,skiff:16,'29er':15,windsurfer:20};
function step(s,controls,inputEnv,dt){
 // Rolled right round she is on her way up again, and her heel begins afresh.
 if(Math.abs(s.heel)>1.5*PI)s.heel-=Math.sign(s.heel)*2*PI;
 if(Math.abs(s.pitch)>1.5*PI)s.pitch-=Math.sign(s.pitch)*2*PI;
 const parts=configFor(s).stepParts??1;
 if(parts===1||dt===0)return stepOnce(s,controls,inputEnv,dt);
 // A very light hull with deep blades: at speed the water on a blade turns her
 // faster than one step of the game can follow, so each step is taken in parts.
 const whole=dt==null?configFor(s).fixedDt:Math.max(0,Math.min(dt,.05));
 for(let i=0;i<parts;i++)stepOnce(s,controls,inputEnv,whole/parts);
 return s;
}
function stepOnce(s,controls,inputEnv,dt){
 if(configFor(s).kind==='foiler')return root.FoilingPhysics.step(s,controls,inputEnv,dt);
 const hurled=HURLED[s.boatId];
 // How fast she goes, and how fast her ends go round.
 if(hurled&&!(dt<=.005)&&s.vx*s.vx+s.vy*s.vy+(s.heaveVelocity||0)**2+6*(s.omega*s.omega+s.heelRate*s.heelRate+(s.pitchRate||0)**2)>hurled*hurled){
  const whole=dt==null?configFor(s).fixedDt:Math.max(0,Math.min(dt,.05)),n=Math.ceil(whole*240-1e-9);
  for(let i=0;i<n;i++)step(s,controls,inputEnv,whole/n);
  return s;
 }
 const env=environment(inputEnv),c=configFor(s),rescueActive=!!root.SailingRecovery?.active(s),h=dt==null?c.fixedDt:Math.max(0,Math.min(dt,.05));if(h===0)return s;
 let ctrl=rescueActive?{steer:0,trim:0,crewPose:1,crew:0}:c.kind==='motor'?{...controls}:controls||{};
 if(s.gear||controls?.gear)ctrl=root.SailingGear.prepare(s,c,env,h,ctrl,controls?.gear,rescueActive);
 s.time+=h;advanceSea(s,env,h);
 if(c.kind==='motor'){
  // The bridge stays manned. There is no sheet, sail or live ballast to work.
  engineRoom(c).prepare(s,c,s.gear?{...controls,motor:ctrl.motor}:controls,h);
  Object.assign(ctrl,{trim:0,sheetTarget:undefined,crewPose:1,crewInput:undefined,crew:0,foreAft:0,rig:undefined});
 }
 updateSheet(s,c,s.capsizeMotion&&env.autoRecovery!==false?{sheetTarget:0,trimFast:true}:ctrl,env,h);
 const previousRudder=s.rudder;
 if(rescueActive){s.rudder=move(s.rudder,0,h*c.rudderCenterRate);s.helmTarget=0;}else updateHelm(s,ctrl,env,h);
 if(c.id==='laser')s.rudderRate=(s.rudder-previousRudder)/h;
 const lively=(ctrl.difficulty??env.difficulty)!=='easy'&&!rescueActive&&!s.capsized;
 updateRig(s,c,h,lively);
 updateSailSet(s,c,ctrl.rig,h);
 // The racer carries no extra-sail state until her gennaker is first called for.
 const extra=c.extraSails&&(c.id==='yacht'||ctrl.spinnaker||s.spinnaker);
 if(c.id==='yacht'||extra||ctrl.rig?.reef||s.cruiserRig||(c.jibArea&&Number.isFinite(ctrl.rig?.jibSheet)))updateSoftRig(s,ctrl,env,h);
 if(extra)updateCruiserSail(s,ctrl,env,c,h);
 const hand=boomPushTorque(s,c,ctrl.boomPush),oldBoomRate=s.boomRate,beforeCrew=(s.crewJoints||B.crewPoseAt(s)).segments;
 if(c.jibArea&&!c.cloth&&(hand||s.jibFree))s.jibFree=move(s.jibFree||0,ctrl.boomPush?1:0,h/.4);
 const net=c.cloth?sailCloth(s,c,{...env,waveCurrent:s.seaState,waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile},h,lively,hand):null;
 let sail=net?net.sail:aero(s,env);const awa=sail.wind.awa;
 const boom=net?net.boom:updateBoom(s,c,sail,env,h,lively,hand);
 backJib(s,c,ctrl,awa,h);
 if(awa!=null&&Math.abs(awa)<100*DEG&&Math.abs(awa)>12*DEG){const side=Math.sign(awa);if(s.lastTackSide&&side!==s.lastTackSide&&Math.abs(awa)<60*DEG)s.tackCount++;s.lastTackSide=side;}
 updateCrew(s,ctrl,env,h,sail);
 if(!net)sail=aero(s,env);
 const a=axes(s.theta),wetEnv={...env,waveCurrent:s.seaState,waveCurrentRate:s.seaStateRate||0,waveProfile:s.waveProfile};
 const waterInertia=c.id==='laser'?{attached:c.attachedSwayFlow??1,sway:0,firstMoment:0,secondMoment:0,incidentSway:0,incidentFirstMoment:0}:null;
 const boardModel=s.gear?root.SailingGear.boardModel(s,c):c,rudderModel=c.vee?root.SailingPowerboat.blades(s,c):s.gear?root.SailingGear.rudderModel(s,c):c;
 const blades={board:boardModel.waterBlades.board,rudder:rudderModel.waterBlades.rudder},offsets=c.rudderOffsets??[0];
 // A multihull has a board, or its hull acting as one, on each side.
 const boardAt=c.boardOffsets??ONE_HULL;
 const boards=boardAt.map(z=>appendageBlade(s,a,boardModel,boardAt.length>1?{...blades.board,z,area:blades.board.area/boardAt.length}:blades.board,0,wetEnv,h,s.forces?.board?.parts?.[boardAt.indexOf(z)]??s.forces?.board,waterInertia));
 const {load:board,moment:bMoment}=boards.length>1?joinBlades(boards):boards[0];
 const rudders=offsets.map((z,i)=>{
  const blade={...blades.rudder,z,area:blades.rudder.area/offsets.length};
  const prior=s.forces?.rudder?.parts?.[i]??s.forces?.rudder;
  return appendageBlade(s,a,rudderModel,blade,s.rudder,wetEnv,h,prior,waterInertia);
 });
 const rudder={parts:rudders.map(({load,moment,geometry},i)=>({...load,geometry,x:blades.rudder.x,z:offsets[i],area:blades.rudder.area/offsets.length,wetArea:load.wet*blades.rudder.area/offsets.length,moment}))};
 for(const key of Object.keys(rudders[0].load)){
  const total=rudders.reduce((sum,r)=>sum+r.load[key],0);
  rudder[key]=['forward','side','vertical','power','profileDrag','inducedDrag','stallDrag'].includes(key)?total:total/offsets.length;
 }
 const rMoment={roll:0,pitch:0,yaw:0};
 for(const {moment} of rudders)for(const axis of ['roll','pitch','yaw'])rMoment[axis]+=moment[axis];
 const hydro=hydrostatics(s,env),wetRig=hydro.rigWet;
 const cloth=immersedMain(s,c,wetEnv,sail.main,h);
 if(cloth)hydro.immersedMain=cloth;
 const planing=c.planing?planingLoad(s,c,a,wetEnv,hydro):c.vee?(c.sailboard?root.SailingBoard:root.SailingPowerboat).hull(s,c,a,wetEnv,h,hydro):null,planingLift=planing?.lift??0,planingDrag=planing?.drag??0;
 const planingSurge=planing?.surge??0,planingSide=planing?.side??0,planingMoment=planing?.moment??{roll:0,pitch:0,yaw:0};
 const dynamicSupport=clamp(planingLift/(hydro.buoyancy+planingLift||1),0,.72);
 const resistance=hullResistance(s,c,a,wetEnv,wetRig,dynamicSupport,waterInertia),hullF=resistance.f,hullR=resistance.r;
 const way=s.steering?.meanForward??s.vx*a.fx+s.vy*a.fy;
 const mastExposure=c.mastDragArea&&sail.wind.tws>.6
  ?(1-smooth(.78,1.30,Math.abs(way)))*(1-smooth(28*DEG,42*DEG,Math.abs(sail.wind.awa??PI)))*smooth(.25,.75,sail.main.luff):0;
 const mast=mastExposure?mastWindage(s,c,a,env,wetRig,mastExposure):null;
 const topside=c.kind==='motor'?null:hullWindage(s,c,a,env);
 const bottom=bottomWindage(s,c,a,env),rail=c.wings?together(lyingDrag(s,c,a,wetEnv,hydro),root.SailingSkiff.inWater(s,c,a,wetEnv)):c.crewSlipAngle?lyingDrag(s,c,a,wetEnv,hydro):knockdownLoad(s,c,a,wetEnv);
 const engine=c.kind==='motor'?engineRoom(c).forces(s,c,a,{awx:(sail.wind.vx||0)-s.vx,awy:(sail.wind.vy||0)-s.vy},root.SailPhysics,wetEnv,h):null;
 const geared=s.gear?root.SailingGear.load(s,c,a,env,h,engine):engine;
 // The longship's oars: sixty rowers pulling together.
 const motor=c.oars?root.SailingLongship.load(s,c,a,ctrl.oars,h,geared,wetEnv):geared;
 const push=root.SailingPowerboat?.sailOf(c)??1;
 const forceF=(motor?.forward??0)+(push!==1&&sail.drive>0?sail.drive*push:sail.drive)+board.forward+rudder.forward+hullF+planingSurge+(mast?.forward??0)+(topside?.forward??0)+(cloth?.forward??0)+(rail?.forward??0);
 const forceR=(motor?.side??0)+sail.sideForce+board.side+rudder.side+hullR+planingSide+(mast?.side??0)+(topside?.side??0)+(cloth?.side??0)+(bottom?.side??0)+(rail?.side??0);
 const damping=clamp(env.motionDamping??1,.35,2),yawDamping=(-c.yawLinearDamping*s.omega-c.yawQuadraticDamping*s.omega*Math.abs(s.omega)-wetRig*c.rigYawDamping*s.omega)*damping;
 const ground=root.SailingWorld?.contact(s,c,env)||{fx:0,fy:0,fz:0,yaw:0,roll:0,pitch:0,contact:false,depth:80,distance:Infinity};s.ground=ground;
 const crewSegments=(s.crewJoints||B.crewPoseAt(s)).segments;
 const inertia={...c.originInertia};
 for(const v of crewSegments)B.addPointInertia(inertia,v.p,v.mass);
 // Water shipped over the rail is heavy to get moving.
 const aboard=(s.bilge||0)*c.waterDensity;
 if(aboard)B.addPointInertia(inertia,{x:0,y:c.cockpit.floorY,z:0},aboard);
 const {roll:inertiaRoll,pitch:inertiaPitch,yaw:inertiaYaw}=inertia;
 let physicalYaw=(motor?.yaw??0)+sail.yawMoment+bMoment.yaw+rMoment.yaw+planingMoment.yaw+resistance.yaw+yawDamping+ground.yaw+hydro.waveYaw+(mast?.yaw??0)+(topside?.yaw??0)+(cloth?.yaw??0)+(bottom?.yaw??0)+(rail?.yaw??0);
 const waterDrive=hydro.waveFx*a.fx+hydro.waveFy*a.fy,waterSide=hydro.waveFx*a.rx+hydro.waveFy*a.ry;
 // The water brakes her turning about her own length, which on a boat standing
 // on end is as much a matter of heading as of heel.
 const bowUp=Math.sin(s.pitch||0),rollDamping=-(c.rollDamping*(1-.72*smooth(50*DEG,68*DEG,Math.abs(wrap(s.heel))))+wetRig*c.rigRollDamping)*(s.heelRate+bowUp*s.omega)*damping,pitchDamping=-((c.pitchDamping||0)+wetRig*c.rigPitchDamping)*s.pitchRate*damping;
 physicalYaw+=bowUp*rollDamping;
 let rollMoment=(motor?.roll??0)+sail.rollMoment+bMoment.roll+rMoment.roll+planingMoment.roll+resistance.roll+hydro.roll+rollDamping+bowUp*yawDamping+ground.roll+(mast?.roll??0)+(topside?.roll??0)+(cloth?.roll??0)+(bottom?.roll??0)+(rail?.roll??0);
 let pitchMoment=(motor?.pitch??0)+sail.pitchMoment+bMoment.pitch+rMoment.pitch+planingMoment.pitch+resistance.pitch+hydro.pitch+pitchDamping+ground.pitch+(mast?.pitch??0)+(topside?.pitch??0)+(cloth?.pitch??0)+(bottom?.pitch??0)+(rail?.pitch??0);
 const vertical=(motor?.vertical??0)+hydro.vertical+(cloth?.vertical??0)+sail.fz+planingLift+ground.fz+(board.vertical||0)+(rudder.vertical||0)+(rail?.vertical??0);
 const rollPhysical=rollMoment,pitchPhysical=pitchMoment,rescue=root.SailingRecovery?.forces(s,env,{roll:inertiaRoll,pitch:inertiaPitch,yaw:inertiaYaw,mass:c.mass,physicalRoll:rollPhysical,physicalPitch:pitchPhysical,physicalYaw,physicalFz:vertical})||{roll:0,pitch:0,yaw:0,fx:0,fy:0,fz:0};
 const recoveryRoll=rescue.roll,recoveryPitch=rescue.pitch;let yawMoment=physicalYaw+rescue.yaw;rollMoment+=recoveryRoll;pitchMoment+=recoveryPitch;
 const force={x:forceF*a.fx+forceR*a.rx+ground.fx+rescue.fx+hydro.waveFx,y:forceF*a.fy+forceR*a.ry+ground.fy+rescue.fy+hydro.waveFy,z:vertical+rescue.fz};
 const cg=hydro.cg,about=forceMoment(s,cg,force.x*a.fx+force.y*a.fy,force.x*a.rx+force.y*a.ry,force.z);
 // A boat with a V-bottom (`vee`) has its own entry pressure and damping in
 // powerboat.js, so the water set in motion is not counted a second time.
 const moved=c.vee?NO_MOVED_WATER:movedWater(s,c,a,sliceSums.get(c),cg,{mass:c.mass,roll:inertiaRoll-c.mass*(cg.y**2+cg.z**2),pitch:inertiaPitch-c.mass*(cg.x**2+cg.y**2)},
  {up:force.z,roll:rollMoment-about.roll,pitch:pitchMoment-about.pitch},h,damping);
 force.x+=moved.x;force.y+=moved.y;force.z+=moved.up;rollMoment+=moved.roll;pitchMoment+=moved.pitch;yawMoment+=moved.yaw;
 hydro.slamForce=s.capsized?0:moved.entry;hydro.slamSeverity=hydro.slamForce/(c.mass*c.gravity);
 let balance,forceLedger,steering;
 if(env.forceDiagnostics){
  const cg=hydro.cg,arm=bodyOffset(s,cg).dHeel;
  balance={
   sailRoll:sail.rollMoment-forceMoment(s,cg,sail.drive,sail.sideForce,sail.fz).roll,
   staticRoll:hydro.rollBuoyancy+hydro.rollRigBuoyancy+hydro.rollGravity-arm*(hydro.buoyancy-hydro.weight),
   netRoll:rollMoment-forceMoment(s,cg,force.x*a.fx+force.y*a.fy,force.x*a.rx+force.y*a.ry,force.z).roll
  };
  const ledger=(forward,side,up,roll,pitch,yaw)=>({force:{x:forward*a.fx+side*a.rx,y:forward*a.fy+side*a.ry,z:up},moment:{roll,pitch,yaw}});
  const at=(load,m)=>ledger(load.forward,load.side,load.vertical??0,m.roll,m.pitch,m.yaw);
  forceLedger={
   sail:ledger(sail.drive,sail.sideForce,sail.fz,sail.rollMoment,sail.pitchMoment,sail.yawMoment),
   ...(cloth?{immersedMain:at(cloth,cloth)}:{}),
   ...(mast?{mastWindage:ledger(mast.forward,mast.side,0,mast.roll,mast.pitch,mast.yaw)}:{}),
   ...(topside?{hullWindage:ledger(topside.forward,topside.side,0,topside.roll,topside.pitch,topside.yaw)}:{}),
   ...(bottom?{bottomWindage:ledger(0,bottom.side,0,bottom.roll,bottom.pitch,bottom.yaw)}:{}),
   ...(rail?{knockdown:ledger(rail.forward,0,0,rail.roll,rail.pitch,rail.yaw)}:{}),
   hull:ledger(hullF,hullR,0,resistance.roll,resistance.pitch,resistance.yaw),
   board:at(board,bMoment),rudder:at(rudder,rMoment),planing:at({forward:planingSurge,side:planingSide,vertical:planingLift},planingMoment),
   buoyancyAndDamping:ledger(0,0,hydro.vertical+hydro.weight,hydro.roll-hydro.rollGravity-hydro.waveRoll+rollDamping+bowUp*yawDamping,hydro.pitch-hydro.pitchGravity-hydro.wavePitch+pitchDamping,yawDamping+bowUp*rollDamping),
   gravity:ledger(0,0,-hydro.weight,hydro.rollGravity,hydro.pitchGravity,0),
   wave:ledger(waterDrive,waterSide,0,hydro.waveRoll,hydro.wavePitch,hydro.waveYaw),
   movedWater:{force:{x:moved.x,y:moved.y,z:moved.up},moment:{roll:moved.roll,pitch:moved.pitch,yaw:moved.yaw}},
   ground:{force:{x:ground.fx,y:ground.fy,z:ground.fz},moment:{roll:ground.roll,pitch:ground.pitch,yaw:ground.yaw}},
   assist:{force:{x:rescue.fx,y:rescue.fy,z:rescue.fz},moment:{roll:rescue.roll,pitch:rescue.pitch,yaw:rescue.yaw}}
  };
  const samples=rudder.parts.map(part=>({
   offset:part.z,geometry:part.geometry,wetArea:part.wetArea,flowAlong:part.axialFlow,flowAcross:part.crossFlow,alpha:part.alpha,
   stall:part.stall,ventilation:part.ventilation,...at(part,part.moment)
  }));
  if(motor)forceLedger.motor=at(motor,motor);
  steering=steeringDiagnostic(s,hydro.cg,ctrl,env,h,samples,forceLedger,controls?.steer||0);
 }
 if(waterInertia)waterInertia.yawDamping=bladeYawDamping(c,hydro.cg,[[blades.board,board],[blades.rudder,rudder]]);
 // A rider who falls off or climbs back is moved in one step. That is no jump on her.
 const settled=s.motor?.rider&&s.motor.notice?crewSegments:beforeCrew;
 integrateMass(s,h,c.mass+aboard,hydro.cg,inertia,force,{roll:rollMoment,pitch:pitchMoment,yaw:yawMoment},waterInertia,balance,
  // Cloth pulls on the boat with its boom's inertia already counted.
  {points:crewSegments,before:settled,oldBoomRate,boomInertia:net?0:c.boomInertia});
 root.SailingContact?.move(s,c,h);
 const floodTarget=smooth(.025,-.065,hydro.coamingClearance);s.cockpitWet+=(floodTarget-s.cockpitWet)*(1-Math.exp(-h/(floodTarget>s.cockpitWet?c.floodFillSeconds:c.floodDrainSeconds)));
 root.SailingRecovery.observe(s,c,hydro);
 s.hydro=hydro;s.hydro.cockpitWet=s.cockpitWet;
 s.forces={forward:forceF+waterDrive+moved.x*a.fx+moved.y*a.fy+(ground.fx+rescue.fx)*a.fx+(ground.fy+rescue.fy)*a.fy,side:forceR+waterSide+moved.x*a.rx+moved.y*a.ry+(ground.fx+rescue.fx)*a.rx+(ground.fy+rescue.fy)*a.ry,world:force,hullF,hullR,skinF:resistance.skinF,ownWaveF:resistance.ownWaveF,waveForward:waterDrive,planingLift,planingDrag,planingSurge,planingSide,planingRelativeRise:planing?.rise??0,planingPower:planing?.power??0,board,rudder,yaw:yawMoment,yawSail:sail.yawMoment,yawBoard:bMoment.yaw,yawRudder:rMoment.yaw,yawDamping,yawAssist:0,yawPhysical:physicalYaw,yawRecovery:rescue.yaw,ground,roll:rollMoment,rollPhysical,pitchPhysical,rollSail:sail.rollMoment,rollCrew:hydro.rollCrew,rollHull:hydro.rollBuoyancy+hydro.rollGravity-hydro.rollCrew,rollHydro:bMoment.roll+rMoment.roll+hydro.rollRig,rollDamping:rollDamping+moved.roll,pitch:pitchMoment,vertical:force.z,movedWater:moved.up,recoveryVertical:rescue.fz,recoveryDrag:{x:rescue.fx,y:rescue.fy},buoyancy:hydro.buoyancy,weight:hydro.weight,recoveryRoll,recoveryPitch,inertiaRoll,inertiaPitch,inertiaYaw,boomTorque:boom.torque,boomReaction:boom.reaction,sheetTension:Math.abs(s.boom)>=boom.limit-.001?Math.abs(boom.torque):0};
 if(env.forceDiagnostics){
  s.forces.balance=balance;s.forces.waterInertia=waterInertia;s.forces.ledger=forceLedger;
  finishSteeringDiagnostic(s,steering,balance);
 }
 root.SailingRecovery?.postStep(s,env);if(root.SailingRecovery?.active(s)&&s.recoveryState.fallback){s.hydro=hydrostatics(s,env,false);if(steering)steering.omegaAfterRecovery=s.omega;}
 if(!net)return refresh(s,env);
 s.sail=sail;s.wind=sail.wind=windForState(s,env);s.speed=Math.hypot(s.vx,s.vy);return s;
}
function recover(s,env,nowMs){const R=root.SailingRecovery;if(!R)throw Error('Opretningsmodellen er ikke indlæst.');R.start(s,env,nowMs);return s;}
function instruments(s,target,env){const a=axes(s.theta),w=s.wind,speed=Math.hypot(s.vx,s.vy);
 const logSpeed=Math.hypot(s.vx-(s.waterX||0),s.vy-(s.waterY||0));
 const flow=waterVelocity(s,env?waveAt(s.x,s.y,s.time,{...env,waveCurrent:s.seaState,waveProfile:s.waveProfile},Math.max(0,-s.heave)):undefined),waterX=s.vx-flow.x,waterY=s.vy-flow.y,waterSpeed=Math.hypot(waterX,waterY);let distance=null,vmg=null,bearing=null;if(target){const dx=target.x-s.x,dy=target.y-s.y;distance=Math.hypot(dx,dy);vmg=distance>1e-8?(s.vx*dx+s.vy*dy)/distance:0;bearing=wrap360(Math.atan2(dx,dy)/DEG);}return{speed,knots:speed*1.9438444924,waterSpeed,waterKnots:waterSpeed*1.9438444924,logKnots:logSpeed*1.9438444924,heading:wrap360(90-s.theta/DEG),course:speed>.03?wrap360(Math.atan2(s.vx,s.vy)/DEG):null,leeway:waterSpeed>.03?Math.atan2(waterX*a.rx+waterY*a.ry,waterX*a.fx+waterY*a.fy):null,tws:w.tws,twd:w.twd,twa:w.twa,aws:w.aws,awa:w.awa,heel:s.heel,sheet:s.sheet,boom:s.boom,distance,vmg,bearing,boatId:s.boatId,crewPose:s.crewPose,heave:s.heave,pitch:s.pitch,vmgWind:w.tws>.01?-(waterX*w.vx+waterY*w.vy)/w.tws:null};}
root.SailPhysics={behindExtra,crestAt,attitudeOf,forceMoment,coupledJib,hullDrag,hullWaveForce,immersedMain,windSeaShape,CONFIG,DEFAULT_ENV,environment,WAVE_COMPONENTS,BASE_WAVE_DIRECTION,BASE_WAVE_PERIOD,WAVE_HEIGHT_UNIT,LONG_HEIGHT_UNIT,SHORT_HEIGHT_UNIT,CREST_BEND,SWELL_BEND,PROFILE_SECONDS,MAX_WAVE_HEIGHT,CHOP_PERIOD,CHOP_HEIGHT,SWELL_SPREAD,waveHeightUnit,windWaveAt,windWaveTarget,waveProfileFor,waveBlendAt,advanceWaveProfile,advanceSea,crestScale,waveBand,waveExposureField,waveExposureAt,wavePathField,DEG,clamp,wrap,wrap360,configFor,createState,step,windAt,waveAt,waveHeightAt,seaTarget,aero,sailCoefficients,aftSailLoading,loadedChordArm,foil,windForState,instruments,sheetFromTrim,trimFromSheet,limitSheetTravel,advanceTrimLine,boomLimit,sheetRateFor,updateSheet,sheetTorque,integrateMass,recover,refresh,axes,windwardCrewSide,crewEpoch,bodyPoint,rudderContacts,bodyOffset,pointMotion,waterVelocity,waterContact,bowWaterContact,hydrostatics,equilibriumHeave,waterForHeaveSearch,waterForInstant,hullSamples,updateCrew,updateRig,updateSailSet,updateBoom,mainDraftAt,sailPanelAt,sailFlutter,sailAirAt,updateHelm,helmLimit,steerForHelm,steeringDiagnostic,finishSteeringDiagnostic,backingBoomTorque};
root.SailPhysics.hullStrips=hullStrips;

});
