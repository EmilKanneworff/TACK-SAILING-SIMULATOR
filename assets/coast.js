/* What the shore looks like: sand, shingle, boulders, reed, grass banks and clay
   cliffs, with the trees, bushes, moles and houses by the water. Where there is
   data (assets/coast-data.js for South Funen, assets/<map>-coast.js for others) it decides; elsewhere it
   is guessed from the shelter, the steepness and what grows behind. Works on any
   map that has SailingWorld.ISLANDS. Only the moles and groynes are felt by a
   boat (contact.js reads moles()); the rest is for the eye. Everything of a
   400 m square is one mesh, and its small stones one more. */
(function(install){
 if(typeof module!=='undefined'&&module.exports)module.exports=install;
 else install(globalThis);
})(function(g){
'use strict';
const STEP=6,CELL=16,SECTOR=400;
const hash=(x,y,n=0)=>{const a=Math.sin(x*127.1+y*311.7+n*74.7)*43758.5453;return a-Math.floor(a);};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),v=h*h*(3-2*h);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const key=(x,y,size)=>Math.floor(x/size)+':'+Math.floor(y/size);
// Width of the band ashore, and its colours from under the water to the land.
const LOOK={
  sand:{width:9,colours:['#665a40','#786748','#ccbb92','#c2b187','#96925f']},
  shingle:{width:5,colours:['#3a3426','#5c5444','#9e988a','#928d7f','#747646']},
  stone:{width:3.5,colours:['#37331f','#4f4a39','#98948a','#8a867b','#66704a']},
  reed:{width:6,colours:['#46402a','#5c5032','#8a7a4c','#7d7443','#5f7338']},
  grass:{width:4,colours:['#45412f','#6f6650','#8a8448','#6c7c3a','#62773d']},
  cliff:{width:3,colours:['#5d513c','#8d7752','#b0895a','#97774a','#5b7336']}
};
// Faces of a clay bank, from the water up: wet shingle, dry shingle, then the
// pale clay itself, buff, brown, grey or rusty.
const CLAY=[
  ['#615a47','#a39e90','#d8c79c','#c3ab7a','#5b7336'],
  ['#58503e','#989284','#bda276','#a3875c','#56702f'],
  ['#625c4a','#a6a193','#d0c8b0','#b4a98c','#5b7336'],
  ['#5e5440','#9d9686','#cca96f','#ad8a59','#657a38']
];
// How far the shingle reaches before the foot of a clay bank.
const BEACH=2.2;
// Dry shingle, pale granite and flint.
const PEBBLES=['#b0aa9d','#928d82','#bdb7aa','#77736a','#9c887a'];
const REACH={sand:16,shingle:14,stone:12,reed:16,cliff:15};
let planned,world;

// Each map's shore data files itself under the map's name.
const source=()=>g.TackCoast?.[g.TackRegion?.world?g.TackRegion.id:'faaborg']||null;
// Metres from the map's origin to the place in the world.
function place(east,north){
  const D=g.ArchipelagoData,p=D.fromMetric?D.fromMetric(east,north):{x:east*(D.horizontalScale??1),y:north*(D.horizontalScale??1)};
  return D.grown?D.grown(p.x,p.y):p;
}
function unpack(steps){const line=[];for(let i=0,x=0,y=0;i<steps.length;i+=2)line.push(place(x+=steps[i],y+=steps[i+1]));return line;}
function file(map,k,item){const list=map.get(k);if(list)list.push(item);else map.set(k,[item]);}
// The mapped shores, as pieces filed in squares.
function mapped(){
  const pieces=new Map(),data=source();
  for(const kind of Object.keys(REACH))for(const packed of data?.[kind]||[]){
    const line=unpack(packed);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/CELL*2)||1;
      for(let k=0;k<=n;k++){const x=a.x+(b.x-a.x)*k/n,y=a.y+(b.y-a.y)*k/n;file(pieces,key(x,y,CELL),{x,y,kind});}
    }
  }
  return (x,y)=>{
    let found=null,best=Infinity;const i=Math.floor(x/CELL),j=Math.floor(y/CELL);
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of pieces.get((i+a)+':'+(j+b))||[]){
      const d=Math.hypot(p.x-x,p.y-y);
      if(d<REACH[p.kind]&&d<best){best=d;found=p.kind;}
    }
    return found;
  };
}
const harbourAt=(x,y,wide=1)=>(g.ArchipelagoData.harbours||[]).find(p=>(x-p.x)**2+(y-p.y)**2<(p.radius*wide)**2);
// Share of the directions with open water for a long way.
function openness(W,x,y){
  let open=0;
  for(let k=0;k<8;k++){
    const u=Math.cos(k*Math.PI/4),v=Math.sin(k*Math.PI/4);
    // South west and west weigh most: that is where the sea comes from.
    if([30,80,160,300,520].every(d=>W.heightAt(x+u*d,y+v*d)<0))open+=k===4||k===5?2:1;
  }
  return open/10;
}
function cover(){
  const L=g.SailingLandCover;if(!L?.kinds)return ()=>'';
  const grid=L.kinds();
  return (x,y)=>{
    const i=Math.floor((x-L.BOX.x0)/L.CELL),j=Math.floor((y-L.BOX.y0)/L.CELL);
    return i<0||j<0||i>=L.COLUMNS||j>=L.ROWS?'':L.KINDS[grid[j*L.COLUMNS+i]]||'';
  };
}
// A bare clay face stands where the map has a cliff, and where an open stony
// shore rises fast behind the water. Here and there one has grown over.
function isSteep(W,p){
  if(noise(p.x*.055+17,p.y*.055)>.68)return false;
  if(p.kind==='cliff')return true;
  return !p.data&&(p.kind==='shingle'||p.kind==='stone')&&p.open>.3&&W.heightAt(p.x+p.nx*12,p.y+p.ny*12)>5&&W.heightAt(p.x+p.nx*6,p.y+p.ny*6)>2.2;
}
// Every stretch of natural shore as samples six metres apart, each with the
// way inland and what it is made of.
function plan(){
  const W=g.SailingWorld;if(planned&&world===W)return planned;
  world=W;
  const data=mapped(),grows=cover(),box=g.ArchipelagoData.fieldBounds,runs=[],cells=new Map();
  for(const island of W.ISLANDS){
    const pts=island.points,n=pts.length,quay=new Uint8Array(n);
    for(const [from,to] of island.quays||[])for(let i=from+1;i<=to;i++)quay[i%n]=1;
    let run=[],carry=0;
    const end=()=>{if(run.length>2)runs.push(run);run=[];};
    for(let k=0;k<n;k++){
      const a=pts[(k+n-1)%n],b=pts[k],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy);
      if(length<.05)continue;
      if(quay[k]||box&&(Math.max(a.x,b.x)<box.minX||Math.min(a.x,b.x)>box.maxX||Math.max(a.y,b.y)<box.minY||Math.min(a.y,b.y)>box.maxY)){end();continue;}
      for(;carry<length;carry+=STEP){
        const x=a.x+dx*carry/length,y=a.y+dy*carry/length;
        if(harbourAt(x,y)){end();continue;}
        run.push({x,y,dx:dx/length,dy:dy/length});
      }
      carry-=length;
    }
    end();
  }
  for(const run of runs){
    // The way inland, smoothed over the neighbours, towards the higher side.
    const turned=run.map((p,i)=>{
      let dx=0,dy=0;for(let q=Math.max(0,i-2);q<=Math.min(run.length-1,i+2);q++){dx+=run[q].dx;dy+=run[q].dy;}
      const l=Math.hypot(dx,dy)||1;return [-dy/l,dx/l];
    });
    let votes=0;
    for(let i=0;i<run.length;i+=8){const p=run[i],[nx,ny]=turned[i];votes+=Math.sign(W.heightAt(p.x+nx*4,p.y+ny*4)-W.heightAt(p.x-nx*4,p.y-ny*4));}
    const side=votes<0?-1:1;
    let open=0;
    run.forEach((p,i)=>{
      p.nx=turned[i][0]*side;p.ny=turned[i][1]*side;
      if(i%8===0)open=openness(W,p.x-p.nx*4,p.y-p.ny*4);
      p.open=open;
      // Both sides land: an edge of the map inland, not a shore.
      p.dry=W.heightAt(p.x-p.nx*5,p.y-p.ny*5)>0;
      p.data=data(p.x,p.y);
      // A mapped slope foot with no height behind it is no cliff one would see.
      if(p.data){p.kind=p.data==='cliff'&&W.heightAt(p.x+p.nx*12,p.y+p.ny*12)<2?'grass':p.data;return;}
      const high=W.heightAt(p.x+p.nx*12,p.y+p.ny*12),land=grows(p.x+p.nx*14,p.y+p.ny*14),mood=noise(p.x*.011,p.y*.011);
      if(harbourAt(p.x,p.y,1.7))p.kind='stone';
      else if(land==='marsh')p.kind='reed';
      else if(land==='town')p.kind=open>.3?'stone':'grass';
      else if(high>3.5)p.kind=open>.3&&mood>.5?'shingle':'grass';
      else if(open>.3)p.kind=mood>.68?'sand':'shingle';
      else p.kind=mood>.5?'reed':land==='wood'?'shingle':'grass';
    });
    // Guesses do not flicker: a lone sample takes after its neighbours.
    const before=run.map(p=>p.kind);
    run.forEach((p,i)=>{
      if(p.data)return;
      const count={};for(let q=Math.max(0,i-3);q<=Math.min(run.length-1,i+3);q++)count[before[q]]=(count[before[q]]||0)+1;
      p.kind=Object.keys(count).reduce((a,b)=>count[b]>count[a]?b:a,before[i]);
    });
    for(const p of run)if(!p.dry){p.steep=isSteep(W,p);file(cells,key(p.x,p.y,CELL),p);}
  }
  return planned={runs,cells};
}
// What the shore is at a place on or close by it, or null.
function typeAt(x,y,reach=CELL){
  const {cells}=plan(),i=Math.floor(x/CELL),j=Math.floor(y/CELL);
  let found=null,best=reach*reach;
  for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const p of cells.get((i+a)+':'+(j+b))||[]){
    const d=(p.x-x)**2+(p.y-y)**2;if(d<best){best=d;found=p.kind;}
  }
  return found;
}
// Whether a steep face stands between the water and a place on land.
function steepNear(x,y,reach=CELL){
  const {cells}=plan(),i=Math.floor(x/CELL),j=Math.floor(y/CELL);
  for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++)for(const p of cells.get((i+a)+':'+(j+b))||[])
    if(p.steep&&(p.x+p.nx*7-x)**2+(p.y+p.ny*7-y)**2<reach*reach)return true;
  return false;
}
// Moles and groynes as straight stretches, outside the harbours and landings
// that draw their own. The same list is drawn here and hit in contact.js.
const molesOf=new WeakMap();
function moles(){
  const data=source();if(!data)return [];
  let list=molesOf.get(data);if(list)return list;
  molesOf.set(data,list=[]);
  const built=[];
  for(const port of g.SeaChart?.ports||[]){
    const {cx=0,cy=0}=port;
    // A bathing jetty off the map stands among the groynes and takes none away.
    for(const [,,path,,,,mapped] of port.docks||[])if(!mapped)for(let i=1;i<path.length;i++)built.push([...path[i-1],...path[i]]);
    for(const [x,y] of [...port.boats||[],...port.piles||[]])built.push([cx+x,cy+y,cx+x,cy+y]);
  }
  const own=(x,y)=>harbourAt(x,y)||built.some(([a,b,u,v])=>{
    const dx=u-a,dy=v-b,t=clamp(((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy||1),0,1);return (x-a-t*dx)**2+(y-b-t*dy)**2<400;
  });
  for(const packed of data.mole||[]){
    const line=unpack(packed);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.8);
      let from=null,to=null;
      const end=()=>{if(from&&to!==from)list.push([from,to]);from=to=null;};
      for(let k=0;k<=n;k++){
        const q={x:a.x+(b.x-a.x)*k/n,y:a.y+(b.y-a.y)*k/n};
        if(own(q.x,q.y)){end();continue;}
        from??=q;to=q;
      }
      end();
    }
  }
  return list;
}
// How much of the ground at the water's edge is grown over: green to the water
// on banks and behind reed, bare elsewhere. Undefined leaves the terrain's own.
function grown(x,y,h){
  if(h>2)return;
  const kind=typeAt(x,y,4);
  return kind==='grass'||kind==='reed'?.85:kind==='cliff'&&h<.2?.3:kind==='sand'&&h<1.4?0:undefined;
}
// The height of the drawn land, triangle by triangle, at the places asked for.
function drawn(meshes,wanted,highest=12){
  const C=8,buckets=new Map();
  const spot=(x,y)=>Math.floor(x/C)*65536+Math.floor(y/C);
  for(const [x,y] of wanted)buckets.set(spot(x,y),[]);
  for(const mesh of meshes){
    const at=mesh.geometry.attributes.position.array,index=mesh.geometry.index.array;
    for(let n=0;n<index.length;n+=3){
      const a=index[n]*3,b=index[n+1]*3,c=index[n+2]*3;
      // The shore only asks for ground near the water.
      if(Math.min(at[a+1],at[b+1],at[c+1])>highest)continue;
      const x0=Math.floor(Math.min(at[a],at[b],at[c])/C),x1=Math.floor(Math.max(at[a],at[b],at[c])/C);
      const y0=Math.floor(-Math.max(at[a+2],at[b+2],at[c+2])/C),y1=Math.floor(-Math.min(at[a+2],at[b+2],at[c+2])/C);
      for(let i=x0;i<=x1;i++)for(let j=y0;j<=y1;j++)buckets.get(i*65536+j)?.push(at,a,b,c);
    }
  }
  return (x,y)=>{
    const list=buckets.get(spot(x,y));let high=null;
    for(let n=0;list&&n<list.length;n+=4){
      const at=list[n],a=list[n+1],b=list[n+2],c=list[n+3];
      const ax=at[a],ay=-at[a+2],bx=at[b],by=-at[b+2],cx=at[c],cy=-at[c+2],area=(bx-ax)*(cy-ay)-(cx-ax)*(by-ay);
      if(Math.abs(area)<1e-9)continue;
      const v=((x-ax)*(cy-ay)-(cx-ax)*(y-ay))/area,w=((bx-ax)*(y-ay)-(x-ax)*(by-ay))/area;
      if(v<-1e-4||w<-1e-4||v+w>1+2e-4)continue;
      const h=at[a+1]*(1-v-w)+at[b+1]*v+at[c+1]*w;
      if(high===null||h>high)high=h;
    }
    return high;
  };
}
// What the shore is built with: pieces gathered per square, and the shapes
// laid into them. `surface` is the height of the drawn land.
function workshop(T,surface){
  const sectors=new Map(),colour=new T.Color();
  const sector=(x,y,part='base')=>{
    const k=key(x,y,SECTOR)+part;let s=sectors.get(k);
    if(!s)sectors.set(k,s={part,at:[],tint:[],index:[],blades:[]});
    return s;
  };
  const vertex=(s,x,y,h,hex,shade=1)=>{
    colour.set(hex);s.at.push(x,h,-y);s.tint.push(colour.r*shade,colour.g*shade,colour.b*shade);return s.at.length/3-1;
  };
  // A rounded stone of twelve corners.
  const stone=new T.IcosahedronGeometry(1,0),corners=[],faces=[];
  {
    const p=stone.attributes.position;
    for(let i=0;i<p.count;i++){
      const v=[p.getX(i),p.getY(i),p.getZ(i)];
      let k=corners.findIndex(c=>Math.hypot(c[0]-v[0],c[1]-v[1],c[2]-v[2])<1e-4);
      if(k<0)k=corners.push(v)-1;
      faces.push(k);
    }
    stone.dispose();
  }
  const rock=(s,x,y,h,size,hex)=>{
    const turn=hash(x,y,1)*6.28,c=Math.cos(turn),n=Math.sin(turn),base=s.at.length/3,flat=.5+.3*hash(x,y,2),shade=.75+.45*hash(x,y,3);
    corners.forEach(([u,v,w],i)=>{
      const k=(.75+.5*hash(i,x,y))*size;
      vertex(s,x+(u*c+w*n*.8)*k,y+(u*n-w*c*.8)*k,h+v*k*flat,hex,shade);
    });
    for(const f of faces)s.index.push(base+f);
  };
  // A flat stone of four corners and a top: cheap enough for many thousands.
  const pebble=(s,x,y,h,size,hex)=>{
    const turn=hash(x,y,13)*6.28,base=s.at.length/3,shade=.82+.34*hash(x,y,14);
    for(let k=0;k<4;k++){const a=turn+k*Math.PI/2,r=size*(k%2?.7:1.15);vertex(s,x+Math.cos(a)*r,y+Math.sin(a)*r,h-size*.2,hex,shade);}
    vertex(s,x,y,h+size*.55,hex,shade*1.08);
    for(let k=0;k<4;k++)s.index.push(base+k,base+(k+1)%4,base+4);
  };
  // A ragged strip along the shore at `at` metres inland, `wide` at its most.
  const ribbon=(s,p,at,wide,tones,gaps=0)=>{
    const PIECES=7;let row=null;
    for(let j=0;j<=PIECES;j++){
      const along=(j/PIECES-.5)*STEP*1.1,x=p.x-p.ny*along,y=p.y+p.nx*along;
      const centre=at+1.1*(noise(x*.31,y*.31)-.5),half=wide*(.25+.75*noise(x*.7+9,y*.7));
      const made=[centre-half,centre+half].map(d=>{const u=x+p.nx*d,v=y+p.ny*d;return vertex(s,u,v,Math.max(0,surface(u,v))+Math.min(.42,.17+.025*Math.max(0,d)),tones[Math.floor(hash(u,v,15)*tones.length)]);});
      if(row&&!(hash(x,y,16)<gaps)){
        const [a,c]=row,[b,d]=made;
        const up=(s.at[b*3+2]-s.at[a*3+2])*(s.at[c*3]-s.at[a*3])-(s.at[b*3]-s.at[a*3])*(s.at[c*3+2]-s.at[a*3+2]);
        if(up>0)s.index.push(a,b,c,b,d,c);else s.index.push(a,c,b,b,c,d);
      }
      row=made;
    }
  };
  // Three blades from one root: reed in the shallows, dry grass on the banks.
  const tuft=(s,k,px,py,foot,high,half,root,tips)=>{
    const lean=.3*(hash(px,py,8)-.5);
    for(const turn of [0,2.1,4.2]){
      const u=Math.cos(turn+k)*half,v=Math.sin(turn+k)*half,first=s.at.length/3;
      vertex(s,px-u*.4,py-v*.4,foot,root);vertex(s,px+u*.4,py+v*.4,foot,root);
      vertex(s,px+u+lean,py+v,high,tips[k%tips.length]);
      s.blades.push(first,first+1,first+2);
      s.index.push(first,first+1,first+2);
    }
  };
  return {sectors,sector,vertex,rock,pebble,ribbon,tuft};
}
// Puts the gathered pieces into meshes of the shore.
function raise(scene,sectors){
  const T=scene.T,full=scene.coastShore.full;
  // Drawn just in front of the ground it lies on.
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,shadowSide:T.BackSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  material.onBeforeCompile=shader=>{
    scene.simpleLandMaterial.onBeforeCompile(shader);
    // Thin things are lit from the sky on both sides.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  // The landing places of the helicopter (helipads.js) are painted with it.
  scene.shorePaint??=material;
  for(const {part,at,tint,index,blades,face} of sectors.values()){
    if(!index.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    geometry.setIndex(index);geometry.computeVertexNormals();
    // A clay face turned from the sun would read blue from the sky: tip it up.
    if(face){const n=geometry.attributes.normal,v=new T.Vector3();for(let i=0;i<n.count;i++){v.fromBufferAttribute(n,i);v.y=Math.abs(v.y)+.7;v.normalize();n.setXYZ(i,v.x,v.y,v.z);}}
    // Blades are lit from the sky.
    for(const v of blades)geometry.attributes.normal.setXYZ(v,0,1,0);
    const mesh=new T.Mesh(geometry,material);
    mesh.name=part==='near'?'Kystens småsten':'Kystbælte';mesh.receiveShadow=!face;
    // A clay face that threw into the still shadow map would stripe itself.
    mesh.userData.noShade=!!face;
    full.add(mesh);scene.coastDetail(mesh,part==='near'?0:2);
  }
}
function build(scene){
  const T=scene.T,W=g.SailingWorld,{runs}=plan(),data=source();
  const wanted=[],across=[-1.5,.6,2.5,6,11];
  for(const run of runs)for(const p of run)for(let d=-4;d<=14;d+=2)wanted.push([p.x+p.nx*d,p.y+p.ny*d]);
  const trees=(data?.trees?unpack(data.trees):[]);
  for(const t of trees)wanted.push([t.x,t.y]);
  const ground=drawn(scene.coastTerrain,wanted),surface=(x,y)=>ground(x,y)??Math.max(0,W.heightAt(x,y));
  const {sectors,sector,vertex,rock,tuft}=workshop(T);
  const extra=[];
  for(const run of runs){
    let before=null;
    run.forEach((p,i)=>{
      if(p.dry){before=null;return;}
      const {x,y,nx,ny,kind}=p,look=LOOK[kind],s=sector(x,y),mottle=noise(x*.13,y*.13),width=look.width*(.7+.7*noise(x*.04,y*.04));
      const point=d=>[x+nx*d,y+ny*d];
      let row,clay=null;
      if(kind==='cliff'){
        // No two stretches alike: the height, the lean, the clay and now and
        // then a slide that has grown over.
        const rise=noise(x*.045+3,y*.045),lean=1+2.6*noise(x*.07,y*.07+5),grownOver=noise(x*.055+17,y*.055)>.68;
        const top=clamp(surface(...point(8+BEACH))+.3,2,7.5)*(.45+.8*rise)*(.85+.3*hash(x,y,21));
        clay=grownOver?['#4a4634','#66603f','#71763c','#647338','#587036']:CLAY[Math.min(CLAY.length-1,Math.floor(noise(x*.028+11,y*.028)*CLAY.length*1.4-.3*CLAY.length+hash(x,y,22)*.8))]||CLAY[0];
        const gully=!grownOver&&hash(x,y,23)<.18?.8:0;
        row=grownOver?[[-1.2,-.2],[.2,.12],[lean*.7,top*.22],[lean*1.6,top*.42],[Math.max(lean*1.6+1.5,top/.63),null]]
          :[[-1-.6*hash(x,y,24),-.2],[.1+.5*hash(x,y,25),.15],[.4+lean*.35+gully,top*(.3+.4*hash(x,y,26))],[lean+gully,top*(1-.25*(gully>0))],[Math.max(lean+1.5,top/.63),null]];
        // The foot stands back behind its beach.
        for(let k=1;k<5;k++)row[k][0]+=BEACH+(k>1&&!grownOver?2.6:0);
        // The beach follows the ground, wherever that lies.
        row[1][1]=null;
      }else row=[-1.5,.6,width*.42,width,width+1.8].map((d,k)=>[d,k?null:-.2]);
      const made=row.map(([d,h],k)=>{
        const [px,py]=point(d),high=h??Math.max(0,surface(px,py))+(k===4?.08:Math.min(.34,.14+.022*Math.max(0,d)));
        // A clay face is streaked where the rain has run down it.
        const speckle=kind==='shingle'||kind==='stone'?.75+.5*hash(px,py):kind==='sand'&&k===3?.84+.3*hash(px,py):kind==='cliff'&&k<4?.72+.5*hash(x,y,k):.93+.14*noise(px*.3,py*.3);
        return vertex(sector(x,y),px,py,high,(clay||look.colours)[k],speckle);
      });
      // Clay that has come down lies in lumps at the foot.
      if(kind==='cliff'&&hash(x,y,27)<.3)for(let k=0;k<3;k++){const [px,py]=point(BEACH-.2+1.1*hash(x,y,28+k));rock(s,px-ny*(k-1)*.9,py+nx*(k-1)*.9,.05,.35+.55*hash(x,y,31+k),['#8d7752','#77694e','#9a835a'][k]);}
      // The row of the last sample is copied over when a new square begins.
      if(before&&before.s!==s){
        before={s,made:before.made.map(v=>{const n=s.at.length/3;for(let c=0;c<3;c++){s.at.push(before.s.at[v*3+c]);s.tint.push(before.s.tint[v*3+c]);}return n;})};
      }
      if(before)for(let k=0;k<4;k++){
        const a=before.made[k],b=made[k],c=before.made[k+1],d=made[k+1];
        // Facing up, whichever way the coast runs.
        const up=(s.at[b*3+2]-s.at[a*3+2])*(s.at[c*3]-s.at[a*3])-(s.at[b*3]-s.at[a*3])*(s.at[c*3+2]-s.at[a*3+2]);
        if(up>0)s.index.push(a,b,c,b,d,c);else s.index.push(a,c,b,b,c,d);
      }
      before={s,made};
      const jetty=g.SailingSlipway?.over(x,y);
      if(jetty)return;
      if(kind==='stone')for(let k=0;k<13;k++){
        const d=-.6+3*hash(x,y,k),along=(hash(y,x,k)-.5)*STEP,[px,py]=[x+nx*d-ny*along,y+ny*d+nx*along];
        rock(s,px,py,Math.max(-.2,surface(px,py))+.2,.45+.6*hash(px,py,4),['#76736a','#878171','#66635c'][k%3]);
      }
      // A point of the stretch belonging to this sample, so far up from the water.
      const spread=(k,from,deep)=>{const d=from+deep*hash(x,y,k),along=(hash(y,x,k)-.5)*STEP;return [x+nx*d-ny*along,y+ny*d+nx*along,d];};
      const small={shingle:12,sand:0,grass:3,cliff:6,reed:1,stone:0}[kind];
      for(let k=0;k<small;k++){
        const [px,py]=spread(k+9,-.8,2.8);
        rock(sector(x,y,'near'),px,py,Math.max(-.2,surface(px,py))+.12,.16+.55*hash(px,py,5)**2,['#716c61','#57534a','#857d6d','#464238'][k%4]);
      }
      // A few big boulders lie in the shallows off stony shores and cliffs.
      if((kind==='cliff'||kind==='shingle')&&hash(x,y,17)<.09){const [px,py]=point(-1.4-2*hash(y,x,17));rock(s,px,py,.05,.5+.8*hash(x,y,18),'#66635a');}
      if(kind==='reed')for(let k=0;k<18;k++){
        const [px,py,d]=spread(k+30,-4.6,6.4);
        if(noise(px*.07,py*.07)<.27)continue;
        const foot=Math.max(-.2,d>0?surface(px,py):-.2);
        // Last year's stems stand brown and tan among the green.
        tuft(s,k,px,py,foot,foot+1+1.1*hash(px,py,6),.2+.18*hash(px,py,7),'#6a5a35',['#bfa878','#a38d5e','#8d8450','#b59a68','#707a38']);
      }
      const grassy={grass:16,cliff:5,shingle:3,sand:1,reed:6}[kind]||0;
      for(let k=0;k<grassy;k++){
        let [px,py]=spread(k+70,kind==='cliff'?Math.max(3,surface(...point(8))/.63):kind==='sand'?width:kind==='shingle'?width*.56:.8,kind==='sand'?2.5:3.8);
        if(noise(px*.11,py*.11)<.35)continue;
        if(kind==='cliff'){px+=nx*BEACH;py+=ny*BEACH;}
        const foot=Math.max(0,surface(px,py));
        tuft(sector(x,y,'near'),k,px,py,foot,foot+.4+.7*hash(px,py,6),.3+.3*hash(px,py,7),'#687036',['#b7a866','#94934a','#7d8a3e']);
      }
      // Bushes and small trees above banks, cliffs and reed, in thickets.
      if((kind==='grass'||kind==='cliff'||kind==='reed')&&noise(x*.035+4,y*.035)>.56){
        const far=kind==='cliff'?11:width+2;
        for(let k=0;k<2;k++){
          if(hash(x,y,40+k*5)>.55)continue;
          const [px,py]=spread(41+k*5,far,6),h=surface(px,py);
          if(h>.3&&!harbourAt(px,py,1.2))extra.push({shore:true,x:px,y:py,h:h-.45,size:hash(x,y,42+k*5)<.14?4.5+2.5*hash(x,y,43):1.6+2*hash(x,y,43+k*5)});
        }
      }
    });
  }
  for(const t of trees){
    const h=surface(t.x,t.y);
    if(h>.3&&!harbourAt(t.x,t.y,1.2))extra.push({shore:true,x:t.x,y:t.y,h:h-.1,size:4+3.5*hash(t.x,t.y)});
  }
  // Moles and groynes of rough stone.
  for(const [a,b] of moles()){
    const n=Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/.8);
    for(let k=0;k<=n;k++){
      const x=a.x+(b.x-a.x)*k/n,y=a.y+(b.y-a.y)*k/n;
      for(const off of [-.8,0,.8]){const px=x+off*hash(x,y,off+2),py=y+off*hash(y,x,off+3);rock(sector(x,y),px,py,off?.1:.4,.6+.45*hash(px,py),'#706d66');}
    }
  }
  houses(data,surface,sector,vertex);
  // All of this is left out on the low graphics levels. There the moles, which a
  // boat feels, are plain ridges of six triangles to a stretch.
  const full=new T.Group(),simple=new T.Group();
  scene.coastShore={full,simple};scene.coastDecorations.add(full,simple);
  const ridges=new Map();
  for(const [a,b] of moles()){
    const k=key(a.x,a.y,SECTOR),at=ridges.get(k)||[];ridges.set(k,at);
    const length=Math.hypot(b.x-a.x,b.y-a.y)||1,dx=(b.x-a.x)/length,dy=(b.y-a.y)/length;
    // Left foot, crest and right foot at both ends.
    const [al,ac,ar,bl,bc,br]=[[a,-.4],[b,.4]].flatMap(([p,over])=>[[1.4,-.2],[0,.8],[-1.4,-.2]].map(([side,h])=>[p.x+dx*over-dy*side,h,-(p.y+dy*over+dx*side)]));
    for(const v of [al,bl,bc,al,bc,ac,ac,bc,br,ac,br,ar,al,ac,ar,bl,br,bc])at.push(...v);
  }
  const grey=new T.MeshLambertMaterial({color:'#55524b',flatShading:true,side:T.DoubleSide});
  for(const at of ridges.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,grey);mesh.name='Moler, enkle';simple.add(mesh);scene.coastDetail(mesh,2);
  }
  raise(scene,sectors);
  // The game builds the coast before it has chosen a level, so the fine shore
  // waits for the choice: see level().
  level(scene);
  scene.coastShore.ready=true;
  return extra;
}
// What only Mellem and the levels above have: the small stones, weed and reed
// of the beaches and the broken clay of the steep shores. Built the first time
// such a level is chosen; the low levels never pay for it.
function fine(scene){
  const T=scene.T,W=g.SailingWorld,{runs}=plan(),wanted=[];
  for(const run of runs)for(const p of run)for(let d=-4;d<=20;d+=2)wanted.push([p.x+p.nx*d,p.y+p.ny*d]);
  const ground=drawn(scene.coastTerrain,wanted),surface=(x,y)=>ground(x,y)??Math.max(0,W.heightAt(x,y));
  const {sectors,sector,vertex,rock,pebble,ribbon,tuft}=workshop(T,surface);
  for(const run of runs){
    for(const p of run){
      if(p.dry)continue;
      const {x,y,nx,ny,kind}=p,width=LOOK[kind].width*(.7+.7*noise(x*.04,y*.04));
      const spread=(k,from,deep)=>{const d=from+deep*hash(x,y,k),along=(hash(y,x,k)-.5)*STEP;return [x+nx*d-ny*along,y+ny*d+nx*along,d];};
      // Weed thrown up in a broken dark line where the water reaches, and on
      // sand a thinner one of wrack higher up.
      const exposed=kind==='shingle'||kind==='stone'||kind==='cliff';
      if(exposed)ribbon(sector(x,y,'near'),p,.45,.42,['#453b22','#544526','#64512c']);
      if(kind==='sand'){ribbon(sector(x,y,'near'),p,.3,.3,['#6b5c3e','#5d5138']);
        // Wrack in small heaps, thick here and thin there.
        for(let k=0;k<14;k++){
          const along=(hash(y,x,k+200)-.5)*STEP,d=width*.34+1.3*(noise((x-ny*along)*.2,(y+nx*along)*.2)-.5)+.5*(hash(x,y,k+200)-.5),px=x+nx*d-ny*along,py=y+ny*d+nx*along;
          if(noise(px*.17,py*.17)>.42)pebble(sector(x,y,'near'),px,py,Math.max(0,surface(px,py))+.13,.06+.14*hash(px,py,11),['#5a4b2e','#6d5c38','#453c25'][k%3]);
        }
      }
      // The beach's own small stones, many and pale.
      const beach={shingle:[22,.3,width*.85],stone:[8,.6,width],cliff:[18,.2,BEACH+.3],sand:[3,.4,width*.6]}[kind];
      if(beach)for(let k=0;k<beach[0];k++){
        const [px,py]=spread(k+120,beach[1],beach[2]-beach[1]);
        pebble(sector(x,y,'near'),px,py,Math.max(0,surface(px,py))+.16,.09+.24*hash(px,py,11)**2,PEBBLES[Math.floor(hash(px,py,12)*PEBBLES.length)]);
      }
      // The reed stands thicker close by.
      if(kind==='reed')for(let k=0;k<14;k++){
        const [px,py,d]=spread(k+200,-3.6,9);
        if(noise(px*.07,py*.07)<.22)continue;
        const foot=Math.max(-.2,d>0?surface(px,py):-.2);
        tuft(sector(x,y,'near'),k,px,py,foot,foot+1+1.1*hash(px,py,6),.2+.18*hash(px,py,7),'#6a5a35',['#bfa878','#a38d5e','#8d8450','#b59a68','#707a38']);
      }
    }
    clayFace(scene,run,surface,sector,vertex,rock,tuft);
  }
  raise(scene,sectors);
  scene.coastShore.fine=true;
}
// The steep shore itself: pale clay as high as the hill behind it, cut by
// gullies and rills, grass and bushes on top and hanging over, and what has
// slid down spread out among the stones. One smooth skin, so no plate shows:
// the colours come from noise at each corner, not from the face it belongs to.
const ramp=(v,a,b)=>clamp((v-a)/(b-a),0,1);
const DOWN=[.06,.18,.34,.52,.72,.88,1];
function clayFace(scene,run,surface,sector,vertex,rock,tuft){
  const PIECES=8,T=scene.T,tone=new T.Color(),other=new T.Color();
  const mix=(from,to,share)=>tone.set(from).lerp(other.set(to),share);
  let before=null;
  for(let i=1;i<run.length;i++){
    const a=run[i-1],b=run[i];
    if(!a.steep||!b.steep||Math.hypot(b.x-a.x,b.y-a.y)>STEP*2){before=null;continue;}
    // The face fades out into the shore where the steep stretch ends.
    const from=run[i-2]?.steep?1:.2,to=run[i+1]?.steep?1:.2;
    const column=u=>{
      const at=k=>a[k]+(b[k]-a[k])*u,x=at('x'),y=at('y'),nx=at('nx'),ny=at('ny');
      const land=d=>surface(x+nx*d,y+ny*d),put=(d,h)=>[x+nx*d,y+ny*d,h];
      const gully=ramp(noise(x*.17+40,y*.17),.56,.8),rill=ramp(noise(x*.8+9,y*.8),.55,.85),slide=ramp(noise(x*.12+70,y*.12),.42,.72);
      // As high as the hill just behind, which is what one sees from the water.
      const hill=clamp(.45*land(BEACH+6)+.65*land(BEACH+12),1.4,8.5);
      const high=Math.max(.5,hill*(.62+.5*noise(x*.05+3,y*.05)+.28*noise(x*.16,y*.16+5))*(1-.4*gully)*(from+(to-from)*u));
      const crest=BEACH+1+1.6*noise(x*.11,y*.11+7)+.5*noise(x*.45,y*.45);
      const low=Math.max(0,land(BEACH-.6))+.08,out=BEACH-.5-2.4*slide;
      const hang=.1+2.4*ramp(noise(x*.42+8,y*.42),.42,.8)+1.6*gully;
      const colour=(h,t)=>{
        const patch=noise(x*.13+h*.22+5,y*.13-h*.17),streak=noise(x*.75+h*.06,y*.75),layer=noise(x*.04,h*1.15+y*.02);
        mix('#e4c98f','#f3e2b4',ramp(patch,.35,.75));
        tone.lerp(other.set('#b98f58'),ramp(layer,.5,.85)*.75);
        tone.lerp(other.set('#8a6c46'),Math.min(.85,ramp(streak,.5,.8)*.6+.55*gully+.45*rill));
        // Wet and grey at the bottom, and where clay has slid it lies darker.
        tone.lerp(other.set('#8c8064'),Math.max(0,1-t/.2)*.55);
        tone.lerp(other.set(noise(x*.6,y*.6+h)>.5?'#6c7533':'#55652c'),ramp(h,high-hang-.35,high-hang+.35));
        return tone.clone();
      };
      const corners=[[...put(out-.8,low),colour(low,0)]];
      for(const t of DOWN){
        const h=low+(high-low)*t,apron=2.4*slide*Math.max(0,1-t/.45)**1.3;
        const d=BEACH+.1+(crest-BEACH-.1)*t-apron+(2.2*gully+.8*rill)*Math.sqrt(t)+.7*(noise(x*.7+h*.8,y*.7-h*.6)-.5);
        corners.push([...put(d,Math.max(land(d)+.3,h+.3*(noise(x*.9,y*.9+h)-.5)*(t<1))),colour(h,t)]);
      }
      const lip=crest+2.2*gully+.8*rill,green=(k,shade)=>mix('#66722f','#8a8a45',ramp(noise(x*.2+k,y*.2),.3,.8)).multiplyScalar(shade).clone();
      corners.push([...put(lip-.15,high+.16),green(1,.92)],[...put(lip+1.1,high+.26),green(2,1)],
        [...put(lip+4.2,Math.max(land(lip+4.2)+.15,high*.6)),green(3,1.05)]);
      return {corners,high,lip,x,y,nx,ny,gully,slide};
    };
    const s=sector(a.x,a.y,'face');s.face=true;
    const lay=c=>c.corners.map(([px,py,h,hex])=>vertex(s,px,py,h,hex));
    let left=before?.s===s?before.made:lay(column(0));
    for(let k=1;k<=PIECES;k++){
      const c=column(k/PIECES),right=lay(c);
      for(let r=0;r<right.length-1;r++){
        const q=left[r],v=right[r],w=left[r+1],z=right[r+1];
        // Facing the water, whichever way the coast runs.
        const ex=s.at[v*3]-s.at[q*3],ez=s.at[v*3+2]-s.at[q*3+2];
        if(ex*-c.ny+ez*-c.nx>0)s.index.push(q,v,w,v,z,w);else s.index.push(q,w,v,v,w,z);
      }
      left=right;
      const {x,y,nx,ny,high,lip}=c,near=sector(x,y,'near');
      // Grass stands on the edge and hangs over it.
      const at=(d,sway)=>[x+nx*d-ny*sway,y+ny*d+nx*sway];
      if(hash(x,y,70)<.7){const [px,py]=at(lip-.45,hash(x,y,71)-.5);tuft(near,k,px,py,high+.16,high-.25-.6*hash(x,y,72),.35+.2*hash(x,y,73),'#66722f',['#5f7030','#78803a','#8d8a45']);}
      if(hash(x,y,74)<.6){const [px,py]=at(lip+.2+hash(x,y,75),hash(y,x,75)-.5);tuft(near,k,px,py,high+.2,high+.6+.6*hash(x,y,76),.25,'#66722f',['#a89c55','#7d8a3e','#94934a']);}
      // Bushes in clumps along the top, and some that have come down a gully.
      const thick=noise(x*.1+90,y*.1);
      if(thick>.55&&hash(x,y,77)<.6){const [px,py]=at(lip+.3+1.6*hash(x,y,78),0);rock(s,px,py,high+.3,.45+.85*hash(x,y,79)*ramp(thick,.55,.8),hash(x,y,80)>.5?'#47602a':'#5b7033');}
      else if(c.gully>.5&&hash(x,y,81)<.3){const [px,py]=at(BEACH+.6+1.4*hash(x,y,82),0);rock(s,px,py,high*(.2+.4*hash(x,y,83)),.35+.45*hash(x,y,84),'#56682f');}
    }
    before={s,made:left};
    // Fallen clay and stones at the foot, more of them where it has slid.
    const slid=noise(a.x*.12+70,a.y*.12);
    for(let k=0;k<(slid>.55?12:5);k++){
      const u=hash(a.x,a.y,60+k),x=a.x+(b.x-a.x)*u,y=a.y+(b.y-a.y)*u,d=BEACH-.1-(slid>.55?3:2)*hash(a.y,a.x,66+k),px=x+a.nx*d,py=y+a.ny*d,clay=k%3<2;
      rock(sector(a.x,a.y,'near'),px,py,Math.max(0,surface(px,py))+.36,.2+(clay?.65:.4)*hash(px,py,5)**2,clay?['#d3bd8a','#b69c6c','#e2d0a4','#9d855a'][k%4]:['#8d897d','#b0aa9d'][k%2]);
    }
  }
}
// Follows the graphics level: the whole shore, or only the plain moles.
function level(scene){
  g.TackHelipads?.level(scene);
  const shore=scene.coastShore;if(!shore)return;
  shore.simple.visible=scene.quality==='low';shore.full.visible=!shore.simple.visible;
  if(scene.quality&&scene.quality!=='low'&&!shore.fine&&shore.ready)fine(scene);
}
// Foam that washes round the stones and small waves that run up the sand: one
// thin sheet on the water for each square of shore, shown only close by and
// only where the shore foam of the graphics level is on.
function foam(scene,group,tiles){
  shallows(scene,group,tiles);
  const T=scene.T,TILE=220,made=new Map();
  const tile=(x,y)=>{
    const k=key(x,y,TILE);let t=made.get(k);
    if(!t)made.set(k,t={x:(Math.floor(x/TILE)+.5)*TILE,y:(Math.floor(y/TILE)+.5)*TILE,at:[],uv:[],wash:[]});
    return t;
  };
  // A four-cornered patch: along the shore, and from `near` to `far` out in the water.
  const patch=(t,x,y,nx,ny,along,half,near,far,sand,phase)=>{
    const corner=(u,v)=>{const d=v?near:far,a=along+(u?half:-half);
      t.at.push(x-nx*d-ny*a,0,-(y-ny*d+nx*a));t.uv.push(u,v);t.wash.push(sand,phase,nx,-ny);};
    for(const [u,v] of [[0,0],[1,0],[1,1],[0,0],[1,1],[0,1]])corner(u,v);
  };
  for(const run of plan().runs)for(const p of run){
    if(p.dry)continue;
    const {x,y,nx,ny,kind}=p;
    if(kind==='sand')patch(tile(x,y),x,y,nx,ny,0,STEP*.55,-.4,.9,1,noise(x*.05,y*.05)*3+.15*hash(x,y,50));
    else if(kind==='stone'||kind==='shingle'||kind==='cliff')for(let k=0;k<2;k++){
      if(hash(x,y,51+k)>(kind==='stone'?.85:.5))continue;
      const out=.7+1.1*hash(x,y,53+k);
      patch(tile(x,y),x,y,nx,ny,(hash(y,x,55+k)-.5)*STEP,.6+.9*hash(x,y,57+k),out-.8,out+.8,0,hash(x,y,59+k));
    }
  }
  for(const [a,b] of moles()){
    const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy),n=Math.ceil(len/2.5);
    for(let k=0;k<=n;k++)for(const side of [-1,1]){
      const x=a.x+dx*k/n,y=a.y+dy*k/n,nx=side*dy/len,ny=-side*dx/len;
      if(hash(x,y,side+62)<.6)patch(tile(x,y),x,y,nx,ny,0,.8,1.1,2.1,0,hash(x,y,side+64));
    }
  }
  const material=new T.ShaderMaterial({
    uniforms:scene.waterUniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`uniform float time,sea;uniform vec2 waveFlow;attribute vec4 wash;varying vec2 across,place;varying float alpha,sand;
      ${scene.waveShader}
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        sand=wash.x;across=uv;
        float turn=fract(time*.22+wash.y);
        // A small wave starts out in the water and runs up the sand, over and over.
        if(sand>.5)p.xz+=wash.zw*(-3.2+3.2*turn);
        place=p.xz;
        float near=1.-smoothstep(70.,200.,distance(cameraPosition,p.xyz));
        alpha=near*(sand>.5?smoothstep(0.,.35,turn)*(1.-smoothstep(.75,1.,turn)):.45+.55*sin(6.283*turn));
        p.y=wave(p.xz).x+.06;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`uniform float time;varying vec2 across,place;varying float alpha,sand;
      void main(){
        // Lacy, broken up: two crossing ripples cut it into flecks.
        float ragged=.5+.3*sin(place.x*5.3+2.*sin(place.y*3.1+time))*sin(place.y*6.1+2.*sin(place.x*2.7-time*1.3))+.2*sin(place.x*17.+time*2.)*sin(place.y*15.-time*1.7);
        float shape=sin(3.1416*across.x)*sin(3.1416*across.y);
        float a=alpha*(sand>.5?min(1.,1.6*shape)*(.35+.75*ragged):smoothstep(.5,.72,ragged)*shape*1.8);
        if(a<.02)discard;
        gl_FragColor=vec4(.84,.90,.86,min(.8,a*.8));
        #include <colorspace_fragment>
      }`
  });
  for(const t of made.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(t.at,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(t.uv,2));
    geometry.setAttribute('wash',new T.Float32BufferAttribute(t.wash,4));
    geometry.computeBoundingSphere();geometry.boundingSphere.radius+=4;
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Skum ved bredden';mesh.renderOrder=2;mesh.visible=false;group.add(mesh);
    tiles.push({x:t.x,y:t.y,reach:320,mesh});
  }
}
// What shows through the water close in: a brown fringe of weed off stony shores
// and clay banks, scattered dark stones and eelgrass off sand. A thin sheet on
// the water of its own, shown with the foam; the sea's shader is not touched.
function shallows(scene,group,tiles){
  const T=scene.T,TILE=220,made=new Map();
  for(const run of plan().runs)for(let i=1;i<run.length;i++){
    const a=run[i-1],b=run[i];if(a.dry||b.dry||Math.hypot(b.x-a.x,b.y-a.y)>STEP*2)continue;
    const fringe=['stone','shingle','cliff'].includes(b.kind)?1:b.kind==='sand'?0:null;if(fringe===null)continue;
    const k=key(b.x,b.y,TILE);let t=made.get(k);
    if(!t)made.set(k,t={x:(Math.floor(b.x/TILE)+.5)*TILE,y:(Math.floor(b.y/TILE)+.5)*TILE,at:[],uv:[],kind:[],index:[]});
    const reach=fringe?[-.5,9]:[.2,12];
    // Fine enough to ride the waves the sea itself is drawn with.
    const ALONG=3,OUT=5,from=t.at.length/3;
    for(let j=0;j<=ALONG;j++)for(let v=0;v<=OUT;v++){
      const u=j/ALONG,d=reach[0]+(reach[1]-reach[0])*v/OUT,mix=key=>a[key]+(b[key]-a[key])*u;
      t.at.push(mix('x')-mix('nx')*d,0,-(mix('y')-mix('ny')*d));t.uv.push(v/OUT,0);t.kind.push(fringe);
    }
    for(let j=0;j<ALONG;j++)for(let v=0;v<OUT;v++){const c=from+j*(OUT+1)+v,e=c+OUT+1;t.index.push(c,e,c+1,e,e+1,c+1);}
  }
  const material=new T.ShaderMaterial({
    uniforms:scene.waterUniforms,transparent:true,depthWrite:false,side:T.DoubleSide,
    vertexShader:`uniform float time,sea;uniform vec2 waveFlow;attribute float kind;varying vec2 place;varying float out_,fringe,near;
      ${scene.waveShader}
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        out_=uv.x;fringe=kind;place=p.xz;
        near=1.-smoothstep(90.,220.,distance(cameraPosition,p.xyz));
        p.y=wave(p.xz).x+.07;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`varying vec2 place;varying float out_,fringe,near;
      float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
        return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
      void main(){
        float clump=.65*n(place*.55)+.35*n(place*1.9);
        // The pale bottom shows through and fades with the depth; on it lies
        // the dark: a fringe of weed, or stones and eelgrass here and there.
        float ragged=out_+.3*(clump-.5);
        float dark=fringe>.5?(1.-smoothstep(.2,.55,ragged))*(.5+.45*smoothstep(.3,.7,clump))
          :smoothstep(.62,.76,.6*n(place*1.25)+.4*n(place*.3))*.7*(1.-smoothstep(.6,1.,out_));
        float pale=(fringe>.5?.34:.46)*(1.-smoothstep(.1,1.,ragged));
        float a=(dark+pale*(1.-dark))*near;
        if(a<.02)discard;
        vec3 bottom=fringe>.5?vec3(.24,.34,.22):vec3(.52,.48,.31),weed=fringe>.5?vec3(.11,.09,.03):vec3(.12,.13,.07);
        gl_FragColor=vec4(mix(bottom,weed,dark/max(.001,dark+pale*(1.-dark))),a);
        #include <colorspace_fragment>
      }`
  });
  for(const t of made.values()){
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(t.at,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(t.uv,2));
    geometry.setAttribute('kind',new T.Float32BufferAttribute(t.kind,1));geometry.setIndex(t.index);
    geometry.computeBoundingSphere();geometry.boundingSphere.radius+=4;
    const mesh=new T.Mesh(geometry,material);
    mesh.name='Lavt vand ved bredden';mesh.renderOrder=2;mesh.visible=false;group.add(mesh);
    tiles.push({x:t.x,y:t.y,reach:320,mesh});
  }
}
// Houses and boat sheds by the water that no town or harbour already has.
function houses(data,surface,sector,vertex){
  const taken=new Set(),spot=(x,y)=>Math.floor(x/11)+':'+Math.floor(y/11);
  const claim=(x,y)=>{for(const i of [-1,0,1])for(const j of [-1,0,1])taken.add(spot(x+i*9,y+j*9));};
  for(const town of g.IslandTowns||[])for(const h of town.houses)for(let k=5;k<h.length;k+=4)claim(h[k],h[k+1]);
  for(const p of g.SailingWorld.LANDMARKS||[])if(p.kind==='house')claim(p.x,p.y);
  for(const [east,north,length,width,degrees] of data?.houses||[]){
    let {x,y}=place(east,north);
    if(taken.has(spot(x,y))||harbourAt(x,y,1.1))continue;
    const a=degrees*Math.PI/180,u=[Math.cos(a),Math.sin(a)],v=[-u[1],u[0]];
    const L=length/2,B=width/2,at=(l,b)=>[x+u[0]*l+v[0]*b,y+u[1]*l+v[1]*b];
    const feet=[[-L,-B],[L,-B],[L,B],[-L,B]].map(([l,b])=>surface(...at(l,b)));
    if(Math.min(...feet)<.25)continue;
    taken.add(spot(x,y));
    const shed=length*width<45,s=sector(x,y),foot=Math.min(...feet)-.3,eaves=Math.max(...feet)+(shed?2:2.7),ridge=eaves+Math.min(3,B*.75);
    const wall=(shed?['#7a3b30','#35322e','#6e6a5c']:['#b1634a','#d8c58d','#e8e4d8','#9d5642','#c9a46a'])[Math.floor(hash(east,north)*(shed?3:5))];
    const roof=(shed?['#2f2d2c','#514c46']:['#9a4734','#3a3836','#8a3f30','#57534d'])[Math.floor(hash(north,east)*(shed?2:4))];
    const quad=(points,hex,shade)=>{const n=points.map(([l,b,h])=>vertex(s,...at(l,b),h,hex,shade));s.index.push(n[0],n[1],n[2]);if(n[3]!==undefined)s.index.push(n[0],n[2],n[3]);};
    // Turned so that the faces show outwards.
    for(const b of [-B,B])quad([[-L*Math.sign(-b),b,foot],[L*Math.sign(-b),b,foot],[L*Math.sign(-b),b,eaves],[-L*Math.sign(-b),b,eaves]],wall,1);
    for(const l of [-L,L]){
      quad([[l,-B*Math.sign(l),foot],[l,B*Math.sign(l),foot],[l,B*Math.sign(l),eaves],[l,-B*Math.sign(l),eaves]],wall,.9);
      quad([[l,-B*Math.sign(l),eaves],[l,B*Math.sign(l),eaves],[l,0,ridge]],wall,.9);
    }
    const E=L+.3,O=B+.35,drop=eaves-.2;
    quad([[-E,-O,drop],[E,-O,drop],[E,0,ridge+.08],[-E,0,ridge+.08]],roof,1);
    quad([[E,O,drop],[-E,O,drop],[-E,0,ridge+.08],[E,0,ridge+.08]],roof,.95);
  }
}
// The single trees and the houses by the water, for those who must keep clear.
function objects(){
  const data=source();
  return {trees:data?.trees?unpack(data.trees):[],houses:(data?.houses||[]).map(([east,north,length,width])=>({...place(east,north),r:Math.hypot(length,width)/2}))};
}
g.SailingCoast={plan,typeAt,steepNear,grown,moles,level,foam,build,objects,drawn};
});
