/* What the shore looks like: sand, shingle, boulders, reed, grass banks and clay
   cliffs, with the trees, bushes, moles and houses by the water. Where there is
   data (assets/coast-data.js for South Funen, assets/<map>-coast.js for others) it decides; elsewhere it
   is guessed from the shelter, the steepness and what grows behind. Works on any
   map that has SailingWorld.ISLANDS. Only for the eye: nothing here is felt by
   a boat. Everything of a 400 m square is one mesh, and its small stones one more. */
(function(g){
'use strict';
const STEP=6,CELL=16,SECTOR=400;
const hash=(x,y,n=0)=>{const a=Math.sin(x*127.1+y*311.7+n*74.7)*43758.5453;return a-Math.floor(a);};
const noise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),v=h*h*(3-2*h);
  return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v;};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const key=(x,y,size)=>Math.floor(x/size)+':'+Math.floor(y/size);
// Width of the band ashore, and its colours from under the water to the land.
const LOOK={
  sand:{width:9,colours:['#574a33','#7b6a47','#c2ad7e','#baa579','#96925f']},
  shingle:{width:4,colours:['#3f3c31','#565146','#8c8576','#7f786a','#747646']},
  stone:{width:3,colours:['#3f3e37','#58564d','#817d72','#77736a','#66704a']},
  reed:{width:3.5,colours:['#3c3d27','#4b4c2c','#6f7038','#667237','#5f7338']},
  grass:{width:4,colours:['#45412f','#6f6650','#8a8448','#6c7c3a','#62773d']},
  cliff:{width:3,colours:['#5d513c','#8d7752','#b0895a','#97774a','#5b7336']}
};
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
      if(p.data){p.kind=p.data;return;}
      const high=W.heightAt(p.x+p.nx*12,p.y+p.ny*12),land=grows(p.x+p.nx*14,p.y+p.ny*14),mood=noise(p.x*.011,p.y*.011);
      if(harbourAt(p.x,p.y,1.7))p.kind='stone';
      else if(land==='marsh')p.kind='reed';
      else if(high>5.5&&open>.25&&noise(p.x*.02+9,p.y*.02)>.45)p.kind='cliff';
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
    for(const p of run)if(!p.dry)file(cells,key(p.x,p.y,CELL),p);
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
// How much of the ground at the water's edge is grown over: green to the water
// on banks and behind reed, bare elsewhere. Undefined leaves the terrain's own.
function grown(x,y,h){
  if(h>2)return;
  const kind=typeAt(x,y,4);
  return kind==='grass'||kind==='reed'?.85:kind==='cliff'&&h<.2?.3:kind==='sand'&&h<1.4?0:undefined;
}
// The height of the drawn land, triangle by triangle, at the places asked for.
function drawn(meshes,wanted){
  const C=8,buckets=new Map();
  const spot=(x,y)=>Math.floor(x/C)*65536+Math.floor(y/C);
  for(const [x,y] of wanted)buckets.set(spot(x,y),[]);
  for(const mesh of meshes){
    const at=mesh.geometry.attributes.position.array,index=mesh.geometry.index.array;
    for(let n=0;n<index.length;n+=3){
      const a=index[n]*3,b=index[n+1]*3,c=index[n+2]*3;
      // Only ground near the water is ever asked for.
      if(Math.min(at[a+1],at[b+1],at[c+1])>12)continue;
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
function build(scene){
  const T=scene.T,W=g.SailingWorld,{runs}=plan(),data=source();
  const wanted=[],across=[-1.5,.6,2.5,6,11];
  for(const run of runs)for(const p of run)for(let d=-4;d<=14;d+=2)wanted.push([p.x+p.nx*d,p.y+p.ny*d]);
  const trees=(data?.trees?unpack(data.trees):[]);
  for(const t of trees)wanted.push([t.x,t.y]);
  const ground=drawn(scene.coastTerrain,wanted),surface=(x,y)=>ground(x,y)??Math.max(0,W.heightAt(x,y));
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
  const extra=[];
  for(const run of runs){
    let before=null;
    run.forEach((p,i)=>{
      if(p.dry){before=null;return;}
      const {x,y,nx,ny,kind}=p,look=LOOK[kind],s=sector(x,y),mottle=noise(x*.13,y*.13),width=look.width*(.7+.7*noise(x*.04,y*.04));
      const point=d=>[x+nx*d,y+ny*d];
      let row;
      if(kind==='cliff'){
        const top=clamp(surface(...point(8))+.3,2.2,7.5)*(.8+.3*mottle);
        row=[[-1,-.2],[.1,.15],[.5,top*.55],[1.3,top],[Math.max(3,top/.63),null]];
      }else row=[-1.5,.6,width*.42,width,width+1.8].map((d,k)=>[d,k?null:-.2]);
      const made=row.map(([d,h],k)=>{
        const [px,py]=point(d),high=h??Math.max(0,surface(px,py))+(k===4?.08:Math.min(.34,.14+.022*Math.max(0,d)));
        // A clay face is streaked where the rain has run down it.
        const speckle=kind==='shingle'||kind==='stone'?.75+.5*hash(px,py):kind==='sand'&&k===3?.84+.3*hash(px,py):kind==='cliff'&&k<4?.72+.5*hash(x,y,k):.93+.14*noise(px*.3,py*.3);
        return vertex(sector(x,y),px,py,high,look.colours[k],speckle);
      });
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
      if(kind==='reed')for(let k=0;k<18;k++){
        const [px,py,d]=spread(k+30,-4.6,6.4);
        if(noise(px*.07,py*.07)<.27)continue;
        const foot=Math.max(-.2,d>0?surface(px,py):-.2);
        tuft(s,k,px,py,foot,foot+1.2+1.3*hash(px,py,6),.4+.3*hash(px,py,7),'#5d662f',['#a89a55','#8f8a46','#6f7a34']);
      }
      const grassy={grass:16,cliff:5,shingle:3,sand:1,reed:6}[kind]||0;
      for(let k=0;k<grassy;k++){
        const [px,py]=spread(k+70,kind==='cliff'?Math.max(3,surface(...point(8))/.63):kind==='sand'?width:kind==='shingle'?width*.7:.8,kind==='sand'?2.5:3.8);
        if(noise(px*.11,py*.11)<.35)continue;
        const foot=Math.max(0,surface(px,py));
        tuft(sector(x,y,'near'),k,px,py,foot,foot+.4+.7*hash(px,py,6),.3+.3*hash(px,py,7),'#687036',['#b7a866','#94934a','#7d8a3e']);
      }
      // Bushes and small trees above banks, cliffs and reed, in thickets.
      if((kind==='grass'||kind==='cliff'||kind==='reed')&&noise(x*.035+4,y*.035)>.56){
        const far=kind==='cliff'?11:width+2;
        for(let k=0;k<2;k++){
          if(hash(x,y,40+k*5)>.55)continue;
          const [px,py]=spread(41+k*5,far,6),h=surface(px,py);
          if(h>.3&&!harbourAt(px,py,1.2))extra.push({x:px,y:py,h:h-.45,size:hash(x,y,42+k*5)<.14?4.5+2.5*hash(x,y,43):1.6+2*hash(x,y,43+k*5)});
        }
      }
    });
  }
  for(const t of trees){
    const h=surface(t.x,t.y);
    if(h>.3&&!harbourAt(t.x,t.y,1.2))extra.push({x:t.x,y:t.y,h:h-.1,size:4+3.5*hash(t.x,t.y)});
  }
  // Moles and groynes of rough stone, outside the harbours that have their own.
  for(const packed of data?.mole||[]){
    const line=unpack(packed);
    for(let i=1;i<line.length;i++){
      const a=line[i-1],b=line[i],length=Math.hypot(b.x-a.x,b.y-a.y),n=Math.ceil(length/.8);
      for(let k=0;k<n;k++){
        const x=a.x+(b.x-a.x)*k/n,y=a.y+(b.y-a.y)*k/n;
        if(harbourAt(x,y))continue;
        for(const off of [-.8,0,.8]){const px=x+off*hash(x,y,off+2),py=y+off*hash(y,x,off+3);rock(sector(x,y),px,py,off?.15:.55,.55+.45*hash(px,py),'#706d66');}
      }
    }
  }
  houses(data,surface,sector,vertex);
  // Drawn just in front of the ground it lies on.
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});
  material.onBeforeCompile=shader=>{
    scene.simpleLandMaterial.onBeforeCompile(shader);
    // Thin things are lit from the sky on both sides.
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\nnormal*=faceDirection;');
  };
  for(const {part,at,tint,index,blades} of sectors.values()){
    if(!index.length)continue;
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(at,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(tint,3));
    geometry.setIndex(index);geometry.computeVertexNormals();
    // Blades are lit from the sky.
    for(const v of blades)geometry.attributes.normal.setXYZ(v,0,1,0);
    const mesh=new T.Mesh(geometry,material);
    mesh.name=part==='near'?'Kystens småsten':'Kystbælte';mesh.receiveShadow=true;
    scene.coastDecorations.add(mesh);scene.coastDetail(mesh,part==='near'?0:2);
  }
  return extra;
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
g.SailingCoast={plan,typeAt,grown,build};
})(globalThis);
