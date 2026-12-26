/* The sea a wind raises, as the wave trains it is made of. SI units.
 *
 * A wind that has blown over a stretch of open water makes a sea whose height
 * and period follow from the wind and that stretch (JONSWAP, Hasselmann et al.
 * 1973). The sea of this game is the one ten kilometres of open water gives,
 * about what the South Funen archipelago has at its widest.
 *
 * The trains are the same in every sea: fixed lengths and bearings about the
 * wind, too close together and too uneven for the eye to find a pattern. What
 * the wind decides is how high each of them stands. So when a sea gets up, the
 * short waves are there first and the long ones rise among them, and no wave
 * already running has to change its length. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
  'use strict';
  const G=9.82,PI=Math.PI,DEG=PI/180,FETCH=10000;
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

  // Significant height and peak period of the sea a steady wind raises over
  // `fetch` metres. A light wind reaches the sea it can raise at all long
  // before the stretch ends (Pierson and Moskowitz 1964).
  function natural(wind,fetch=FETCH){
    const u=Math.max(0,wind);if(u<.05)return {height:0,period:0};
    const x=G*fetch/(u*u);
    return {height:Math.min(.0016*Math.sqrt(x),.21)*u*u/G,period:Math.min(Math.pow(x,.33)/3.5,1/.13)*u/G};
  }
  // The wind whose own sea has this height.
  const windFor=height=>Math.max(height/(.0016*Math.sqrt(FETCH/G)),Math.sqrt(Math.max(0,height)*G/.21));
  // Peak period of a sea by its height. Above 1.7 metres no wind on this
  // stretch would raise it, and it is no steeper than H = .06 wavelengths.
  const MIN_PERIOD=1.15;
  // The longest peak the trains below can carry, in seconds.
  const LONGEST=5.8;
  // The least share of a sea's height or slope that is worth a train of its own.
  const FAINT=.002;
  const periodOf=height=>Math.max(MIN_PERIOD,natural(windFor(height)).period,3.27*Math.sqrt(Math.max(0,height)));

  // A number between nought and one that is always the same for the same train.
  const chance=(i,n)=>{let t=Math.imul(i*7919+n*104729+17|0,0x6D2B79F5);t=Math.imul(t^t>>>15,1|t);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};
  // Nine trains to an octave where the waves of this water have their peak, so
  // that several share it and meet in groups. Fewer beyond.
  const RANGES=[[78,30,8],[30,3.6,27],[3.6,1.7,6]],SPLIT_LENGTH=7.5,SPREAD=30*DEG;
  const cells=[];
  for(const [from,to,count] of RANGES)for(let i=0;i<count;i++)
    cells.push([from*Math.pow(to/from,i/count),from*Math.pow(to/from,(i+1)/count)]);
  // Bearings about the wind: every five neighbours share a normal spread, so
  // no octave of the sea runs lopsided.
  const NORMAL=[-1.33,-.55,0,.55,1.33],ORDER=[2,0,3,1,4];
  const TRAINS=Object.freeze(cells.map(([long,short],i)=>{
    const length=long*Math.pow(short/long,.2+.6*chance(i,1)),k=2*PI/length,omega=Math.sqrt(G*k);
    const high=Math.sqrt(G*2*PI/short)/(2*PI),low=Math.sqrt(G*2*PI/long)/(2*PI);
    const offset=SPREAD*(NORMAL[ORDER[i%5]]+.42*(chance(i,2)-.5));
    // The shortest and the longest fade, so the sea has no edge.
    const edge=smooth(1.6,2.15,length)*(1-smooth(60,78,length));
    return Object.freeze({index:i,length,k,omega,f:omega/(2*PI),band:high-low,offset,phase:2*PI*chance(i,3),edge,windSea:length<SPLIT_LENGTH});
  }));
  const SPLIT=TRAINS.findIndex(w=>w.windSea);
  // The picture draws the long and the short trains on two square pieces of sea
  // that are laid edge to edge, so each train must fit whole waves to a side.
  // That moves its length and bearing by a hair, for the boats as for the eye.
  const SIDES=Object.freeze([389,97]);
  // `spread` is how far the trains stray from the wind, one for a wind sea and
  // less for a swell, whose fronts are long and even.
  function laid(bearings,spread=1){
    const seen=new Set();
    return TRAINS.map(w=>{
      const part=w.windSea?1:0,side=SIDES[part],n=side/w.length,bearing=bearings[part]+w.offset*spread;
      let i=Math.round(n*Math.cos(bearing)),j=Math.round(n*Math.sin(bearing));
      while(seen.has(part+':'+i+':'+j)||!i&&!j)if(Math.abs(i)>Math.abs(j))j++;else i++;
      seen.add(part+':'+i+':'+j);
      const length=Math.hypot(i,j),k=2*PI*length/side;
      return {index:w.index,windSea:w.windSea,i,j,k,omega:Math.sqrt(G*k),forwardX:i/length,forwardY:j/length,phase:w.phase};
    });
  }

  // How high every train stands in a sea of this significant height. `age`
  // stretches the period: above one the sea is older than this wind, a swell.
  // `tail` is the share of short waves, one for a wind sea.
  function amplitudes(height,{age=1,tail=1}={},out=new Float64Array(TRAINS.length)){
    if(!(height>0)){out.fill(0);return out;}
    const peak=1/Math.max(MIN_PERIOD,periodOf(height)*age);
    let power=0,slope=0;
    for(const w of TRAINS){
      const r=w.f/peak,near=(r-1)/(r<=1?.07:.09);
      // A train stands for a strip of the spectrum as wide as the peak itself,
      // so the peak is taken a little broader than JONSWAP drew it.
      let density=r<.4?0:Math.pow(r,-5)*Math.exp(-1.25*Math.pow(r,-4))*Math.pow(3.3,Math.exp(-.5*near*near/1.6));
      // Waves near the peak keep closest to the wind (Mitsuyasu 1975).
      const wide=.72+.28*smooth(1,2.2,r),turn=w.offset/SPREAD;
      density*=Math.exp(-.5*turn*turn*(1/(wide*wide)-1));
      if(r>1.35)density*=1+(tail-1)*smooth(1.35,1.9,r);
      const energy=density*w.band*w.edge;
      out[w.index]=energy;power+=energy;slope+=energy*w.k*w.k;
    }
    // A train that holds neither height nor slope worth a thought costs as much
    // to work out as any other. It fades away as it becomes one of the many.
    let kept=0;
    for(const w of TRAINS){
      const e=out[w.index],share=Math.max(e/Math.max(1e-30,power),e*w.k*w.k/Math.max(1e-30,slope));
      kept+=out[w.index]=e*smooth(FAINT,3*FAINT,share);
    }
    power=kept;
    // Four standard deviations of the surface is the significant height.
    const gain=height*height/8/Math.max(1e-30,power);
    for(let i=0;i<out.length;i++)out[i]=Math.sqrt(out[i]*gain);
    return out;
  }
  root.SailingSea=Object.freeze({FETCH,TRAINS,SPLIT,SPLIT_LENGTH,SIDES,LONGEST,laid,natural,windFor,periodOf,amplitudes});
});
