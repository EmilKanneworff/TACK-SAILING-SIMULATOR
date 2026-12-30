/* Shared bathymetry and accumulated wave phase along incoming rays.
 * World x=east, y=north. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(root){
  'use strict';
  const metricBounds=root.ArchipelagoData?.fieldBounds;
  const bounds=Object.freeze(metricBounds??{minX:-1300,maxX:1300,minY:-1500,maxY:600});
  const resolution=metricBounds?root.ArchipelagoData.cell?.depth??20*(root.ArchipelagoData.horizontalScale??1):10;
  const width=1+Math.ceil((bounds.maxX-bounds.minX)/resolution),height=1+Math.ceil((bounds.maxY-bounds.minY)/resolution),minDepth=-8,span=48;
  const stepX=(bounds.maxX-bounds.minX)/(width-1),stepY=(bounds.maxY-bounds.minY)/(height-1);
  const open={depth:minDepth+span,dx:0,dy:0};
  // The sea beyond has a coarser grid, in rows under the near one in the same
  // texture, so that the water needs no sampler more.
  const far=root.ArchipelagoData?.outerBounds,farResolution=20;
  const farWidth=far?1+Math.ceil((far.maxX-far.minX)/farResolution):0,farHeight=far?1+Math.ceil((far.maxY-far.minY)/farResolution):0;
  const rows=height+farHeight;
  let grid;
  function data(){
    if(grid)return grid;
    const baked=root.TackArchipelagoFields?.depth;
    if(baked?.length===width*rows*4)return (grid=baked);
    if(root.TackArchipelagoFields)throw Error('Produktionsbuildets dybdegitter har forkerte dimensioner.');
    grid=new Uint8Array(width*rows*4);
    // Rows of the outer sea are narrower than the texture; the rest stays flat.
    for(let k=3;k<grid.length;k+=4)grid[k]=255;
    const put=(k,d,blend)=>{
      const value=Math.round(65535*((1-blend)+blend*Math.max(0,Math.min(1,(d-minDepth)/span))));
      grid[k*4]=value>>8;grid[k*4+1]=value&255;grid[k*4+3]=255;
    };
    for(let j=0;j<height;j++)for(let i=0;i<width;i++){
      // Without a sea beyond, the edge fades to open water.
      const t=far?1:Math.min(1,Math.min(i,j,width-1-i,height-1-j)/5),blend=t*t*(3-2*t);
      put(j*width+i,-root.SailingWorld.heightAt(bounds.minX+i*stepX,bounds.minY+j*stepY),blend);
    }
    if(far)beyond(put);
    return grid;
  }
  // The outer sea is read from the outlines and the survey alone: asking the
  // whole world for every cell of it would hold up the start by seconds.
  function beyond(put){
    const land=new Uint8Array(farWidth*farHeight),world=root.SailingWorld;
    for(const island of world.ISLANDS){
      const points=island.points;
      const from=Math.max(0,Math.ceil((island.minY-far.minY)/farResolution)),to=Math.min(farHeight-1,Math.floor((island.maxY-far.minY)/farResolution));
      for(let j=from;j<=to;j++){
        const y=far.minY+j*farResolution,cross=[];
        for(let k=0,l=points.length-1;k<points.length;l=k++){
          const a=points[l],b=points[k];
          if(a.y>y!==b.y>y)cross.push(a.x+(y-a.y)/(b.y-a.y)*(b.x-a.x));
        }
        cross.sort((a,b)=>a-b);
        for(let k=0;k+1<cross.length;k+=2){
          const a=Math.max(0,Math.ceil((cross[k]-far.minX)/farResolution)),b=Math.min(farWidth-1,Math.floor((cross[k+1]-far.minX)/farResolution));
          if(b>=a)land.fill(1,j*farWidth+a,j*farWidth+b+1);
        }
      }
    }
    for(let j=0;j<farHeight;j++)for(let i=0;i<farWidth;i++){
      const k=j*farWidth+i;
      // The shore cells shelve towards the waterline.
      const shore=i&&land[k-1]||i<farWidth-1&&land[k+1]||j&&land[k-farWidth]||j<farHeight-1&&land[k+farWidth];
      const depth=land[k]?-3:(world.surveyedDepth(far.minX+i*farResolution,far.minY+j*farResolution)??30)*(shore?.4:1);
      put((height+j)*width+i,depth,1);
    }
  }
  function sample(x,y){
    let u=(x-bounds.minX)/stepX,v=(y-bounds.minY)/stepY,dx=stepX,dy=stepY,wide=width,high=height,first=0;
    if(u<0||v<0||u>width-1||v>height-1){
      if(!far)return open;
      u=(x-far.minX)/farResolution;v=(y-far.minY)/farResolution;dx=dy=farResolution;wide=farWidth;high=farHeight;first=height;
      if(u<0||v<0||u>wide-1||v>high-1)return open;
    }
    const i=Math.min(wide-2,Math.floor(u)),j=Math.min(high-2,Math.floor(v));
    const a=u-i,b=v-j,bytes=data(),k=((first+j)*width+i)*4,row=width*4;
    const read=i=>minDepth+span*(bytes[i]*256+bytes[i+1])/65535;
    const f=read(k),g=read(k+4),h=read(k+row),l=read(k+row+4);
    return {depth:(f*(1-a)+g*a)*(1-b)+(h*(1-a)+l*a)*b,dx:((g-f)*(1-b)+(l-h)*b)/dx,dy:((h-f)*(1-a)+(l-g)*a)/dy};
  }
  const damp=(depth,limit)=>{
    const q=Math.max(0,Math.min(1,depth/limit));
    return {value:q*q*(3-2*q),slope:6*q*(1-q)/limit};
  };
  const gravity=9.82,phaseRange=1024,breakingRatio=.68,breakingOnset=.6;
  // Smooth saturation of the combined significant height above a shoal.
  // The derivative is with respect to Hs / (breakingRatio * depth).
  function breakingLimit(ratio){
    if(ratio<=breakingOnset)return {gain:1,derivative:0};
    const span=1-breakingOnset,tail=span/(span+ratio-breakingOnset);
    const gain=(1-span*tail)/ratio;
    return {gain,derivative:(tail*tail-gain)/ratio};
  }
  // Invert omega²=g*k*tanh(k*h). The polynomial gives a close initial k in
  // intermediate depth as well as the deep- and shallow-water limits.
  function waveNumber(deepK,depth){
    const h=Math.max(1e-6,depth),x=deepK*h;
    if(x>=5)return deepK;
    const polynomial=1+x*(.66667+x*(.35550+x*(.16085+x*(.06321+x*(.02175+x*.00654)))));
    return Math.sqrt(x*x+x/polynomial)/h;
  }
  function phaseVelocity(wavelength,depth){
    const k=2*Math.PI/wavelength;
    return Math.sqrt(gravity/k*Math.tanh(k*Math.max(0,depth)));
  }
  function waveGain(depth,limit,deepK){
    if(depth<=0)return 0;
    const bottom=damp(depth,limit).value;
    if(depth*deepK>=5)return bottom;
    const k=waveNumber(deepK,depth),relativeDepth=2*k*depth;
    const groupRatio=deepK/k*(1+relativeDepth/Math.sinh(relativeDepth));
    return bottom*Math.min(1.55,1/Math.sqrt(groupRatio));
  }
  const pathWidth=1+Math.ceil((width-1)/2),pathHeight=1+Math.ceil((height-1)/2);
  const pathStepX=(bounds.maxX-bounds.minX)/(pathWidth-1),pathStepY=(bounds.maxY-bounds.minY)/(pathHeight-1);
  const paths=new Map();
  let pathDepth;
  // The wave phase lags as over at least this depth. Wide surveyed shallows
  // would otherwise bend the sea far from them, also in the harbours.
  const PHASE_DEPTH=5;
  // How fast the lag may change from place to place, in metres per metre.
  // Rays are marched one by one, and behind a point of land one starts afresh
  // beside another that has crossed kilometres of shallows. Unbounded, the
  // lag jumped by hundreds of metres in one cell, and the waves there were
  // crushed into vertical walls.
  const PHASE_SLANT=.5;
  // Halfway between the nearest even field below and above the marched one.
  // Where the lag is already even, both are the lag itself. Land holds no waves
  // and only hands the values on.
  // One pass down the grid and one back carry a value as far as it reaches.
  // It runs while the game does, so the four neighbours are written out.
  let low,high;
  function even(travel){
    const w=pathWidth,n=travel.length,side=PHASE_SLANT*pathStepX,up=PHASE_SLANT*pathStepY,slant=PHASE_SLANT*Math.hypot(pathStepX,pathStepY);
    low??=new Float32Array(n);high??=new Float32Array(n);
    for(let k=0;k<n;k++){const wet=pathDepth[k]>0;low[k]=wet?travel[k]:1e9;high[k]=wet?travel[k]:-1e9;}
    for(let pass=0;pass<2;pass++){
      const way=pass?-1:1,first=pass?w-1:0,last=pass?0:w-1;
      for(let c=0,k=pass?n-1:0;c<n;c++,k+=way){
        const i=k%w;let a=low[k],b=high[k],m;
        if(i!==first){m=k-way;if(low[m]+side<a)a=low[m]+side;if(high[m]-side>b)b=high[m]-side;}
        if(c>=w){
          m=k-way*w;if(low[m]+up<a)a=low[m]+up;if(high[m]-up>b)b=high[m]-up;
          if(i!==first){m=k-way*(w+1);if(low[m]+slant<a)a=low[m]+slant;if(high[m]-slant>b)b=high[m]-slant;}
          if(i!==last){m=k-way*(w-1);if(low[m]+slant<a)a=low[m]+slant;if(high[m]-slant>b)b=high[m]-slant;}
        }
        low[k]=a;high[k]=b;
      }
    }
    for(let k=0;k<n;k++){const v=.5*(low[k]+high[k]);travel[k]=v>0&&v<1e8?v:0;}
  }
  const roundBearing=angle=>((Math.round(angle/10)*10)%360+360)%360;
  const roundPeriod=period=>Math.max(.75,Math.round(period*4)/4);
  function pathField(longBearing,shortBearing,longPeriod,shortPeriod){
    const signatures=[[roundBearing(longBearing),roundPeriod(longPeriod)],[roundBearing(shortBearing),roundPeriod(shortPeriod)]];
    const key=signatures.flat().join(':');
    if(paths.has(key))return paths.get(key);
    if(!pathDepth){
      pathDepth=new Float32Array(pathWidth*pathHeight);
      for(let j=0;j<pathHeight;j++)for(let i=0;i<pathWidth;i++)
        pathDepth[j*pathWidth+i]=sample(bounds.minX+i*pathStepX,bounds.minY+j*pathStepY).depth;
    }
    const bytes=new Uint8Array(pathWidth*pathHeight*4),travel=new Float32Array(pathWidth*pathHeight);
    for(const [band,[bearing,period]] of signatures.entries()){
      const angle=bearing*Math.PI/180,fx=-Math.sin(angle),fy=-Math.cos(angle);
      const alongX=Math.abs(fx)/pathStepX>=Math.abs(fy)/pathStepY;
      const along=alongX?fx:fy,across=alongX?fy:fx,sign=Math.sign(along);
      const rows=alongX?pathWidth:pathHeight,columns=alongX?pathHeight:pathWidth;
      const distance=(alongX?pathStepX:pathStepY)/Math.abs(along),shift=distance*across/(alongX?pathStepY:pathStepX);
      const index=(i,j)=>alongX?i+j*pathWidth:j+i*pathWidth;
      const deepK=(2*Math.PI/period)**2/gravity,indices=new Float32Array(401);
      for(let i=1;i<indices.length;i++)indices[i]=waveNumber(deepK,Math.max(.6,i*.1))/deepK-1;
      for(let row=0;row<rows;row++)for(let col=0;col<columns;col++){
        const i=sign>0?row:rows-1-row,k=index(i,col),d=pathDepth[k];
        const previous=col-shift,a=Math.floor(previous),weight=previous-a;
        let upstream=0;
        if(row&&a>=0&&a<columns-1)upstream=travel[index(i-sign,a)]*(1-weight)+travel[index(i-sign,a+1)]*weight;
        const excess=d>0?indices[Math.min(400,Math.round(Math.max(PHASE_DEPTH,d)*10))]:0;
        // Stop the incoming ray across land. Energy leaking around a
        // headland is already reduced by the shared directional exposure.
        travel[k]=d>0?upstream+distance*excess:0;
      }
      for(let j=0;j<pathHeight;j++)for(let i=0;i<pathWidth;i++){
        const t=Math.min(1,Math.min(i,j,pathWidth-1-i,pathHeight-1-j)/8);
        travel[j*pathWidth+i]*=t*t*(3-2*t);
      }
      even(travel);
      for(let k=0;k<travel.length;k++){
        const value=Math.round(65535*Math.min(1,travel[k]/phaseRange));
        bytes[k*4+band*2]=value>>8;bytes[k*4+band*2+1]=value&255;
      }
    }
    const result={key,data:bytes,width:pathWidth,height:pathHeight};
    paths.set(key,result);
    if(paths.size>8)paths.delete(paths.keys().next().value);
    return result;
  }
  const flatPath={v:0,dx:0,dy:0};
  function samplePath(field,x,y,band){
    const u=(x-bounds.minX)/pathStepX,v=(y-bounds.minY)/pathStepY;
    if(u<0||v<0||u>pathWidth-1||v>pathHeight-1)return flatPath;
    const i=Math.min(pathWidth-2,Math.floor(u)),j=Math.min(pathHeight-2,Math.floor(v));
    const a=u-i,b=v-j,bytes=field.data,k=(j*pathWidth+i)*4+band*2,row=pathWidth*4;
    const f=bytes[k]*256+bytes[k+1],g=bytes[k+4]*256+bytes[k+5];
    const h=bytes[k+row]*256+bytes[k+row+1],l=bytes[k+row+4]*256+bytes[k+row+5],scale=phaseRange/65535;
    return {v:((f*(1-a)+g*a)*(1-b)+(h*(1-a)+l*a)*b)*scale,
      dx:((g-f)*(1-b)+(l-h)*b)*scale/pathStepX,dy:((h-f)*(1-a)+(l-g)*a)*scale/pathStepY};
  }
  const shaderOrigin=[bounds.minX,bounds.minY].map(value=>value.toFixed(3)).join(',');
  const shaderExtent=[bounds.maxX-bounds.minX,bounds.maxY-bounds.minY].map(value=>value.toFixed(3)).join(',');
  const shader=`
    uniform sampler2D bathymetryMap;
    float seaDepth(vec2 p){
      vec2 uv=(vec2(p.x,-p.y)-vec2(${shaderOrigin}))/vec2(${shaderExtent});
      vec2 cell=uv*vec2(${width-1}.0,${height-1}.0);
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))){${far?`
        uv=(vec2(p.x,-p.y)-vec2(${far.minX.toFixed(3)},${far.minY.toFixed(3)}))/${farResolution}.0;
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(${farWidth-1}.0,${farHeight-1}.0))))return 40.;
        cell=uv+vec2(0.,${height}.0);`:`
        return 40.;`}
      }
      vec2 value=texture2D(bathymetryMap,(cell+.5)/vec2(${width}.0,${rows}.0)).rg;
      return -8.+48.*dot(value,vec2(256./257.,1./257.));
    }
    uniform sampler2DArray wavePaths;
    vec2 wavePath(float layer,vec2 p){
      vec2 uv=(vec2(p.x,-p.y)-vec2(${shaderOrigin}))/vec2(${shaderExtent});
      if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return vec2(0.);
      vec4 value=texture(wavePaths,vec3((uv*vec2(${pathWidth-1}.0,${pathHeight-1}.0)+.5)/vec2(${pathWidth}.0,${pathHeight}.0),layer));
      return ${phaseRange}.0*vec2(dot(value.rg,vec2(256./257.,1./257.)),dot(value.ba,vec2(256./257.,1./257.)));
    }
    float shallowWaveGain(float d,float limit,float deepK){
      if(d<=0.)return 0.;
      float bottom=smoothstep(0.,limit,d),h=max(.000001,d),x=deepK*h;
      if(x>=5.)return bottom;
      float polynomial=1.+x*(.66667+x*(.35550+x*(.16085+x*(.06321+x*(.02175+x*.00654)))));
      float k=sqrt(x*x+x/polynomial)/h,relativeDepth=2.*k*d;
      float groupRatio=deepK/k*(1.+relativeDepth/max(.000001,.5*(exp(relativeDepth)-exp(-relativeDepth))));
      return bottom*min(1.55,inversesqrt(groupRatio));
    }
    vec2 breakingLimit(float ratio){
      const float span=${(1-breakingOnset).toFixed(2)};
      float tail=span/(span+ratio-${breakingOnset});
      float gain=(1.-span*tail)/ratio;
      return vec2(gain,(tail*tail-gain)/ratio);
    }
  `;
  root.SailingWaterDepth={data,sample,damp,width,height:rows,core:height,shader,waveNumber,phaseVelocity,waveGain,pathField,samplePath,
    breakingLimit,breakingRatio,breakingOnset,swellDepth:2.4,chopDepth:1.4};
});
