/* True-size harbour geometry. One ground, one structure and one detail mesh
 * per port. Footprints © OpenStreetMap contributors, ODbL 1.0; heights,
 * colours and furniture are approximate. x east, z south, y up. Metres. */
(function(g){
 'use strict';
 const PI=Math.PI,hash=n=>{const a=Math.sin(n*127.1+311.7)*43758.5453;return a-Math.floor(a);};
 // Nothing stands in the mouth of the slipway.
 const onSlip=([x,,z])=>!!g.SailingSlipway?.over(x,-z);
 // Wall tones: 0 yellow, 1 cream, 2 white, 3 pink, 4 brick, 5 red timber,
 // 6 dark timber, 7 grey, 8 black timber, 9 ochre, 10 green, 11 red-brown
 // slats, 12 beige, 13 half-timbering, 14 orange.
 const WALLS=['#d9b562','#e6d9b4','#eae7dc','#cf9d90','#a5604d','#87473c','#54443b','#a9aaa3','#3f3b38','#cfa368','#6f8465','#7a5142','#d8c6a0','#ece3cb','#c67a3c','#bfa47f'];
 const TIMBER=new Set([5,6,8,10,11,14]);
 // Roofs: 0 pantiles, 1 slate, 2 flat, 3 grey sheet, 4 thatch, 5 black seam,
 // 6 black glazed tiles, 7 brown tiles, 8 orange tiles. Ten more means a
 // half-hipped roof, twenty more a roof hipped down to the eaves.
 const ROOFS=['#bd6c4c','#4b4d50','#74746f','#8d9291','#6c6355','#3a3c3f','#35383b','#7d5c4b','#cf7a4c','#7f4a40'];
 const TILES=['#c07350','#ad6248','#99604a','#c97f58','#b26a4e','#a0664f','#c97450'];
 const CELL={plain:0,window:1,door:2,hatch:3,tiles:4,boards:5,slate:6,stone:7,brick:8,brickwindow:9,frame:10,framewindow:11,boardwindow:12,gate:13,thatch:14,deck:15,
  concrete:16,rubble:17,skylight:19,shop:20,twin:21,pair:22,seam:23,brickdoor:24,lantern:25,clad:26,painted:27};
 const COLS=8,ROWS=4,S=128;
 let shared;
 // On High and Ultra stone and timber are dark and wet just above the water.
 const soaked={value:0};
 const wet=on=>{soaked.value=on?1:0;};
 // Texture cells. A second canvas marks where the wall colour applies, so
 // window frames, glass and doors keep their own colours.
 function atlas(T){
  const sheet=()=>{const canvas=document.createElement('canvas');canvas.width=S*COLS;canvas.height=S*ROWS;const c=canvas.getContext('2d',{willReadFrequently:true});c.fillStyle='#fff';c.fillRect(0,0,S*COLS,S*ROWS);return c;};
  const c=sheet(),mask=sheet();
  const cell=(n,draw)=>{for(const k of [c,mask]){k.save();k.beginPath();k.rect(n%COLS*S,Math.floor(n/COLS)*S,S,S);k.clip();k.translate(n%COLS*S,Math.floor(n/COLS)*S);}draw();c.restore();mask.restore();};
  const tint=(x,y,w,h,style)=>{c.fillStyle=style;c.fillRect(x,y,w,h);};
  const own=(x,y,w,h,style)=>{tint(x,y,w,h,style);mask.fillStyle='#000';mask.fillRect(x,y,w,h);};
  const speckle=(count,shade,w,h,light=0)=>{for(let i=0;i<count;i++)tint(hash(i)*S,hash(i+.6)*S,w,h,hash(i+.2)<light?`rgba(255,255,255,${shade*hash(i+.4)})`:`rgba(0,0,0,${shade*hash(i+.3)})`);};
  const plaster=()=>{speckle(60,.045,22,14);tint(0,116,S,12,'rgba(0,0,PAINT,.06)');};
  const boards=(step=9)=>{for(let x=0;x<S;x+=step)tint(x,0,1.6,S,'rgba(0,0,0,.34)');speckle(70,.13,step-1,60);};
  const bricks=()=>{for(let y=0,k=0;y<S;y+=6,k++){tint(0,y,S,1.2,'rgba(255,240,220,.28)');for(let x=k%2*7;x<S;x+=14)tint(x,y,1.2,6,'rgba(255,240,220,.22)');}speckle(260,.2,13,5);};
  const timbers=()=>{plaster();for(const [x,y,w,h] of [[0,0,S,7],[0,60,S,6],[0,121,S,7],[0,0,7,S],[60,0,7,S],[121,0,7,S]])own(x,y,w,h,'#4b3b31');};
  // A casement with white frame, two wings and small panes.
  const casement=(x,y,w,h,panes,surround)=>{
   if(surround)own(x-7,y-9,w+14,h+15,surround);
   own(x-3,y-3,w+6,h+6,'#f4f2ea');own(x,y,w,h,'#3b4d55');own(x,y,w,h*.24,'#71858b');
   own(x+w/2-2,y,4,h,'#f4f2ea');for(let k=1;k<panes;k++)own(x,y+h*k/panes-1,w,2.4,'#f4f2ea');
   own(x-5,y+h+3,w+10,4,'#c9c4b6');
  };
  cell(CELL.plain,plaster);
  cell(CELL.window,()=>{plaster();casement(42,30,44,62,3);});
  cell(CELL.twin,()=>{plaster();casement(40,34,48,56,2);});
  cell(CELL.door,()=>{plaster();own(38,26,52,102,'#ece8da');own(44,34,40,94,'#3f5f5b');own(49,40,30,24,'#8a9b9c');own(63,66,2,62,'#2b4340');own(34,122,60,6,'#8d8a82');});
  cell(CELL.hatch,()=>{plaster();own(38,24,52,84,'#e8e4d6');own(42,28,44,78,'#4c6b56');for(let i=0;i<5;i++)own(42+i*9,28,1.6,78,'#38523f');own(62,28,4,78,'#2f4636');});
  cell(CELL.tiles,()=>{
   for(let y=0;y<S;y+=8)tint(0,y,S,2.2,'rgba(30,5,0,.38)');
   for(let x=0;x<S;x+=5.33){tint(x,0,1.7,S,'rgba(30,5,0,.2)');tint(x+2.6,0,1.2,S,'rgba(255,220,190,.12)');}
   speckle(320,.2,5.3,8,.35);speckle(26,.13,30,16);
  });
  cell(CELL.boards,()=>boards());
  cell(CELL.slate,()=>{for(let y=0,k=0;y<S;y+=12,k++){tint(0,y,S,1.6,'rgba(0,0,0,.3)');for(let x=k%2*8;x<S;x+=16)tint(x,y,1.2,12,'rgba(0,0,0,.22)');}speckle(120,.16,16,12,.5);});
  cell(CELL.seam,()=>{for(let x=0;x<S;x+=16){tint(x,0,2.4,S,'rgba(0,0,0,.34)');tint(x+2.4,0,1.6,S,'rgba(255,255,255,.2)');}speckle(40,.07,16,50,.5);});
  cell(CELL.stone,()=>{for(let y=0,k=0;y<S;y+=22,k++)for(let x=-20*(k%2);x<S;x+=42){tint(x,y,42,22,`rgba(0,0,0,${.03+.2*hash(x*3+y)})`);tint(x,y,42,2,'rgba(20,20,20,.5)');tint(x,y,2,22,'rgba(20,20,20,.5)');}});
  cell(CELL.brick,bricks);
  // Brickwork under many coats of white paint: soft joints, few dark stones.
  cell(CELL.painted,()=>{for(let y=0,k=0;y<S;y+=6,k++){tint(0,y,S,1,'rgba(40,60,80,.1)');tint(0,y+1,S,1,'rgba(255,255,255,.3)');for(let x=k%2*7;x<S;x+=14)tint(x,y,1,6,'rgba(40,60,80,.08)');}for(let i=0;i<150;i++)tint(Math.floor(hash(i)*9)*14,Math.floor(hash(i+.6)*21)*6+1,13,5,`rgba(60,70,80,${.055*hash(i+.3)})`);});
  cell(CELL.brickwindow,()=>{bricks();casement(43,30,42,62,3,'#e6dfcd');});
  cell(CELL.brickdoor,()=>{bricks();own(36,24,56,104,'#e6dfcd');own(43,32,42,96,'#4d3a30');own(48,38,32,22,'#7d8c8e');});
  cell(CELL.frame,timbers);
  cell(CELL.framewindow,()=>{timbers();casement(76,16,36,40,2);});
  cell(CELL.boardwindow,()=>{boards();casement(40,32,48,48,2,'#ece9df');});
  cell(CELL.gate,()=>{boards();own(22,24,84,104,'#e9e5da');own(28,30,72,98,'#5c564d');for(let y=40;y<S;y+=12)own(28,y,72,2,'#474239');own(62,30,4,98,'#e9e5da');});
  cell(CELL.thatch,()=>{for(let i=0;i<900;i++)tint(hash(i)*S,hash(i+.6)*S,1.6,12,hash(i+.3)<.5?`rgba(0,0,0,${.2*hash(i+.1)})`:`rgba(255,240,205,${.22*hash(i+.1)})`);speckle(20,.14,36,20);});
  cell(CELL.deck,()=>{for(let x=0;x<S;x+=10.6)tint(x,0,1.8,S,'rgba(0,0,0,.45)');speckle(90,.16,9,128,.4);});
  cell(CELL.concrete,()=>{speckle(420,.1,7,5,.4);tint(0,0,2,S,'rgba(0,0,0,.28)');speckle(16,.12,8,90);});
  cell(CELL.rubble,()=>{for(let i=0;i<110;i++){const x=hash(i)*S,y=hash(i+.6)*S,r=7+hash(i+.2)*9;c.beginPath();c.ellipse(x,y+2,r,r*.72,0,0,7);c.fillStyle='rgba(0,0,0,.5)';c.fill();c.beginPath();c.ellipse(x,y,r*.93,r*.64,0,0,7);const v=170+Math.floor(80*hash(i+.4));c.fillStyle=`rgb(${v},${v-4},${v-14})`;c.fill();}});
  cell(CELL.skylight,()=>{tint(0,0,S,S,'rgba(0,0,0,.05)');own(6,6,116,116,'#53585b');own(14,14,100,100,'#8ea5ad');for(let y=36;y<116;y+=26)own(14,y,100,3,'#53585b');});
  cell(CELL.shop,()=>{own(0,26,S,82,'#34373a');for(let x=4;x<S;x+=31){own(x,30,27,72,'#48606a');own(x,30,27,18,'#7e959c');}});
  cell(CELL.pair,()=>{bricks();casement(24,22,32,84,4,'#ece8dd');casement(74,22,32,84,4,'#ece8dd');});
  cell(CELL.lantern,()=>{own(16,10,96,108,'#f0ede2');own(24,20,80,90,'#3a474c');for(let i=1;i<4;i++)own(24+i*20-1,20,3,90,'#f0ede2');own(24,62,80,3,'#f0ede2');});
  // Overlapping horizontal boards: a lit lower edge over a deep shadow.
  cell(CELL.clad,()=>{for(let y=0,k=0;y<S;y+=25.6,k++){tint(0,y,S,25.6,`rgba(0,0,0,${.04+.12*hash(k+.4)})`);tint(0,y+20.5,S,2,'rgba(255,225,200,.22)');tint(0,y+22.5,S,3.4,'rgba(0,0,0,.62)');}speckle(150,.16,34,2,.4);});
  const colour=c.getImageData(0,0,S*COLS,S*ROWS),shape=mask.getImageData(0,0,S*COLS,S*ROWS).data,data=new Uint8Array(colour.data);
  for(let i=3;i<data.length;i+=4)data[i]=shape[i-1];
  const map=new T.DataTexture(data,S*COLS,S*ROWS);map.colorSpace=T.SRGBColorSpace;map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;map.anisotropy=4;map.needsUpdate=true;
  return map;
 }
 const WALL_FILL=1.8;
 function atlasMaterial(T){
  const material=new T.MeshLambertMaterial({map:atlas(T),vertexColors:true});
  material.onBeforeCompile=shader=>{
   shader.uniforms.soaked=soaked;
   // A boat that lies moored heaves and tips with the water the hulls move:
   // `moored` holds her middle in the scene and her length.
   const field=g.SailingHullWater?.field;
   if(field){
    Object.assign(shader.uniforms,field);
    shader.vertexShader='attribute vec3 moored;uniform sampler2D hullField;uniform vec4 hullFieldBox;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
     if(moored.z>0.&&hullFieldBox.w>.5){
      vec2 cell=(vec2(moored.x,-moored.y)-hullFieldBox.xy)*hullFieldBox.z;
      // The motion dies away toward the rim of the water's grid.
      float within=min(min(cell.x,cell.y),min(127.-cell.x,127.-cell.y));
      if(within>8.){
       float reach=moored.z*.16;vec2 step_=vec2(reach*hullFieldBox.z,0.);
       float east=texture2D(hullField,(cell+step_+.5)/128.).a,west=texture2D(hullField,(cell-step_+.5)/128.).a;
       float north=texture2D(hullField,(cell+step_.yx+.5)/128.).a,south=texture2D(hullField,(cell-step_.yx+.5)/128.).a;
       // She rides the water under her and rolls with the slope across her
       // beam, about a third of her length. A lightly damped hull whose roll
       // period is near that of the wake rolls about twice the slope.
       vec2 slope=vec2(east-west,south-north)/(2.*reach)*2.;
       float above=max(transformed.y,0.);
       float fade=smoothstep(8.,20.,within);slope*=fade*${(g.SailingBoatWater?.TUNE.roll??1).toFixed(2)};
       // A steep short wake tips her no further than a real hull is tipped.
       float tilt=length(slope);if(tilt>${(g.SailingBoatWater?.MOORED_TILT??.21).toFixed(3)})slope*=${(g.SailingBoatWater?.MOORED_TILT??.21).toFixed(3)}/tilt;
       transformed.y+=(east+west+north+south)*.25*fade+dot(slope,transformed.xz-vec2(moored.x,moored.y))*.5;
       transformed.xz-=slope*above;
      }
     }`);
   }
   // The mesh stands where it was built, so its own heights are heights above the
   // sea. Moored boats keep their paint: their own vertices are marked.
   // Upright walls on land take their fill light from streets and houses, not
   // from the sea's blue-green: the same strength of light in a neutral tone.
   shader.vertexShader='varying vec3 vSoak;varying float vLand;\n'+shader.vertexShader.replace('#include <fog_vertex>',`#include <fog_vertex>
     vSoak=(modelMatrix*vec4(transformed,1.)).xyz;
     vLand=vSoak.y;
     #ifdef USE_MOORED
     if(moored.z>0.){vSoak.y=9.;vLand=0.;}
     #endif`);
   if(field)shader.vertexShader='#define USE_MOORED\n'+shader.vertexShader;
   shader.fragmentShader='varying vec3 vSoak;varying float vLand;uniform float soaked;\n'+shader.fragmentShader.replace('#include <color_fragment>',`diffuseColor=vec4(diffuseColor.rgb*mix(vec3(1.),vColor.rgb,sampledDiffuseColor.a),1.);
     // The line wanders, as the last waves have left it, with weed at the foot.
     float tide=vSoak.y+.07*sin(vSoak.x*2.3+vSoak.z*1.7)+.05*sin(vSoak.x*7.1-vSoak.z*5.3);
     float damp=soaked*(1.-smoothstep(.22,.55,tide)),weed=soaked*(1.-smoothstep(.04,.2,tide));
     diffuseColor.rgb*=mix(vec3(1.),vec3(.46,.48,.47),damp);
     diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.55,.75,.38),weed*.8);`)
    .replace('#include <lights_fragment_end>',`#include <lights_fragment_end>
     {
      float upright=(1.-abs(dot(normal,normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz))))*smoothstep(.6,1.6,vLand);
      // How strong the fill light is, apart from the wall's own colour.
      vec3 lum=vec3(.2126,.7152,.0722);
      float fill=dot(reflectedLight.indirectDiffuse,lum)/max(dot(diffuseColor.rgb,lum),.001);
      reflectedLight.indirectDiffuse=mix(reflectedLight.indirectDiffuse,diffuseColor.rgb*fill*vec3(1.05,1.,.95)*${WALL_FILL.toFixed(2)},upright);
     }`);
  };
  material.customProgramCacheKey=()=>'havne-atlas';
  return material;
 }
 const PAINT=-1;
 function writer(T){
  const positions=[],normals=[],colors=[],uvs=[],indices=[],tint=new T.Color(),cache=new Map();
  // Runs of corners that belong to one moored boat.
  const afloat=[];let riding=null;
  function moor(boat){if(riding)afloat.push({...riding,end:positions.length/3});riding=boat&&{boat,from:positions.length/3};}
  const rgb=hex=>{
   if(!cache.has(hex)){tint.set(hex);cache.set(hex,[tint.r,tint.g,tint.b].map(v=>Math.round(255*v)));}
   return cache.get(hex);
  };
  // The triangles written since index `from`, each as three corners.
  function triangles(from,each){
   const at=i=>[positions[i*3],positions[i*3+1],positions[i*3+2]];
   for(let i=from;i<indices.length;i+=3)each(at(indices[i]),at(indices[i+1]),at(indices[i+2]));
  }
  // Corners run anticlockwise seen from the front, starting low on the left.
  // `directions` replaces the flat normal for rounded shapes; `shade` scales the tint.
  function face(points,color,cell=0,directions=null,shade=1){
   const [a,b,c]=points,first=positions.length/3,q=rgb(color);
   const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];
   let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const n=Math.hypot(nx,ny,nz)||1;
   nx=Math.round(127*nx/n);ny=Math.round(127*ny/n);nz=Math.round(127*nz/n);
   // Paint has no pattern, so all its corners share one point of the plain cell.
   const paint=cell===PAINT,left=paint?.5/COLS:(cell%COLS+.02)/COLS,width=paint?0:.96/COLS,row=Math.floor(cell/COLS),low=paint?.4/ROWS:(row+.98)/ROWS,high=paint?low:(row+.02)/ROWS;
   for(let i=0;i<points.length;i++){
    positions.push(points[i][0],points[i][1],points[i][2]);
    if(directions){const d=directions[i];normals.push(Math.round(127*d[0]),Math.round(127*d[1]),Math.round(127*d[2]),0);}else normals.push(nx,ny,nz,0);
    colors.push(Math.min(255,q[0]*shade),Math.min(255,q[1]*shade),Math.min(255,q[2]*shade),255);
    // Triangles use the middle of the cell's upper edge for their tip.
    const u=points.length===3?[0,1,.5][i]:i===1||i===2?1:0;
    uvs.push(Math.round(65535*(left+width*u)),Math.round(65535*(i>1?high:low)));
   }
   for(let i=2;i<points.length;i++)indices.push(first,first+i-1,first+i);
  }
  // One painted skin over rows of points. Neighbouring faces share their corners.
  function skin(rows,light,color){
   const first=positions.length/3,n=rows[0].length,q=rgb(color),u=Math.round(65535*.5/COLS),v=Math.round(65535*.4/ROWS);
   rows.forEach((row,i)=>row.forEach((p,j)=>{positions.push(...p);normals.push(...light[i][j].map(a=>Math.round(127*a)),0);colors.push(...q,255);uvs.push(u,v);}));
   for(let i=1;i<rows.length;i++)for(let j=1;j<n;j++){const a=first+(i-1)*n+j-1,b=a+n;indices.push(a,b,b+1,a,b+1,a+1);}
  }
  // `hidden`: a side nobody can see (0 to 3, round from the -d side), left out.
  function box(x,y,z,w,h,d,angle,color,cell=0,bottom=false,hidden=-1){
   const c=Math.cos(angle),s=Math.sin(angle),at=(i,j,k)=>[x+i*w/2*c-j*d/2*s,y+k*h,z-i*w/2*s-j*d/2*c];
   const p=(i,j)=>[at(i,j,0),at(i,j,1)],[a,b,e,f]=[p(-1,-1),p(1,-1),p(1,1),p(-1,1)];
   for(const [n,[u,v]] of [[a,b],[b,e],[e,f],[f,a]].entries())if(n!==hidden)face([u[0],v[0],v[1],u[1]],color,cell);
   face([a[1],b[1],e[1],f[1]],color,cell);
   if(bottom)face([f[0],e[0],b[0],a[0]],color,cell);
  }
  // A square spar between two points, tapering to `end` times its thickness.
  function spar(p,q,size,color,end=1){
   const dx=q[0]-p[0],dy=q[1]-p[1],dz=q[2]-p[2],flat=Math.hypot(dx,dz),n=Math.hypot(flat,dy)||1;
   const u=flat>1e-3?[-dz/flat,0,dx/flat]:[1,0,0],v=[(dy*u[2]-dz*u[1])/n,(dz*u[0]-dx*u[2])/n,(dx*u[1]-dy*u[0])/n],r=size/2;
   const ring=(o,k)=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[0,1,2].map(a=>o[a]+k*(i*u[a]+j*v[a])));
   const a=ring(p,r),b=ring(q,r*end);
   for(let i=0;i<4;i++){const j=(i+1)%4;face([a[i],a[j],b[j],b[i]],color);}
  }
  // Rounded parts from a Kit, set down at a place and turned. `dye` maps the
  // kit's colours to others. One point of the plain cell serves them all.
  function solid(kit,[x,y,z],turn=0,size=1,dye={}){
   const c=Math.cos(turn)*size,s=Math.sin(turn)*size,first=positions.length/3,p=kit.position,n=kit.normal,q=kit.color,u=Math.round(65535*.5/COLS),v=Math.round(65535*.4/ROWS);
   const swap=new Map(Object.entries(dye).map(([from,to])=>[rgb(from).join(),rgb(to)]));
   for(let i=0;i<p.length;i+=3){
    positions.push(x+p[i]*c+p[i+2]*s,y+p[i+1]*size,z-p[i]*s+p[i+2]*c);
    normals.push(Math.round(127*(n[i]*c+n[i+2]*s)/size),Math.round(127*n[i+1]),Math.round(127*(n[i+2]*c-n[i]*s)/size),0);
    const own=[q[i],q[i+1],q[i+2]].map(a=>Math.round(255*a));colors.push(...(swap.get(own.join())||own),255);uvs.push(u,v);
   }
   for(const i of kit.index)indices.push(first+i);
  }
  function mesh(material,name){
   const geometry=new T.BufferGeometry();
   geometry.setAttribute('position',new T.BufferAttribute(new Float32Array(positions),3));
   geometry.setAttribute('normal',new T.BufferAttribute(new Int8Array(normals),4,true));
   geometry.setAttribute('color',new T.BufferAttribute(new Uint8Array(colors),4,true));
   geometry.setAttribute('uv',new T.BufferAttribute(new Uint16Array(uvs),2,true));
   geometry.setIndex(positions.length/3>65535?new T.BufferAttribute(new Uint32Array(indices),1):new T.BufferAttribute(new Uint16Array(indices),1));
   if(afloat.length){
    const at=new Float32Array(positions.length);
    for(const {boat,from,end} of afloat)for(let k=from;k<end;k++)at.set(boat,k*3);
    geometry.setAttribute('moored',new T.BufferAttribute(at,3));
   }
   const result=new T.Mesh(geometry,material);
   result.name=name;result.matrixAutoUpdate=false;
   geometry.computeBoundingSphere();
   return result;
  }
  return {face,skin,box,spar,solid,mesh,moor,triangles,mark:()=>indices.length};
 }

 // Ridge height above ground in metres and special traits per building,
 // read from calibrated aerial photographs. See ASSETS.md for the sources.
 const TRAITS={
  // Faaborg
  692533336:{ridge:9,window:CELL.pair,glazed:4,tight:2.6},287557308:{ridge:6,trim:1},287557307:{ridge:5.5,trim:1},
  376425860:{ridge:11.2,window:CELL.shop,glazed:5},376425861:{ridge:11.2,window:CELL.shop,glazed:5},376425859:{ridge:7.5},
  376425862:{ridge:10,window:CELL.shop},376425863:{ridge:10,window:CELL.shop},376425858:{ridge:5,window:CELL.shop},
  379780897:{ridge:9.8,chimneys:2},586255401:{tent:6.3},369928415:{ridge:5.6,trim:1},379780176:{ridge:6.4,trim:1,gates:1},379780195:{ridge:6,trim:1},
  379780177:{ridge:5.6,trim:1},379780196:{ridge:8.6,gates:1},544385969:{ridge:7.4,gates:1},544385970:{ridge:5.6,gates:1},586257918:{ridge:9.8,dormers:2,chimneys:2},
  586254206:{ridge:9.5},763309206:{ridge:10},
  100:{ridge:8.5,dormers:1,chimneys:1},101:{ridge:9.6,dormers:3,chimneys:2},102:{ridge:9.4,dormers:2,chimneys:1},103:{ridge:9.6,dormers:2,chimneys:2},
  104:{ridge:12,dormers:3,chimneys:2,cornice:1},105:{ridge:12.6,dormers:2,chimneys:1,cornice:1},106:{ridge:12.4,dormers:1,chimneys:1,cornice:1},
  107:{ridge:14,dormers:3,chimneys:2,cornice:1},108:{ridge:15,dormers:5,chimneys:2,hatches:1,tone:'#8f4d38'},109:{ridge:17,dormers:2,chimneys:2,cornice:1},
  110:{ridge:9},111:{ridge:10,chimneys:2,dormers:1},112:{ridge:12,chimneys:2},
  // Dyreborg
  1264103396:{ridge:4.3,trim:1},197795087:{ridge:5.5,tone:'#7d6350',gates:1},1264103395:{ridge:3.2},379797021:{ridge:3.2,tone:'#6f5040',gates:1},197795095:{ridge:3.2},
  197793752:{ridge:4,trim:1},379797132:{ridge:3.9,gates:1},379797135:{ridge:3.3},
  197777814:{ridge:8,dormers:2,chimneys:1,tone:'#cf7a4c'},197777818:{ridge:7.5,chimneys:2},197777812:{ridge:7.5,chimneys:1},1264103384:{ridge:7.2,chimneys:1},
  197777826:{ridge:7.5,chimneys:1},446068769:{ridge:7.8,dormers:2,chimneys:1,tone:'#c97048'},197777822:{ridge:7,chimneys:1},197777810:{ridge:7.4,chimneys:1},197777816:{ridge:7,chimneys:1},
  // Svendborgvej: dormers as seen from the air.
  495211037:{dormers:4},586254592:{dormers:1},586255638:{dormers:2},586255741:{dormers:2},586256926:{chimneys:1},
  586258281:{dormers:1},586259600:{dormers:1},586256949:{dormers:1},173582024:{dormers:2},173589566:{dormers:1},173466777:{dormers:1},173467350:{dormers:3},
  131251982:{dormers:0},
  // Bjørnø
  195733089:{ridge:7.8,dormers:1,chimneys:1},195733064:{ridge:7.6,dormers:2,chimneys:1},195733095:{ridge:7.4,chimneys:1},1155021568:{ridge:5.8}
 };
 // The house factory's kinds of house: how the windows sit (`tight`, metres a
 // bay), the roof's pitch where no ridge is known, chimneys, gates and trim.
 // Each is fitted to the house's own outline, height and colours.
 const KINDS={havneskur:{chimneys:0,dormers:0,trim:1,tight:3.2,pitch:.42},havnehus:{chimneys:0,dormers:0,trim:1,tight:3.2,pitch:.42},
  moerkt:{chimneys:0,dormers:0,tight:4.5,pitch:.2},vaerftshal:{chimneys:0,dormers:0,gates:1,bare:1,floors:1,tight:5.5,pitch:.16},pladeskur:{chimneys:0,dormers:0,gates:1,tight:6,pitch:.16},
  nyt:{chimneys:0,dormers:0,tight:4,pitch:.2},villa:{chimneys:2,cornice:1,tight:3.2,pitch:.4},koebstad:{chimneys:2,cornice:1,tight:3.2},
  laenge:{chimneys:0,dormers:0,gates:1,tight:4},stuehus:{chimneys:1,dormers:0,tight:3.6,pitch:.46},bindingsvaerk:{chimneys:1,dormers:0,tight:3.3,pitch:.46},straatag:{chimneys:1,dormers:0,tight:3.6}};
 // Windows, doors, roofs and hulls as they are drawn, noted down for the
 // close detail (harbour-close.js). Null while nobody is taking notes.
 let notes=null;
 // One wing with gables, or a flat roof for modern buildings. Main shapes go
 // to `out`, dormers and other small parts to `extra`.
 function wing(out,extra,x,y,w,d,angle,eaves,base,floor,wall,code,seed,traits,main){
  const roof=code%10,hipped=code>=10,full=code>=20;
  // Ridges follow the long side; in the street fronts they follow the street.
  if(d>w&&!traits.street){[w,d]=[d,w];angle+=PI/2;}
  const c=Math.cos(angle),s=Math.sin(angle),at=(u,v,h)=>[x+u*c-v*s,h,-(y+u*s+v*c)];
  const color=traits.paint||WALLS[wall],timber=TIMBER.has(wall),shade=.91+.16*hash(seed+1.7);
  const kind=timber?[CELL.boards,CELL.boardwindow,CELL.gate]:wall===4?[CELL.brick,CELL.brickwindow,CELL.brickdoor]:wall===13?[CELL.frame,CELL.framewindow,CELL.door]:[CELL.plain,hash(seed+2)<.55?CELL.window:CELL.twin,CELL.door];
  const plain=kind[0],window=traits.window??kind[1],door=kind[2];
  const top=floor+eaves,floors=traits.floors||Math.max(1,Math.round(eaves/(traits.storey||2.95))),storey=eaves/floors;
  const bay=traits.tight||(timber?3.6:wall===13?2.5:2.45+.9*hash(seed+4));
  const side=(u0,v0,u1,v1,face)=>{
   // Seen from far off a wall is one plain face, down to the foot of the wall so
   // that no house floats over a slope.
   if(traits.far){out.face([at(u0,v0,base),at(u1,v1,base),at(u1,v1,top),at(u0,v0,top)],color,plain,null,shade);return;}
   const length=Math.hypot(u1-u0,v1-v0),long=face%2===0,n=Math.max(1,Math.round(length/bay)),entry=long?Math.floor(hash(seed+face)*n):-1;
   out.face([at(u0,v0,base),at(u1,v1,base),at(u1,v1,floor),at(u0,v0,floor)],'#77736b',CELL.stone);
   const p=(t,h)=>at(u0+(u1-u0)*t,v0+(v1-v0)*t,h);
   for(let k=0;k<floors;k++){
    // A side without openings is one quad per floor.
    if(length/n<1.5||storey<1.9||(!long&&d<5)){out.face([p(0,floor+k*storey),p(1,floor+k*storey),p(1,floor+(k+1)*storey),p(0,floor+(k+1)*storey)],color,plain,null,shade);continue;}
    for(let i=0;i<n;i++){
     const a=i/n,b=(i+1)/n,open=!traits.bare&&(long?!timber||window!==kind[1]||hash(seed+i*3+face)<.6:hash(seed+i*5+face)<.62);
     const cell=k===0&&i===entry?door:traits.gates&&k===0&&(long?i%2===0:traits.bare&&i===(n>>1))?CELL.gate:traits.hatches&&i%3===1?CELL.hatch:open?window:plain;
     const quad=[p(a,floor+k*storey),p(b,floor+k*storey),p(b,floor+(k+1)*storey),p(a,floor+(k+1)*storey)];
     out.face(quad,color,cell,null,shade);
     if(cell!==plain)notes?.openings.push({from:quad[0],to:quad[1],top:quad[2][1],cell});
    }
   }
  };
  const a=w/2,b=d/2;
  side(-a,-b,a,-b,0);side(a,-b,a,b,1);side(a,b,-a,b,2);side(-a,b,-a,-b,3);
  if(roof===2){
   out.face([at(-a,-b,top),at(a,-b,top),at(a,b,top),at(-a,b,top)],ROOFS[2],CELL.concrete);
   for(const v of [-b,b])out.box(x-v*s,top-.1,-(y+v*c),w+.2,.42,.22,angle,'#d2d0c8');
   for(const u of [-a,a])out.box(x+u*c,top-.1,-(y+u*s),.22,.42,d+.2,angle,'#d2d0c8');
   return;
  }
  const pitch=traits.pitch??(roof===4?.5:roof===0||roof>=6?.43+.1*hash(seed+6):roof===3||roof===5?.26:.34);
  const ridge=traits.ridge||traits.high,rise=ridge?(ridge-eaves)*Math.min(1,d/main):Math.min(d*pitch,d>14?4.4:5.4),over=roof===4?.5:.3,drop=over*rise/b;
  const tone=traits.tone||(roof?ROOFS[roof]:TILES[Math.floor(hash(seed)*TILES.length)]),skin=[CELL.tiles,CELL.slate,0,CELL.seam,CELL.thatch,CELL.seam,CELL.tiles,CELL.tiles,CELL.tiles,CELL.tiles][roof];
  // A half-hipped roof cuts the top off each gable and slopes back from it.
  const hip=hipped?full?Math.min(a*.95,b):Math.min(w*.22,b*.8):0,cut=full?b+over:b*.5,under=top+rise*.5;
  if(!full)for(const e of [-1,1]){
   if(!hip){out.face([at(e*a,-e*b,top),at(e*a,e*b,top),at(e*a,0,top+rise)],color,plain,null,shade);continue;}
   out.face([at(e*a,-e*b,top),at(e*a,e*b,top),at(e*a,e*cut,under),at(e*a,-e*cut,under)],color,plain,null,shade);
  }
  const n=Math.max(1,Math.round(w/4.5)),length=w+2*over,slope=.9+.2*hash(seed+9);
  // Points on the roof: along u, outward v, lifted off the surface.
  const roofAt=(u,v,lift=0)=>at(u,v,top+rise*(1-Math.abs(v)/b)+lift);
  if(hip){
   const end=a+over,ridge=a-hip;
   for(const e of [-1,1]){
    // Hipped to the eaves, the two corners at the cut are the eaves corners.
    const slant=[roofAt(-e*end,e*(b+over)),roofAt(-e*end,e*cut),roofAt(-e*ridge,0),roofAt(e*ridge,0),roofAt(e*end,e*cut),roofAt(e*end,e*(b+over))];
    out.face(full?slant.filter((p,i)=>i!==1&&i!==4):slant,tone,skin,null,slope);
    out.face([roofAt(e*end,-e*cut),roofAt(e*end,e*cut),roofAt(e*ridge,0)],tone,skin,null,slope*.94);
   }
  }else for(let i=0;i<n;i++){
   const u=-a-over+length*i/n,v=u+length/n;
   out.face([roofAt(u,-b-over),roofAt(v,-b-over),roofAt(v,0),roofAt(u,0)],tone,skin,null,slope);
   out.face([roofAt(v,b+over),roofAt(u,b+over),roofAt(u,0),roofAt(v,0)],tone,skin,null,slope);
  }
  if(roof===4)out.box(x,top+rise-.18,-y,w-2*hip+.5,.36,.7,angle,'#6f6350',CELL.thatch);
  notes?.roofs.push({x,y,at,w,d,angle,top,base,rise,over,drop,roof,tone,hip});
  if(traits.far)return;
  const chimneys=traits.chimneys??(!timber&&w>7&&eaves>2.6?hash(seed+3)<.7?1:2:0);
  for(let i=0;i<chimneys;i++){
   const u=(chimneys===1?(hash(seed+3)-.5)*w*.6:(i?.36:-.36)*w)*(hip?.7:1),thick=.6+.3*hash(seed+i);
   out.box(x+u*c,top+rise-.8,-(y+u*s),thick*1.2,1.75,thick,angle,['#8d4a38','#d8cfb9','#9a5a45','#6e4334'][Math.floor(hash(seed+i*7)*4)],CELL.brick);
  }
  if(traits.cornice)for(const v of [-1,1])out.box(x-v*(b+.1)*s,top-.32,-(y+v*(b+.1)*c),w,.3,.26,angle,'#ece8dc');
  if(traits.glazed)for(let i=0;i<traits.glazed;i++){
   const u=((i+.5)/traits.glazed-.5)*w*.92;
   for(const v of [-1,1]){const q=[roofAt(u-v*-.5,v*b*.86,.05),roofAt(u+v*-.5,v*b*.86,.05),roofAt(u+v*-.5,v*.4,.05),roofAt(u-v*-.5,v*.4,.05)];out.face(q,'#ffffff',CELL.skylight);}
  }
  if(!hip&&(traits.trim||(timber&&main===d&&d>3.5)))for(const u of [-a-over,a+over])for(const v of [-1,1])extra.spar(roofAt(u,v*(b+over),-.05),roofAt(u,0,-.05),.2,'#e9e6dc');
  // Window in the gable for houses with an attic.
  if(d>5.4&&rise>2.3&&!traits.window&&!hip)for(const e of [-1,1]){
   const u=e*(a+.03),t=.95;extra.face([at(u,-e*t,top+.25),at(u,e*t,top+.25),at(u,e*t,top+2.05),at(u,-e*t,top+2.05)],color,window,null,shade);
  }
  // Dormers with a white front, dark cheeks and a small gable or flat lid.
  const dormers=full?0:traits.dormers??(roof===0&&!timber&&w>8&&rise>2.8&&hash(seed+11)<.45?1+Math.floor(hash(seed+12)*w/6):0);
  for(let i=0;i<dormers;i++)for(const e of [-1,1]){
   const u=((i+.5)/dormers-.5)*w*.84,r=.72,front=b*.7,h=top+rise*.3,high=h+1.45,back=Math.max(0,b*(1-(high-top)/rise));
   const L=at(u+e*r,e*front,h),R=at(u-e*r,e*front,h),LT=at(u+e*r,e*front,high),RT=at(u-e*r,e*front,high),LB=at(u+e*r,e*back,high),RB=at(u-e*r,e*back,high);
   // `e` keeps the front facing outward on both slopes.
   extra.face([L,R,RT,LT],'#e9e5d9',CELL.window);extra.face([R,RB,RT],'#5b5c5a');extra.face([LB,L,LT],'#5b5c5a');
   const cover=(p,q)=>at(u+p*e,e*q,high+.06);extra.face([cover(r+.12,front+.15),cover(-r-.12,front+.15),cover(-r-.12,back),cover(r+.12,back)],tone,skin,null,slope);
  }
  // Roof windows on some of the other tiled roofs.
  if(!traits.ridge&&(roof<2||roof>=6)&&!dormers&&w>9&&hash(seed+13)<.5)for(const e of [-1,1]){
   const u=(hash(seed+14+e)-.5)*w*.6,k=e*.4;extra.face([roofAt(u+k,e*b*.62,.05),roofAt(u-k,e*b*.62,.05),roofAt(u-k,e*b*.38,.05),roofAt(u+k,e*b*.38,.05)],'#ffffff',CELL.skylight);
  }
 }
 // Where a box of a house meets the ground: its floor, and the foot of its wall.
 function level(heightAt,cx,cy,px,py,pw,pd,angle){
  const c=Math.cos(angle),s=Math.sin(angle);
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([p,q])=>heightAt(cx+px+p*pw/2*c-q*pd/2*s,cy+py+p*pw/2*s+q*pd/2*c));
  const high=Math.max(...corners,.6),floor=Math.max(high-1.1,(corners[0]+corners[1]+corners[2]+corners[3])/4,.6)+.12,base=Math.max(-1,Math.min(...corners))-.5;
  return {floor,base};
 }
 // A house with a description of its own (house-details.js). From afar it is
 // the same walls, roof and openings without the small things, so that little
 // changes when the close one takes its place; `list` notes how. On Low, which
 // never shows the close one, it stays the cheap simple house (`lean`), and so
 // do the slight ones until the player is near.
 function described(T,solid,extra,house,heightAt,cx,cy,town,list,lean){
  const [id,,,eaves,angle,...parts]=house,record=g.HouseDetails?.[id];
  if(!record||!g.TackHouseParts){building(solid,extra,house,heightAt,cx,cy,town);return;}
  const own=g.TackHouseParts.unpack(record),from=solid.mark(),boxes=Array.from({length:parts.length/4},(_,k)=>[cx+parts[k*4],cy+parts[k*4+1],parts[k*4+2],parts[k*4+3]]);
  const draw=(out,far)=>g.TackHouseParts.house(out,CELL,own,boxes,angle,{eaves:eaves/10,ridge:g.HouseFactory?.[id]?.ridge,level:(x,y,w,d)=>level(heightAt,0,0,x,y,w,d,angle),far});
  if(lean||g.TackHouseParts.slight(record,parts)){
   const openings=notes?.openings.length,roofs=notes?.roofs.length;
   building(solid,{face(){},spar(){},box(){},moor(){}},house,heightAt,cx,cy,town);
   // The close detail along the quays must not frame windows that are replaced.
   if(notes){notes.openings.length=openings;notes.roofs.length=roofs;}
  }else draw(solid,true);
  list.push({id,x:boxes[0][0],y:boxes[0][1],from,to:solid.mark(),built:null,make(){
   const out=writer(T);draw(out);
   return out.mesh(shared,'Hus '+id+' tæt på');
  }});
 }
 // The belfry and the houses built one by one (TackLandmarks).
 // How high a house stands as it is drawn is noted for what flies (house-tops.js).
 function topped(out,house,draw){
  const from=out.mark();draw();
  g.TackHouseTops?.note(house[0],each=>out.triangles(from,each));
 }
 function special(out,extra,b,heightAt,cx,cy){
  if(b[0]===586254782)belfry(out,[...b.slice(0,5),cx+b[5],cy+b[6],b[7],b[8]],heightAt(cx+b[5],cy+b[6]));
  else if(g.TackLandmarks?.[b[0]])g.TackLandmarks[b[0]]({out,extra,heightAt,cx,cy,CELL,angle:b[4],part:b.slice(5)});
  else return false;
  return true;
 }
 // One house by itself, as a harbour sets it, or a village from far off:
 // for tests/houses-ground.test.js.
 function alone(T,house,heightAt,cx,cy,town,far){
  const out=writer(T);
  if(!special(out,out,house,heightAt,cx,cy)){
   if(far)building(out,out,house,heightAt,cx,cy,town,far);else described(T,out,out,house,heightAt,cx,cy,town,[],false);
  }
  return out.mesh(new T.MeshBasicMaterial()).geometry;
 }
 // A round tank or silo: concrete wall and a low cone for a lid.
 function tank(out,{across,eaves},x,y,heightAt){
  const n=16,r=across/2,floor=heightAt(x,y),top=floor+eaves/10,ring=(q,h)=>Array.from({length:n},(_,i)=>[x+q*Math.cos(i*2*PI/n),h,-(y+q*Math.sin(i*2*PI/n))]);
  const low=ring(r,floor-.5),high=ring(r,top),brim=ring(r+.12,top),tip=[x,top+Math.min(1.2,r*.18),-y];
  low.forEach((p,i)=>{const j=(i+1)%n;out.face([p,low[j],high[j],high[i]],'#a5a398',CELL.concrete);out.face([brim[i],brim[j],tip],'#77766f',CELL.concrete);});
 }
 function building(out,extra,[id,wall,roof,eaves,angle,...parts],heightAt,cx,cy,town,far){
  // The house factory gives the kind of house, the measured ridge and, when
  // photographs have been read, the colours. `eaves` is the roof edge, so the
  // roof is laid on top.
  const made=g.HouseFactory?.[id],record=g.HouseDetails?.[id];let main=0;
  // Kronborg's wings have tall storeys, steep roofs and no chimneys.
  let traits=id>=900000&&id<900100?{storey:4.6,chimneys:0,ridge:eaves/10+7.5}:id<200?{...TRAITS[id],street:1}:made?{...KINDS[made.type],high:made.ridge,paint:made.wall,tone:made.roof,sections:made.sections,measured:1}:TRAITS[id]||{};
  if(far)traits={...traits,far:1};
  // A described house wears its own wall and roof colour, near and far.
  if(record)traits={...traits,paint:record.v[0],tone:record.t[1]};
  for(let k=0;k<parts.length;k+=4)main=Math.max(main,Math.min(parts[k+2],parts[k+3]));
  if(made?.type==='tank'){tank(out,made,cx+parts[0],cy+parts[1],heightAt);return;}
  if(traits.tent){
   // The octagonal pavilion.
   const [x,y,w]=parts,r=w/2,floor=heightAt(cx+x,cy+y)+.12,ring=(q,h)=>Array.from({length:8},(_,i)=>[cx+x+q*Math.cos(angle+(i+.5)*PI/4),h,-(cy+y+q*Math.sin(angle+(i+.5)*PI/4))]);
   const low=ring(r,floor-.8),high=ring(r,floor+eaves/10),brim=ring(r+.35,floor+eaves/10-.15),tip=[cx+x,floor+traits.tent,-(cy+y)];
   low.forEach((p,i)=>{const j=(i+1)%8;out.face([p,low[j],high[j],high[i]],WALLS[wall],i%2?CELL.window:0);out.face([brim[i],brim[j],tip],ROOFS[1],CELL.slate);});
   return;
  }
  for(let k=0;k<parts.length;k+=4){
   const [x,y,w,d]=parts.slice(k,k+4),long=w>=d,span=Math.max(w,d);
   // Terraces are drawn as separate fronts of about eleven metres.
   const row=town&&!roof&&!traits.ridge&&!traits.measured&&eaves>50&&span>17,n=row?Math.round(span/10.5):1;
   for(let i=0;i<n;i++){
    const shift=((i+.5)/n-.5)*span,a=angle+(long?0:PI/2),px=x+shift*Math.cos(a),py=y+shift*Math.sin(a);
    const pw=long?w/n:w,pd=long?d:d/n,seed=id%9973+i*17+k;
    const {floor,base}=level(heightAt,cx,cy,px,py,pw,pd,angle);
    // A row of small gables across one long footprint.
    if(traits.sections){
     const along=angle+(long?0:PI/2),length=Math.max(w,d),depth=Math.min(w,d),step=length/traits.sections;
     for(let j=0;j<traits.sections;j++){const t=(j+.5)*step-length/2;wing(out,extra,cx+x+t*Math.cos(along),cy+y+t*Math.sin(along),depth,step*.94,along+PI/2,eaves/10,base,floor,wall,roof,seed+j,{...traits,street:1},step*.94);}
     continue;
    }
    const front=row?[0,1,2,9,3,1,4,12,2,0][Math.floor(hash(seed)*10)]:wall;
    wing(out,extra,cx+px,cy+py,pw,pd,angle,eaves/10+(row?(hash(seed+5)-.5)*1.5:0),base,floor,front,roof,seed,traits,main);
   }
  }
 }
 // Kronborg's towers and stone gables on top of the four wings: sandstone below,
 // green copper caps, lanterns and needle spires above.
 function castle(out,{eaves,angle,towers,gables},heightAt,cx,cy){
  const STONE=WALLS[15],TRIM='#d6c8a6',COPPER='#5f9283',DARK='#3f5f57';
  const base=Math.min(...towers.map(t=>heightAt(cx+t[3],cy+t[4])));
  for(const [kind,size,tall,u,v] of towers){
   const x=cx+u,y=cy+v,n=kind<3?4:8,turn=angle+PI/n,r=size/2/(kind<3?Math.SQRT1_2:.92),top=base+tall;
   const ring=(q,h,m=8)=>Array.from({length:m},(_,i)=>{const a=(m===n?turn:angle+PI/m)+i*2*PI/m;return [x+q*Math.cos(a),h,-(y+q*Math.sin(a))];});
   const join=(low,high,color,cell=PAINT)=>low.forEach((p,i)=>{const j=(i+1)%low.length;out.face([p,low[j],high[j],high[i]],color,cell);});
   const stage=(h,q0,dh,q1,color,cell)=>{join(ring(q0,h),ring(q1,h+dh),color,cell);return h+dh;};
   const needle=(h,q,dh)=>{const tip=[x,h+dh,-y],low=ring(q,h);low.forEach((p,i)=>out.face([p,low[(i+1)%8],tip],COPPER,PAINT));out.box(x,h+dh-.3,-y,.18,2.2,.18,0,'#c9a54a');};
   if(kind<5){
    // The shaft, with a window band for every storey above the roofs.
    join(ring(r,base-1,n),ring(r,top,n),STONE,CELL.plain);
    for(let h=base+2;h<top-2.5;h+=4.6)join(ring(r+.04,h,n),ring(r+.04,h+2,n),STONE,CELL.window);
    join(ring(r+.45,top-.5,n),ring(r+.45,top+.3,n),TRIM);
   }
   if(kind===0){
    out.face(ring(r,top+.3,n),'#74746f',CELL.concrete);
    join(ring(r,top+.3,n),ring(r,top+1.4,n),STONE,CELL.stone);continue;
   }
   const q=kind===5?size/2:size/2*1.05;
   let h=kind===5?base+eaves+3:top+.3;
   if(kind===5){h=stage(h,q,2,q,STONE,CELL.plain);h=stage(h,q*1.1,1.6,q*.75,COPPER);h=stage(h,q*.75,1.3,q*.25,COPPER);needle(h,q*.2,2.5);continue;}
   // Cap, open lantern, second cap and the needle.
   h=stage(h,q*1.12,1.8,q*.95,COPPER);h=stage(h,q*.95,2.2,q*.55,COPPER);
   if(kind===4){h=stage(h,q*.4,2,q*.4,DARK);h=stage(h,q*.55,1.5,q*.2,COPPER);needle(h,q*.18,3);continue;}
   const big=kind===1?1.5:1;
   h=stage(h,q*.5,3.2*big,q*.5,DARK);h=stage(h,q*.7,1.4*big,q*.45,COPPER);h=stage(h,q*.45,1.2*big,q*.25,COPPER);
   if(kind===1){h=stage(h,q*.32,3.5,q*.32,DARK);h=stage(h,q*.45,2,q*.2,COPPER);}
   needle(h,q*.28,kind===1?13:kind===2?7:5);
  }
  for(const [u,v,turn] of gables){
   const c=Math.cos(turn),s=Math.sin(turn),nx=s,ny=-c,h=base+eaves-.6;
   const at=(along,out_,up)=>[cx+u+c*along+nx*out_,up,-(cy+v+s*along+ny*out_)];
   for(const face of [.45,-.45]){
    const side=(a,b,up0,up1,cell)=>out.face(face>0?[at(a,face,up0),at(b,face,up0),at(b,face,up1),at(a,face,up1)]:[at(b,face,up0),at(a,face,up0),at(a,face,up1),at(b,face,up1)],STONE,cell);
    side(-3,3,h,h+4.6,CELL.window);
    const tri=[at(-3.5,face,h+4.6),at(3.5,face,h+4.6),at(0,face,h+8.4)];out.face(face>0?tri:[tri[1],tri[0],tri[2]],TRIM,CELL.plain);
   }
   for(const e of [-3,3])out.face(e>0?[at(e,.45,h),at(e,-.45,h),at(e,-.45,h+4.6),at(e,.45,h+4.6)]:[at(e,-.45,h),at(e,.45,h),at(e,.45,h+4.6),at(e,-.45,h+4.6)],STONE,CELL.plain);
  }
 }
 // Faaborg Klokketårn, 31 m: yellow base, tiled skirt, white lantern, black spire.
 function belfry(out,[,,,,angle,x,y,w,d],floor){
  const size=Math.max(9.6,Math.min(w,d)),ring=(r,h,n=8,turn=PI/8)=>Array.from({length:n},(_,i)=>{const a=angle+turn+i*2*PI/n;return [x+r*Math.cos(a),h,-(y+r*Math.sin(a))];});
  const join=(low,high,color,cell=0)=>low.forEach((p,i)=>{const j=(i+1)%low.length;out.face([p,low[j],high[j],high[i]],color,cell);});
  out.box(x,floor-1,-y,size,16,size,angle,WALLS[0]);
  for(let k=0;k<4;k++){
   const a=angle+k*PI/2,r=size/2+.03,X=x+r*Math.cos(a),Z=-(y+r*Math.sin(a));
   out.box(X,floor+8.2,Z,.08,2,1.1,a,'#2c2b28');out.box(X,floor+11.4,Z,.1,2.1,2.1,a,'#26282b');out.box(X,floor+12.35,Z,.14,.16,1.5,a,'#d9b45a');
   if(k===0)out.box(X,floor,Z,.1,2.6,1.4,a,'#4a3a2c');
  }
  const top=floor+15;
  join(ring(size*.56,top),ring(size*.56,top+.8),'#f0eee6');
  join(ring(size*.6,top+.8),ring(size*.33,top+4),ROOFS[0],CELL.tiles);
  join(ring(size*.3,top+3.8),ring(size*.3,top+8),'#f0eee6',CELL.lantern);
  join(ring(size*.37,top+8),ring(size*.2,top+9.6),'#2c2d30',CELL.slate);
  join(ring(size*.2,top+9.6),ring(.12,top+15),'#2c2d30',CELL.slate);
  out.box(x,top+14.6,-y,.6,.6,.6,angle,'#d9a32c');out.box(x,top+15,-y,.1,1,.1,angle,'#6b6256');
 }

 // Hull sections: station from stern to bow, half beam and sheer as shares.
 const YACHT=[[-.5,.34,.06],[-.3,.45,.01],[-.05,.5,0],[.17,.46,.03],[.35,.29,.09],[.46,.11,.14],[.5,.012,.17]];
 const WORK=[[-.5,.4,.1],[-.3,.49,.02],[0,.5,0],[.22,.46,.08],[.38,.3,.24],[.47,.12,.38],[.5,.02,.44]];
 const pick=(list,n)=>list[Math.floor(hash(n)*list.length)];
 const COVERS=['#274a7c','#274a7c','#2c3f5c','#8b8f8f','#d8d3c4','#6f2d2b','#35604a','#3f79a8'];
 // A plan drawn out to a fair line through its points.
 const drawn=new Map();
 function fair(plan,steps){
  const key=plan.length*100+steps+plan[0][1];if(drawn.has(key))return drawn.get(key);
  const n=plan.length-1,out=[];
  for(let i=0;i<=steps;i++){
   const t=i/steps*n,k=Math.min(n-1,Math.floor(t)),f=t-k,p=j=>plan[Math.max(0,Math.min(n,j))];
   out.push([0,1,2].map(a=>{const p0=p(k-1)[a],p1=p(k)[a],p2=p(k+1)[a],p3=p(k+2)[a];return p1+.5*f*(p2-p0+f*(2*p0-5*p1+4*p2-p3+f*(3*(p1-p2)+p3-p0)));}));
  }
  drawn.set(key,out);return out;
 }
 const cross=(u,v)=>[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],unit=v=>{const n=Math.hypot(...v)||1;return v.map(a=>a/n);},from=(a,b)=>[b[0]-a[0],b[1]-a[1],b[2]-a[2]];
 // A skin over rows of points. The rows run forward, and each goes up on
 // starboard and down on port. The light runs on over the edges, so few faces
 // look round.
 function loft(out,at,rows,colour){
  const w=rows.map(row=>row.map(p=>at(...p))),end=rows.length-1,top=rows[0].length-1;
  const light=w.map((row,i)=>row.map((_,j)=>unit(cross(from(w[Math.max(0,i-1)][j],w[Math.min(end,i+1)][j]),from(row[Math.max(0,j-1)],row[Math.min(top,j+1)])))));
  for(let j=1,k;j<=top;j=k){
   for(k=j+1;k<=top&&colour(k)===colour(j);)k++;
   out.skin(w.map(row=>row.slice(j-1,k)),light.map(row=>row.slice(j-1,k)),colour(j));
  }
 }
 function hull(out,at,plan,length,B,deck,sheer,topside,bottom,stripe,floor){
  notes?.hulls.push({at,plan,length,B,deck,sheer});
  // The quarters are rounded into the transom.
  const [[,stern,rise],...more]=fair(plan,length>15?14:9),line=[[-.5,stern*.84,rise],[-.492,stern*.965,rise],...more],rim=r=>deck+r*sheer;
  // Bottom, turn of the bilge, topside and, on some, a painted stripe.
  const side=r=>{const edge=rim(r),band=stripe?edge-.17:edge;return [[-.35,.62],[.1,.85],[.1+(band-.1)*.5,.955],[band,stripe?.988:1],...(stripe?[[edge,1]]:[])];};
  const paint=j=>j===1?bottom:j===4?stripe:topside,last=side(0).length;
  loft(out,at,line.map(([u,v,r])=>side(r).map(([h,f])=>[u*length,-v*B*f,h])),paint);
  loft(out,at,line.map(([u,v,r])=>side(r).reverse().map(([h,f])=>[u*length,v*B*f,h])),j=>paint(last-j));
  const [u,v,r]=line[0];
  out.face([at(u*length,v*B*.85,.1),at(u*length,-v*B*.85,.1),at(u*length,-v*B,rim(r)),at(u*length,v*B,rim(r))],topside,PAINT);
  // Teak and work decks are planked fore and aft. A moulded deck is plain.
  const planks=plan===WORK||floor==='#a98a5f'?CELL.deck:PAINT;
  for(let k=1;k<line.length;k++){
   const [u,v,r]=line[k-1],[p,q,t]=line[k];
   out.face([at(p*length,-q*B,rim(t)),at(p*length,q*B,rim(t)),at(u*length,v*B,rim(r)),at(u*length,-v*B,rim(r))],floor,planks);
  }
 }
 // A deck house whose sides lean inward. Its corners and the edge of its roof
 // catch the light as if they were rounded.
 function cabin(out,at,u0,u1,w0,w1,base,high,front,color,cell=PAINT,rear=0){
  const low=[[u0,-w0],[u1,-w1],[u1,w1],[u0,w0]].map(q=>at(...q,base)),lid=[[u0+rear,-w0*.86],[u1-front,-w1*.82],[u1-front,w1*.82],[u0+rear,w0*.86]].map(q=>at(...q,high));
  const wall=low.map((p,i)=>unit(cross(from(p,low[(i+1)%4]),from(p,lid[i])))),up=[0,1,0],lean=(n,...more)=>unit(n.map((a,k)=>a+more.reduce((sum,m)=>sum+.38*m[k],0)));
  for(let i=0;i<4;i++){
   const j=(i+1)%4,before=wall[(i+3)%4],after=wall[j];
   out.face([low[i],low[j],lid[j],lid[i]],color,cell,[lean(wall[i],before),lean(wall[i],after),lean(wall[i],after,up),lean(wall[i],before,up)]);
  }
  out.face(lid,color,PAINT,lid.map((_,i)=>lean(up,wall[i],wall[(i+3)%4])));
 }
 function boat(out,extra,cx,cy,[x,y,bearing,length,kind],seed,lift=0){
  const a=bearing*PI/180,c=Math.cos(a),s=Math.sin(a),at=(u,v,h)=>[cx+x+u*c-v*s,h+lift,-(cy+y+u*s+v*c)],h=n=>hash(seed*3.7+n);
  const L=length;
  if(kind===2)return schooner(out,extra,at,L);
  if(kind>4)return workboat(out,extra,at,L,kind);
  if(kind===3){
   // Small inshore fishing boat with the wheelhouse aft.
   const paint=pick(['#4d86ab','#e6e4da','#33648a','#e6e4da','#3e6a52'],seed+1),deck=.95+L*.02,B=L*.33;
   hull(out,at,WORK,L,B,deck,2,paint,'#6d2f29','#e9e6dc','#9b8a70');
   cabin(out,at,-.36*L,-.08*L,B*.27,B*.25,deck,deck+2.05,.2,'#e9e7de');
   for(const v of [-1,1])out.face([[-1,.9],[1,.9],[1,1.6],[-1,1.6]].map(([k,z])=>at((-.22+v*-k*.12)*L,v*B*.262,deck+z)),'#2f4048');
   out.face([[-1,.9],[1,.9],[1,1.65],[-1,1.65]].map(([k,z])=>at(-.08*L-.02-z*.05,k*B*.2,deck+z)),'#2f4048');
   out.spar(at(-.2*L,0,deck+2),at(-.2*L,0,deck+4.8),.12,'#7a6446',.6);out.spar(at(.16*L,0,deck),at(.16*L,0,deck+3.4),.13,'#7a6446',.6);
   extra.spar(at(.16*L,0,deck+3.2),at(.49*L,0,deck+.9),.03,'#5c5d59');extra.box(...at(.05*L,.1*B,deck),.9,.55,.9,a,pick(['#c7602f','#3d6f9b','#cfc8b4'],seed));
   for(const u of [-.25,.05,.25])for(const v of [-1,1])extra.box(...at(u*L,v*B*.52,.35),.3,.5,.22,a,'#26282a');
   return;
  }
  if(kind===1){
   if(L<7.2){
    // Open dinghy with an outboard.
    const B=L*.36;hull(out,at,YACHT,L,B,.62,1.2,'#e8e6de','#cfccc2',h(1)<.5?'#2d5582':null,'#c6c1b2');
    out.box(...at(-.5*L-.12,0,.1),.34,1,.3,a,'#26282b');if(h(2)<.5)cabin(out,at,-.05*L,.14*L,B*.2,B*.16,.62,1.35,.25,'#dfe0db');else out.box(...at(0,0,.6),L*.66,.2,B*.66,a,pick(COVERS,seed+4));
    return;
   }
   // Motor cruiser with raked windows.
   const B=L*.34,deck=.95+L*.022,blue=h(1)<.16;
   hull(out,at,YACHT,L,B,deck,2.6,blue?'#24405f':'#eceae3','#31363c',blue?null:h(2)<.5?'#31537c':null,'#d9d5c8');
   cabin(out,at,-.2*L,.26*L,B*.4,B*.26,deck,deck+.62,.5,'#eceae3');cabin(out,at,-.2*L,.17*L,B*.35,B*.27,deck+.6,deck+1.12,.55,'#35464e');
   cabin(out,at,-.24*L,.11*L,B*.33,B*.26,deck+1.1,deck+1.24,.1,'#eceae3');
   if(h(3)<.45)cabin(out,at,-.44*L,-.2*L,B*.34,B*.35,deck,deck+1.2,0,pick(COVERS,seed+4),PAINT,.25);
   extra.spar(at(-.14*L,0,deck+1.2),at(-.17*L,0,deck+2.6),.08,'#e4e4df');
   return;
  }
  // Sailing yacht: fittings vary from boat to boat, most hulls are white.
  const B=L*.335,deck=.72+L*.032,paint=h(1)<.8?pick(['#eceae3','#e7e5dc','#f0eee8'],seed+1):pick(['#22395a','#6b2926','#d8d2bd','#7d5637','#2e5146'],seed+2);
  const white=h(1)<.8,mast=L*(1.14+.14*h(3)),step=.1*L,cover=pick(COVERS,seed+4),alloy=h(5)<.9?'#d5d8d8':'#a77d4d';
  hull(out,at,YACHT,L,B,deck,1.9,paint,h(6)<.5?'#2b4059':'#6b2b28',white&&h(7)<.6?pick(['#2d4f7e','#8a2f2c','#5a6e7a'],seed+7):null,h(8)<.22?'#a98a5f':'#d6d2c5');
  cabin(out,at,-.12*L,.27*L,B*.3,B*.17,deck,deck+.42,.55,white?'#efede6':'#e6e1d2');
  for(const v of [-1,1])out.face([[-1,.12],[1,.12],[1,.3],[-1,.3]].map(([k,z])=>at((.05-v*k*.12)*L,v*(B*.268-(.05-v*k*.12+.05)*B*.3-z*.06),deck+z)),'#33434b');
  out.box(...at(-.29*L,0,deck+.03),L*.24,.02,B*.4,a,'#57544c');
  out.spar(at(step,0,deck+.3),at(step-.01*L,0,deck+mast),.17,alloy,.62);
  const boom=deck+1.3;
  if(h(9)<.86)out.spar(at(step-.02*L,0,boom+.12),at(-.32*L,0,boom+.02),.34,cover,.6);else out.spar(at(step,0,boom),at(-.32*L,0,boom),.13,alloy);
  if(h(10)<.78)out.spar(at(.475*L,0,deck+.35),at(step+.01*L,0,deck+mast*.93),.19,h(11)<.4?cover:'#dcdad0',.35);
  if(h(12)<.6)cabin(out,at,-.17*L,-.03*L,B*.3,B*.26,deck+.3,deck+1.08,.42,h(13)<.7?cover:'#2f4d79');
  // Standing rigging, spreaders and fenders are only drawn close by.
  extra.spar(at(-.48*L,0,deck+.1),at(step,0,deck+mast),.025,'#8e9493');
  for(const v of [-1,1]){
   extra.spar(at(step-.01*L,v*B*.44,deck),at(step,0,deck+mast*.96),.025,'#8e9493');
   extra.spar(at(step,0,deck+mast*.52),at(step-.02*L,v*B*.3,deck+mast*.53),.06,alloy);
   for(const u of [-.22,.04])if(h(14+u)<.8)extra.box(...at(u*L,v*B*.52,deck-.62),.2,.55,.2,a,h(15)<.5?'#e9e8e2':'#2a4470');
   extra.spar(at(-.47*L,v*B*.32,deck+.55),at(.44*L,v*B*.13,deck+.75),.03,'#c9cccb');
  }
 }
 // Three-masted schooner like the ones along the south quay of the peninsula.
 function schooner(out,extra,at,L){
  const B=6.4,deck=1.75;
  hull(out,at,WORK,L,B,deck,2.6,'#23272a','#6d2f29','#e4dfcf','#a98556');
  cabin(out,at,-.4*L,-.24*L,1.3,1.3,deck,deck+1.15,.1,'#a8743f');cabin(out,at,-.08*L,.1*L,1.2,1.2,deck,deck+.8,.1,'#a8743f');
  for(const [u,h] of [[-.3,20],[-.02,22],[.24,20.5]]){
   out.spar(at(u*L,0,deck),at(u*L-.4,0,deck+h),.42,'#b98a4f',.5);
   out.spar(at(u*L-.3,0,deck+2.3),at((u-.21)*L,0,deck+2.9),.55,'#d9cdb1',.7);
   for(const v of [-1,1]){extra.spar(at(u*L-.5,v*B*.48,deck+.4),at(u*L-.3,0,deck+h*.8),.06,'#3a3632');extra.spar(at(u*L+.7,v*B*.48,deck+.4),at(u*L-.3,0,deck+h*.8),.06,'#3a3632');}
  }
  out.spar(at(.44*L,0,deck+1.2),at(.68*L,0,deck+2.6),.34,'#b98a4f',.5);
  for(const [u,h] of [[.68,20.5],[.58,14]])out.spar(at(u*L,0,deck+(u>.6?2.6:2.1)),at(.24*L-.3,0,deck+h*.93),.07,'#6b6354');
  out.box(...at(-.5*L-.9,0,deck+.4),1.8,.15,1.9,Math.atan2(at(0,0,0)[2]-at(1,0,0)[2],at(1,0,0)[0]-at(0,0,0)[0]),'#d8d5c8');
 }
 // Kind 5 is the red and green tug at the west mole, kind 6 the green ship.
 function workboat(out,extra,at,L,kind){
  const B=kind===5?5.2:5.6,deck=1.5,tug=kind===5;
  hull(out,at,WORK,L,B,deck,2.6,tug?'#1f2a2a':'#2f7a55','#6d2f29',tug?'#b4372c':'#e6e4da',tug?'#4f7a58':'#4a8a63');
  const o=tug?.06:-.24;
  cabin(out,at,(o-.16)*L,(o+.16)*L,B*.32,B*.32,deck,deck+2,.2,'#e9e7de');cabin(out,at,(o-.04)*L,(o+.13)*L,B*.27,B*.27,deck+2,deck+4.1,.3,'#e9e7de');
  cabin(out,at,(o-.035)*L,(o+.134)*L,B*.275,B*.275,deck+2.95,deck+3.7,.12,'#30424a');
  out.spar(at((o-.1)*L,0,deck+2),at((o-.1)*L,0,deck+4.8),tug?1.1:.7,tug?'#c4552f':'#e9e7de');out.spar(at(o*L,0,deck+4),at(o*L,0,deck+8.4),.16,'#c9c7bd',.5);
  if(tug)out.spar(at(-.3*L,0,deck),at(-.22*L,0,deck+4.6),.32,'#d6a42f',.6);else{out.spar(at(.2*L,0,deck),at(.2*L,0,deck+6),.28,'#d6a42f',.7);out.spar(at(.2*L,0,deck+5.5),at(.02*L,0,deck+4.4),.2,'#d6a42f',.7);}
  for(const u of [-.35,-.12,.12,.3])for(const v of [-1,1])extra.box(...at(u*L,v*B*.5,.5),.7,.7,.3,0,'#232527');
 }
 // Every tree and bush of the model being built. Only the trunk belongs to the
 // model. The scene grows the crowns, so a tree looks the same in a harbour and
 // on an island.
 let planted=[];
 // Where solid things stand on the ground, for the list the car is kept clear of:
 // x, y, bearing, half length and half width, in the harbour's own measure.
 let standing=null;
 const stands=(x,y,a,l,w)=>standing?.push([x-standing.cx,y-standing.cy,a,l,w]);
 function tree(out,x,ground,z,size,tall,seed){
  stands(x,-z,0,.28,.28);
  planted.push({x,y:ground+size*.59,z,size,wide:tall?.29:.42,tall:tall?.52:.47,seed});
  out.spar([x,ground-.3,z],[x,ground+size*.5,z],.32,'#594c3b',.7);
 }
 const bush=(x,ground,z,size,seed)=>planted.push({x,y:ground+size*.4,z,size,wide:.60,tall:.52,seed});

 function inPolygon(points,x,y){
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a.y>y)!==(b.y>y)&&x<(b.x-a.x)*(y-a.y)/(b.y-a.y)+a.x)inside=!inside;}
  return inside;
 }
 // Quay furniture read from the aerial photographs. Metres from the port centre.
 // cars: rows from..to with the bearing of the parked cars. ashore: laid-up boats.
 // people: x, y, the way she looks, jacket, and the height of the seat if she
 // sits. boxes: x, y, bearing, how many. They and the bicycles are made up.
 const FURNITURE={
  'faaborg-havn':{
   flags:[[-39.5,22,11],[-17.5,18.5,11],[-86,206,10]],benches:[[-7.2,31,.4],[-11,25,.4],[-2.6,17,.4],[20,98,-.8],[9,113,-.8],[-9,132,-.8],[-124,166,.7],[-118,158,.7]],
   sculptures:[[35.3,93.4,1],[42.6,87,2]],containers:[[25,-73.1,.7,'#2f5f93'],[30.8,-77.5,.7,'#2f5f93'],[16,-80,.7,'#7b4b35'],[-177,20,.1,'#d9d7cd'],[-177,16.5,.1,'#a3503f']],
   cars:[[-14.9,37.7,-22.7,22.6,-26],[3.5,130.2,18.5,112.6,42]],ashore:[[-26,-97.5,70,8.5,0],[-21,-106,-40,11,0],[-16,-109.5,-38,10,0],[0,-73,40,7.5,1],[9,-65,42,8.5,0],[-202,26,10,8,0],[-203,32,8,7.6,1],[-202,38,12,9,0]],
   // At Kanalvej 16, one by one as a drone saw them: x, y, bearing, colour.
   parked:[[32.5,29.7,-46,2],[25.4,23.6,-46,22],[22.3,20,-46,33],[17.7,42.1,-48,10],[15.6,40.4,-48,57],[11.9,37.1,-48,22],[10,35.3,-48,30]],
   bushes:[[4.9,12.9,2.4],[17,19,1.2],[21,14,1.2],[-7,158,2],[2,140,1.6]],trees:[[-140.7,166.4,7],[-90,221,8],[-7.1,166,5.5],[2.2,205,8],[25.9,126,5],[49,140,9],[56,137,9],[60,131,7],[-104,196,5]],
   people:[[1.7,101.3,-2.6,0],[4.7,115.9,-.9,1],[5.3,115.1,2.2,3],[8.86,112.78,-2.37,5,.5],[-16.3,137.6,-2.4,4,.52],[-22.2,147.6,-2.5,2],
    [-9.1,44.3,1.9,3,.52],[-13.4,45.1,2.3,0],[-12.7,44.9,2.6,5],[12.6,47.5,2.3,1],[26.3,-5.2,-1.8,2,.52],[43.4,-24.4,2.4,1],[-7.06,30.86,-1.17,4,.5]],
   bicycles:[[19.2,99.6,.86,'#a8322b'],[-6.6,130.8,2.27,'#2c5a74'],[-16.2,46.1,-.46,'#3b4a3c']],coils:[[-.4,99.2,'#d9d2bd'],[-.8,119.9,'#c9632f'],[-7.4,43,'#d9d2bd'],[23.4,-4.1,'#3d6f9b']],
   boxes:[[-4.9,42.3,-.46,3],[-3.9,41.8,-.4,2],[29.6,-5.4,-.26,4],[30.6,-5.6,-.3,2],[44.6,-22.9,.72,3]],
   revetments:[[-171,-26,-105,-80.5]],shelter:[-15,44,-.45],lanes:[[-9,42.5,-21,49]],play:[[-131,172],[-120,160]],bins:[[27,100],[-2,121],[-20,40],[-136,104]]
  },
  'dyreborg-havn':{
   flags:[[28,23.5,9]],tables:[[29,33,.3],[32,29,.3],[34,35,.3],[7,-35.5,.4],[19,-30.5,.45],[25,-27,.5],[-15,-22,1.1],[1,24,.4]],huts:[[-19,-20.5,2.5,2.2,-.42,'#8e2f28','#35589a']],
   rails:[[-10.2,17,-5.6,9]],bins:[[27,28],[28.2,28.4],[-4,19]],cars:[[-42,-4,-36,2,75],[-14,29,-9,31.5,60]],
   bushes:[[-58,30,2],[-50,34,1.6],[20,59,1.5],[64,38,1.6],[70,42,1.6],[76,46,1.6],[82,50,1.8]],trees:[[-34,58,9],[-6,58,10],[-2,63,9],[36,62,7],[-62,52,7],[48,84,10],[30,90,11],[14,88,10],[-10,92,10],[62,90,10],[80,84,11]],
   people:[[15.7,18.4,-1.2,2,.52],[2.8,15.4,-1.1,0],[4,14.7,-2.9,3],[28.78,33.72,-1.27,5,.49],[12.6,-2.7,.4,1]],
   bicycles:[[-5.6,17.4,.45,'#2c5a74']],coils:[[-11.2,-24,'#d9d2bd'],[10.4,-4.2,'#3d6f9b']],boxes:[[-6.6,9.3,.35,3],[-7.5,8.9,.4,2],[-17.9,-6.2,-1.1,2]]
  },
  'avernako-havn':{
   // Scrub behind the huts, the café's tables, the flag and the cars by the ramp.
   flags:[[-22,-4,9]],tables:[[-11,-12,-.7],[-8,-15,-.7],[-13,-16,-.7]],benches:[[-2,4,-.7],[24,-28,.8]],bins:[[-40,10],[-41,8]],
   bushes:[[-8,-27,2],[-4,-31,2.6],[2,-35,2.2],[-13,-31,1.8],[6,-41,2.4],[-6,-38,1.6],[11,-45,2],[1,-44,2.8],[-18,-24,1.5]],
   parked:[[-44,6,115,3],[-40,-2,115,1],[-29,-16,100,5]],
  },
  'bjorno-havn':{
   crane:[4.6,7,1.62],flags:[[-31,-52,10]],tables:[[-24,-46,.5],[-36,-66,.7],[-42,-76,.7]],planks:[[-5.6,-5.2,-18.4,-18]],bins:[[-9,-18],[-10.2,-19]],huts:[],
   bushes:[[-26,-76,2.4],[-34,-88,2.6],[-18,-92,2],[-52,-98,2.4]],trees:[[-36,-94,12],[-30,-100,13],[-44,-101,12],[-24,-84,11],[-20,-98,12],[-58,-102,9]],
   people:[[10.1,16.9,.1,4,.52],[7.2,-.4,1.9,1],[6.3,.4,.1,3],[-12.4,-20.6,.8,0]],
   bicycles:[[8.4,1.6,1.62,'#a8322b'],[8.9,2.9,1.55,'#3b4a3c']],coils:[[6.2,20.2,'#d9d2bd']],boxes:[[9.5,8.6,1.6,3],[9.4,9.7,1.5,1]],
   reeds:[[-52,-64,-62,-80],[-55,-62,-66,-78]]
  }
 };
 const pairs=list=>Array.from({length:list.length/2},(_,i)=>[list[i*2],list[i*2+1]]);
 // Parking bays inside the mapped car parks, in rows along the longest side.
 function bays(port){
  const result=[];
  for(const [n,p] of port.parking.entries()){
   const poly=pairs(p),ring=poly.map(([x,y])=>({x,y}));let best=0,side=0;
   poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length],d=Math.hypot(b[0]-a[0],b[1]-a[1]);if(d>best){best=d;side=i;}});
   const [ax,ay]=poly[side],[bx,by]=poly[(side+1)%poly.length],ux=(bx-ax)/best,uy=(by-ay)/best;
   const sign=poly.reduce((v,[x,y])=>v+(y-ay)*ux-(x-ax)*uy,0)<0?-1:1;
   for(const row of [2.7,12.6,17.7,27.6,32.7])for(let u=1.6;u<best-1.3;u+=2.55){
    const x=ax+ux*u-uy*sign*row,y=ay+uy*u+ux*sign*row,k=result.length+n*7;
    if([[1,2.2],[-1,2.2],[1,-2.2],[-1,-2.2]].every(([i,j])=>inPolygon(ring,x+ux*i-uy*j,y+uy*i+ux*j)))result.push([x,y,Math.atan2(uy,ux)+PI/2,hash(k*1.37)<.52]);
   }
  }
  return result;
 }
 function groundTexture(T,port,lands,detail){
  const reach=port.radius+8,town=port.radius>200,size=town?[1024,1536,2048][detail]:[512,1024,1024][detail],scale=size/(2*reach);
  const canvas=document.createElement('canvas'),c=canvas.getContext('2d');canvas.width=canvas.height=size;
  const X=x=>(x+reach)*scale,Y=y=>(reach-y)*scale;
  c.fillStyle=town?'#8f8d7c':'#7d8a52';c.fillRect(0,0,size,size);
  for(let i=0;i<2200;i++){c.fillStyle=hash(i)<.5?'rgba(255,240,190,.08)':town?'rgba(50,60,35,.13)':'rgba(20,35,10,.11)';const r=2+hash(i+.2)*size*.018;c.fillRect(hash(i+.4)*size,hash(i+.7)*size,r,r);}
  c.lineJoin=c.lineCap='round';
  const trace=points=>{c.beginPath();points.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](X(x),Y(y)));};
  const quays=lands.flatMap(island=>(island.quays||[]).map(([a,b])=>island.points.slice(a,b+1).map(p=>[p.x-port.cx,p.y-port.cy]))).filter(q=>q.some(([x,y])=>Math.hypot(x,y)<reach));
  const stroke=(points,width,style)=>{trace(points);c.lineWidth=width*scale;c.strokeStyle=style;c.stroke();};
  for(const q of quays)stroke(q,town?52:port.id==='bjorno-havn'?15:19,town?'#8d8b85':'#a5a195');
  const fill=(p,style)=>{trace(p);c.closePath();c.fillStyle=style;c.fill();};
  for(const [kind,...p] of port.areas||[])fill(pairs(p),['#76884a','#99918a','#cdbf9b'][kind]);
  // Mown stripes and worn patches stay inside the mapped lawns.
  for(const [kind,...p] of port.areas||[])if(kind!==2){
   c.save();trace(pairs(p));c.closePath();c.clip();
   const q=pairs(p),x0=Math.min(...q.map(v=>v[0])),x1=Math.max(...q.map(v=>v[0])),y0=Math.min(...q.map(v=>v[1])),y1=Math.max(...q.map(v=>v[1])),n=Math.min(700,(x1-x0)*(y1-y0)*.4);
   for(let i=0;i<n;i++){c.fillStyle=kind?`rgba(${hash(i)<.5?'255,250,240':'40,34,30'},.12)`:hash(i)<.45?'rgba(205,200,120,.13)':'rgba(30,55,15,.15)';const r=(kind?.5:1.2)*(1+hash(i+.2))*scale;c.fillRect(X(x0+(x1-x0)*hash(i+.4)),Y(y0+(y1-y0)*hash(i+.7)),r,r);}
   c.restore();
  }
  for(const p of port.parking)fill(pairs(p),'#6e6f72');
  // By the water in the town the streets are part of the open square.
  const open=p=>town&&!!g.TackTownStreets?.bare(p);
  for(const [width,...p] of port.roads)if(width>1.9&&!open(p))stroke(pairs(p),width+(width>5?3.2:1.4),'#aaa69b');
  for(const [width,...p] of port.roads)stroke(pairs(p),width,width<2?'#b0a78f':open(p)?'#87857f':width>5?'#5f6164':'#77766f');
  c.setLineDash([3*scale,4*scale]);for(const [width,...p] of port.roads)if(width>6)stroke(pairs(p),.2,'#dcdacf');c.setLineDash([]);
  for(const [x,y,a] of bays(port)){const u=Math.cos(a),v=Math.sin(a);for(const k of [-1.27,1.27])stroke([[x-u*2.4-v*k,y-v*2.4+u*k],[x+u*2.4-v*k,y+v*2.4+u*k]],.12,'#d5d3c8');}
  c.fillStyle='rgba(28,29,28,.32)';
  for(const [,,,,angle,...parts] of [...port.buildings,...port.town])for(let k=0;k<parts.length;k+=4){
   c.save();c.translate(X(parts[k]),Y(parts[k+1]));c.rotate(-angle);c.fillRect(-(parts[k+2]/2+1)*scale,-(parts[k+3]/2+1)*scale,(parts[k+2]+2)*scale,(parts[k+3]+2)*scale);c.restore();
  }
  // Kerb stones, then the painted edge along the quays.
  for(const q of quays){stroke(q,3.4,'#85827a');stroke(q,2.2,'#c0bbad');}
  const F=FURNITURE[port.id]||{};
  for(const [x,y,u,v] of F.lanes||[])for(const k of [-1.6,0,1.6]){const d=Math.hypot(u-x,v-y),p=-(v-y)/d*k,q=(u-x)/d*k;stroke([[x+p,y+q],[u+p,v+q]],.16,'#e8e4d4');}
  for(const [x,y] of F.play||[]){c.fillStyle='#c5a878';c.beginPath();c.arc(X(x),Y(y),6*scale,0,7);c.fill();}
  // Tarred joints and patches in the asphalt.
  if(town)for(let i=0;i<90;i++){const x=(hash(i)-.5)*2*port.radius,y=(hash(i+.5)-.5)*2*port.radius,a=hash(i+.2)*3;if(Math.hypot(x,y)<port.radius)stroke([[x,y],[x+Math.cos(a)*9,y+Math.sin(a)*9]],.18,'rgba(40,40,42,.28)');}
  for(let i=0;i<5200;i++){c.fillStyle=`rgba(${hash(i)<.5?'255,255,255':'0,0,0'},.05)`;c.fillRect(hash(i+.1)*size,hash(i+.8)*size,2,2);}
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;return map;
 }
 function ground(T,port,lands,heightAt,detail){
  const reach=port.radius+6,maxEdge=port.radius>200?6.5:9;
  const circle=Array.from({length:48},(_,i)=>[port.cx+reach*Math.cos(i*PI/24),port.cy+reach*Math.sin(i*PI/24)]);
  // Streets are laid over the ground close to, so it lies a little lower there.
  const streets=port.radius>200&&g.TackTownStreets?.reach(port);
  const quay=new Set();for(const island of lands)for(const [a,b] of island.quays||[])for(let i=a;i<=b;i++)quay.add(island.points[i].x+':'+island.points[i].y);
  const shore=new Set(lands.flatMap(island=>island.points.map(p=>p.x+':'+p.y)));
  const positions=[],uvs=[],indices=[],known=new Map(),landing=g.TackFerryLanding?.of(port);let sunk=false;
  const vertex=([x,y])=>{
   const place=x+':'+y,key=sunk?place+':':place;if(known.has(key))return known.get(key);
   const r=Math.hypot(x-port.cx,y-port.cy);
   // Dip below the ordinary terrain at natural shores and at the outer rim.
   const h=sunk?landing.floor(x,y):quay.has(place)?port.deck:shore.has(place)?-.35:heightAt(x,y)<.02?quayside(x,y)?port.deck:-.35:streets&&r<reach-8?g.SailingTown.height(x,y)-.05*(streets(x-port.cx,y-port.cy)<3.2):heightAt(x,y);
   positions.push(x,r>reach-2.5?h-.9:h,-y);uvs.push((x-port.cx)/(2*port.radius+16)+.5,(y-port.cy)/(2*port.radius+16)+.5);
   known.set(key,known.size);return known.size-1;
  };
  // Subdivision also creates points along a quay between its mapped corners.
  const quayside=(x,y)=>lands.some(island=>(island.quays||[]).some(([a,b])=>{
   for(let i=a+1;i<=b;i++){
    const p=island.points[i-1],q=island.points[i],dx=q.x-p.x,dy=q.y-p.y,t=Math.max(0,Math.min(1,((x-p.x)*dx+(y-p.y)*dy)/(dx*dx+dy*dy)));
    if(Math.hypot(x-p.x-t*dx,y-p.y-t*dy)<.02)return true;
   }
   return false;
  }));
  const clip=polygon=>{
   for(let i=0;i<circle.length&&polygon.length;i++){
    const a=circle[i],b=circle[(i+1)%circle.length],out=[],side=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
    polygon.forEach((p,j)=>{
     const q=polygon[(j+1)%polygon.length],d=side(p),e=side(q);
     if(d>=0)out.push(p);
     if((d>=0)!==(e>=0)){const flip=p[0]>q[0]||(p[0]===q[0]&&p[1]>q[1]),[m,n,k,l]=flip?[q,p,e,d]:[p,q,d,e],t=k/(k-l);out.push([m[0]+(n[0]-m[0])*t,m[1]+(n[1]-m[1])*t]);}
    });
    polygon=out;
   }
   return polygon;
  };
  const length2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2;
  const middle=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];
  const divide=(a,b,c)=>{
   const ab=length2(a,b),bc=length2(b,c),ca=length2(c,a),most=Math.max(ab,bc,ca);
   if(most>maxEdge**2){
    if(ab!==most)return bc===most?divide(b,c,a):divide(c,a,b);
    const m=middle(a,b);divide(a,m,c);divide(m,b,c);return;
   }
   indices.push(vertex(a),vertex(b),vertex(c));
  };
  for(const island of lands)for(const face of T.ShapeUtils.triangulateShape(island.points.map(p=>new T.Vector2(p.x,p.y)),[])){
   const p=face.map(i=>[island.points[i].x,island.points[i].y]);
   if(Math.max(...p.map(q=>q[0]))<port.cx-reach||Math.min(...p.map(q=>q[0]))>port.cx+reach||Math.max(...p.map(q=>q[1]))<port.cy-reach||Math.min(...p.map(q=>q[1]))>port.cy+reach)continue;
   if((p[1][0]-p[0][0])*(p[2][1]-p[0][1])-(p[1][1]-p[0][1])*(p[2][0]-p[0][0])<0)p.reverse();
   const part=clip(p);for(const {poly,low} of landing&&part.length>2?landing.split(part):[{poly:part,low:false}]){sunk=low;for(let i=2;i<poly.length;i++)divide(poly[0],poly[i-1],poly[i]);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();geometry.computeBoundingSphere();
  const material=new T.MeshLambertMaterial({map:groundTexture(T,port,lands,detail)});
  // The picture of the ground has a point every third of a metre. Close to, the
  // grain of the surface is laid over it, and it fades out with distance.
  if(detail&&g.TackTownStreets)material.onBeforeCompile=shader=>{
   shader.uniforms.grain={value:g.TackTownStreets.grain(T)};
   shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vGround;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGround=vec3(position.x,position.z,0.);').replace('#include <project_vertex>','#include <project_vertex>\nvGround.z=-mvPosition.z;');
   shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying vec3 vGround;uniform sampler2D grain;').replace('#include <map_fragment>','#include <map_fragment>\nfloat close=1.-smoothstep(25.,110.,vGround.z);if(close>0.){vec3 fine=texture2D(grain,vGround.xy/3.1).rgb*texture2D(grain,vGround.yx/2.3).rgb;diffuseColor.rgb*=mix(vec3(1.),fine*1.06,close*.6);}');
  };
  // Where the landscape's own ground lies at the same height, the harbour's
  // picture is the one seen (`port.over`).
  if(port.over)Object.assign(material,{polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-8});
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Havneplads';mesh.receiveShadow=true;mesh.matrixAutoUpdate=false;return mesh;
 }

 // Rear to front: place, height of the body and half its width.
 const BODY=[[-2.12,.66,.72],[-2.02,.88,.8],[-1.3,.93,.86],[.2,.93,.86],[.95,.9,.85],[1.6,.8,.82],[1.98,.66,.76],[2.12,.5,.68]];
 const carColour=seed=>pick(['#d9dadb','#d9dadb','#3b3e42','#22252a','#8c9298','#7d2523','#27466f','#b9bdbf','#4d5a50'],seed);
 function car(out,x,h,y,a,seed){
  stands(x,y,a,2.14,.9);
  notes?.cars?.push({x,h,y,a,seed});
  const colour=carColour(seed),c=Math.cos(a),s=Math.sin(a),at=(u,v,z)=>[x+u*c-v*s,h+z,-(y+u*s+v*c)];
  loft(out,at,BODY.map(([u,z,w])=>[[u,-w*.95,.24],[u,-w,.52],[u,-w*.93,z],[u,w*.93,z],[u,w,.52],[u,w*.95,.24]]),()=>colour);
  for(const [u,z,w,k] of [[...BODY[0],-1],[...BODY.at(-1),1]])out.face([[-k,.24],[k,.24],[k,z],[-k,z]].map(([v,z])=>at(u,v*w*.95,z)),k<0?colour:'#26292c',PAINT);
  const disc=(u,v,r,color)=>out.face(Array.from({length:10},(_,i)=>{const t=i*PI/5*(v<0?1:-1);return at(u+r*Math.cos(t),v,.32+r*Math.sin(t));}),color,PAINT);
  for(const u of [-1.32,1.32]){out.box(x+u*c,h,-(y+u*s),.5,.3,1.62,a,'#1a1c1e');for(const v of [-.872,.872]){disc(u,v,.32,'#1a1c1e');disc(u,v*1.006,.18,'#9da1a4');}}
  // Glass all round, the roof on top, and lamps at the corners.
  cabin(out,at,-1.85,1.02,.78,.76,.9,1.42,.72,'#28333a',PAINT,.42);cabin(out,at,-1.42,.32,.66,.62,1.405,1.47,.06,colour,PAINT,.06);
  for(const v of [-1,1]){
   out.face([[-1,.6],[1,.6],[1,.8],[-1,.8]].map(([k,z])=>at(-2.13+(z-.6)*.35,v*.58-k*.12,z)),'#a5231f');
   out.face([[-1,.46],[1,.46],[1,.6],[-1,.6]].map(([k,z])=>at(2.125-(z-.46)*.8,v*.5+k*.14,z)),'#e9edf0');
  }
 }
 // A few people and what they left on the quay. The figure is the ferry's
 // passenger, so ashore and aboard they are the same folk.
 function life(T,out,port,F,level){
  const {Kit}=g.SailingBoatDetails||{},{figure,FIGURE}=g.TackFerry||{},{cx,cy}=port;if(!figure)return;
  const jetty=(x,y)=>port.docks.find(([,stone,path,width,closed])=>!stone&&!closed&&path.some(([u,v],i)=>{
   if(!i)return false;const [a,b]=path[i-1],dx=u-a,dy=v-b,t=Math.max(0,Math.min(1,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1)));return Math.hypot(x-a-t*dx,y-b-t*dy)<=width/2;}));
  const P=(x,y,h=0)=>{const on=jetty(cx+x,cy+y);return [cx+x,(on?g.SailingWorld.jettyDeck(on[5]):level(x,y))+h,-(cy+y)];};
  const poses=[false,true].map(seated=>figure(new Kit(T),seated));
  for(const [i,[x,y,turn,jacket,seat]] of (F.people||[]).entries())
   stands(cx+x,cy+y,turn,.28,.28),out.solid(poses[seat?1:0],P(x,y,seat?seat-.45:0),turn,.95+.09*hash(x+i),{[FIGURE.JACKET]:FIGURE.JACKETS[jacket],[FIGURE.LEGS]:pick(['#39434a','#5b5a50','#2f4358','#746a58'],x),[FIGURE.HAIR]:pick(['#4d3a2c','#8d7350','#2e2a28','#a9a49a','#33506b'],y)});
  // Laid down in the round, the way a mooring line is left.
  for(const [x,y,color] of F.coils||[]){const coil=new Kit(T);for(let i=0;i<4;i++)coil.place(new T.TorusGeometry(.25-.035*(i%2)-.012*i,.021,5,16),color,.012*i,.021+.034*i,0,PI/2);out.solid(coil,P(x,y),x);}
  // Fish boxes: closed ones under an open one.
  for(const [x,y,a,n] of F.boxes||[]){
   stands(cx+x,cy+y,a,.4,.23);
   const color=pick(['#3f78a6','#c9cdc8','#cf7a35'],x),c=Math.cos(a),s=Math.sin(a),[u,h,v]=P(x,y),top=h+.27*(n-1);
   for(let k=0;k<n-1;k++)out.box(u,h+.27*k,v,.8,.25,.46,a+.05*(hash(k+x)-.5),color);
   out.box(u,top,v,.8,.04,.46,a,color);for(const k of [-1,1]){out.box(u-k*.215*s,top,v-k*.215*c,.8,.25,.03,a,color);out.box(u+k*.385*c,top,v-k*.385*s,.03,.25,.46,a,color);}
  }
  for(const [x,y,a,color] of F.bicycles||[]){
   stands(cx+x,cy+y,a,.86,.25);
   const kit=new Kit(T),black='#23282b',steel='#b9c1c3',hub=[[-.53,.35],[.53,.35]],lean=.10,at=(u,h,w=0)=>[u,h,w+lean*h],rod=(p,q,r,tint)=>kit.rod(at(...p),at(...q),r,tint,5);
   for(const [u,h] of hub){kit.place(new T.TorusGeometry(.33,.018,5,20),black,u,h,lean*h,lean);for(let k=0;k<4;k++){const w=k*PI/4;rod([u-.32*Math.cos(w),h-.32*Math.sin(w)],[u+.32*Math.cos(w),h+.32*Math.sin(w)],.004,steel);}}
   for(const [p,q] of [[[-.06,.30],[.36,.74]],[[-.17,.72],[.38,.86]],[[-.06,.30],[-.21,.86]],[[-.53,.35],[-.06,.30]],[[-.53,.35],[-.18,.74]],[[.53,.35],[.35,.95]]])rod(p,q,.017,color);
   rod([-.21,.86],[-.23,.95],.013,steel);kit.box(...at(-.25,.97),.25,.06,.15,black);rod([.35,.95],[.33,1.04],.013,steel);
   for(const w of [-1,1]){rod([.33,1.04],[.25,1.06,.27*w],.012,steel);rod([.25,1.06,.27*w],[.14,1.05,.28*w],.017,black);rod([-.06,.30,.04*w],[-.06+.12*w,.22,.10*w],.012,steel);}
   rod([-.62,.72],[-.24,.74],.035,black);rod([-.1,.30,.03],[-.16,.0,.17],.010,steel);
   out.solid(kit,P(x,y),a);
  }
 }
 // Everything small. Built the first time the player comes close.
 function furnish(T,out,port,quays,heightAt){
  const {cx,cy,deck}=port,F=FURNITURE[port.id]||{},level=(x,y)=>Math.max(.5,heightAt(cx+x,cy+y)),P=(x,y,h)=>[cx+x,h,-(cy+y)];
  life(T,out,port,F,level);
  for(const [i,[x,y,a,taken]] of bays(port).entries())if(taken&&i%2===0||taken&&hash(i)<.45)car(out,cx+x,level(x,y),cy+y,a+(hash(i+3)<.3?PI:0),i);
  for(const [x,y,u,v,bearing] of F.cars||[]){const d=Math.hypot(u-x,v-y);for(let k=1;k<d;k+=2.6)if(hash(k+x)<.8)car(out,cx+x+(u-x)*k/d,level(x,y),cy+y+(v-y)*k/d,bearing*PI/180,k*3+y);}
  for(const [x,y,bearing,colour] of F.parked||[])car(out,cx+x,level(x,y),cy+y,bearing*PI/180,colour);
  for(const [x,y,h] of F.flags||[]){
   stands(cx+x,cy+y,0,.12,.12);
   const z=level(x,y);out.spar(P(x,y,z),P(x,y,z+h),.13,'#eceae2',.6);
   // Dannebrog, cloth to leeward.
   const q=(u,w)=>[cx+x+u*.92,z+h-.2-w-.12*u,-(cy+y+u*.38)],cloth=(a,b,l,r,color,o)=>{for(const f of [1,-1]){const p=[q(a,r),q(b,r),q(b,l),q(a,l)].map(v=>[v[0],v[1],v[2]+f*o]);out.face(f>0?p:p.reverse(),color);}};
   cloth(0,1.9,0,1.4,'#b9252b',.01);cloth(.6,.82,0,1.4,'#f3f1ea',.025);cloth(0,1.9,.59,.81,'#f3f1ea',.025);
  }
  const bench=(x,y,a,color,table)=>{const z=level(x,y);stands(cx+x,cy+y,a,.85,table?.9:.35);out.box(...P(x,y,z+(table?.7:.42)),1.7,.08,table?.75:.45,a,color);out.box(...P(x,y,z),.12,.45,.4,a,'#55524c');
   if(table)for(const k of [-.75,.75])out.box(...P(x-k*Math.sin(a),y+k*Math.cos(a),z+.42),1.7,.07,.28,a,color);else out.box(...P(x-.25*Math.sin(a),y+.25*Math.cos(a),z+.55),1.7,.35,.06,a,color);};
  for(const [x,y,a] of F.benches||[])bench(x,y,a,'#8a7455',false);
  for(const [x,y,a] of F.tables||[])bench(x,y,a,port.id==='dyreborg-havn'?'#b0382b':'#8f7d61',true);
  for(const [x,y,k] of F.sculptures||[]){
   // Rust-red steel plates on the harbour square.
   stands(cx+x,cy+y,.5,1.7,.75);
   const z=level(x,y);out.box(...P(x,y,z),3.4,.3,1.5,.5,'#8a867d',CELL.concrete);out.spar(P(x-1.2,y,z+.3),P(x+.5,y+.4,z+(k>1?3.4:1.9)),.75,'#9c4327',.5);out.spar(P(x+.5,y+.4,z+(k>1?3.4:1.9)),P(x+1.5,y+.8,z+(k>1?1.9:.5)),.6,'#9c4327',.7);
  }
  for(const [x,y,a,color] of F.containers||[]){stands(cx+x,cy+y,a,3,1.2);out.box(...P(x,y,level(x,y)),6,2.45,2.4,a,color,CELL.seam);}
  for(const [x,y] of F.bins||[]){stands(cx+x,cy+y,.4,.35,.38);out.box(...P(x,y,level(x,y)),.65,1.1,.7,.4,'#33513d');out.box(...P(x,y,level(x,y)+1.1),.7,.08,.76,.4,'#24382b');}
  for(const [x,y,w,d,a,color,roof] of F.huts||[]){stands(cx+x,cy+y,a,w/2,d/2);const z=level(x,y);out.box(...P(x,y,z),w,2.3,d,a,color,CELL.boards);out.box(...P(x,y,z+2.3),w+.4,.16,d+.4,a,roof);}
  for(const [x,y] of F.play||[]){stands(cx+x,cy+y,0,1.7,1.1);const z=level(x,y);for(const k of [-1.5,1.5]){out.spar(P(x+k,y-1,z),P(x+k,y,z+2.3),.14,'#b98f55');out.spar(P(x+k,y+1,z),P(x+k,y,z+2.3),.14,'#b98f55');}out.spar(P(x-1.6,y,z+2.3),P(x+1.6,y,z+2.3),.14,'#b98f55');}
  if(F.shelter){const [x,y,a]=F.shelter,z=level(x,y);stands(cx+x,cy+y,a,2,.85);out.box(...P(x,y,z+2.2),4,.14,1.7,a,'#4b5154');out.box(...P(x-.75*Math.sin(a),y+.75*Math.cos(a),z),3.8,2.2,.08,a,'#8fa3a8');for(const k of [-1.8,1.8])out.box(...P(x+k*Math.cos(a),y+k*Math.sin(a),z),.1,2.2,1.4,a,'#5a6265');}
  if(F.crane){
   const [x,y,a]=F.crane,z=level(x,y),c=Math.cos(a),s=Math.sin(a),at=(u,v,h)=>P(x+u*c-v*s,y+u*s+v*c,z+h);
   out.box(...at(0,PAINT,.25),3.6,.7,1.9,a,'#b5352a');for(const u of [-1.2,1.2])for(const v of [-.95,.95])out.box(...at(u,v,0),.95,.95,.35,a,'#222426');
   cabin(out,(u,v,h)=>at(u,v,h),-.4,1.1,.6,.6,.95,2.2,.35,'#b5352a');out.spar(at(-1.2,0,1.1),at(-.2,0,4.4),.42,'#b5352a',.8);out.spar(at(-.2,0,4.4),at(3.4,0,5.2),.3,'#c94a35',.6);out.spar(at(3.4,0,5.2),at(3.4,0,2.8),.05,'#3b3d3e');
  }
  for(const [x,y,u,v] of F.planks||[]){const d=Math.hypot(u-x,v-y);out.box(...P((x+u)/2,(y+v)/2,deck-.1),d,.18,2,Math.atan2(v-y,u-x),'#c0b096',CELL.deck);}
  for(const [x,y,u,v] of F.rails||[]){const d=Math.hypot(u-x,v-y),nx=-(v-y)/d*.8,ny=(u-x)/d*.8;for(const k of [-1,1])out.spar(P(x+nx*k,y+ny*k,level(x,y)+.12),P(u+nx*k,v+ny*k,.3),.14,'#5b3f33');for(let k=.5;k<d;k+=1.1){const t=k/d;out.box(...P(x+(u-x)*t,y+(v-y)*t,(level(x,y)+.02)*(1-t)+.2*t),.2,.12,2,Math.atan2(v-y,u-x),'#6e5b45');}}
  for(const [x,y,size] of F.bushes||[])bush(cx+x,level(x,y),-(cy+y),size,x+y);
  for(const [x,y,u,v] of F.reeds||[])for(let k=0;k<26;k++){const t=k/25,p=x+(u-x)*t+hash(k+x)*2-1,q=y+(v-y)*t+hash(k+u)*2-1,z=heightAt(cx+p,cy+q);if(z>-.6&&z<1.4)for(let i=0;i<3;i++)out.spar(P(p+i*.4,q-.3*i,z-.1),P(p+i*.4+hash(k+i)*.5-.2,q-.3*i,z+1.5+hash(k*3+i)*.7),.3,['#8c9a56','#a3a566','#7a8a4a'][i],.15);}
  // Ladders, lifebuoys and lamps along the quays.
  for(const {at,len,angle,skip} of quays){
   if(skip)continue;
   for(let run=9;run<len-2;run+=27){
    const p=(o,h,r)=>at((run+o)/len,h,r);
    for(const o of [-.25,.25])out.spar(p(o,-.4,.14),p(o,deck+.05,.14),.07,'#c9b23a');for(let k=0;k<4;k++)out.spar(p(-.25,.1+k*.32,.14),p(.25,.1+k*.32,.14),.05,'#c9b23a');
   }
   for(let run=22;run<len-2;run+=54){const q=at(run/len,deck,-1.7);if(onSlip(q))continue;out.box(...q,.1,1.5,.1,angle,'#e6e4da');out.box(q[0],q[1]+.85,q[2],.72,.72,.12,angle,'#c9432c');out.box(q[0],q[1]+1.07,q[2],.28,.28,.14,angle,'#e6e4da');}
   if(port.id==='faaborg-havn')for(let run=5;run<len-1;run+=5.5){const q=at(run/len,.25,.17);if(!g.TackFerryLanding?.within(q[0],-q[2]))out.box(...q,.75,.75,.26,angle,'#212325');}
  }
  for(const [id,stone,path,,closed,floating] of port.docks){
   if(stone||closed||floating)continue;
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b);
    for(let k=7;k<len-1;k+=11){const x=a+(u-a)*k/len,y=b+(v-b)*k/len;out.box(x,1.04,-y,.26,.95,.26,0,'#e2e3de');out.box(x,1.99,-y,.28,.14,.28,0,'#31619a');}
   }
  }
 }

 // `detail`: 0 low, 1 balanced, 2 high. Returns the parts seen from afar and
 // functions for the closer parts, which are made when first needed.
 function build(T,port,detail=1){
  const world=g.SailingWorld,{cx,cy,deck}=port,known=new Map();
  // Streets, houses and trees ask for the same points several times.
  const heightAt=(x,y)=>{const key=x*4096+y;let h=known.get(key);if(h===undefined)known.set(key,h=world.shownHeight(x,y));return h;};
  const owner=world.sample(cx,cy).island,island=world.ISLANDS.find(i=>i.id===owner);
  // At Faaborg the canal cuts the land in two, and both halves meet the harbour.
  // On another map every land that reaches into the harbour does.
  const lands=[island,...world.ISLANDS.filter(i=>i!==island&&(g.TackRegion?.world||i.id==='fyn'||i.id==='faaborg-havnekvarter')&&i.points.some(p=>Math.hypot(p.x-cx,p.y-cy)<port.radius+12))];
  shared||=atlasMaterial(T);
  const solid=writer(T),fittings=[],near=make=>fittings.push(make),town=port.radius>200,F=FURNITURE[port.id]||{};
  // Small parts of the houses are recorded now and written later.
  const later={face:(...a)=>near(o=>o.face(...a)),spar:(...a)=>near(o=>o.spar(...a)),box:(...a)=>near(o=>o.box(...a)),moor:(...a)=>near(o=>o.moor(...a))};
  const drawnClose=notes={openings:[],roofs:[],hulls:[]},details=[];
  // A roughly read house keeps the plain one in the harbour's solid at every
  // level, so that it costs triangles only close by, where its own takes over.
  const plainly=b=>detail===0||!!g.HouseDetails?.[b[0]]?.k;
  for(const b of port.buildings){
   topped(solid,b,()=>special(solid,later,b,heightAt,cx,cy)||described(T,solid,later,b,heightAt,cx,cy,town,details,plainly(b)));
  }
  for(const b of port.town)if(!g.TackLandmarks?.[b[0]])topped(solid,b,()=>described(T,solid,later,b,heightAt,cx,cy,town,details,plainly(b)));
  // A castle's walls, grass banks and moats, each along its line at its height above the sea.
  for(const [kind,top,...line] of port.ramparts||[]){
   const p=pairs(line).map(([x,y])=>[cx+x,cy+y]);
   if(kind===2){for(const [a,b,c] of T.ShapeUtils.triangulateShape(p.slice(0,-1).map(q=>new T.Vector2(...q)),[]).map(f=>f.map(i=>p[i]))){
     const turn=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
     solid.face((turn>0?[a,b,c]:[a,c,b]).map(([x,y])=>[x,heightAt(x,y)+.12,-y]),'#3f6170');}continue;}
   for(let i=1;i<p.length;i++){
    const [ax,ay]=p[i-1],[bx,by]=p[i],len=Math.hypot(bx-ax,by-ay);if(len<.2)continue;
    const nx=-(by-ay)/len,ny=(bx-ax)/len,low=[heightAt(ax,ay)-.3,heightAt(bx,by)-.3],wide=kind?5:.7;
    for(const side of [-1,1]){
     const foot=(x,y,h)=>[x+side*nx*wide,h,-(y+side*ny*wide)],edge=(x,y,h)=>[x+side*nx*(kind?.6:.7),h,-(y+side*ny*(kind?.6:.7))];
     const q=[foot(ax,ay,low[0]),foot(bx,by,low[1]),edge(bx,by,top),edge(ax,ay,top)];
     solid.face(side<0?q:[q[1],q[0],q[3],q[2]],kind?'#6f8249':'#8d5a48',kind?PAINT:CELL.stone);
    }
    const t=(x,y,s)=>[x+s*nx*(kind?.6:.7),top,-(y+s*ny*(kind?.6:.7))];
    solid.face([t(ax,ay,-1),t(bx,by,-1),t(bx,by,1),t(ax,ay,1)],kind?'#7b8d52':'#a59d92',PAINT);
   }
  }
  if(port.castle)castle(solid,port.castle,heightAt,cx,cy);
  // Road and foot bridges of another map: a deck with rails on piers.
  for(const [wide,top,...line] of port.bridges||[]){
   const p=pairs(line).map(([x,y])=>[cx+x,cy+y]);
   for(let i=1;i<p.length;i++){
    const [ax,ay]=p[i-1],[bx,by]=p[i],len=Math.hypot(bx-ax,by-ay),turn=Math.atan2(by-ay,bx-ax),x=(ax+bx)/2,y=(ay+by)/2,nx=-(by-ay)/len,ny=(bx-ax)/len;
    solid.box(x,top-.35,-y,len+.3,.35,wide,turn,'#8d8f8c',CELL.concrete);
    for(const side of [-1,1])solid.box(x+side*nx*wide/2,top+.95,-(y+side*ny*wide/2),len,.08,.08,turn,'#3f464a');
    for(let u=0;u<=len;u+=3)for(const side of [-1,1])solid.box(ax+(bx-ax)*u/len+side*nx*wide/2,top,-(ay+(by-ay)*u/len+side*ny*wide/2),.08,1,.08,turn,'#3f464a');
   }
   for(const [x,y] of p)solid.box(x,-1.5,-y,.6,top+1.15,.6,0,'#77736b',CELL.concrete);
  }
  g.TackCanal?.draw[port.id]?.({out:solid,extra:later,cx,cy,CELL,deck});
  notes=null;

  // Vertical quay faces along exactly the edges used for collision.
  const landing=g.TackFerryLanding?.of(port);landing?.sides(face=>solid.face(face,'#a09b90',CELL.concrete),(x,y)=>lands.some(island=>inPolygon(island.points,x,y)));
  const quays=[],revetment=(x,y)=>(F.revetments||[]).some(([a,b,u,v])=>{const d=Math.hypot(u-a,v-b),t=((x-a)*(u-a)+(y-b)*(v-b))/d;return t>-3&&t<d+3&&Math.abs((x-a)*(v-b)-(y-b)*(u-a))/d<3;});
  // Spaced along the quays as they ran before the canal was cut through, so
  // that the lamps stand where they stood; nothing at the open ends.
  const whole=lands.find(l=>l.whole)?.whole;
  // The new walls under the road come after, and carry no lamps.
  for(const island of whole?[whole,...lands.filter(l=>l.banks)]:lands){let area=0;island.points.forEach((p,i)=>{const q=island.points[(i+1)%island.points.length];area+=p.x*q.y-q.x*p.y;});
  const bank=!!whole&&island!==whole;
  for(const [from,to,notch] of (bank?island.banks:island.quays)||[])for(let i=from+1;i<=to;i++){
   let a=island.points[i-1],b=island.points[i];
   if(Math.hypot(a.x-cx,a.y-cy)>port.radius+12&&Math.hypot(b.x-cx,b.y-cy)>port.radius+12)continue;
   if(area<0)[a,b]=[b,a];
   const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),angle=Math.atan2(dy,dx),n=Math.max(1,Math.round(len/3.2));
   // Land lies to the left of a counter-clockwise outline.
   const at=(t,h,out=0)=>[a.x+dx*t+dy/len*out,h,-(a.y+dy*t-dx/len*out)],skip=revetment((a.x+b.x)/2-cx,(a.y+b.y)/2-cy);
   const gone=(island.open||[]).some(([u,v])=>i-1===u&&i===v);
   quays.push({at,len,angle,skip:skip||gone,gone,bank,i,n,notch:notch?[from,to]:null,pts:island.points});
   if(gone)continue;
   for(let k=0;k<n;k++){
    for(const [u,v,h,o] of landing?landing.wall(a,b,k/n,(k+1)/n):[[k/n,(k+1)/n,deck,deck]])solid.face([at(u,-3),at(v,-3),at(v,o),at(u,h)],town?'#8f8a7e':'#99958a',town?CELL.stone:CELL.concrete);
    if(skip)solid.face([at(k/n,-1.6,2.3),at((k+1)/n,-1.6,2.3),at((k+1)/n,deck+.1,-.5),at(k/n,deck+.1,-.5)],'#a59d92',CELL.rubble);
   }
   // The kerb is open where the slipway goes down through it.
   // So it is at the ramp for the ferry.
   for(const [p,q] of (g.SailingSlipway?.opening(a,b)||[[a,b]]).flatMap(run=>landing?landing.open(...run):[run])){
    const run=Math.hypot(q.x-p.x,q.y-p.y),mid=Math.hypot((p.x+q.x)/2-a.x,(p.y+q.y)/2-a.y)/len;
    solid.box(...at(mid,deck-.14,-.12),run+.1,.36,.34,angle,town?'#a79d88':'#bdb8ab',CELL.concrete);
   }
  }}
  for(const [id,stone,path,width,closed,floating] of port.docks){
   if(closed){
    const contour=path.slice(0,-1).map(([x,y])=>new T.Vector2(x,y)),high=1.05;
    for(const f of T.ShapeUtils.triangulateShape(contour,[])){
     const p=f.map(i=>contour[i]);if((p[1].x-p[0].x)*(p[2].y-p[0].y)-(p[1].y-p[0].y)*(p[2].x-p[0].x)<0)p.reverse();
     solid.face(p.map(q=>[q.x,high,-q.y]),'#b1a58e');
    }
   }
   for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),angle=Math.atan2(v-b,u-a),c=Math.cos(angle),s=Math.sin(angle);
    if(len<.3)continue;
    const x=(a+u)/2,y=(b+v)/2;
    if(stone){
     // A rubble mound whose waterline has the collision width.
     const p=(along,across,h)=>[x+along*c-across*s,h,-(y+along*s+across*c)],half=len/2,edge=width/2,n=Math.max(1,Math.round(len/3));
     // Avernakø's moles are bare reddish granite, darker on the crest.
     const [flank,crest]=port.id==='avernako-havn'?['#97786a','#82695e']:['#9d988c','#a5a196'];
     for(const side of [-1,1])for(let k=0;k<n;k++){
      const l=-half-.6+(len+1.2)*k/n,r=-half-.6+(len+1.2)*(k+1)/n,q=[p(l,side*(edge+1.8),-2),p(r,side*(edge+1.8),-2),p(r,side*.7,1.35),p(l,side*.7,1.35)];
      solid.face(side<0?q:[q[1],q[0],q[3],q[2]],flank,CELL.rubble);
     }
     solid.face([p(-half-.6,-.7,1.35),p(half+.6,-.7,1.35),p(half+.6,.7,1.35),p(-half-.6,.7,1.35)],crest,CELL.rubble);
     for(const end of [-1,1]){
      const q=[p(end*(half+.6),-end*(edge+1.8),-2),p(end*(half+.6),end*(edge+1.8),-2),p(end*(half+.6),end*.7,1.35),p(end*(half+.6),-end*.7,1.35)];solid.face(q,flank,CELL.rubble);
     }
     continue;
    }
    if(closed){solid.box(x,.72,-y,len+width,.36,width,angle,'#8b7758',0,true);continue;}
    // A floating jetty: a low deck on a dark float that reaches under the water.
    if(floating){solid.box(x,.36,-y,len+.01,world.jettyDeck(true)-.36,width,angle,'#aca594',CELL.deck,true);solid.box(x,-.2,-y,len-.2,.56,width-.3,angle,'#3d4245');continue;}
    // On Low a jetty is one plain box for each straight stretch.
    const n=detail?Math.max(1,Math.round(len/4)):1;
    // Weathered planks lie across the jetty between two stringers.
    for(let k=0;k<n;k++){const t=-len/2+len*(k+.5)/n;solid.box(x+t*c,.78,-(y+t*s),len/n+.01,.26,width,angle,k%2?'#a39c8c':'#aca594',CELL.deck,true);}
   }
  }
  for(const [id,x,y,color,height] of port.beacons){
   const base=Math.max(-2,heightAt(x,y));
   if(color==='leading'){
    solid.box(x,base,-y,.35,height-base,.35,0,'#d9d5c8');solid.box(x,height-1.2,-y,1.5,1.3,.12,0,'#c73526');continue;
   }
   const h=Math.max(base+2.2,height),tint=color==='green'?'#0b8a4b':'#cf3a2a';
   solid.box(x,base-.2,-y,.7,h-base-.8,.7,0,tint);solid.box(x,h-1.05,-y,1.1,.16,1.1,0,'#e4e6dc');solid.box(x,h-.9,-y,.42,.7,.42,0,'#ffffde');solid.box(x,h-.2,-y,.62,.16,.62,0,tint);
  }
  // Trees stand on open ground, away from quays, streets and houses.
  const count=port.id==='avernako-havn'?0:town?120:port.radius>100?46:16,shore=port.id==='bjorno-havn'?11:town?26:11;
  for(const [i,[x,y,size]] of (F.trees||[]).entries())tree(solid,cx+x,heightAt(cx+x,cy+y),-(cy+y),size,false,i+.4);
  const houses=[...port.buildings,...port.town].flatMap(b=>pairs(b.slice(5)).filter((_,k)=>k%2===0).map(([x,y],k)=>[x,y,Math.hypot(b[7+k*4],b[8+k*4])/2+2.5]));
  for(let i=0,n=0;i<count*9&&n<count;i++){
   const r=port.radius*Math.sqrt(hash(i+.11)),a=2*PI*hash(i+.57),x=r*Math.cos(a),y=r*Math.sin(a);
   if(houses.some(([u,v,d])=>(u-x)**2+(v-y)**2<d*d))continue;
   if(port.roads.some(([w,...q])=>{for(let k=2;k<q.length;k+=2){const dx=q[k]-q[k-2],dy=q[k+1]-q[k-1],t=Math.max(0,Math.min(1,((x-q[k-2])*dx+(y-q[k-1])*dy)/(dx*dx+dy*dy||1)));if(Math.hypot(x-q[k-2]-t*dx,y-q[k-1]-t*dy)<w/2+2.4)return true;}return false;}))continue;
   if(port.parking.some(q=>inPolygon(pairs(q).map(([x,y])=>({x,y})),x,y)))continue;
   // The square and the quays in front of the old town are paved and open.
   if(town&&(port.areas||[]).some(([kind,...q])=>kind===1&&inPolygon(pairs(q).map(([x,y])=>({x,y})),x,y)))continue;
   const p=world.sample(cx+x,cy+y);
   if(p.distance>-shore||p.height<.6)continue;
   tree(solid,cx+x,p.height,-(cy+y),5+hash(i+.9)*5+(port.id==='bjorno-havn'?3:0),port.id==='bjorno-havn'&&hash(i)<.4,i);n++;
  }
  const parts=[ground(T,port,lands,heightAt,detail),solid.mesh(shared,'Bygninger og kajer')];
  const wood=town?'#6d675d':'#5f564a';
  // Masts and moored boats, bollards, lamps and piles.
  const middle=()=>{
   const out=writer(T);
   let lamp=9;
   for(const {x,y,height,angle,what} of world.mooringsOf(port.id))if(what==='bollard'){out.box(x,height-.34,-y,.34,.46,.34,angle,'#2c3032');out.box(x,height+.06,-y,.5,.12,.5,angle,'#2c3032');}
    else if(what==='ring')out.box(x,height-.05,-y,.30,.07,.10,angle,'#2c3032');
   let kept=0;
   for(const {at,len,angle,skip,gone,bank,i,n,notch,pts} of quays){
    if(notch&&i===notch[0]+1)kept=lamp;
    if(!skip)for(let k=0;k<=n;k++)if(!town||k%2===0){const p=at(k/n,-3,.1),q=at(k/n,0,-.05);out.box(...p,.24,3+(landing?.within(q[0],-q[2])?landing.floor(q[0],-q[2])-.12:deck-(town?.25:.1)),.22,angle,wood,0,false,detail?-1:2);}
    // Along the narrow canal they stand at the edge, out of the street.
    if(bank)continue;
    if(!gone)for(let run=lamp;run<len;run+=32){
     const back=notch?-.9:-3.4,p=at(run/len,deck,back),q=at(run/len,deck+5.3,back+1.2);if(heightAt(p[0],-p[2])<.6||houses.some(([x,y,d])=>Math.hypot(cx+x-p[0],cy+y+p[2])<d-2))continue;
     stands(p[0],-p[2],0,.12,.12);
     out.spar(p,[p[0],deck+5.4,p[2]],.13,'#6b7274',.7);out.spar([p[0],deck+5.4,p[2]],q,.09,'#6b7274');out.box(q[0],q[1]-.06,q[2],.55,.12,.24,angle+PI/2,'#d9d8cc');
    }
    lamp=len<lamp?lamp-len:(32-(len-lamp)%32);
    // Past a notch they stand as if the quay ran straight across its mouth.
    if(notch&&i===notch[1]){const p=pts[notch[0]],q=pts[notch[1]],mouth=Math.hypot(q.x-p.x,q.y-p.y);lamp=mouth<kept?kept-mouth:(32-(mouth-kept)%32);}
   }
   for(const [,stone,path,width,closed,floating] of port.docks)if(!stone&&!floating)for(let i=1;i<path.length;i++){
    const [a,b]=path[i-1],[u,v]=path[i],len=Math.hypot(u-a,v-b),n=Math.max(1,Math.round(len/4)),s=(v-b)/len,c=(u-a)/len,angle=Math.atan2(v-b,u-a);
    if(len<.3)continue;
    for(let k=0;k<=n;k++)for(const side of closed?[0]:[-1,1]){const q=side*(width/2-.1);out.box(a+(u-a)*k/n-q*s,-3,-(b+(v-b)*k/n+q*c),.2,4.30,.2,angle,wood,0,false,detail?-1:side>0?0:2);}
   }
   for(const [i,[x,y]] of port.piles.entries())out.box(cx+x,-3,-(cy+y),.24,4.4+hash(i)*.6,.24,hash(i)*2,'#5d5244');
   for(const [i,b] of port.boats.entries()){
    const at=[cx+b[0],-(cy+b[1]),b[3]];out.moor(at);later.moor(at);
    if(b[5])sleeper(out,cx,cy,b,i+port.radius);else boat(out,later,cx,cy,b,i+port.radius);
    out.moor(null);later.moor(null);
   }
   for(const [i,b] of (F.ashore||[]).entries())stands(cx+b[0],cy+b[1],b[2]*PI/180,b[3]/2,b[3]*.16),boat(out,later,cx,cy,b,i+3.5,heightAt(cx+b[0],cy+b[1])+.95);
   for(const {x,y,size:r,k} of g.SailingContact.stones().harbour[port.id]||[])out.box(x,heightAt(x,y)-.25,-y,r*1.3,r,r,hash(k)*3,pick(['#9a968c','#8b877d','#aea99c'],k));
   return out.mesh(shared,'Pæle og fortøjede både');
  };
  const small=()=>{const out=writer(T);for(const make of fittings)make(out);furnish(T,out,port,quays,heightAt);fittings.length=0;return out.mesh(shared,'Udstyr, kviste og biler');};
  const streets=()=>town&&g.TackTownStreets?g.TackTownStreets.build(T,port,g.SailingTown.height):null;
  const trees=planted;planted=[];
  // What the close detail is built from. The moored boats are drawn once more
  // into nothing, only to note where their hulls lie.
  const close=()=>{
   const nothing={face(){},skin(){},box(){},spar(){},solid(){},moor(){}};
   const boats=port.boats.map((b,i)=>{
    if(b[5])return null;
    const hulls=[];notes={openings:[],roofs:[],hulls};boat(nothing,nothing,cx,cy,b,i+port.radius);notes=null;
    return hulls[0]&&{...hulls[0],kind:b[4],seed:i+port.radius,moored:[cx+b[0],-(cy+b[1]),b[3]]};
   }).filter(Boolean);
   // The parked cars are placed with the other small things. Draw those into
   // nothing too, and leave the trees and bushes as they were.
   const cars=[],grown=planted.length;
   notes={openings:[],roofs:[],hulls:[],cars};furnish(T,nothing,port,quays,heightAt);notes=null;planted.length=grown;
   return {openings:drawnClose.openings,roofs:drawnClose.roofs,boats,cars:cars.map(c=>({...c,colour:carColour(c.seed)})),quays,bollards:world.mooringsOf(port.id).filter(m=>m.what==='bollard'),
    deck,cx,cy,town,piles:(port.piles||[]).map(([x,y])=>[cx+x,-(cy+y)]),
    jetties:port.docks.filter(d=>!d[1]&&!d[4]&&!d[5]).flatMap(([,,path,width=.85])=>path.slice(1).map(([x,y],i)=>[path[i][0],-path[i][1],x,-y,width/2])),tyres:port.id==='faaborg-havn',landing:g.TackFerryLanding?.of(port),rim:fair,writer:()=>writer(T),material:shared,CELL};
  };
  return {parts,middle,small,streets,trees,close,details,solid:parts[1]};
 }
 // The jetties, hedges and garden trees round a village, in the same mesh as
 // its houses so that they cost no more draw calls.
 function grounds(out,{hedges=[],trees=[],piers=[]},heightAt){
  // Plank jetties on posts.
  for(const [ax,ay,bx,by] of piers){
   const length=Math.hypot(bx-ax,by-ay),angle=Math.atan2(by-ay,bx-ax),u=(bx-ax)/length,v=(by-ay)/length;
   out.box((ax+bx)/2,.55,-(ay+by)/2,length,.14,1.7,angle,'#8b8172',CELL.concrete,true);
   for(let t=2;t<=length;t+=3.5)for(const side of [-.7,.7])out.box(ax+u*t-v*side,-2,-(ay+v*t+u*side),.2,2.95,.2,angle,'#5f564a');
  }
  for(const line of hedges)for(let k=2;k<line.length;k+=2){
   const [ax,ay,bx,by]=line.slice(k-2,k+2),x=(ax+bx)/2,y=(ay+by)/2;
   out.box(x,heightAt(x,y)-.25,-y,Math.hypot(bx-ax,by-ay)+.3,1.45+.5*hash(ax+ay),.9,Math.atan2(by-ay,bx-ax),hash(ax*3+by)<.5?'#3f5530':'#49602f');
  }
  for(const [x,y,r] of trees){
   const ground=heightAt(x,y),mid=ground+1+r*.85,turn=hash(x*7+y)*PI,leaf=['#47602c','#52692f','#3d5529','#5b7336'][Math.floor(hash(x+y*3)*4)];
   // Two rings of six, so the crown is round from any side.
   const ring=(k,q,h)=>Array.from({length:6},(_,i)=>{const a=turn+(i+k)*PI/3,o=r*q*(.86+.28*hash(x+i*3+k));return [x+o*Math.cos(a),mid+r*h,-(y+o*Math.sin(a))];});
   const low=ring(0,.95,-.3),high=ring(.5,.8,.4),top=[x,mid+r*.9,-y],foot=[x,mid-r*.8,-y];
   const round=p=>{const d=[p[0]-x,p[1]-mid,p[2]+y],n=Math.hypot(...d)||1;return d.map(v=>v/n);};
   const leafy=(points,shade)=>out.face(points,leaf,0,points.map(round),shade);
   for(let i=0;i<6;i++){const j=(i+1)%6;leafy([low[j],low[i],foot],.7);leafy([low[i],low[j],high[i]],.92);leafy([low[j],high[j],high[i]],.92);leafy([high[i],high[j],top],1.1);}
   out.box(x,ground-.2,-y,.28,1.5+r*.3,.28,turn,'#5a4a38');
  }
 }
 // A town behind a small harbour: its mapped houses in one mesh, and their
 // small parts in another that is made when first needed.
 function village(T,town,far,lean){
  shared||=atlasMaterial(T);
  const solid=writer(T),fittings=[],heightAt=(x,y)=>g.SailingWorld.shownHeight(x,y);
  const later=Object.fromEntries(['face','spar','box'].map(name=>[name,(...a)=>fittings.push(out=>out[name](...a))]));
  const details=[];
  for(const house of town.houses)topped(solid,house,()=>far?building(solid,later,house,heightAt,0,0,false,far):described(T,solid,later,house,heightAt,0,0,false,details,lean));
  // The streets and parking places, and the hedges and trees off them.
  const laid=g.TackRoads.of(town);
  g.TackRoads.lay(T,solid,laid,town.houses,heightAt,lean||!!far);
  grounds(solid,g.TackRoads.clear(town,laid),heightAt);
  const small=()=>{const out=writer(T);for(const make of fittings)make(out);fittings.length=0;return out.mesh(shared,'Kviste og gavle i '+town.id);};
  return {solid:solid.mesh(shared,'Huse i '+town.id),small,details};
 }
 // A boat of the game asleep (sleepers.js), in the same mesh as the others.
 function sleeper(out,cx,cy,[x,y,bearing,,,id],seed){
  const a=bearing*PI/180,c=Math.cos(a),s=Math.sin(a);
  g.TackSleepers.draw(out,(u,v,h)=>[cx+x+u*c-v*s,h,-(cy+y+u*s+v*c)],id,seed);
 }
 // The sleepers of a harbour that has no mesh of its own, as one.
 function sleeping(T,port){
  if(!(port.boats||[]).some(b=>b[5]))return null;
  shared||=atlasMaterial(T);
  const out=writer(T),{cx=0,cy=0}=port;
  for(const [i,b] of port.boats.entries())if(b[5]){
   out.moor([cx+b[0],-(cy+b[1]),b[3]]);sleeper(out,cx,cy,b,i+1);out.moor(null);
  }
  return out.mesh(shared,'Sovende både');
 }
 g.TackHarbourModel={wet,build,village,alone,level,sleeping,FURNITURE,
  record(port){standing=Object.assign([],{cx:port.cx,cy:port.cy});},recorded(){const list=standing;standing=null;return list;}};
})(globalThis);
