'use strict';
// The sea a wind raises, measured as a wave gauge would: from the height of the
// water the boats float on, never from the numbers it is made of.
const assert=require('node:assert/strict');
const {test}=require('node:test');
const sim=require('../assets/simulation/node').createSimulation(),P=sim.physics;
const SailingSea=(root=>{require('../assets/simulation/sea-spectrum')(root);return root.SailingSea;})({});
const G=9.82,TAU=2*Math.PI,OPEN={x:0,y:-9000};

function sea(speed,more={}){
  const env={...P.DEFAULT_ENV,speed,direction:250,gusts:0,chop:.35,waveHeight:SailingSea.natural(speed).height,shelter:false,...more};
  const profile=P.waveProfileFor(env);
  return {...env,waveCurrent:P.seaTarget(env),waveProfile:{from:profile,to:profile,start:-10}};
}
const gauge=(env,{x,y}=OPEN,seconds=1500,step=.1)=>Float64Array.from({length:seconds/step},(_,i)=>P.waveHeightAt(x,y,i*step,env));
const spread=z=>{const mean=z.reduce((a,b)=>a+b)/z.length;return Math.sqrt(z.reduce((a,b)=>a+(b-mean)**2,0)/z.length);};
function line(z,step,f){
  let re=0,im=0;
  for(let i=0;i<z.length;i++){const window=1-Math.cos(TAU*(i+.5)/z.length),a=TAU*f*i*step;re+=window*z[i]*Math.cos(a);im-=window*z[i]*Math.sin(a);}
  return {power:(re*re+im*im)/z.length**2,phase:Math.atan2(im,re)};
}
// The peak of the spectrum, a third of an octave wide, and then the length and
// the speed of the strongest wave in it from three gauges a short way apart.
function peakWave(env){
  const step=.1,here=gauge(env),df=1/1500,lines=[];
  for(let f=.12;f<1;f+=df)lines.push({f,...line(here,step,f)});
  let peak=0,most=0;
  for(let f=.15;f<.9;f*=1.01){
    let sum=0;for(const l of lines)if(l.f>f*2**(-1/6)&&l.f<f*2**(1/6))sum+=l.power;
    if(sum/f>most){most=sum/f;peak=f;}
  }
  const strongest=lines.filter(l=>Math.abs(Math.log2(l.f/peak))<1/6).sort((a,b)=>b.power-a.power)[0];
  const gap=.8,turn=at=>{const d=strongest.phase-line(gauge(env,at),step,strongest.f).phase;return Math.atan2(Math.sin(d),Math.cos(d))/gap;};
  const k=Math.hypot(turn({x:OPEN.x+gap,y:OPEN.y}),turn({x:OPEN.x,y:OPEN.y+gap}));
  // The wave measured stands a little beside the peak; carry its length over.
  return {period:1/peak,length:TAU/k*(strongest.f/peak)**2,speed:strongest.f*TAU/k*strongest.f/peak,ownLength:TAU/k,ownSpeed:strongest.f*TAU/k,ownPeriod:1/strongest.f};
}
const near=(value,wanted,share,what)=>assert.ok(Math.abs(value/wanted-1)<=share,`${what}: ${value.toFixed(3)}, wanted ${wanted} within ${share*100} %`);

test('ten kilometres of open water raise the sea they do outside the game',()=>{
  // The owner's own figures for these waters: height, length and speed.
  for(const [speed,height,length] of [[5,.25,8],[11,.6,14]]){
    const env=sea(speed),wave=peakWave(env);
    near(4*spread(gauge(env)),height,.15,speed+' m/s, height');
    near(wave.length,length,.15,speed+' m/s, length');
    near(wave.speed,1.25*Math.sqrt(length),.15,speed+' m/s, speed');
  }
});

test('a wave runs at the speed its length gives it',()=>{
  for(const speed of [3,6,11,15]){
    const wave=peakWave(sea(speed));
    near(wave.ownLength,1.56*wave.ownPeriod**2,.03,speed+' m/s, length by period');
    near(wave.ownSpeed,1.56*wave.ownPeriod,.03,speed+' m/s, speed by period');
  }
});

test('more wind raises a higher and longer sea, and no wind none',()=>{
  const seas=[2,3,5,7,9,11,13,15].map(speed=>({height:SailingSea.natural(speed).height,length:G*SailingSea.natural(speed).period**2/TAU}));
  for(let i=1;i<seas.length;i++)assert.ok(seas[i].height>seas[i-1].height&&seas[i].length>seas[i-1].length);
  for(const {height,length} of seas)assert.ok(height/length>.02&&height/length<.06,'steepness '+height/length);
  assert.ok(gauge(sea(0),OPEN,20).every(h=>Math.abs(h)<1e-9));
});

