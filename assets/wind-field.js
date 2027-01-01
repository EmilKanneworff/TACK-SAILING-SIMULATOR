/* Mean flow over the sailing terrain, plus deterministic travelling gusts.
 * World x is east, y north. Bearings are the direction the wind comes from. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
  'use strict';

  const baseStep=g.ArchipelagoData?.fieldBounds?25:10;
  const CONFIG=Object.freeze({
    referenceHeight:g.SailingSettings?.WIND_REFERENCE_HEIGHT??2,roughnessLength:.0002,maxSpeed:20,gridStep:g.ArchipelagoData?.cell?.wind??baseStep*(g.ArchipelagoData?.horizontalScale??1),directionStep:5,maxDeficit:.78,
    terrainMemory:155,landFetch:55,edgeFade:140,seed:2647
  });
  const B=Object.freeze(g.ArchipelagoData?.fieldBounds??{minX:-1300,maxX:1300,minY:-1500,maxY:600});
  const width=1+(B.maxX-B.minX)/CONFIG.gridStep,height=1+(B.maxY-B.minY)/CONFIG.gridStep;
  const DEG=Math.PI/180,cache=new Map(),pending=new Map();
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const smooth=x=>{const n=clamp(x,0,1);return n*n*(3-2*n);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const wrap=d=>((d%360)+360)%360;
  const maxHeightScale=40;
  const GUST_PACE=g.SailingSettings?.GUST_PACE??.84;
  let ground,lastDirection,lastField;

  // Share of the ground wind that what grows there takes away. The woods and
  // hedges are the mapped ones, so the lee lies where the trees are drawn.
  const GROWTH={wood:.62,orchard:.40,scrub:.34,town:.30,field:.10,lawn:.08,meadow:.07,open:.07,marsh:.06};

  function groundRaster(){
    const world=g.SailingWorld,plants=g.SailingLandCover,step=CONFIG.gridStep,pad=Math.ceil(480/step)*step;
    const x0=B.minX-pad,y0=B.minY-pad,w=width+2*pad/step,h=height+2*pad/step;
    const baked=g.TackArchipelagoFields?.wind;
    if(baked?.land.length===w*h&&baked.relief.length===w*h&&baked.cover.length===w*h)return {...baked,x0,y0,w,h};
    if(g.TackArchipelagoFields)throw Error('Produktionsbuildets terrængitter har forkerte dimensioner.');
    const land=new Uint8Array(w*h),relief=new Float32Array(w*h),cover=new Float32Array(w*h);
    const houses=(world.LANDMARKS||[]).filter(p=>p.kind==='house');
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=x0+i*step,y=y0+j*step,k=j*w+i;
      for(let index=0;index<world.ISLANDS.length;index++){
        const island=world.ISLANDS[index];
        if(x<island.minX||x>island.maxX||y<island.minY||y>island.maxY)continue;
        const point=world.islandSample(island,x,y);
        if(point.distance>0)continue;
        if(!land[k]||point.height>relief[k])land[k]=index+1;
        relief[k]=Math.max(relief[k],point.height);
        cover[k]=Math.max(cover[k],plants?GROWTH[plants.kindAt(x,y)]:(island.forest||0)*.68);
      }
      if(!land[k])continue;
      let buildings=0;
      for(const house of houses){
        const d2=(house.x-x)**2+(house.y-y)**2;
        if(d2<1764)buildings+=.26*(1-d2/1764)**2;
      }
      // Porous covers overlap as one patch of drag, never as individual screens.
      cover[k]=1-(1-clamp(cover[k],0,.8))*(1-clamp(buildings,0,.65));
    }
    return {land,relief,cover,x0,y0,w,h};
  }

  function coefficients(relief,cover,slope,fetch,breadth){
    const height=relief*.9;
    const tall=1-Math.exp(-height/13),steep=clamp(slope/.24,0,1);
    const widthFactor=1-Math.exp(-breadth/44),landFactor=1-Math.exp(-fetch/CONFIG.landFetch);
    const target=Math.min(CONFIG.maxDeficit,(.06+.67*tall+.29*cover+.08*steep)*widthFactor*landFactor);
    return {
      target,
      wakeLength:12+(height+6*cover)*(6.2+2.2*cover),
      heightScale:clamp(4+1.04*height+6*cover,5,maxHeightScale),
      mixing:clamp(.45+.52*cover+.32*steep,0,1)
    };
  }

  function coastSections(direction,startV,cols,step){
    const {dx,dy,cx,cy}=direction;
    const polygons=g.SailingWorld.ISLANDS.map((land,owner)=>{
      const points=land.points||[{x:land.minX,y:land.minY},{x:land.minX,y:land.maxY},
        {x:land.maxX,y:land.maxY},{x:land.maxX,y:land.minY}];
      return {owner:owner+1,points:points.map(p=>({u:p.x*dx+p.y*dy,v:p.x*cx+p.y*cy}))};
    });
    return Array.from({length:cols},(_,col)=>{
      const v=startV+col*step,sections=[];
      for(const {owner,points} of polygons){
        const cuts=[];
        for(let i=0;i<points.length;i++){
          const a=points[i],b=points[(i+1)%points.length];
          if((a.v>v)!==(b.v>v))cuts.push(mix(a.u,b.u,(v-a.v)/(b.v-a.v)));
        }
        cuts.sort((a,b)=>a-b);
        for(let i=0;i+1<cuts.length;i+=2)if(cuts[i+1]-cuts[i]>.01)sections.push({from:cuts[i],to:cuts[i+1],owner});
      }
      sections.sort((a,b)=>a.from-b.from);
      const merged=[];
      for(const section of sections){
        const last=merged.at(-1);
        if(!last||section.from>last.to+1e-5)merged.push(section);
        else if(section.to>last.to){last.to=section.to;last.owner=section.owner;}
      }
      return merged;
    });
  }

  function* build(direction){
    ground ||= groundRaster();
    const step=CONFIG.gridStep,rad=direction*DEG,dx=-Math.sin(rad),dy=-Math.cos(rad),cx=-dy,cy=dx;
    const corners=[[B.minX,B.minY],[B.minX,B.maxY],[B.maxX,B.minY],[B.maxX,B.maxY]];
    const along=corners.map(([x,y])=>x*dx+y*dy),across=corners.map(([x,y])=>x*cx+y*cy);
    const startU=Math.floor((Math.min(...along)-470)/step)*step,startV=Math.floor(Math.min(...across)/step)*step-3*step;
    const rows=Math.ceil((Math.max(...along)-startU)/step)+2,cols=Math.ceil((Math.max(...across)-startV)/step)+5;
    const size=rows*cols,land=new Uint8Array(size),relief=new Float32Array(size),rough=new Float32Array(size);
    const breadth=new Uint16Array(size),exposure=new Float32Array(size),scale=new Float32Array(size),eddy=new Float32Array(size);
    const sections=coastSections({dx,dy,cx,cy},startV,cols,step),shore=[];
    const sectionIndex=new Uint16Array(cols);
    for(let row=0;row<rows;row++){
      const u=startU+row*step;
      let run=0;
      for(let col=0;col<=cols;col++){
        const v=startV+col*step,k=row*cols+col;
        if(col<cols){
          const coast=sections[col];
          while(coast[sectionIndex[col]]?.to<u)sectionIndex[col]++;
          const section=coast[sectionIndex[col]];
          if(section&&section.from<=u)land[k]=section.owner;
          const i=Math.round((u*dx+v*cx-ground.x0)/step),j=Math.round((u*dy+v*cy-ground.y0)/step);
          if(land[k]&&i>=0&&i<ground.w&&j>=0&&j<ground.h){
            const p=j*ground.w+i;
            relief[k]=ground.relief[p];rough[k]=ground.cover[p];
          }
          if(land[k]){run++;continue;}
        }
        for(let n=1;n<=run;n++)breadth[k-n]=run*step;
        run=0;
      }
      if(row%8===7)yield;
    }
    const retainTerrain=Math.exp(-step/CONFIG.terrainMemory),resolutionRatio=step/baseStep;
    const retainCover=.87**resolutionRatio,retainSlope=.84**resolutionRatio,retainBreadth=.95**resolutionRatio;
    for(let col=0;col<cols;col++){
      const wakes=[];
      for(const section of sections[col]){
        if(section.to<startU-step||section.to>startU+rows*step)continue;
        let peak=0,meanCover=0,slope=0,lastRelief=0,crossWidth=0;
        const first=Math.max(0,Math.ceil((section.from-startU)/step));
        const last=Math.min(rows-1,Math.floor((section.to-startU)/step));
        for(let row=first;row<=last;row++){
          const k=row*cols+col;
          peak=Math.max(relief[k],peak*retainTerrain);
          meanCover=mix(rough[k],meanCover,retainCover);
          slope=Math.max(Math.abs(relief[k]-lastRelief)/step,slope*retainSlope);
          lastRelief=relief[k];
          crossWidth=Math.max(breadth[k],crossWidth*retainBreadth);
        }
        const wake={...section,...coefficients(peak,meanCover,slope,section.to-section.from,crossWidth)};
        if(wake.target<.01)continue;
        wakes.push(wake);
        if(wake.target>.055){
          const u=section.to,v=startV+col*step;
          shore.push({x:u*dx+v*cx,y:u*dy+v*cy,owner:section.owner,deficit:wake.target});
        }
      }
      for(let row=0;row<rows;row++){
        const k=row*cols+col,u=startU+row*step;
        let deficit=0,hScale=5,turbulence=0;
        for(const wake of wakes){
          const distance=u-wake.to;
          // Extend into the last land cell for interpolation at the shoreline.
          if(u<Math.max(wake.from,wake.to-step)||distance>=4*wake.wakeLength)continue;
          // A denser core mixes out first, followed by a weaker tail. Both
          // lengths scale with obstacle height in metres, including roughness.
          const downwind=Math.max(0,distance)/wake.wakeLength;
          const fade=(.78*Math.exp(-((downwind/.64)**1.36))+.22*Math.exp(-downwind/1.15))*(1-smooth(downwind-3));
          const loss=wake.target*fade;
          if(loss<=deficit)continue;
          deficit=loss;hScale=wake.heightScale;turbulence=wake.mixing*loss;
        }
        exposure[k]=1-deficit;
        scale[k]=hScale/maxHeightScale;
        eddy[k]=turbulence/CONFIG.maxDeficit;
      }
      if(col%4===3)yield;
    }

    const data=new Uint8Array(width*height*4);
    const cells=[exposure,scale,eddy];
    function read(a,k,along,across){
      return mix(mix(a[k],a[k+1],across),mix(a[k+cols],a[k+cols+1],across),along);
    }
    const spread=12.5/step;
    for(let j=0;j<height;j++){
      for(let i=0;i<width;i++){
        const x=B.minX+i*step,y=B.minY+j*step,k=(j*width+i)*4;
        const u=(x*dx+y*dy-startU)/step,v=(x*cx+y*cy-startV)/step;
        const row=Math.floor(u),col=Math.floor(v),left=Math.floor(v-spread),right=Math.floor(v+spread);
        const base=row*cols,along=u-row,across=v-col,leftMix=(v-spread)-left,rightMix=(v+spread)-right;
        const fade=smooth(Math.min(i,j,width-1-i,height-1-j)*step/CONFIG.edgeFade);
        for(let channel=0;channel<3;channel++){
          const a=cells[channel],raw=.5*read(a,base+col,along,across)+
            .25*(read(a,base+left,along,leftMix)+read(a,base+right,along,rightMix));
          data[k+channel]=Math.round(255*(channel===0?mix(1,raw,fade):channel===2?raw*fade:raw));
        }
        data[k+3]=255;
      }
      if(j%8===7)yield;
    }
    return {data,direction,width,height,bounds:B,shore};
  }

  function store(direction,result){
    cache.delete(direction);
    cache.set(direction,result);
    if(cache.size>8)cache.delete(cache.keys().next().value);
    return result;
  }

  function grid(direction){
    if(cache.has(direction))return store(direction,cache.get(direction));
    const job=pending.get(direction)||build(direction);
    pending.delete(direction);
    let next;
    do{next=job.next();}while(!next.done);
    return store(direction,next.value);
  }

  function prepareGrid(direction){
    if(cache.has(direction))return true;
    if(pending.has(direction))return false;
    const job=build(direction);
    pending.set(direction,job);
    const work=()=>{
      if(pending.get(direction)!==job)return;
      const deadline=performance.now()+2.5;
      let next;
      do{next=job.next();}while(!next.done&&performance.now()<deadline);
      if(!next.done){setTimeout(work,0);return;}
      pending.delete(direction);
      store(direction,next.value);
    };
    setTimeout(work,0);
    return false;
  }

  // Keep fixed-step physics and drawing on the last complete wind field
  // while slices prepare the next bearings on the main event loop.
  function prepare(direction){
    const d=wrap(direction),step=CONFIG.directionStep,lo=Math.floor(d/step)*step;
    const a=prepareGrid(lo),b=d===lo||prepareGrid(wrap(lo+step));
    return a&&b;
  }

  function field(direction){
    const d=wrap(direction);
    if(d===lastDirection)return lastField;
    const step=CONFIG.directionStep,lo=Math.floor(d/step)*step,t=(d-lo)/step;
    const a=grid(lo);
    lastDirection=d;
    lastField={a,b:t===0?a:grid(wrap(lo+step)),blend:smooth(t)};
    return lastField;
  }

  function channel(data,k,row,a,b,c){
    return mix(mix(data[k+c],data[k+c+4],a),mix(data[k+c+row],data[k+c+row+4],a),b)/255;
  }

  // Houses and warehouses along the quays and the canal. The ground grid above
  // is 25 m, too coarse for a canal fifteen metres wide between houses of two
  // storeys, so their lee is worked out here, on a 4 m raster round each
  // harbour, from their mapped outlines and eaves. Behind a solid row the wind
  // near the water is a third of the open wind at a few heights downwind and
  // has come back to four fifths at some twelve heights; a town lets more by.
  const LEE=Object.freeze({cell:4,pad:170,recovery:9,most:.8,keep:24});
  let blocks=null;
  function buildingBlocks(){
    if(blocks)return blocks;
    blocks=[];
    for(const port of g.SeaChart?.ports||[]){
      const boxes=[];
      for(const [,,,eaves,angle,...parts] of [...(port.buildings||[]),...(port.town||[])])for(let k=0;k+3<parts.length;k+=4){
        const l=parts[k+2],w=parts[k+3];
        // The ridge stands some way over the eaves; half of it stops the wind.
        boxes.push({x:port.cx+parts[k],y:port.cy+parts[k+1],c:Math.cos(angle),s:Math.sin(angle),l:l/2,w:w/2,h:(port.deck??1.4)+eaves/10+Math.min(.21*Math.min(l,w),2.7)});
      }
      if(!boxes.length)continue;
      const C=LEE.cell;
      let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
      for(const b of boxes){const r=Math.hypot(b.l,b.w);x0=Math.min(x0,b.x-r);y0=Math.min(y0,b.y-r);x1=Math.max(x1,b.x+r);y1=Math.max(y1,b.y+r);}
      x0=Math.floor((x0-LEE.pad)/C)*C;y0=Math.floor((y0-LEE.pad)/C)*C;
      const w=Math.ceil((x1+LEE.pad-x0)/C)+1,h=Math.ceil((y1+LEE.pad-y0)/C)+1,roofs=new Float32Array(w*h);
      for(const b of boxes){
        const r=Math.hypot(b.l,b.w);
        for(let j=Math.max(0,Math.floor((b.y-r-y0)/C));j<=Math.min(h-1,Math.ceil((b.y+r-y0)/C));j++)
          for(let i=Math.max(0,Math.floor((b.x-r-x0)/C));i<=Math.min(w-1,Math.ceil((b.x+r-x0)/C));i++){
            const u=x0+i*C-b.x,v=y0+j*C-b.y;
            if(Math.abs(u*b.c+v*b.s)<=b.l+C/2&&Math.abs(v*b.c-u*b.s)<=b.w+C/2&&roofs[j*w+i]<b.h)roofs[j*w+i]=b.h;
          }
      }
      blocks.push({id:port.id,x0,y0,w,h,roofs,lee:new Map()});
    }
    return blocks;
  }
  // The lee for wind from one bearing, carried downwind across the raster in
  // one sweep: each cell takes what the cells two lengths upwind of it hold,
  // weakened over that distance by the height of the roof that made it, or
  // the lee of its own roof if that is more. Along a line this is the lee of
  // the strongest roof upwind, falling off over some nine of its heights; the
  // blend between cells spreads it a little to the sides, as the air does.
  function sweep(block,direction){
    const {w,h,roofs}=block,C=LEE.cell,step=2,a=direction*DEG,ux=Math.sin(a),uy=Math.cos(a);
    const lee=new Float32Array(w*h),from=new Float32Array(w*h);
    const xFirst=Math.abs(ux)>=Math.abs(uy);
    const outer=xFirst?w:h,inner=xFirst?h:w,flipOuter=(xFirst?ux:uy)>0,flipInner=(xFirst?uy:ux)>0;
    const ox=ux*step,oy=uy*step;
    for(let A=0;A<outer;A++){
      const o=flipOuter?outer-1-A:A;
      for(let Bn=0;Bn<inner;Bn++){
        const n=flipInner?inner-1-Bn:Bn,i=xFirst?o:n,j=xFirst?n:o,k=j*w+i;
        let best=0,height=0;
        const qx=i+ox,qy=j+oy;
        if(qx>=0&&qy>=0&&qx<w-1&&qy<h-1){
          const fi=Math.floor(qx),fj=Math.floor(qy),fa=qx-fi,fb=qy-fj,q=fj*w+fi;
          const w00=(1-fa)*(1-fb),w10=fa*(1-fb),w01=(1-fa)*fb,w11=fa*fb;
          const held=lee[q]*w00+lee[q+1]*w10+lee[q+w]*w01+lee[q+w+1]*w11;
          if(held>.002){
            height=Math.max(.5,(from[q]*w00+from[q+1]*w10+from[q+w]*w01+from[q+w+1]*w11)/Math.max(1e-6,(lee[q]>0?w00:0)+(lee[q+1]>0?w10:0)+(lee[q+w]>0?w01:0)+(lee[q+w+1]>0?w11:0)));
            best=held*Math.exp(-step*C/(LEE.recovery*height));
          }
        }
        const roof=roofs[k];
        if(roof>.5){const own=LEE.most*(1-Math.exp(-roof/3));if(own>=best){best=own;height=roof;}}
        lee[k]=best;from[k]=height;
      }
    }
    return lee;
  }
  function leeGrid(block,direction){
    let grid=block.lee.get(direction);
    if(!grid){
      grid=sweep(block,direction);
      if(block.lee.size>=LEE.keep)block.lee.delete(block.lee.keys().next().value);
      block.lee.set(direction,grid);
    }
    return grid;
  }
  function leeIn(block,grid,x,y){
    const u=(x-block.x0)/LEE.cell,v=(y-block.y0)/LEE.cell,i=Math.min(block.w-2,Math.floor(u)),j=Math.min(block.h-2,Math.floor(v)),a=u-i,b=v-j,k=j*block.w+i;
    return mix(mix(grid[k],grid[k+1],a),mix(grid[k+block.w],grid[k+block.w+1],a),b);
  }
  // The same lee as a raster for the water: the harbour holding the point,
  // for the bearing given, blended between the two nearest bearings.
  function buildingLeeRaster(x,y,direction){
    for(const block of buildingBlocks()){
      if(x<block.x0||y<block.y0||x>block.x0+(block.w-1)*LEE.cell||y>block.y0+(block.h-1)*LEE.cell)continue;
      const d=wrap(direction),step=CONFIG.directionStep,lo=Math.floor(d/step)*step,t=(d-lo)/step,a=leeGrid(block,lo);
      let data=a;
      if(t>0){const b=leeGrid(block,wrap(lo+step));data=new Float32Array(a.length);for(let k=0;k<a.length;k++)data[k]=mix(a[k],b[k],t);}
      return {id:block.id,x0:block.x0,y0:block.y0,w:block.w,h:block.h,cell:LEE.cell,data};
    }
    return null;
  }
  function buildingLee(x,y,direction){
    for(const block of buildingBlocks()){
      if(x<block.x0||y<block.y0||x>block.x0+(block.w-1)*LEE.cell||y>block.y0+(block.h-1)*LEE.cell)continue;
      const d=wrap(direction),step=CONFIG.directionStep,lo=Math.floor(d/step)*step,t=(d-lo)/step;
      const a=leeIn(block,leeGrid(block,lo),x,y);
      return t===0?a:mix(a,leeIn(block,leeGrid(block,wrap(lo+step)),x,y),t);
    }
    return 0;
  }

  function terrain(x,y,direction,enabled=true,z=CONFIG.referenceHeight){
    const open=terrainGrid(x,y,direction,enabled,z);
    if(!enabled)return open;
    const lee=buildingLee(x,y,direction);
    if(!(lee>.002))return open;
    // Over the roofs the wind is free again.
    const vertical=Math.exp(-Math.max(0,z-CONFIG.referenceHeight)/8),kept=1-lee*vertical;
    return {exposure:open.exposure*kept,turbulence:Math.min(1,open.turbulence+.5*lee*vertical)};
  }
  function terrainGrid(x,y,direction,enabled=true,z=CONFIG.referenceHeight){
    const u=(x-B.minX)/CONFIG.gridStep,v=(y-B.minY)/CONFIG.gridStep;
    if(!enabled||u<0||v<0||u>width-1||v>height-1)return {exposure:1,turbulence:0};
    const i=Math.min(width-2,Math.floor(u)),j=Math.min(height-2,Math.floor(v));
    const k=(j*width+i)*4,row=width*4,a=u-i,b=v-j;
    const grids=field(direction),first=grids.a.data,second=grids.b.data;
    const sample=c=>{
      const value=channel(first,k,row,a,b,c);
      return first===second?value:mix(value,channel(second,k,row,a,b,c),grids.blend);
    };
    const heightScale=Math.max(5,sample(1)*maxHeightScale),vertical=Math.exp(-Math.max(0,z-CONFIG.referenceHeight)/heightScale);
    return {exposure:1-(1-sample(0))*vertical,turbulence:sample(2)*vertical};
  }

  // Weight, waves along and across the wind, start, and how the front bends.
  // The long ones are the gusts proper, a hundred metres and more. The last two
  // are the cat's paws inside them, thirty to forty metres long: they pass a
  // boat in some seconds and are the ones a sailor sees come over the water.
  const terms=Object.freeze([
    [.58,.023,0,0,.82,.010], [.29,.049,.012,1.8,0,0], [.13,.011,-.014,.5,0,0],
    [.11,.152,.084,.9,.9,.037], [.09,.217,-.121,2.6,.8,.029]
  ]);
  const seedPhase=seed=>Math.abs(Math.trunc(Number.isFinite(seed)?seed:CONFIG.seed))%6283*.001;
  // A puff arrives as a sharp front and dies away slowly. The second harmonic
  // steepens the leading side of every wave of wind that passes the boat.
  const FRONT=.30,PEAK=.16;
  // Slow swings of the wind itself, several minutes long. A puff brings air
  // down from above, which in the northern hemisphere has veered to the right.
  const swings=Object.freeze([[.64,.0034,.0011,.7],[.36,.0079,-.0023,2.1]]),VEER=10;
  const swingRange=gusts=>36*gusts/(1+1.6*gusts);
  function variation(along,across,phase){
    let gust=0;
    for(const [weight,x,y,bend,curve,period] of terms){
      const at=x*along+y*across+bend+phase+curve*Math.sin(period*across);
      gust+=weight*(Math.sin(at)+FRONT*Math.sin(2*at));
    }
    return gust+PEAK*(gust*gust-.23);
  }
  // Neutral marine log profile (TU Delft, Offshore Wind Climate). Keep
  // instrument, gust and water shader speeds at the 2 m reference height.
  const referenceLog=Math.log(CONFIG.referenceHeight/CONFIG.roughnessLength);
  function heightFactor(z,reference){
    // Without a measurement height, imposed uniform flow stays uniform.
    if(!(reference>CONFIG.roughnessLength)||z===reference)return 1;
    const denominator=reference===CONFIG.referenceHeight?referenceLog:Math.log(reference/CONFIG.roughnessLength);
    return Math.log(Math.max(CONFIG.roughnessLength,z)/CONFIG.roughnessLength)/denominator;
  }
  // A squall is a front that sails down the wind with the gusts: a wavy line in
  // the same pattern, one every `spacing` metres. It comes only under a heavy
  // sky with rain in it. Nothing but the shared weather, seed and clock goes
  // into it, so every sailor in a game meets the same squall at the same time.
  // `edge` is how fast it strikes, `body` how far it blows, `end` where it has gone.
  const SQUALL=Object.freeze({spacing:1400,edge:60,body:260,end:500,boost:.55,veer:25,seedStep:223});
  // A single puff sent to a sailor for practice, in metres.
  const PUFF=Object.freeze({along:40,across:30,boost:.7,veer:10,life:40,lead:11});
  const squallStrength=env=>smooth(((env?.clouds??0)-.55)/.35)*smooth((env?.rain??0)/.35)*smooth((env?.speed??5)-1);
  // Metres since the front reached this place, 0 to `spacing`.
  const squallSince=(along,across,phase)=>{
    const d=along+60*Math.sin(.0045*across+phase)+25*Math.sin(.013*across+2*phase)+phase*SQUALL.seedStep;
    return ((d%SQUALL.spacing)+SQUALL.spacing)%SQUALL.spacing;
  };
  const squallShape=since=>smooth(since/SQUALL.edge)*(1-smooth((since-SQUALL.body)/(SQUALL.end-SQUALL.body)));
  const squallPatch=(across,phase)=>.85+.15*Math.sin(.0021*across+3*phase);
  function inPattern(x,y,time,env){
    const d=wrap(env.direction??0)*DEG,sin=Math.sin(d),cos=Math.cos(d);
    return {along:x*sin+y*cos+(env.speed??5)*GUST_PACE*time+(env.gustAlong||0),across:x*cos-y*sin+(env.gustAcross||0)};
  }
  // The front that is on its way to, or over, a place: how far off its edge is
  // (negative once it has struck) and how long that takes to sail.
  function squallAhead(x,y,time,env={}){
    const strength=squallStrength(env),{along,across}=inPattern(x,y,time,env),phase=seedPhase(env.windSeed);
    const since=squallSince(along,across,phase),distance=since<SQUALL.end?-since:SQUALL.spacing-since;
    const pace=(env.speed??5)*GUST_PACE;
    return {strength,since,distance,seconds:pace>0?distance/pace:Infinity,front:Math.floor((along-since+SQUALL.spacing/2)/SQUALL.spacing),
      here:strength*squallShape(since)*squallPatch(across,phase)};
  }
  function puffCentre(env,time){
    const p=env?.puff;
    if(!p||!(time>=p.time-1&&time<p.time+PUFF.life))return null;
    const d=p.direction*DEG,run=p.pace*(time-p.time);
    return {x:p.x-Math.sin(d)*run,y:p.y-Math.cos(d)*run};
  }
  function puffAt(x,y,time,env){
    const c=puffCentre(env,time);
    if(!c)return 0;
    const d=env.puff.direction*DEG,dx=x-c.x,dy=y-c.y,a=(dx*Math.sin(d)+dy*Math.cos(d))/PUFF.along,b=(dx*Math.cos(d)-dy*Math.sin(d))/PUFF.across;
    return Math.exp(-a*a-b*b);
  }
  // A puff that starts up wind and meets a boat holding this way in `lead` seconds.
  function sendPuff(boat,env){
    const direction=wrap(env.direction??0),d=direction*DEG,pace=(env.speed??5)*GUST_PACE,lead=PUFF.lead,time=boat.time||0;
    return {x:boat.x+(boat.vx||0)*lead+Math.sin(d)*pace*lead,y:boat.y+(boat.vy||0)*lead+Math.cos(d)*pace*lead,time,pace,direction};
  }

  function at(x,y,time,env={},height=CONFIG.referenceHeight){
    env ||= {};
    const speed=env.speed??5,direction=wrap(env.direction??0),gusts=env.gusts??.20;
    const {exposure,turbulence}=terrain(x,y,direction,env.shelter!==false,height);
    let gust=0,shift=0;
    if(gusts){
      const d=direction*DEG,sin=Math.sin(d),cos=Math.cos(d),phase=seedPhase(env.windSeed);
      const along=x*sin+y*cos+speed*GUST_PACE*time+(env.gustAlong||0),across=x*cos-y*sin+(env.gustAcross||0);
      gust=clamp(variation(along,across,phase)+1.05*turbulence*Math.sin(.097*along-.056*across+phase),-1,1);
      let swing=0;
      for(const [weight,x,y,bend] of swings)swing+=weight*Math.sin(x*along+y*across+bend+phase);
      shift=swingRange(gusts)*swing+gusts*(VEER*gust+7*Math.sin(.017*along+.013*across+phase)+21*turbulence*Math.sin(.072*along+.039*across+phase));
    }
    const meanSpeed=speed*exposure*heightFactor(height,env.windReferenceHeight);
    const squall=squallStrength(env)>0?squallAhead(x,y,time,env).here:0,puff=env.puff?puffAt(x,y,time,env):0;
    const strength=Math.max(0,meanSpeed*(1+gusts*gust)*(1+SQUALL.boost*squall)*(1+PUFF.boost*puff));
    const bearing=wrap(direction+shift+SQUALL.veer*squall+PUFF.veer*puff),a=bearing*DEG;
    return {vx:-strength*Math.sin(a),vy:-strength*Math.cos(a),speed:strength,direction:bearing,gust,exposure,meanSpeed,turbulence,squall,puff};
  }

  // Evaluate exactly the same lookup, coordinates and travelling phases on the water.
  const fixed=n=>Number(n).toFixed(5);
  const gustShader=terms.map(([weight,x,y,bend,curve,period])=>
    `${fixed(weight)}*puff(${fixed(x)}*along+${fixed(y)}*across+${fixed(bend)}+windSeedPhase+${fixed(curve)}*sin(${fixed(period)}*across))`).join('+');
  const swingShader=swings.map(([weight,x,y,bend])=>
    `${fixed(weight)}*sin(${fixed(x)}*along+${fixed(y)}*across+${fixed(bend)}+windSeedPhase)`).join('+');
  // The squall alone, for the parts of the picture that have no wind fields.
  // It needs time, windSpeed and windDirection declared before it.
  const squallShader=`
    uniform float windSeedPhase,squallStrength;uniform vec2 gustShift;
    float squallAt(vec2 world){
      if(squallStrength<=0.)return 0.;
      float a=windDirection*0.017453292519943,si=sin(a),co=cos(a);
      float along=dot(world,vec2(si,co))+windSpeed*${fixed(GUST_PACE)}*time+gustShift.x,across=dot(world,vec2(co,-si))+gustShift.y;
      float since=mod(along+60.*sin(.0045*across+windSeedPhase)+25.*sin(.013*across+2.*windSeedPhase)+windSeedPhase*${fixed(SQUALL.seedStep)},${fixed(SQUALL.spacing)});
      return squallStrength*smoothstep(0.,${fixed(SQUALL.edge)},since)*(1.-smoothstep(${fixed(SQUALL.body)},${fixed(SQUALL.end)},since))*(.85+.15*sin(.0021*across+3.*windSeedPhase));
    }
  `;
  const shader=`
    uniform sampler2DArray windFields;
    uniform float windFieldBlend,windFieldEnabled;uniform vec4 puffAt;
    ${squallShader}
    uniform sampler2D buildingLeeMap;uniform vec4 buildingLeeRect;uniform float buildingLeeOn;
    float puff(float at){return sin(at)+${fixed(FRONT)}*sin(2.*at);}
    vec3 localWind(vec2 p){
      float a=windDirection*0.017453292519943,si=sin(a),co=cos(a);
      vec2 world=vec2(p.x,-p.y);
      vec2 uv=(world-vec2(${fixed(B.minX)},${fixed(B.minY)}))/vec2(${fixed(B.maxX-B.minX)},${fixed(B.maxY-B.minY)});
      vec3 terrain=vec3(1.,0.,0.);
      if(windFieldEnabled>.5&&all(greaterThanEqual(uv,vec2(0.)))&&all(lessThanEqual(uv,vec2(1.)))){
        vec2 cell=(uv*vec2(${fixed(width-1)},${fixed(height-1)})+.5)/vec2(${fixed(width)},${fixed(height)});
        terrain=mix(texture(windFields,vec3(cell,0.)).rgb,texture(windFields,vec3(cell,1.)).rgb,windFieldBlend);
        if(buildingLeeOn>.5){
          vec2 leeUv=(world-buildingLeeRect.xy)*buildingLeeRect.zw;
          if(all(greaterThanEqual(leeUv,vec2(0.)))&&all(lessThanEqual(leeUv,vec2(1.)))){
            float lee=texture(buildingLeeMap,leeUv).r;
            terrain.r*=1.-lee;terrain.b=min(1.,terrain.b+.5*lee);
          }
        }
      }
      float along=dot(world,vec2(si,co))+windSpeed*${fixed(GUST_PACE)}*time+gustShift.x,across=dot(world,vec2(co,-si))+gustShift.y;
      float v=${gustShader};
      float g=clamp(v+${fixed(PEAK)}*(v*v-.23)+1.05*terrain.b*sin(.097*along-.056*across+windSeedPhase),-1.,1.);
      float swing=36.*gustStrength/(1.+1.6*gustStrength)*(${swingShader});
      float heading=a+.017453292519943*(swing+gustStrength*(${fixed(VEER)}*g+7.*sin(.017*along+.013*across+windSeedPhase)+21.*terrain.b*sin(.072*along+.039*across+windSeedPhase)));
      float squall=squallAt(world);
      // A sent puff: where its middle is now, and in z whether there is one.
      vec2 off=world-puffAt.xy;float pa=dot(off,vec2(si,co))/${fixed(PUFF.along)},pb=dot(off,vec2(co,-si))/${fixed(PUFF.across)},puff=puffAt.z*exp(-pa*pa-pb*pb);
      heading+=.017453292519943*(${fixed(SQUALL.veer)}*squall+${fixed(PUFF.veer)}*puff);
      return vec3(-sin(heading),cos(heading),max(0.,windSpeed*terrain.r*(1.+gustStrength*g)*(1.+${fixed(SQUALL.boost)}*squall)*(1.+${fixed(PUFF.boost)}*puff)));
    }
  `;
  g.SailingWind={at,squallStrength,squallAhead,sendPuff,puffCentre,squallShader,SQUALL,PUFF,terrain,field,prepare,groundRaster,shader,seedPhase,CONFIG,bounds:B,buildingLee,buildingLeeRaster};
});
