/* The beat of an engine, built from its own firings. Every cylinder sends one
 * push into the exhaust each second turn of the crank, and the pipes ring with
 * it. A loop holds a whole number of working cycles at one exact number of
 * revolutions, so played at that rate its tone is the one the panel shows:
 * revolutions / 15 for a four-stroke V8, revolutions / 20 for a six.
 * Used until the recordings are there, and as the core they are laid over.
 */
(function(install){
 if(typeof module!=='undefined'&&module.exports)return void(module.exports=install());
 const made=globalThis.TackEngineLoops=install();
 // The page runs this file as a worker too, so the frames never wait for a loop.
 if(typeof document==='undefined'&&typeof importScripts==='function')onmessage=({data:{kind}})=>made.KINDS[kind].steps.forEach((_,step)=>{
  const loop=made.render(kind,step);postMessage({kind,step,...loop},[loop.samples.buffer]);
 });
})(function(){
'use strict';
const RATE=22050,TAU=Math.PI*2;
// The revolutions the loops are made at. Each is used a quarter up or down.
const V8=[740,1080,1580,2320,3400,5000],SIX=[690,1030,1540,2150];
// How loud the tones around the firing tone are, in dB below it. The key counts
// against the crank: 4 is the firing tone of a V8 and 3 that of a six. The halves
// give the uneven roll, the multiples keep it deep on a small loudspeaker.
const EIGHT={.5:-15,1:-17,1.5:-8,2:-16,2.5:-8,3:-16,3.5:-11,4.5:-12,5:-18,5.5:-9,6:-17,6.5:-11,7:-19,7.5:-14,8:-4,8.5:-14,9.5:-15,10.5:-16,12:-8,16:-12};
const KINDS={
 // The two old V12s of the wooden runabout and the small outboard of the
 // inflatable, voiced after levels measured on recordings of such engines:
 // third-octave levels per Hz in dB, tones and noise apart, from 31.5 Hz up, and
 // the engine's orders, at a few speeds. Only figures are taken from them; every
 // sample is worked out here. At idle the old boat is made to stand and roar,
 // with more weight than any recording gave: the owner asked for it.
 v12:{cylinders:12,gas:.65,steps:[660,840,1080,1400,1900,2600,3600,4900],seed:7349,
  cylinder:[1,.72,.93,.62,.97,.75,.88,.66,.99,.73,.9,.63],
  at:[
   {lope:0.3,wet:.8,throb:0.34,rpm:660,
    tone:[-9,-4,-1,0,-2,-1,-3,-4,-6,-9,-11,-14,-17,-20,-23,-26,-29,-33,-37,-41,-45,-49,-53],
    noise:[-21,-17,-13,-11,-10,-9,-10,-11,-12,-14,-16,-18,-20,-23,-26,-29,-33,-37,-41,-45,-49,-53,-57],
    orders:{2:-7,2.5:-9,3:-3,3.5:-10,4:-8,4.5:-5,5:-9,9:-5,12:-7}},
   {lope:0.03,wet:0.5,rpm:1252,
    tone:[-49,-49,-48,-44,-39,-34,0,-27,-25,-27,-29,-29,-34,-37,-38,-41,-47,-49,-55,-55,-59,-60,-60],
    noise:[-40,-40,-38,-35,-30,-24,-11,-18,-16,-17,-20,-20,-24,-27,-29,-31,-37,-39,-45,-45,-49,-53,-56],
    orders:{1.5:-24,2:-24,2.5:-24,3:-24,3.5:-24,4:-24,4.5:-24,5:-24,5.5:-4,6.5:-23,7:-24,7.5:-24,8:-24,8.5:-16,9:-15,9.5:-24,10:-21,10.5:-24,11:-17,11.5:-24,12:-19,12.5:-24,13:-24,13.5:-24,14:-24,14.5:-24,15:-24,15.5:-24,16:-22}},
   {lope:0.03,wet:0.5,rpm:1547,
    tone:[-45,-44,-30,-38,-7,-26,-22,-1,-20,-21,-23,-23,-25,-27,-31,-33,-38,-40,-44,-44,-50,-54,-60],
    noise:[-35,-34,-28,-29,-17,-17,-13,-5,-10,-12,-14,-14,-15,-18,-21,-23,-28,-30,-35,-35,-41,-44,-50],
    orders:{1.5:-24,2:-24,2.5:-24,3:-9,3.5:-24,4:-24,4.5:-24,5:-16,5.5:-17,6.5:-9,7:-16,7.5:-16,8:-17,8.5:-17,9:-19,9.5:-13,10:-22,10.5:-19,11:-21,11.5:-20,12:-21,12.5:-23,13:-18,13.5:-19,14:-18,14.5:-23,15:-22,15.5:-21,16:-20}},
   {lope:0.03,wet:0.5,rpm:1764,
    tone:[-52,-54,-49,-45,-41,-26,-29,0,-10,-4,-11,-26,-30,-32,-35,-37,-44,-49,-53,-54,-58,-60,-60],
    noise:[-42,-45,-40,-36,-32,-22,-19,-10,-15,-15,-16,-17,-20,-22,-25,-28,-34,-39,-44,-44,-49,-52,-54],
    orders:{1:-24,1.5:-24,2:-24,2.5:-24,3:-24,3.5:-24,4:-24,4.5:-23,5:-24,5.5:-11,6.5:-24,7:-20,7.5:-24,8:-23,8.5:-24,9:-3,9.5:-24,10:-24,10.5:-24,11:-19,11.5:-23,12:-8,12.5:-24,13:-24,13.5:-24,14:-24,14.5:-24,15:-24,15.5:-24,16:-24}}]},
 v12plus:{cylinders:12,gas:.65,steps:[660,840,1080,1400,1900,2600,3600,4900],seed:7349,
  cylinder:[1,.72,.93,.62,.97,.75,.88,.66,.99,.73,.9,.63],
  at:[
   {lope:0.45,wet:.8,throb:0.55,rpm:660,
    tone:[-9,-4,-1,0,2,3,1,0,-2,-5,-7,-10,-13,-20,-23,-26,-29,-33,-37,-41,-45,-49,-53],
    noise:[-21,-17,-13,-11,-5,-4,-5,-6,-7,-9,-11,-13,-15,-23,-26,-29,-33,-37,-41,-45,-49,-53,-57],
    orders:{2:-7,2.5:-9,3:-3,3.5:-10,4:-8,4.5:-5,5:-9,9:-5,12:-7}},
   {lope:0.03,wet:0.5,rpm:1252,
    tone:[-49,-49,-48,-44,-39,-34,0,-27,-25,-27,-29,-29,-34,-37,-38,-41,-47,-49,-55,-55,-59,-60,-60],
    noise:[-40,-40,-38,-35,-30,-24,-11,-18,-16,-17,-20,-20,-24,-27,-29,-31,-37,-39,-45,-45,-49,-53,-56],
    orders:{1.5:-24,2:-24,2.5:-24,3:-24,3.5:-24,4:-24,4.5:-24,5:-24,5.5:-4,6.5:-23,7:-24,7.5:-24,8:-24,8.5:-16,9:-15,9.5:-24,10:-21,10.5:-24,11:-17,11.5:-24,12:-19,12.5:-24,13:-24,13.5:-24,14:-24,14.5:-24,15:-24,15.5:-24,16:-22}},
   {lope:0.03,wet:0.5,rpm:1547,
    tone:[-45,-44,-30,-38,-7,-26,-22,-1,-20,-21,-23,-23,-25,-27,-31,-33,-38,-40,-44,-44,-50,-54,-60],
    noise:[-35,-34,-28,-29,-17,-17,-13,-5,-10,-12,-14,-14,-15,-18,-21,-23,-28,-30,-35,-35,-41,-44,-50],
    orders:{1.5:-24,2:-24,2.5:-24,3:-9,3.5:-24,4:-24,4.5:-24,5:-16,5.5:-17,6.5:-9,7:-16,7.5:-16,8:-17,8.5:-17,9:-19,9.5:-13,10:-22,10.5:-19,11:-21,11.5:-20,12:-21,12.5:-23,13:-18,13.5:-19,14:-18,14.5:-23,15:-22,15.5:-21,16:-20}},
   {lope:0.03,wet:0.5,rpm:1764,
    tone:[-52,-54,-49,-45,-41,-26,-29,0,-10,-4,-11,-26,-30,-32,-35,-37,-44,-49,-53,-54,-58,-60,-60],
    noise:[-42,-45,-40,-36,-32,-22,-19,-10,-15,-15,-16,-17,-20,-22,-25,-28,-34,-39,-44,-44,-49,-52,-54],
    orders:{1:-24,1.5:-24,2:-24,2.5:-24,3:-24,3.5:-24,4:-24,4.5:-23,5:-24,5.5:-11,6.5:-24,7:-20,7.5:-24,8:-23,8.5:-24,9:-3,9.5:-24,10:-24,10.5:-24,11:-19,11.5:-23,12:-8,12.5:-24,13:-24,13.5:-24,14:-24,14.5:-24,15:-24,15.5:-24,16:-24}}]},
 twin:{cylinders:2,steps:[950,1350,2000,2900,4100,5400,6200],seed:3187,gas:.65,
  cylinder:[1,.9],
  at:[
   {lope:0.1,wet:0.6,rpm:1318,
    tone:[-44,-11,-26,-1,-3,-9,-24,-20,-23,-29,-33,-34,-24,-35,-36,-36,-32,-33,-40,-47,-47,-47,-53],
    noise:[-34,-22,-16,-9,-6,-8,-20,-11,-13,-20,-24,-24,-14,-26,-26,-26,-23,-24,-31,-37,-38,-37,-43],
    orders:{}},
   {lope:0.04,wet:0.4,rpm:5410,
    tone:[-46,-43,-37,-35,-8,0,-37,-28,-6,-14,-14,-18,-16,-25,-27,-34,-32,-30,-36,-45,-46,-47,-51],
    noise:[-37,-33,-27,-26,-14,-12,-28,-23,-16,-22,-23,-16,-11,-16,-20,-25,-22,-20,-27,-35,-37,-37,-42],
    orders:{0.5:-24,1.5:-24,2:-8,2.5:-24,3:-12,3.5:-24,4:-19,4.5:-24,5:-6,5.5:-15,6:-15,6.5:-22,7:-14,7.5:-18,8:-18,8.5:-22,9:-19,9.5:-24,10:-24,10.5:-24,11:-22,11.5:-24,12:-24,12.5:-24,13:-22,13.5:-24,14:-24,14.5:-24,15:-20,15.5:-24,16:-22}}]},
 twin3:{cylinders:2,gas:.65,steps:[950,1350,2000,2900,4100,5400,6200],seed:3187,
  cylinder:[1,.86],
  at:[
   {lope:.14,wet:.7,bubble:1,rpm:950,
    tone:[-30,-17,-19,-9,-11,-9,-9,-6,-1,0,-6,-9,-9,-10,-11,-13,-13,-16,-19,-23,-28,-33,-40],
    noise:[-30,-22,-19,-14,-13,-12,-12,-10,-7,-6,-9,-11,-12,-13,-14,-16,-18,-20,-23,-27,-31,-36,-43],
    orders:{}},
   {lope:.05,wet:.45,bubble:.3,rpm:2600,
    tone:[-36,-30,-22,-18,-10,-4,-14,-12,-2,0,-6,-8,-8,-12,-13,-17,-17,-18,-23,-28,-32,-37,-43],
    noise:[-34,-30,-25,-22,-16,-12,-18,-15,-10,-9,-12,-12,-11,-14,-16,-20,-20,-20,-24,-29,-33,-38,-44],
    orders:{2:-8,3:-10,5:-6}},
   {lope:.03,wet:.4,rpm:5400,
    tone:[-46,-43,-37,-35,-8,0,-37,-28,-6,-10,-9,-11,-8,-15,-12,-21,-24,-24,-31,-40,-44,-46,-51],
    noise:[-37,-33,-27,-26,-14,-12,-28,-23,-16,-20,-19,-16,-10,-15,-18,-23,-21,-20,-27,-35,-37,-37,-42],
    orders:{2:-8,3:-12,4:-14,5:-6,5.5:-15,6:-4,7:-12,8:-5,10:-10,12:-9,16:-14}}]},
 // The same engine in a modern outboard: rounder pulses, less rasp.
 rib:{cylinders:8,steps:[...V8.slice(0,5),5200],bank:[0,1,1,0,1,0,0,1],weak:.66,seed:8121,attack:11,decay:36,
  pipes:[[64,.026,1],[118,.019,.90],[205,.012,.62],[390,.007,.34],[760,.0035,.14]],second:1.06,gas:.20,gasTone:1100,uneven:.08,early:.013,
  tones:{...EIGHT,1.5:-11,2.5:-11,3.5:-14,5.5:-13,6.5:-15,8:-5,12:-11,16:-16}},
 // A slow, heavy diesel: a hard knock as each cylinder lights, then the push.
 six:{cylinders:6,steps:SIX,bank:[0,1,0,1,0,1],weak:.90,seed:4711,attack:9,decay:34,
  pipes:[[36,.050,1],[67,.034,.95],[112,.022,.62],[198,.012,.40],[345,.007,.24]],second:1.04,gas:.16,gasTone:800,uneven:.10,early:.012,
  tones:{.5:-14,1:-18,1.5:-10,2:-19,2.5:-16,3.5:-17,4:-19,4.5:-11,5:-20,5.5:-15,6:-3,7.5:-14,9:-6,11:-14,12:-9,15:-13},knock:{at:-9,level:.55,tones:[[640,.0050,.8],[1130,.0034,1],[1890,.0022,.65],[3050,.0013,.32]]}},
 // The small diesel under the cockpit floor: four cylinders and a light knock.
 four:{cylinders:4,steps:[900,1350,2000,2900],bank:[0,1,1,0],weak:.86,seed:5227,attack:9,decay:34,
  pipes:[[52,.034,1],[96,.024,.9],[165,.014,.6],[290,.008,.36],[520,.005,.2]],second:1.05,gas:.16,gasTone:900,uneven:.10,early:.014,
  tones:{.5:-15,1:-13,1.5:-14,2.5:-15,3:-15,4:-3,6:-6,8:-9,10:-13},knock:{at:-9,level:.34,tones:[[820,.0040,.9],[1480,.0026,1],[2500,.0016,.5]]}},
 // Quick and dry, for the jetski.
 jet:{cylinders:4,steps:[1700,2500,3700,5400,7400],bank:[0,1,1,0],weak:.80,seed:6007,attack:9,decay:32,
  pipes:[[92,.018,1],[180,.012,.9],[340,.007,.62],[650,.004,.36],[1250,.002,.18]],second:1.07,gas:.28,gasTone:2100,uneven:.08,early:.012,tones:{.5:-14,1:-10,1.5:-12,2.5:-13,3:-13,4:-3,6:-5,8:-8,10:-12}}
};
function random(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)|0;return (seed>>>0)/4294967295*2-1;};}
// How many cycles there are in a loop: about three seconds, so nobody hears it come round.
const cyclesAt=rpm=>Math.max(16,Math.round(3*rpm/120/4)*4);
function level(samples,rms=.1){
 let mean=0,power=0;
 for(const v of samples)mean+=v/samples.length;
 for(const v of samples)power+=(v-mean)**2/samples.length;
 const gain=rms/Math.sqrt(power);
 for(let i=0;i<samples.length;i++)samples[i]=(samples[i]-mean)*gain;
 return samples;
}
// A row of ringing pipes, each a damped tone, fed with the same pushes.
function ring(input,rate,tones,second,out){
 for(const [f,decay,strength] of tones){
  const w=TAU*f*second/rate;if(w>2.6)continue;
  const r=Math.exp(-1/(decay*rate)),a=2*r*Math.cos(w),b=-r*r,g=strength*Math.sin(w)*3;
  let y1=0,y2=0;
  // Once round to settle, so the end of the loop rings on into its start.
  for(let k=Math.max(0,input.length-Math.round(rate*.35));k<input.length;k++){const y=input[k]+a*y1+b*y2;y2=y1;y1=y;}
  for(let k=0;k<input.length;k++){const y=input[k]+a*y1+b*y2;y2=y1;y1=y;out[k]+=y*g;}
 }
}
// Put each tone of the engine at its place in the row. The loop is whole cycles,
// so a tone is one steady wave in it and can be made stronger or weaker by itself.
function balance(out,cycles,cylinders,tones,slack=1.5){
 const n=out.length,fire=cylinders/2,list=[[fire,0],...Object.entries(tones).map(([o,v])=>[+o,v])];let main=0;
 for(const [order,wanted] of list){
  const w=TAU*order*2*cycles/n,cw=Math.cos(w),sw=Math.sin(w);if(w>2.6)continue;
  let c=1,s=0,a=0,b=0;for(let i=0;i<n;i++){a+=out[i]*c;b+=out[i]*s;const q=c*cw-s*sw;s=s*cw+c*sw;c=q;}
  const size=Math.hypot(a,b)*2/n;if(order===fire){main=size;continue;}
  const off=20*Math.log10(size/main)-wanted,right=Math.abs(off)<slack?0:off-Math.sign(off)*slack;if(!right||!size)continue;
  const change=(10**(-right/20)-1)*2/n;a*=change;b*=change;c=1;s=0;
  for(let i=0;i<n;i++){out[i]+=a*c+b*s;const q=c*cw-s*sw;s=s*cw+c*sw;c=q;}
 }
 return out;
}
// Fast Fourier transform in place; back again when sign is 1.
function fft(re,im,sign=-1){
 const n=re.length;
 for(let i=1,j=0;i<n;i++){let bit=n>>1;for(;j&bit;bit>>=1)j^=bit;j|=bit;if(i<j){let t=re[i];re[i]=re[j];re[j]=t;t=im[i];im[i]=im[j];im[j]=t;}}
 for(let size=2;size<=n;size*=2){const half=size/2,w=sign*TAU/size;
  for(let k=0;k<half;k++){const c=Math.cos(w*k),s=Math.sin(w*k);for(let i=k;i<n;i+=size){const j=i+half,a=re[j]*c-im[j]*s,b=re[j]*s+im[j]*c;re[j]=re[i]-a;im[j]=im[i]-b;re[i]+=a;im[i]+=b;}}}
 if(sign>0)for(let i=0;i<n;i++){re[i]/=n;im[i]/=n;}
}
// Third-octave figures read as a smooth curve of power per Hz.
function curve(bands,f){
 const x=Math.max(0,3*Math.log2(f/31.5)),i=Math.min(bands.length-2,Math.floor(x)),t=Math.min(1,x-i);let db=bands[i]+(bands[i+1]-bands[i])*t;
 if(x>bands.length-1)db-=12*(x-bands.length+1)/3;
 if(f<31.5)db-=24*Math.log2(31.5/Math.max(f,1));
 return 10**(db/10);
}
// Bring a row to the wanted curve, third of an octave by third of an octave,
// and keep what stands within each third as it is.
function shape(re,im,rate,bands){
 const n=re.length,half=n/2,step=rate/n,count=28,gain=new Float64Array(count);
 const at=f=>3*Math.log2(f/20);
 const have=new Float64Array(count),want=new Float64Array(count);
 for(let j=1;j<half;j++){const f=j*step,b=Math.round(at(f));if(b<0||b>=count)continue;have[b]+=re[j]**2+im[j]**2;want[b]+=curve(bands,f);}
 for(let b=0;b<count;b++)gain[b]=have[b]>0?Math.sqrt(want[b]/have[b]):0;
 for(let b=1;b<count;b++)if(!have[b])gain[b]=gain[b-1];
 for(let j=0;j<=half;j++){
  const f=j*step,x=Math.max(0,Math.min(count-1.001,at(Math.max(f,1)))),i=Math.floor(x),g=f<20?0:gain[i]+(gain[i+1]-gain[i])*(x-i),over=f>9000?Math.exp(-(f-9000)/600):1;
  re[j]*=g*over;im[j]*=g*over;if(j&&j<half){re[n-j]=re[j];im[n-j]=-im[j];}
 }
}
// The delay each tone gets from a filter with this curve that answers as early
// as it can: a sharp onset and a ring behind it, as out of a pipe.
function onset(bands,n,rate){
 const re=new Float64Array(n),im=new Float64Array(n);
 for(let j=0;j<n;j++){const f=Math.min(j,n-j)*rate/n;re[j]=.5*Math.log(Math.max(1e-9,curve(bands,Math.max(f,10))));}
 fft(re,im,1);
 for(let i=1;i<n/2;i++){re[i]*=2;im[i]*=2;}
 for(let i=n/2+1;i<n;i++){re[i]=0;im[i]=0;}
 fft(re,im);return im;
}
function voiced(k,step){
 const rpm=k.steps[step],n=65536,cycles=Math.max(8,Math.round(n*rpm/(120*RATE))),rate=n*rpm/(120*cycles),noise=random(k.seed+step*97),cyl=k.cylinders,chance=()=>(noise()+1)/2;
 // Between two measured speeds the figures are mixed; above the last they hold,
 // so the pipes stay where they are while the orders climb through them.
 let a=0;while(a<k.at.length-2&&rpm>k.at[a+1].rpm)a++;
 const low=k.at[a],high=k.at[a+1],t=Math.max(0,Math.min(1,Math.log(rpm/low.rpm)/Math.log(high.rpm/low.rpm))),blend=(x,y)=>x+(y-x)*t;
 const tone=low.tone.map((v,i)=>blend(v,high.tone[i])),hiss=low.noise.map((v,i)=>blend(v,high.noise[i])),orders={};
 for(const o of new Set([...Object.keys(low.orders),...Object.keys(high.orders)]))orders[o]=blend(low.orders[o]??-24,high.orders[o]??-24);
 const throb=blend(low.throb||0,high.throb||0),bubble=blend(low.bubble||0,high.bubble||0),lope=blend(low.lope,high.lope),wet=blend(low.wet,high.wet),calm=Math.min(1,Math.sqrt(900/rpm));
 const re=new Float64Array(n),im=new Float64Array(n),gas=new Float64Array(n),gim=new Float64Array(n),open=new Float32Array(n),fires=cycles*cyl,span=n/fires;
 let drift=0;
 for(let c=0;c<cycles;c++){
  // She lopes: four cycles round, and never quite the same.
  const weight=1+lope*(Math.sin(TAU*(c%4)/4+.7)+.35*noise());
  for(let i=0;i<cyl;i++){
   drift=.8*drift+.2*noise();
   const at=(c*cyl+i+.035*calm*calm*noise())*span,power=Math.max(.1,weight*(1+throb*Math.sin(TAU*2*i/cyl))*k.cylinder[i]**(1+2.5*Math.min(1,(700/rpm)**3))*(1+.07*calm*calm*(noise()+drift))),first=Math.floor(at),part=at-first;
   re[(first+n)%n]+=power*(1-part);re[(first+1+n)%n]+=power*part;
   // Water and gas behind each push; now and then a bubble bursts much louder.
   const burst=power*(.7+1.2*chance()**3*calm+.4*(1-calm)),length=rate*(.004+.012*calm*chance());
   for(let j=0;j<length*4;j++)open[(first+j+n)%n]+=burst*Math.min(1,j/(rate*.0006))*Math.exp(-j/length);
  }
 }
 let mean=0;for(const v of open)mean+=v/n;
 for(let i=0;i<n;i++)gas[i]=noise()*(1-wet+wet*open[i]/mean);
 fft(re,im);fft(gas,gim);
 const turn=onset(tone,n,rate);
 for(let j=1;j<n/2;j++){const c=Math.cos(turn[j]),s=Math.sin(turn[j]),x=re[j],y=im[j];re[j]=x*c-y*s;im[j]=x*s+y*c;re[n-j]=re[j];im[n-j]=-im[j];}
 re[0]=im[0]=0;shape(re,im,rate,tone);shape(gas,gim,rate,hiss);
 // Both curves are power per Hz of one recording, so they add as they stood.
 let body=0,air=0,want=0,wanted=0;for(let j=1;j<n/2;j++){const f=j*rate/n;body+=re[j]**2+im[j]**2;air+=gas[j]**2+gim[j]**2;want+=curve(tone,f);wanted+=curve(hiss,f);}
 const g=k.gas*Math.sqrt(wanted/want*body/air);
 fft(re,im,1);fft(gas,gim,1);
 const pure=balance(Float32Array.from(re),cycles,cyl,orders),out=new Float32Array(n);
 for(let i=0;i<n;i++)out[i]=pure[i]+g*gas[i];
 if(bubble){
  // Short rising blips, as when gas breaks the surface by the leg.
  level(out,1);
  for(let b=Math.round(bubble*14*n/rate);b>0;b--){
   const at=Math.floor(chance()*n),f=170+260*chance(),size=bubble*(.5+1.5*chance()**2),length=rate*(.012+.02*chance());
   let phase=0;for(let j=0;j<length*4;j++){phase+=TAU*f*(1+.6*j/(length*4))/rate;out[(at+j)%n]+=size*Math.sin(phase)*Math.min(1,j/(rate*.002))*Math.exp(-j/length);}
  }
 }
 return {samples:level(out),rate,rpm,cycles};
}
function render(kind,step,rate=RATE){
 if(KINDS[kind].at)return voiced(KINDS[kind],step);
 const k=KINDS[kind],rpm=k.steps[step],cycles=cyclesAt(rpm),n=Math.round(cycles*120/rpm*rate),noise=random(k.seed+step*97),fires=cycles*k.cylinders;
 const banks=[new Float32Array(n),new Float32Array(n)],hiss=new Float32Array(n),knocks=k.knock?new Float32Array(n):null,degree=rate/(rpm*6);
 // At speed the cylinders follow each other more evenly than when she idles.
 const calm=Math.min(1,Math.sqrt(900/rpm)),attack=Math.max(1,k.attack*degree),decay=k.decay*degree,tail=Math.ceil(attack+decay*5);
 let drift=0;
 for(let i=0;i<fires;i++){
  const cylinder=i%k.cylinders;drift=.8*drift+.2*noise();
  const power=(k.bank[cylinder]?k.weak:1)*(1+k.uneven*calm*(noise()+.6*drift)+.07*Math.sin(cylinder*2.4+k.seed)),at=(i/fires+k.early*calm*noise()/k.cylinders/cycles)*n,first=Math.ceil(at),out=banks[k.bank[cylinder]];
  for(let j=0;j<tail;j++){const t=first+j-at,push=power*(t<attack?.5-.5*Math.cos(Math.PI*t/attack):Math.exp(-(t-attack)/decay)),q=(first+j+n)%n;out[q]+=push;hiss[q]+=push*push;}
  if(knocks){const q=(Math.round(at+k.knock.at*degree)+n)%n,hit=k.knock.level*(1+.5*noise());knocks[q]+=hit*rate/4000;knocks[(q+Math.round(rate*.0011))%n]-=hit*.45*rate/4000;}
 }
 const out=new Float32Array(n);
 // The step from push to rest is what makes the pipes ring.
 for(const [b,input] of banks.entries()){
  let last=input[n-1];const edge=new Float32Array(n);for(let i=0;i<n;i++){edge[i]=(input[i]-last)*rate/2200;last=input[i];}
  ring(edge,rate,k.pipes,b?k.second:1,out);
 }
 // Gas rushing out behind each push.
 const soft=1-Math.exp(-TAU*k.gasTone/rate);let low=0,lower=0;
 for(let i=0;i<n;i++){const v=noise();low+=soft*(v-low);lower+=.02*(low-lower);out[i]+=k.gas*hiss[i]*(low-lower)*2.2;}
 if(knocks){const metal=new Float32Array(n);ring(knocks,rate,k.knock.tones,1,metal);for(let i=0;i<n;i++)out[i]+=metal[i];}
 return {samples:level(balance(out,cycles,k.cylinders,k.tones)),rate,rpm,cycles};
}
return {KINDS,RATE,render,level,balance,cyclesAt};
});