test('the waves come in groups, sharper above than below, and never twice the same within ninety metres',()=>{
  for(const speed of [6,11]){
    const env=sea(speed),z=gauge(env),deviation=spread(z),mean=z.reduce((a,b)=>a+b)/z.length;
    const skew=z.reduce((a,b)=>a+(b-mean)**3,0)/z.length/deviation**3;
    assert.ok(skew>.04&&skew<.45,speed+' m/s, skewness '+skew.toFixed(3));
    // Quarter of a minute by quarter of a minute the sea is now calm, now rough.
    const parts=[];for(let i=0;i+150<=z.length;i+=150)parts.push(spread(z.subarray(i,i+150)));
    parts.sort((a,b)=>a-b);
    assert.ok(parts.at(-1)/parts[0]>1.7,speed+' m/s, groups '+(parts.at(-1)/parts[0]).toFixed(2));
    // No stretch of the sea is found again a little farther on. The shorter
    // waves do come back every 97 metres, too far off for the eye to match.
    for(const [dx,dy] of [[1,0],[0,1],[.342,.94],[.94,-.342]]){
      const run=Float64Array.from({length:3200},(_,i)=>P.waveHeightAt(OPEN.x+dx*i*.25,OPEN.y+dy*i*.25,40,env)),own=spread(run)**2;
      for(let lag=60;lag<370;lag+=2){
        let sum=0;for(let i=0;i+lag<run.length;i++)sum+=run[i]*run[i+lag];
        const same=sum/(run.length-lag)/own;
        assert.ok(same<.7,`${speed} m/s, ${lag*.25} m farther on the sea is ${same.toFixed(2)} the same`);
      }
    }
  }
});

test('the sea grows after the wind, the short waves before the long',()=>{
  const env={...P.DEFAULT_ENV,boatId:'yacht',speed:3,direction:250,gusts:0,chop:.35,waveHeight:SailingSea.natural(3).height};
  const boat=P.createState({x:0,y:-9000,theta:0},env),step=seconds=>{for(let i=0;i<seconds*60;i++)P.step(boat,{steer:0,trim:0},env,1/60);};
  const now=()=>{const band=P.waveBand(boat.waveProfile.to,boat.seaState);return {height:boat.seaState*P.LONG_HEIGHT_UNIT,long:band.units[0]*boat.seaState,short:band.units[1]*boat.seaState};};
  step(2);Object.assign(env,{speed:11,waveHeight:SailingSea.natural(11).height});
  step(4);const early=now();step(56);const late=now();
  assert.ok(early.height<.6*env.waveHeight,'after four seconds '+early.height);
  assert.ok(early.short/late.short>1.5*early.long/late.long,JSON.stringify({early,late}));
  near(late.height,env.waveHeight,.03,'after a minute');
});

test('a quay throws the waves back, and they are gone before the middle of the basin',()=>{
  // The outer quay in Dyreborg, with the wind right on it.
  const wall=sim.contact.walls().filter(q=>Math.hypot(q.x-195,q.y+690)<4)[0],boat=P.createState({boatId:'yacht',x:0,y:-9000,theta:0},{...P.DEFAULT_ENV,boatId:'yacht',speed:11,direction:135,waveHeight:.56,chop:.45,gusts:0});
  const env={...P.DEFAULT_ENV,boatId:'yacht',speed:11,direction:135,waveHeight:.56,chop:.45,gusts:0,shelter:true,waveCurrent:boat.seaState,waveProfile:boat.waveProfile};
  const at=d=>{
    const x=wall.x+wall.nx*d,y=wall.y+wall.ny*d,z=[];let into=0,along=0;
    for(let i=0;i<500;i++){const w=P.waveAt(x,y,i*.37,env);z.push(w.height);into+=(w.waterVx*wall.nx+w.waterVy*wall.ny)**2;along+=(w.waterVx*wall.tx+w.waterVy*wall.ty)**2;}
    return {height:4*spread(z),into:Math.sqrt(into/500),along:Math.sqrt(along/500)};
  };
  const foot=at(.2),close=at(2),off=at(45),told=JSON.stringify({foot,close,off});
  // The wall lets no water through, so it rises instead, up to twice as high.
  assert.ok(foot.into<.35*foot.along,told);
  assert.ok(close.height>1.25*off.height&&close.height<2*off.height,told);
  // Forty-five metres off the sea is what the wind made it.
  const {quays,echoes}=sim.shelter;assert.ok(quays().length>20);
  assert.deepEqual(echoes(wall.x+wall.nx*45,wall.y+wall.ny*45,-wall.nx,-wall.ny),[]);
  // None come back from a quay the waves run along or away from.
  assert.deepEqual(echoes(wall.x+wall.nx*4,wall.y+wall.ny*4,wall.nx,wall.ny),[]);
  // The quick answers of a hull are the exact ones here too.
  const water=P.waterForInstant(9,env),field=(x,y)=>water.sample(x,y,9,env,0);
  for(let i=0;i<200;i++){
    const d=3+i%12,u=(i*.37)%wall.len-wall.len/2,x=wall.x+wall.nx*d+wall.tx*u,y=wall.y+wall.ny*d+wall.ty*u,h=water.height(x,y,9,env);
    assert.ok(Math.abs(field(x,y).height-h)<1e-9);assert.ok(Math.abs(P.waveHeightAt(x,y,9,env)-h)<.06,`${d} m off: ${h} ${P.waveHeightAt(x,y,9,env)}`);
    for(const z of [-.2,-.01,.01,.2])assert.equal(water.dry(x,y,9,env,h+z),z>0);
  }
});
