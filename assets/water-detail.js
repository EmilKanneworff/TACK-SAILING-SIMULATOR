/* One tile of wind-driven wavelets, synthesised once at start-up.
   The saturated range of a wind sea has equal slope variance per octave, so
   height variance falls as k^-4. Horizontal displacement then sharpens crests
   and widens troughs (Tessendorf, "Simulating Ocean Water").
   Channels: slope along the wind, slope across it, crest folding, height. */
(function(root){
  'use strict';
  const SIZE=256,SLOPE_RANGE=3.4,CHOPPY=.44;
  // Tile lengths in metres. The ratios share no small common multiple.
  const LAYERS=Object.freeze([
    Object.freeze({length:17.3,turn:.17,speed:1.92}),
    Object.freeze({length:10.9,turn:-.21,speed:1.52}),
    Object.freeze({length:2.9,turn:.07,speed:.79})
  ]);
  function random(seed){
    return ()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);
      t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};
  }
  function transform(re,im,offset,stride,n){
    for(let i=1,j=0;i<n;i++){
      let bit=n>>1;
      for(;j&bit;bit>>=1)j^=bit;
      j^=bit;
      if(i<j){const a=offset+i*stride,b=offset+j*stride;
        let t=re[a];re[a]=re[b];re[b]=t;t=im[a];im[a]=im[b];im[b]=t;}
    }
    for(let span=2;span<=n;span<<=1){
      const angle=2*Math.PI/span,half=span>>1;
      for(let k=0;k<half;k++){
        const wr=Math.cos(angle*k),wi=Math.sin(angle*k);
        for(let i=k;i<n;i+=span){
          const a=offset+i*stride,b=a+half*stride,x=re[b]*wr-im[b]*wi,y=re[b]*wi+im[b]*wr;
          re[b]=re[a]-x;im[b]=im[a]-y;re[a]+=x;im[a]+=y;
        }
      }
    }
  }
  function inverse(re,im,n){
    for(let i=0;i<n;i++)transform(re,im,i*n,1,n);
    for(let i=0;i<n;i++)transform(re,im,i,n,n);
  }
  const rms=field=>Math.sqrt(field.reduce((sum,x)=>sum+x*x,0)/field.length);
  function build(n=SIZE){
    const total=n*n,next=random(7411),gauss=()=>Math.sqrt(-2*Math.log(1-next()))*Math.cos(2*Math.PI*next());
    const hr=new Float64Array(total),hi=new Float64Array(total),dr=new Float64Array(total),di=new Float64Array(total);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const x=i<n/2?i:i-n,y=j<n/2?j:j-n,k=Math.hypot(x,y);
      // The physical spectrum and mesh already hold everything longer.
      if(k<3.5||k>n*.36||x<=0)continue;
      const cosine=x/k,narrow=11/Math.pow(k/4,.62);
      const low=1-Math.exp(-Math.pow(k/5.2,4)),high=Math.exp(-Math.pow(k/(n*.27),4));
      const a=low*high*Math.pow(cosine,narrow)/(k*k),p=a*gauss(),q=a*gauss(),at=j*n+i;
      hr[at]=p;hi[at]=q;
      // Two real displacement fields share one complex transform.
      const ax=-q*cosine,ay=p*cosine,bx=-q*y/k,by=p*y/k;
      dr[at]+=.5*(ax-by);di[at]+=.5*(ay+bx);
      const mirror=((n-j)%n)*n+(n-i)%n;
      dr[mirror]+=.5*(ax+by);di[mirror]+=.5*(-ay+bx);
    }
    inverse(hr,hi,n);inverse(dr,di,n);
    const wrap=n-1,at=(f,x,y)=>{
      const i=Math.floor(x),j=Math.floor(y),u=x-i,v=y-j,a=(j&wrap)*n,b=((j+1)&wrap)*n,l=i&wrap,r=(i+1)&wrap;
      return (f[a+l]*(1-u)+f[a+r]*u)*(1-v)+(f[b+l]*(1-u)+f[b+r]*u)*v;
    };
    const stretch=new Float64Array(total);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)
      stretch[j*n+i]=(dr[j*n+((i+1)&wrap)]-dr[j*n+((i-1)&wrap)])/2;
    const pull=CHOPPY/rms(stretch),height=new Float64Array(total),fold=new Float64Array(total);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      let x=i,y=j;
      for(let step=0;step<5;step++){
        const u=at(dr,x,y),v=at(di,x,y);
        x+=(i-pull*u-x)*.7;y+=(j-pull*v-y)*.7;
      }
      height[j*n+i]=at(hr,x,y);
      fold[j*n+i]=-pull*at(stretch,x,y);
    }
    const sx=new Float64Array(total),sy=new Float64Array(total);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const k=j*n+i;
      sx[k]=(height[j*n+((i+1)&wrap)]-height[j*n+((i-1)&wrap)])/2;
      sy[k]=(height[((j+1)&wrap)*n+i]-height[((j-1)&wrap)*n+i])/2;
    }
    const slope=Math.hypot(rms(sx),rms(sy)),lift=rms(height),data=new Uint8Array(total*4);
    const byte=x=>Math.max(0,Math.min(255,Math.round(127.5+127.5*x)));
    for(let k=0;k<total;k++){
      data[k*4]=byte(sx[k]/slope/SLOPE_RANGE);
      data[k*4+1]=byte(sy[k]/slope/SLOPE_RANGE);
      data[k*4+2]=byte(fold[k]);
      data[k*4+3]=byte(height[k]/lift/SLOPE_RANGE);
    }
    return {data,size:n};
  }
  function texture(T){
    const {data,size}=build(),t=new T.DataTexture(data,size,size,T.RGBAFormat);
    t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;
    t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;
    return t;
  }
  const f=x=>x.toFixed(6);
  // Each layer travels along its own heading at the phase speed of its
  // dominant wavelet. Crossing layers interfere, so the surface keeps changing.
  const shader=`
    uniform sampler2D rippleNormals;uniform vec2 detailAxis;uniform vec4 windChopDrift;
${LAYERS.map(({length,turn},i)=>{
    const c=f(Math.cos(turn)),s=f(Math.sin(turn)),phase='xyz'[i];
    return `    vec4 wavelets${i}(vec2 p,float bias){
      vec2 along=vec2(detailAxis.x*${c}-detailAxis.y*${s},detailAxis.x*${s}+detailAxis.y*${c}),across=vec2(-along.y,along.x);
      vec4 t=texture2D(rippleNormals,vec2(dot(p,along),dot(p,across))/${f(length)}-vec2(windChopDrift.${phase},0.),bias)*2.-1.;
      return vec4((along*t.x+across*t.y)*${f(SLOPE_RANGE)},t.z,t.w);
    }`;}).join('\n')}
  `;
  const api={build,texture,shader,random,inverse,LAYERS,SLOPE_RANGE};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  root.SailingWaterDetail=api;
})(globalThis);
