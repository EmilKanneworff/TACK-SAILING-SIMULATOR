/* The land behind the shore: painted fields, woods with a closed roof of crowns, and hedges. */
(function(g){
'use strict';
const SECTOR=320,FINE=3.2,COARSE=16,ROOF=8.2,CROWN=8,GROVE=60,SMALL=99;
const hash=(x,y)=>{const v=Math.sin(x*127.1+y*311.7)*43758.5453;return v-Math.floor(v);};
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
// Albedo of the land in July. A field keeps one crop from edge to edge.
const COLOURS={open:['#66753f'],town:['#6b7449','#727755'],meadow:['#5f7a38','#6d7c40','#78824d'],lawn:['#64783f'],marsh:['#6e7647','#5c6c40'],
  orchard:['#4e6a34'],scrub:['#46592f'],wood:['#2c3b24'],hedges:'#33442a',
  field:['#a08e48','#a08e48','#ad954f','#8f8742','#b39f63','#587434','#6b813c','#3f5d28','#466b2b','#7b8140','#7d6a49']};
function paint(T,size){
  const {BOX,areas}=g.SailingLandCover,wide=BOX.x1-BOX.x0,scale=size/wide,canvas=document.createElement('canvas');
  canvas.width=size;canvas.height=Math.round((BOX.y1-BOX.y0)*scale);
  const c=canvas.getContext('2d'),land=areas();
  c.fillStyle=COLOURS.open[0];c.fillRect(0,0,canvas.width,canvas.height);
  c.setTransform(scale,0,0,-scale,-BOX.x0*scale,canvas.height+BOX.y0*scale);
  const trace=(line,closed)=>{line.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));if(closed)c.closePath();};
  for(const kind of ['town','field','meadow','lawn','marsh','orchard','scrub','wood'])for(const {rings,seed} of land[kind]){
    c.beginPath();for(const ring of rings)trace(ring,true);
    c.fillStyle=COLOURS[kind][Math.floor(seed*COLOURS[kind].length)];c.fill('evenodd');
    // Between two fields runs a strip of grass.
    if(kind==='field'){c.strokeStyle='#68793f';c.lineWidth=1.6;c.stroke();}
  }
  c.strokeStyle=COLOURS.hedges;c.lineWidth=3;c.lineCap='round';c.beginPath();for(const line of land.hedges)trace(line,false);c.stroke();
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
  return map;
}
class Landscape{
  constructor(scene){
    const {COLUMNS,ROWS,BOX}=g.SailingLandCover;
    this.scene=scene;this.ground=new Float32Array(COLUMNS*ROWS).fill(-1);this.sectors=[];this.queue=[];
    this.paint={value:paint(scene.T,Math.min(2048,scene.renderer.capabilities.maxTextureSize))};
    this.frame={value:new scene.T.Vector4(BOX.x0,BOX.y0,1/(BOX.x1-BOX.x0),1/(BOX.y1-BOX.y0))};
  }
  // Reads the height of the drawn land, triangle by triangle, so nothing floats or sinks.
  survey(positions,indices){
    const {BOX,CELL,COLUMNS,ROWS}=g.SailingLandCover,{ground}=this;
    for(let n=0;n<indices.length;n+=3){
      const [a,b,c]=[indices[n]*3,indices[n+1]*3,indices[n+2]*3];
      const ax=(positions[a]-BOX.x0)/CELL,ay=(-positions[a+2]-BOX.y0)/CELL,bx=(positions[b]-BOX.x0)/CELL,by=(-positions[b+2]-BOX.y0)/CELL,cx=(positions[c]-BOX.x0)/CELL,cy=(-positions[c+2]-BOX.y0)/CELL;
      const area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);if(Math.abs(area)<1e-9)continue;
      const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(COLUMNS-1,Math.floor(Math.max(ax,bx,cx))),y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(ROWS-1,Math.floor(Math.max(ay,by,cy)));
      for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++){
        const v=((i-ax)*(cy-ay)-(cx-ax)*(j-ay))/area,w=((bx-ax)*(j-ay)-(i-ax)*(by-ay))/area;
        if(v<-1e-6||w<-1e-6||v+w>1+1e-6)continue;
        ground[j*COLUMNS+i]=positions[a+1]*(1-v-w)+positions[b+1]*v+positions[c+1]*w;
      }
    }
  }
  // Ground at any place, -1 at sea.
  groundAt(x,y){
    const {BOX,CELL,COLUMNS,ROWS}=g.SailingLandCover,{ground}=this,u=clamp((x-BOX.x0)/CELL,0,COLUMNS-1.001),v=clamp((y-BOX.y0)/CELL,0,ROWS-1.001);
    const i=Math.floor(u),j=Math.floor(v),k=j*COLUMNS+i,s=u-i,t=v-j,a=ground[k],b=ground[k+1],c=ground[k+COLUMNS],d=ground[k+COLUMNS+1];
    return Math.min(a,b,c,d)<0?-1:(a*(1-s)+b*s)*(1-t)+(c*(1-s)+d*s)*t;
  }
  // What grows where, with the small groves told apart from the woods: too few trees for a closed roof.
  growth(){
    if(this.kinds)return this.kinds;
    const {COLUMNS,KINDS}=g.SailingLandCover,wood=KINDS.indexOf('wood'),grid=this.kinds=Uint8Array.from(g.SailingLandCover.kinds()),seen=new Uint8Array(grid.length),patch=new Int32Array(grid.length);
    for(let k=0;k<grid.length;k++){
      if(grid[k]!==wood||seen[k])continue;
      let count=1;patch[0]=k;seen[k]=1;
      for(let n=0;n<count;n++)for(const next of [patch[n]-1,patch[n]+1,patch[n]-COLUMNS,patch[n]+COLUMNS])if(grid[next]===wood&&!seen[next]){seen[next]=1;patch[count++]=next;}
      if(count<=GROVE)for(let n=0;n<count;n++)grid[patch[n]]=SMALL;
    }
    return grid;
  }
  // Share of wood round a point, over a square with the given half side.
  woodShare(x,y,reach,groves){
    const {BOX,CELL,COLUMNS,ROWS,KINDS}=g.SailingLandCover,grid=this.growth(),wood=KINDS.indexOf('wood');
    const i0=Math.floor((x-reach-BOX.x0)/CELL+.5),i1=Math.floor((x+reach-BOX.x0)/CELL-.5),j0=Math.floor((y-reach-BOX.y0)/CELL+.5),j1=Math.floor((y+reach-BOX.y0)/CELL-.5);
    let full=0,all=0;
    for(let j=j0;j<=j1;j++)for(let i=i0;i<=i1;i++){all++;if(i<0||j<0||i>=COLUMNS||j>=ROWS)continue;const kind=grid[j*COLUMNS+i];if(kind===wood||groves&&kind===SMALL)full++;}
    return all?full/all:0;
  }
  // Harbours have ground, trees and houses of their own.
  inHarbour(x,y,wide=1.02){return g.ArchipelagoData.harbours.some(p=>(x-p.x)**2+(y-p.y)**2<(p.radius*wide)**2);}
  // Trees that stand by themselves: along the edge of the woods, in hedges, gardens and scrub.
  trees(){
    const {BOX,CELL,COLUMNS,ROWS,KINDS,areas}=g.SailingLandCover,grid=this.growth(),found=[],wood=KINDS.indexOf('wood');
    const houses=(g.SailingWorld.LANDMARKS||[]).filter(p=>p.kind==='house'),taken=new Set(houses.flatMap(({x,y})=>[-1,0,1].flatMap(i=>[-1,0,1].map(j=>Math.round(x/7)+i+':'+(Math.round(y/7)+j)))));
    for(const town of g.IslandTowns||[])for(const h of town.houses)for(let k=5;k<h.length;k+=4)for(const i of [-1,0,1])for(const j of [-1,0,1])taken.add(Math.round(h[k]/7)+i+':'+(Math.round(h[k+1]/7)+j));
    const plant=(x,y,size)=>{const h=this.groundAt(x,y);if(h>1.1&&!this.inHarbour(x,y,1.2)&&!taken.has(Math.round(x/7)+':'+Math.round(y/7)))found.push({x,y,h:h-.1,size});};
    for(let j=1;j<ROWS-1;j++)for(let i=1;i<COLUMNS-1;i++){
      const k=j*COLUMNS+i,kind=grid[k];if(!kind||this.ground[k]<1)continue;
      const chance=hash(i*1.7,j*2.3);
      let wanted=0,size=5+hash(j,i)*4;
      if(kind===wood){const open=(grid[k-1]!==wood)+(grid[k+1]!==wood)+(grid[k-COLUMNS]!==wood)+(grid[k+COLUMNS]!==wood);if(!open)continue;wanted=.62;size=4.5+hash(j,i)*6.5;}
      else if(kind===SMALL){wanted=.58;size=5+hash(j,i)*6;}
      else wanted={town:.0055,scrub:.09,orchard:.05,meadow:.0035,lawn:.008,marsh:.004}[KINDS[kind]]||0;
      if(chance<wanted)plant(BOX.x0+(i+.2+.6*hash(i,j*3.1))*CELL,BOX.y0+(j+.2+.6*hash(i*5.3,j))*CELL,size);
    }
    for(const line of areas().hedges)for(let n=1;n<line.length;n++){
      const [ax,ay]=line[n-1],[bx,by]=line[n],length=Math.hypot(bx-ax,by-ay);
      for(let s=8;s<length;s+=26)if(hash(ax+s,by)<.16)plant(ax+(bx-ax)*s/length,ay+(by-ay)*s/length,4.6+3.4*hash(s,ax));
    }
    // The trees GeoDanmark has mapped one by one, and its small groups as two side by side.
    for(const [x,y] of areas().singles)plant(x,y,5+4*hash(x,y));
    for(const [x,y] of areas().groves){plant(x,y,6+4.5*hash(x,y));plant(x+2.6,y+1.4,4.5+3*hash(y,x));}
    return found;
  }
  // The crowns that stand over a sector, each with its own place, width and height.
  crowns({x0,y0}){
    const side=SECTOR/CROWN+5,i0=Math.round(x0/CROWN)-2,j0=Math.round(y0/CROWN)-2,list=new Float32Array(side*side*4);
    for(let j=0;j<side;j++)for(let i=0;i<side;i++){
      const u=i+i0,v=j+j0,n=(j*side+i)*4;
      list[n]=(u+.18+.64*hash(u,v))*CROWN;list[n+1]=(v+.18+.64*hash(v,u))*CROWN;
      list[n+2]=(4.6+1.5*hash(u+.5,v))**2;list[n+3]=2.6*hash(u,v+.5)-4.8;
    }
    // Height above the mean roof, and how near the point is to the top of its crown.
    return (x,y)=>{
      const i=Math.floor(x/CROWN)-i0,j=Math.floor(y/CROWN)-j0;let high=-4.6,top=0;
      for(let v=j-1;v<=j+1;v++)for(let u=i-1;u<=i+1;u++){
        const n=(v*side+u)*4,free=list[n+2]-(x-list[n])**2-(y-list[n+1])**2;if(!(free>0))continue;
        const h=list[n+3]+Math.sqrt(free);if(h>high){high=h;top=free/list[n+2];}
      }
      return [high,top];
    };
  }
  // One roof of crowns over the wood of a sector. It comes down to the ground at the edge.
  roof(sector,step,hedges,groves){
    const {T}=this.scene,{x0,y0}=sector,side=SECTOR/step,across=side+3,at=[],normal=[],rise=[],index=[],known=new Int32Array(across*across).fill(-1);
    const tall=new Float32Array(across*across),base=new Float32Array(across*across),lit=new Float32Array(across*across).fill(1),fine=step===FINE,crownAt=fine&&this.crowns(sector);
    for(let j=0;j<across;j++)for(let i=0;i<across;i++){
      const x=x0+(i-1)*step,y=y0+(j-1)*step,k=j*across+i,h=base[k]=this.groundAt(x,y);
      const share=h<.5||this.inHarbour(x,y)?0:this.woodShare(x,y,fine?6:step*.75,groves);
      if(share<.12)continue;
      const [crown,top]=fine?crownAt(x,y):[-1,.6];lit[k]=.45+.75*top;
      tall[k]=Math.max(.6,smooth(.12,.62,share)*(ROOF+1.5*Math.sin(x*.021+1.7*Math.sin(y*.017))+1.1*Math.sin(x*.063-y*.071)+crown));
    }
    const vertex=(i,j)=>{
      const k=j*across+i;if(known[k]>=0)return known[k];
      let x=x0+(i-1)*step,y=y0+(j-1)*step;
      const top=k=>Math.max(0,base[k])+tall[k],l=i?k-1:k,r=i<across-1?k+1:k,d=j?k-across:k,u=j<across-1?k+across:k;
      const nx=-(top(r)-top(l))/((r-l||1)*step),ny=-(top(u)-top(d))/(((u-d)/across||1)*step),n=Math.hypot(nx,1,ny);
      if(base[k]<.2){ // A corner at sea is drawn in to the shore, so a wood by the water has a side.
        let u=0,v=0,n=0;
        for(let q=-1;q<=1;q++)for(let p=-1;p<=1;p++)if(base[(j+q)*across+i+p]>=.2){u+=p;v+=q;n++;}
        if(n){x+=.62*step*u/n;y+=.62*step*v/n;}
      }
      at.push(x,Math.max(0,base[k]<.2?this.groundAt(x,y):base[k])+(tall[k]||-.8),-y);normal.push(nx/n,1/n,-ny/n);rise.push(Math.min(1.15,tall[k]/ROOF)*lit[k]);
      return known[k]=at.length/3-1;
    };
    for(let j=1;j<=side;j++)for(let i=1;i<=side;i++){
      const k=j*across+i,corners=[k,k+1,k+across,k+across+1];
      if(!corners.some(c=>tall[c]>0))continue;
      const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1);
      if((i+j)&1)index.push(a,b,c,b,d,c);else index.push(a,b,d,a,d,c);
    }
    if(hedges)for(const line of sector.hedges)this.hedge(line,at,normal,rise,index);
    if(!index.length)return null;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));geometry.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
    geometry.setAttribute('rise',new T.Float32BufferAttribute(rise,1));geometry.setIndex(index);
    return geometry;
  }
  hedge(line,at,normal,rise,index){
    let before=-1;
    for(let n=1;n<line.length;n++){
      const [ax,ay]=line[n-1],[bx,by]=line[n],length=Math.hypot(bx-ax,by-ay),pieces=Math.max(1,Math.round(length/3.4)),nx=-(by-ay)/length,ny=(bx-ax)/length;
      // The map has some points twice; a stretch of no length has no sides.
      if(!length)continue;
      for(let s=n>1?1:0;s<=pieces;s++){
        const x=ax+(bx-ax)*s/pieces,y=ay+(by-ay)*s/pieces,h=this.groundAt(x,y),first=at.length/3;
        // No hedge stands in front of a steep shore, from Mellem and up.
        const quality=this.scene?.quality,bare=quality&&quality!=='low'&&g.SailingCoast?.steepNear(x,y,14);
        if(h<.9||bare||this.inHarbour(x,y)){before=-1;continue;}
        const end=(s===0&&n===1)||(s===pieces&&n===line.length-1),high=end?.5:1.3+2.6*hash(x,y)**2,wide=.8+.9*hash(y,x),lean=(hash(x*3,y)-.5)*.9;
        at.push(x+nx*wide,h-.3,-(y+ny*wide),x+nx*lean,h+high,-(y+ny*lean),x-nx*wide,h-.3,-(y-ny*wide));
        normal.push(nx*.9,.43,-ny*.9,0,1,0,-nx*.9,.43,ny*.9);rise.push(.12,.75,.12);
        if(before>=0)index.push(before,before+1,first,first,before+1,first+1,before+1,before+2,first+1,first+1,before+2,first+2);
        before=first;
      }
    }
  }
  material(haze){
    const {T}=this.scene,material=new T.MeshLambertMaterial({color:'#4c6032'});
    material.onBeforeCompile=shader=>{
      haze(shader);
      // High and Ultra: leaves in the wall of a wood that is near.
      shader.uniforms.woodFine=this.fineWood||=({value:0});
      shader.vertexShader='attribute float rise;varying float vRise,vRoof;varying vec3 inWood;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvRise=rise;vRoof=normal.y;inWood=position;');
      shader.fragmentShader=`varying float vRise,vRoof;varying vec3 inWood;uniform float woodFine;
        ${g.SailingGraphics.leafNoise}
        `+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
        // Boughs in light and shade, and the outline frayed by leaves. Each part of the wood has a green of its own.
        float reach=length(vViewPosition),near=1.-smoothstep(160.,520.,reach);
        float bough=leafNoise(inWood*vec3(.62,.80,.62)),leaf=near>.01?mix(.5,leafNoise(inWood*2.3+7.),near):.5;
        // The roof is seen edge on along every ridge, where holes in it are loose specks
        // against the sky. High and Ultra leave it whole.
        float holed=1.-woodFine*smoothstep(.55,.82,vRoof);
        float grainy=mix(leaf,.5,woodFine*smoothstep(.06,.14,length(fwidth(inWood))));
        if(abs(dot(normalize(vNormal),normalize(vViewPosition)))<(.02+.20*(.6*grainy+.4*bough-.30))*step(.3,vRise)*holed)discard;
        float tint=sin(inWood.x*.055+1.4*sin(inWood.z*.043))*.5+.5;
        diffuseColor.rgb*=mix(vec3(.80,.90,.86),vec3(1.12,1.06,.86),tint);
        diffuseColor.rgb*=(.52+.62*bough+.42*(leaf-.12))*mix(.34,1.22,smoothstep(.05,1.15,vRise));
        float close=woodFine*(1.-smoothstep(120.,340.,reach));
        if(close>.01){
          // Clumps of leaves a metre or two across, lit from above, with dark holes
          // between them. A grain finer than a pixel or two would flicker in motion,
          // so each size of it fades out as it gets that small.
          float grain=length(fwidth(inWood));
          float fine=1.-smoothstep(.06,.14,grain),middle=1.-smoothstep(.16,.45,grain);
          float clump=leafNoise(inWood*1.15+3.),above=leafNoise((inWood+vec3(0.,.45,0.))*1.15+3.);
          float spray=mix(.5,leafNoise(inWood*4.6+11.),fine),bough=mix(.5,leafNoise(inWood*.75+29.),middle);
          // The edge against what is behind is bumpy, a bough at a time.
          float edge=abs(dot(normalize(vNormal),normalize(vViewPosition)));
          if(edge<close*.26*smoothstep(.34,.70,bough)*step(.3,vRise)*holed)discard;
          float relief=clamp(.5+2.4*(clump-above),0.,1.);
          diffuseColor.rgb*=mix(1.,(.45+1.1*relief)*(.55+.9*spray)*mix(.55,1.,smoothstep(.22,.55,clump)),close);
        }`);
    };
    return material;
  }
  build(group,haze){
    const {T}=this.scene,{BOX,areas}=g.SailingLandCover,map=new Map();
    this.wood=this.material(haze);
    const sectorAt=(x,y)=>{
      const i=Math.floor((x-BOX.x0)/SECTOR),j=Math.floor((y-BOX.y0)/SECTOR),key=i+':'+j;
      if(!map.has(key))map.set(key,{x0:BOX.x0+i*SECTOR,y0:BOX.y0+j*SECTOR,hedges:[]});
      return map.get(key);
    };
    for(let y=BOX.y0;y<BOX.y1;y+=SECTOR)for(let x=BOX.x0;x<BOX.x1;x+=SECTOR)sectorAt(x+1,y+1);
    for(const line of areas().hedges)sectorAt(...line[line.length>>1]).hedges.push(line);
    for(const sector of map.values()){
      // Far off, where no single tree is drawn, the groves are part of the roof too.
      sector.coarse=this.roof(sector,COARSE,false,true);sector.middle=this.roof(sector,COARSE,false,false);
      if(!sector.coarse&&!sector.hedges.length)continue;
      sector.bounds=new T.Box3(new T.Vector3(sector.x0-40,0,-sector.y0-SECTOR-40),new T.Vector3(sector.x0+SECTOR+40,60,-sector.y0+40));
      const mesh=sector.mesh=this.scene.mesh(sector.coarse||new T.BufferGeometry(),this.wood,group);
      mesh.name='Skov og hegn';mesh.visible=false;this.sectors.push(sector);
    }
    this.batch=this.batched(group,haze);
  }
  // Far off nearly every sector shows its coarse roof. All of those are drawn in
  // one go: one mesh holds them all, each vertex knows its sector, and a sector
  // that is out of range or drawn on its own is folded away to nothing.
  batched(group,haze){
    const {T}=this.scene,parts=this.sectors.filter(s=>s.coarse);
    if(parts.length<2)return null;
    let count=0,corners=0;
    for(const s of parts){const g=s.coarse;count+=g.attributes.position.count;corners+=g.index?g.index.count:g.attributes.position.count;}
    const position=new Float32Array(count*3),normal=new Float32Array(count*3),rise=new Float32Array(count),sector=new Float32Array(count),index=new Uint32Array(corners);
    let v=0,i=0;
    parts.forEach((s,k)=>{
      const g=s.coarse,n=g.attributes.position.count;
      position.set(g.attributes.position.array,v*3);normal.set(g.attributes.normal.array,v*3);rise.set(g.attributes.rise.array,v);sector.fill(k,v,v+n);
      if(g.index)for(const c of g.index.array)index[i++]=c+v;else for(let c=0;c<n;c++)index[i++]=c+v;
      s.part=k;v+=n;
    });
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.BufferAttribute(position,3));geometry.setAttribute('normal',new T.BufferAttribute(normal,3));
    geometry.setAttribute('rise',new T.BufferAttribute(rise,1));geometry.setAttribute('sector',new T.BufferAttribute(sector,1));
    geometry.setIndex(new T.BufferAttribute(index,1));geometry.computeBoundingSphere();
    const shown=new T.DataTexture(new Uint8Array(parts.length*4),parts.length,1,T.RGBAFormat);shown.needsUpdate=true;
    const material=this.material(haze),own=material.onBeforeCompile;
    material.onBeforeCompile=shader=>{
      own(shader);shader.uniforms.sectorShown={value:shown};
      shader.vertexShader='attribute float sector;uniform sampler2D sectorShown;\n'+shader.vertexShader.replace('#include <project_vertex>',
        '#include <project_vertex>\nif(texelFetch(sectorShown,ivec2(int(sector+.5),0),0).r<.5)gl_Position=vec4(2.,2.,2.,1.);');
    };
    material.customProgramCacheKey=()=>'landscape-batch';
    const mesh=this.scene.mesh(geometry,material,group),like=parts[0].mesh;
    mesh.name='Skov samlet';mesh.castShadow=like.castShadow;mesh.receiveShadow=like.receiveShadow;mesh.visible=false;
    return {mesh,shown,data:shown.image.data,changed:false};
  }
  // Whether a sector's coarse roof is drawn with the others.
  far(sector,on){
    const b=this.batch;if(!b||sector.part===undefined)return false;
    const value=on?255:0,at=sector.part*4;
    if(b.data[at]!==value){b.data[at]=value;b.changed=true;}
    return on;
  }
  // The near sectors get every crown and hedge. They are built one at a time.
  update(x,z,near,trees,range,distanceTo){
    this.queue=[];
    for(const sector of this.sectors){
      const distance=distanceTo(sector.bounds,x,z),close=distance<near*(sector.close?1.08:1);
      sector.close=close;
      if(distance<near+90&&sector.fine===undefined)this.queue.push([distance,sector]);
      const geometry=close&&sector.fine||(distance<trees?sector.middle:sector.coarse),seen=!!geometry&&distance<range;
      const batched=this.far(sector,seen&&geometry===sector.coarse);
      sector.mesh.visible=seen&&!batched;
      if(geometry)sector.mesh.geometry=geometry;
    }
    this.flush();
    this.queue.sort((a,b)=>a[0]-b[0]);
  }
  flush(){
    const b=this.batch;if(!b)return;
    if(b.changed){b.shown.needsUpdate=true;b.changed=false;}
    b.mesh.visible=this.sectors.some(s=>s.part!==undefined&&b.data[s.part*4]);
  }
  work(){
    const next=this.queue.shift();if(!next)return;
    const sector=next[1];sector.fine=this.roof(sector,FINE,true);
    if(sector.close&&sector.fine){sector.mesh.geometry=sector.fine;sector.mesh.visible=true;this.far(sector,false);this.flush();}
  }
}
g.SailingLandscape=Landscape;
})(globalThis);
