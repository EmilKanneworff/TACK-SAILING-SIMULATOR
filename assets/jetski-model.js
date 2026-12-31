/* Jetski 320, drawn over the bottom the simulation rides on. The lines above
   the chine, the hood, the seat and the stern were read off photographs of a
   3.66 m runabout. Everything fixed is merged into a few meshes; the bars, the
   nozzle, the bucket and the rider follow the simulation. */
(function(global){
  'use strict';
  const {soft,pipe,bend,Ride,upright,body,clamp,mix,smooth}=global.TackCraftKit;
  const WHITE='#eef0ec',ORANGE='#e2661c',DARK='#0d0f10',GEL='#121517',RUBBER='#17191a',MAT='#1c1f20',RIB='#2a2e30',VINYL='#1b1d1e',STEEL='#cfd5d6',ALLOY='#8f979a',CARBON='#ffffff';
  const range=(a,b,n)=>Array.from({length:n+1},(_,i)=>mix(a,b,i/n)),lines=()=>global.PowerboatLines.LINES.jetski,fair=points=>global.PowerboatLines.line(points);
  const straight=points=>x=>{let i=1;while(i<points.length-1&&x>points[i][0])i++;const [a,b]=[points[i-1],points[i]];return mix(a[1],b[1],clamp((x-a[0])/(b[0]-a[0]),0,1));};
  // Where the rider sits, holds on and stands. The bars turn about a post that
  // leans aft.
  const HELM={x:-.08,hip:.60,foot:{x:.36,z:.335},grip:{x:.495,y:.900,z:.315},post:{x:.57,y:.79,lean:.42},turn:35*Math.PI/180},PLACE={x:HELM.x,hip:HELM.hip,foot:{x:HELM.foot.x,y:.135,z:HELM.foot.z}};

  /* The lines of the deck as x, y, z: shoulder of the coloured band, its inner
     edge, the floor of the foot wells, the foot of the body and its shoulder. */
  const DECK={
    shoulder:[[-1.80,.150,.475],[-1.37,.330,.425],[-1.20,.326,.435],[-.92,.300,.470],[-.50,.262,.520],[0,.226,.548],[.20,.232,.548],[.66,.272,.515],[.78,.292,.488],[1.05,.398,.392],[1.29,.440,.290],[1.55,.312,.200],[1.80,.198,.096],[1.86,.190,.050]],
    edge:[[-1.80,.148,.400],[-1.37,.335,.375],[-1.20,.328,.385],[-.92,.300,.415],[-.50,.262,.460],[0,.226,.482],[.20,.232,.480],[.66,.270,.450],[.78,.288,.430],[1.05,.390,.362],[1.29,.432,.268],[1.55,.309,.186],[1.80,.205,.091],[1.86,.194,.047]],
    floor:[[-1.80,.146,.355],[-1.66,.180,.335],[-1.36,.230,.325],[-1.20,.238,.345],[-1.00,.232,.375],[-.78,.160,.400],[-.55,.085,.415],[0,.070,.420],[.55,.078,.385],[.80,.120,.350],[.95,.220,.330],[1.05,.372,.335],[1.29,.420,.256],[1.55,.309,.176],[1.80,.213,.085],[1.86,.198,.044]],
    foot:[[-1.80,.146,.300],[-1.66,.182,.280],[-1.36,.234,.200],[-1.20,.244,.200],[-1.00,.240,.215],[-.78,.170,.235],[-.55,.095,.250],[0,.075,.245],[.55,.083,.250],[.80,.130,.260],[.95,.235,.275],[1.05,.378,.300],[1.29,.428,.240],[1.55,.324,.164],[1.80,.224,.078],[1.86,.203,.040]],
    side:[[-1.80,.147,.200],[-1.66,.184,.170],[-1.36,.238,.120],[-1.25,.252,.125],[-1.00,.285,.150],[-.78,.325,.170],[-.55,.365,.180],[-.25,.360,.190],[0,.340,.195],[.30,.395,.200],[.60,.455,.212],[.80,.475,.215],[1.05,.515,.205],[1.25,.515,.185],[1.395,.487,.160],[1.60,.385,.112],[1.80,.254,.060],[1.86,.212,.032]],
    crown:[[-1.80,.148,0],[-1.66,.185,0],[-1.36,.239,0],[-1.25,.257,0],[-1.00,.302,0],[-.78,.342,0],[-.55,.382,0],[-.25,.375,0],[0,.350,0],[.30,.420,0],[.60,.500,0],[1.05,.560,0],[1.25,.545,0],[1.395,.505,0],[1.60,.395,0],[1.80,.265,0],[1.86,.220,0]]
  };
  const HALF=[[-1.80,.555],[-1.60,.580],[-1,.595],[.2,.595],[.7,.535],[1.15,.402],[1.55,.232],[1.78,.122],[1.86,.056]];
  const RISE=[[-1.80,.185],[-.5,.190],[.4,.170],[1,.120],[1.45,.050],[1.70,.002],[1.86,-.040]];
  function deckLines(){
    const L=lines(),half=fair(HALF),rise=fair(RISE),rail=x=>L.chineY(x)+rise(x),out={half,rail};
    // The bow follows the stem the simulation has, wherever that ends.
    const tip=rail(1.86)-.17,lift=x=>tip*smooth(1.2,1.86,x);
    for(const [name,list] of Object.entries(DECK)){
      // The coloured band is cut in flat facets; the rest is moulded.
      const cut=name==='shoulder'||name==='edge',raw=(cut?straight:fair)(list.map(q=>[q[0],q[1]])),y=cut?x=>(raw(x-.05)+2*raw(x)+raw(x+.05))/4:raw,z=fair(list.map(q=>[q[0],q[2]]));out[name]=x=>[x,y(x)+lift(x),z(x)];}
    out.section=x=>{const h=half(x),r=rail(x);return [[x,r-.016,Math.max(.004,h-.020)],[x,r-.016,h],[x,r+.012,h+.003],out.shoulder(x),out.edge(x),out.floor(x),out.foot(x),out.side(x),out.crown(x)];};
    return out;
  }
  const DECK_ROUND=[0,.006,.012,.034,.028,.030,.034,.045,0];

  /* A skin over a row of sections. Each section is a list of corners from the
     outside in, and each corner is rounded off by its own radius. Between two
     corners lies one strip that can have its own colour and material. */
  class Skin{
    constructor(T,sections,round){
      this.T=T;this.sections=sections;const n=sections[0].length,rows=sections.length,P=[];this.n=n;this.rows=rows;this.columns=3*n-4;
      const towards=(a,b,r)=>{const d=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],l=Math.hypot(...d)||1,t=Math.min(r/l,.46);return a.map((q,k)=>q+d[k]*t);};
      for(const s of sections)for(let j=0;j<n;j++){
        if(j===0||j===n-1){P.push(s[j]);continue;}
        const r=round[j]||.002,q=s[j],a=towards(q,s[j-1],r),b=towards(q,s[j+1],r);P.push(a,q.map((c,k)=>.25*a[k]+.5*c+.25*b[k]),b);}
      const N=P.map(()=>[0,0,0]),w=this.columns,face=(a,b,c)=>{const A=P[a],B=P[b],C=P[c],u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],q=[C[0]-A[0],C[1]-A[1],C[2]-A[2]],m=[u[1]*q[2]-u[2]*q[1],u[2]*q[0]-u[0]*q[2],u[0]*q[1]-u[1]*q[0]];
        for(const i of [a,b,c])for(let k=0;k<3;k++)N[i][k]+=m[k];};
      for(let i=0;i<rows-1;i++)for(let j=0;j<w-1;j++){const a=i*w+j;face(a,a+w,a+1);face(a+1,a+w,a+w+1);}
      // On the middle line both halves share one normal.
      for(let i=0;i<rows;i++)for(const j of [0,w-1])if(Math.abs(P[i*w+j][2])<1e-6)N[i*w+j][2]=0;
      for(const q of N){const l=Math.hypot(...q)||1;q[0]/=l;q[1]/=l;q[2]/=l;}
      this.P=P;this.N=N;
    }
    // Lays strip j on both sides, between two rows. Sections that run aft are
    // laid the other way round.
    strip(kit,j,color,{from=0,to=this.rows-1,aft=false}={}){
      if(to<=from)return;const T=this.T,w=this.columns,a=j===0?0:3*j-1,b=j===this.n-2?w-1:3*j+2,m=b-a+1,turn=aft?-1:1;
      for(const side of [-1,1]){const position=[],normal=[],index=[];
        for(let i=from;i<=to;i++)for(let k=a;k<=b;k++){const p=this.P[i*w+k],n=this.N[i*w+k];position.push(p[0],p[1],p[2]*side);normal.push(n[0]*turn,n[1]*turn,n[2]*side*turn);}
        for(let i=0;i<to-from;i++)for(let k=0;k<m-1;k++){const q=i*m+k;if((side>0)!==aft)index.push(q,q+m,q+1,q+1,q+m,q+m+1);else index.push(q,q+1,q+m,q+1,q+m+1,q+m);}
        const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setIndex(index);kit.add(g,color);}
    }
    // Rows whose section lies between two places along the craft.
    span(from,to){const x=this.sections.map(s=>s[0][0]);let b=x.length-1;while(b>0&&x[b]>to+1e-6)b--;return {from:Math.max(0,x.findIndex(v=>v>=from-1e-6)),to:b};}
  }
  // Sections drawn through a few given ones: rows of [t,[corners]].
  function through(rows,steps){
    const curves=rows[0][1].map((_,j)=>[0,1,2].map(k=>fair(rows.map(q=>[q[0],q[1][j][k]]))));
    return range(rows[0][0],rows.at(-1)[0],steps).map(t=>curves.map(c=>c.map(f=>f(t))));
  }
  // The same for a body cut in flat facets: each given section but the first and
  // the last becomes two, a little apart, so its edge catches light.
  function facets(rows,cut=.007){
    const near=(a,b)=>a.map((p,j)=>{const l=Math.hypot(...p.map((v,k)=>b[j][k]-v))||1;return p.map((v,k)=>mix(v,b[j][k],Math.min(.4,cut/l)));});
    return rows.flatMap((q,i)=>i&&i<rows.length-1?[near(q,rows[i-1]),near(q,rows[i+1])]:[q]);
  }
  const cross=(a,b)=>{const m=[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],l=Math.hypot(...m)||1;return m.map(v=>v/l);},less=(a,b)=>a.map((v,k)=>v-b[k]);
  // A thin piece laid on a surface at(x,v), raised a little, on both sides.
  function overlay(kit,at,xs,low,high,color,{raise=.004,steps=3,shade=null}={}){
    const T=kit.T,point=(x,k)=>at(x,mix(low(x),high(x),k)),normal=(x,k)=>cross(less(point(x+.004,k),point(x-.004,k)),less(point(x,Math.min(1,k+.03)),point(x,Math.max(0,k-.03))));
    const grid=xs.map(x=>range(0,1,steps).map(k=>{const p=point(x,k),m=normal(x,k);return {p:p.map((v,i)=>v+m[i]*raise),m};}));
    for(const side of [-1,1])for(let j=0;j<steps;j++){
      const position=[],normals=[],index=[];
      for(const row of grid)for(const q of [row[j],row[j+1]]){position.push(q.p[0],q.p[1],q.p[2]*side);normals.push(q.m[0],q.m[1],q.m[2]*side);}
      for(let i=0;i<xs.length-1;i++){const a=i*2;if(side>0)index.push(a,a+2,a+1,a+1,a+2,a+3);else index.push(a,a+1,a+2,a+1,a+3,a+2);}
      const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(index);kit.add(g,shade?shade(j):color);
    }
    return grid;
  }
  // A flat piece with thickness: one face, the same outline moved, and the edge
  // between them. The points run anticlockwise seen from outside the face.
  function slab(kit,face,back,color){
    const T=kit.T,put=points=>{const g=new T.BufferGeometry(),p=[];for(let i=1;i<points.length-1;i++)p.push(...points[0],...points[i],...points[i+1]);g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();kit.add(g,color);};
    put(face);put(back.slice().reverse());face.forEach((p,i)=>{const k=(i+1)%face.length;put([p,back[i],back[k],face[k]]);});
  }
  // Rings of the same number of points joined by flat facets.
  const wall=(kit,a,b,color)=>a.forEach((p,i)=>{const k=(i+1)%a.length;kit.quad(p,a[k],b[k],b[i],color);});
  const across=(side,points)=>{const q=points.map(p=>[p[0],p[1],p[2]*side]);return side>0?q:q.reverse();};

  function sweep(kit,rows,color,flip){
    const T=kit.T,n=rows[0].length,position=rows.flat(2),index=[],tri=(a,b,c)=>index.push(a,flip?c:b,flip?b:c);
    for(let i=0;i<rows.length-1;i++)for(let j=0;j<n-1;j++){const a=i*n+j,b=a+n;tri(a,b,a+1);tri(a+1,b,b+1);}
    for(let j=1;j<n-1;j++){tri(0,j,j+1);const e=(rows.length-1)*n;tri(e,e+j+1,e+j);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,color);
  }

  // The bottom as the simulation reads it, with two spray rails on each side.
  function shell(scene){
    const T=scene.T,L=lines(),D=deckLines(),kit=new global.SailingBoatDetails.Kit(T),tuck=x=>D.rail(x)-.014;let end=L.stem;while(L.keel(end)>tuck(end)-.004)end-=.005;
    // Ahead of there the nose of the deck closes over the stem.
    const xs=[...range(L.transom,.6,24),...range(.68,1.5,13),...range(1.54,end,7)],section=x=>{const k=L.keel(x),c=Math.min(L.chineY(x),tuck(x)-.002),w=L.chineZ(x),up=z=>k+(c-k)*z/Math.max(.02,w),fade=smooth(1.5,.9,x),h=Math.max(w+.004,D.half(x)-.018),r=tuck(x)+.001,out=[[x,k,0]];
      for(const t of [.40,.72]){const z=t*w,b=.024*fade+.001;out.push([x,up(z)-.0005,z],[x,up(z)-.005*fade,z+b],[x,up(z+b+.003),z+b+.003]);}
      out.push([x,c,w],[x,c+.004,w+.010*fade+.001],[x,mix(c,r,.45),mix(w,h,.62)],[x,r,h]);return out;};
    const skin=new Skin(T,xs.map(section),[0,.004,.004,.003,.004,.004,.003,.005,.006,.05,0]);
    for(let j=0;j<skin.n-1;j++)skin.strip(kit,j,j<7?'#16191b':GEL);
    // The transom.
    const edge=section(L.transom),ring=[...edge.map(q=>[-q[2],q[1]]).reverse(),...edge.slice(1).map(q=>[q[2],q[1]])],p=[];
    ring.forEach((a,i)=>{const b=ring[(i+1)%ring.length];p.push(L.transom,.02,0,L.transom,b[1],b[0],L.transom,a[1],a[0]);});
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();kit.add(g,'#101314');
    const mesh=kit.build(new T.MeshPhysicalMaterial({vertexColors:true,roughness:.30,clearcoat:.6,clearcoatRoughness:.12,envMapIntensity:.7,side:T.DoubleSide}));mesh.name='jetski-hull';scene.hull.add(mesh);return mesh;
  }

  // The deck from the rail inwards, with the wells for the feet.
  const DECK_X=[...range(-1.80,-1.41,7),-1.382,-1.358,...range(-1.31,-.56,14),...range(-.50,.62,14),.66,.70,.74,.78,...range(.82,1.04,6),1.06,...range(1.10,1.25,4),1.278,1.302,...range(1.35,1.75,8),1.79,1.81,1.84,1.86];
  function deck(T,D,gloss){
    const end=D.section(1.86),low=end[1][1],tip=end.map(([x,y,z])=>[x+.012,mix(low+.022,y,.62),z*.66]),skin=new Skin(T,[...DECK_X.map(D.section),tip],DECK_ROUND),stern=skin.span(-1.80,-1.68),rest={from:stern.to,to:skin.rows-1},well=skin.span(-1.80,.95),panel=skin.span(-1.80,1.79);
    for(const j of [0,1]){skin.strip(gloss,j,ORANGE,panel);skin.strip(gloss,j,WHITE,{from:panel.to});}
    // The nose ahead of the coloured panel is white.
    for(const j of [2,3]){skin.strip(gloss,j,ORANGE,panel);skin.strip(gloss,j,WHITE,{from:panel.to});}
    skin.strip(gloss,4,ORANGE,well);skin.strip(gloss,4,WHITE,{from:well.to});
    for(const j of [5,6,7]){skin.strip(gloss,j,ORANGE,stern);skin.strip(gloss,j,WHITE,rest);}
    // Under the nose, ahead of the stem.
    for(let i=0;i<DECK_X.length;i++)if(DECK_X[i]>=1.62){const [p,q]=[D.section(DECK_X[i])[0],DECK_X[i+1]?D.section(DECK_X[i+1])[0]:tip[1]];for(const side of [-1,1])gloss.quad(...across(side,[[p[0],p[1],0],[q[0],q[1],0],q,p]),WHITE);}
    // The edge over the transom, and the blunt end of the nose.
    for(const [row,color] of [[D.section(-1.80),ORANGE],[tip,WHITE]]){const x=row[0][0],y=row[1][1];
      for(const side of [-1,1])for(let j=2;j<row.length-1;j++){const [,h,z]=row[j],[,i,v]=row[j+1],q=across(side,[[x,i,v],[x,h,z],[x,y,z],[x,y,v]]);gloss.quad(...(x>0?q:q.reverse()),color);}}
  }
  const between=(D,j)=>(x,v)=>{const s=D.section(x);return s[j].map((q,k)=>mix(q,s[j+1][k],v));};

  /* The hood: a body round the tank, a wedge on each side ahead of the knees,
     and a dark cover from the nose to the seat. All of it is given from the bow
     aft, and from the outside in. */
  const TANK=[
    [0,  [[.940,.470,.200],[.940,.580,.200],[.940,.670,.130],[.940,.700,.090]]],
    [.40,[[.680,.450,.216],[.670,.560,.222],[.640,.694,.146],[.620,.732,.086]]],
    [.72,[[.490,.415,.226],[.500,.535,.222],[.485,.664,.134],[.460,.716,.080]]],
    [1,  [[.300,.380,.214],[.345,.470,.194],[.385,.565,.130],[.365,.654,.072]]]];
  const CHEEK=[
    [[1.262,.505,.150],[1.262,.516,.184],[1.262,.523,.192],[1.262,.538,.178]],
    [[1.050,.520,.180],[1.050,.530,.238],[1.050,.566,.262],[1.100,.622,.167]],
    [[.815,.400,.190],[.815,.385,.272],[.800,.462,.316],[.860,.682,.147]],
    [[.765,.420,.190],[.755,.402,.258],[.735,.478,.298],[.655,.725,.121]]];
  const COVER=[
    [0,  [[1.330,.495,.172],[1.372,.505,.090],[1.402,.506,0]]],
    [.12,[[1.300,.520,.182],[1.300,.566,.105],[1.315,.574,0]]],
    [.30,[[1.180,.597,.174],[1.170,.645,.112],[1.170,.658,0]]],
    [.55,[[.990,.656,.158],[.980,.702,.112],[.980,.714,0]]],
    [.75,[[.800,.696,.142],[.790,.730,.108],[.790,.738,0]]],
    [.92,[[.670,.722,.124],[.665,.742,.094],[.665,.747,0]]],
    [1,  [[.610,.731,.099],[.610,.744,.078],[.610,.747,0]]]];
  const TONGUE=[
    [0,  [[.680,.728,.104],[.680,.748,.086],[.680,.754,0]]],
    [.35,[[.520,.722,.094],[.520,.738,.077],[.520,.744,0]]],
    [.62,[[.420,.688,.078],[.420,.702,.064],[.420,.708,0]]],
    [.82,[[.345,.628,.066],[.340,.641,.052],[.338,.646,0]]],
    [1,  [[.292,.562,.042],[.280,.566,.030],[.262,.560,0]]]];
  function hood(T,gloss,carbon){
    let skin=new Skin(T,through(TANK,20),[0,.034,.040,0]);for(const j of [0,1,2])skin.strip(gloss,j,ORANGE,{aft:true});
    skin=new Skin(T,facets(CHEEK,.022),[0,.022,.024,0]);for(const j of [0,1,2])skin.strip(gloss,j,ORANGE,{aft:true});
    // The end of the wedge, turned towards the knee.
    const [,c,b,a]=CHEEK.at(-1),[p,q,r]=[[.650,.700,.110],[.690,.520,.190],[.700,.420,.200]];
    for(const side of [-1,1])for(const face of [[a,b,q,p],[b,c,r,q]])gloss.quad(...across(side,face),ORANGE);
    // The cover lies on top of the paint, with an edge that turns down to it.
    const laid=(list,steps,lift)=>through(list,steps).map(([e,...rest])=>[[e[0],e[1]-.018,e[2]+.005],...[e,...rest].map(p=>[p[0],p[1]+lift,p[2]])]);
    skin=new Skin(T,laid(COVER,26,.004),[0,.005,.030,0]);for(const j of [0,1,2])skin.strip(carbon,j,CARBON,{aft:true});
    skin=new Skin(T,laid(TONGUE,18,.006),[0,.005,.014,0]);for(const j of [0,1,2])skin.strip(carbon,j,CARBON,{aft:true});
  }

  /* The seat: dark cloth on top and along the foot, a pale panel between, and
     the wedge under the tail that ends in the hand hold. */
  const SEAT=[
    [-.80,[[-.780,.535,.100],[-.795,.560,.112],[-.800,.576,.104],[-.805,.586,.080],[-.812,.590,0]]],
    [-.72,[[-.720,.488,.168],[-.720,.534,.176],[-.720,.580,.156],[-.720,.598,.130],[-.720,.606,0]]],
    [-.55,[[-.550,.420,.200],[-.550,.468,.210],[-.550,.574,.180],[-.550,.592,.156],[-.550,.601,0]]],
    [-.35,[[-.350,.350,.215],[-.350,.410,.222],[-.350,.556,.190],[-.350,.576,.164],[-.350,.585,0]]],
    [-.20,[[-.200,.318,.222],[-.200,.385,.226],[-.200,.522,.194],[-.200,.546,.160],[-.200,.556,0]]],
    [-.07,[[-.070,.300,.226],[-.070,.382,.226],[-.070,.448,.206],[-.070,.492,.148],[-.070,.502,0]]],
    [.06, [[.060,.332,.226],[.060,.394,.224],[.060,.436,.204],[.060,.480,.134],[.060,.490,0]]],
    [.20, [[.200,.366,.226],[.200,.416,.219],[.200,.468,.190],[.200,.510,.124],[.200,.518,0]]],
    [.30, [[.300,.386,.222],[.300,.462,.208],[.300,.528,.166],[.300,.566,.110],[.300,.572,0]]],
    [.37, [[.340,.394,.214],[.350,.490,.195],[.360,.560,.146],[.365,.600,.100],[.365,.606,0]]],
    [.47, [[.470,.420,.186],[.470,.520,.170],[.470,.600,.120],[.470,.640,.080],[.470,.650,0]]]];
  const TAIL=[
    [[-.080,.292,.222],[-.080,.294,.229],[-.080,.296,.224],[-.080,.300,.200]],
    [[-.250,.326,.222],[-.200,.352,.248],[-.165,.386,.233],[-.165,.393,.200]],
    [[-.735,.500,.176],[-.765,.556,.206],[-.725,.574,.183],[-.725,.580,.150]],
    [[-.790,.540,.146],[-.830,.580,.166],[-.805,.589,.150],[-.800,.592,.110]]];
  // Height of the deck at a place on it.
  const crown=(D,x,z)=>{const s=D.section(Math.max(-1.80,x)),i=z>=s[3][2]?2:z>=s[4][2]?3:z>=s[5][2]?4:z>=s[6][2]?5:z>=s[7][2]?6:7,t=clamp((z-s[i+1][2])/Math.max(.001,s[i][2]-s[i+1][2]),0,1);return mix(s[i+1][1],s[i][1],t);};
  function seat(T,D,kit,gloss,carbon){
    // The top is domed, and sewn in panels.
    const domed=rows=>rows.map(q=>{const e=q[3],c=q[4];return [...q.slice(0,4),[e[0],mix(e[1],c[1],.7)+.011,e[2]*.55],c];});
    const skin=new Skin(T,domed(through(SEAT,30)),[0,.030,.026,.050,.060,0]);skin.strip(kit,0,VINYL);skin.strip(gloss,1,WHITE);skin.strip(kit,2,VINYL);skin.strip(kit,3,'#25282a');skin.strip(kit,4,'#25282a');
    // A pale seam where the top is sewn to the side, and one along the foot.
    const seam=domed(through(SEAT,30));for(const side of [-1,1])for(const [j,r,color] of [[3,.0026,'#c4c7c5'],[1,.0022,'#8f9496']])pipe(kit,seam.map(q=>[q[j][0],q[j][1]+.003,(q[j][2]+.004)*side]),r,color,{sides:4,steps:0,caps:false});
    // Three places: a welt across the saddle where each begins.
    for(const at of [.13,.46,.72]){const q=seam[Math.round(at*30)],half=[q[2],q[3],q[4],q[5]].map((p,i)=>[p[0],p[1]+(i?.0015:0),p[2]+(i?0:.004)]);
      pipe(kit,[...half.map(p=>[p[0],p[1],-p[2]]),...half.slice(0,-1).reverse()],.0042,'#0c0d0e',{sides:5,steps:0,caps:false});}
    const tail=new Skin(T,facets(TAIL,.018),[0,.018,.015,0]);for(const j of [0,1,2])tail.strip(gloss,j,ORANGE,{aft:true});
    // Under the tail: dark facets that run in to the body, and the hold.
    const under=TAIL.map(s=>s[0]).slice(1),inside=(p,k)=>[p[0]+.055*(1-k),p[1]-.020*(1-k),p[2]*k];
    for(const side of [-1,1])for(let i=0;i<under.length-1;i++){const a=under[i],b=under[i+1];for(const [k,j,color] of [[1,.62,DARK],[.62,0,'#191c1e']])gloss.quad(...across(side,[inside(a,k),inside(b,k),inside(b,j),inside(a,j)]),color);}
    gloss.quad([-.815,.588,-.12],[-.790,.540,-.146],[-.790,.540,.146],[-.815,.588,.12],DARK);
    // The moulding under the tail: a sloping panel, a deep pocket on each side of
    // it, a lip on the deck, and the two ends of the hold with a bar between them.
    const on=(x,z,h)=>[x,crown(D,x,z)+h,z],T0=[-.715,.490,0],T1=[-.725,.494,.100],M0=[-.638,.415,0],M1=[-.645,.415,.064],B0=on(-.600,0,.012),B1=on(-.600,.074,.012),K1=[-.560,.462,.122],K2=on(-.530,.122,.012),K3=[-.470,.412,.190],K4=on(-.480,.152,.012);
    for(const side of [-1,1]){
      const wall=(points,color)=>gloss.quad(...across(side,points),color);
      wall([T0,M0,M1,T1],'#3d4246');wall([M0,B0,B1,M1],DARK);wall([T1,M1,K2,K1],DARK);wall([M1,B1,K2,K2],DARK);wall([K1,K2,K4,K3],'#0b0c0d');
      const lip=[[-.600,0],[-.600,.074],[-.560,.126],[-.480,.150]],rim=[[-.640,0],[-.640,.088],[-.585,.148],[-.490,.172]];
      for(let i=0;i<3;i++){const [a,b,c,d]=[lip[i],lip[i+1],rim[i],rim[i+1]];for(const points of [[on(...a,.014),on(...c,.014),on(...d,.014),on(...b,.014)],[on(...c,.014),on(...c,-.004),on(...d,-.004),on(...d,.014)]])carbon.quad(...across(side,points),CARBON);}
      const end=(y,k)=>[[-.750,.094],[-.848,.106],[-.858,.134],[-.812,.166],[-.735,.176]].map(([x,z])=>[x+k,y,z]),low=across(side,end(.522,.014)),top=across(side,end(.560,0));slab(carbon,top,low,CARBON);
    }
    soft(kit,-.792,.541,0,.024,.020,.205,RUBBER,{r:.006});
  }

  // Mats, sills, the grab rail and everything bolted to the hull.
  function trim(T,D,kit,metal,carbon){
    const L=lines(),shade=j=>j%2?RIB:MAT,well=between(D,5),one=()=>1,zero=()=>0,ramp=(a,b)=>x=>clamp((x-a)/(b-a),0,1),ribbed={shade,steps:9,raise:.005};
    // Foot wells: two mats with a slanting gap between them.
    overlay(kit,well,range(-.62,.10,14),x=>.90-.80*ramp(-.62,-.50)(x),x=>.90-.80*ramp(-.10,.10)(x),MAT,ribbed);
    overlay(kit,well,range(-.06,.90,18),x=>.94-.84*ramp(-.06,.14)(x),()=>.90,MAT,ribbed);
    // Beside the body aft, and on the platform.
    overlay(kit,well,range(-1.20,-.92,6),()=>.12,()=>.88,MAT,ribbed);
    overlay(kit,between(D,7),range(-1.76,-1.46,6),zero,one,MAT,{...ribbed,steps:7});overlay(kit,between(D,6),range(-1.76,-1.46,6),()=>.30,one,MAT,{...ribbed,steps:3});
    // The seam of the hatch the seat stands on, and two dark flashes aft.
    const flank=between(D,6),high=(x,y)=>{const a=flank(x,0)[1],b=flank(x,1)[1];return clamp((y-a)/(b-a),0,1);};
    overlay(kit,flank,range(0,.30,6),x=>high(x,mix(.250,.384,x/.30))-.010,x=>high(x,mix(.250,.384,x/.30))+.010,'#6f7778',{raise:.0025,steps:1});
    overlay(kit,flank,[-1.17,...range(-1.13,-.58,5)],()=>.30,x=>x<-1.15?.31:.30+.26*(-.58-x)/.55,DARK,{raise:.003,steps:1});overlay(kit,flank,[-1.10,...range(-1.05,-.72,4)],()=>.66,x=>x<-1.08?.67:.66+.18*(-.72-x)/.33,DARK,{raise:.003,steps:1});
    // Sills under the knees, in the same weave as the hood.
    const sill=[.075,...range(.12,.74,14),.775];
    const outer=overlay(carbon,between(D,2),sill,x=>x<.21?mix(.96,.24,ramp(.07,.21)(x)):mix(.24,.96,ramp(.66,.78)(x)),one,CARBON,{raise:.006,steps:2});
    const inner=overlay(carbon,between(D,3),sill,zero,x=>.60*Math.min(ramp(.05,.21)(x),ramp(.80,.66)(x)),CARBON,{raise:.006,steps:1});
    for(let i=0;i<sill.length-1;i++)for(const side of [-1,1])carbon.quad(...across(side,[outer[i].at(-1).p,outer[i+1].at(-1).p,inner[i+1][0].p,inner[i][0].p]),CARBON);
    // The rail across the stern, on two struts.
    pipe(kit,range(-1,1,16).map(t=>[-1.365+.115*t*t,.352-.006*t*t,.375*t]),.021,GEL,{sides:8,steps:0});
    pipe(kit,range(-.55,.55,8).map(t=>[-1.365+.115*t*t,.352-.006*t*t,.375*t]),.0245,RUBBER,{sides:8,steps:0});
    for(const side of [-1,1]){
      const strut=z=>[[-1.43,.226,z-.022],[-1.37,.236,z-.022],[-1.34,.345,z+.006],[-1.39,.345,z+.006]],back=strut(.112).map(p=>[p[0],p[1],p[2]*side]);slab(kit,across(side,strut(.142)),side>0?back:back.reverse(),DARK);
      soft(kit,-1.30,.312,side*.300,.09,.035,.10,DARK,{r:.012});
    }
    // Dark strip across the stern under the coloured edge.
    const y=D.rail(-1.80)-.016;for(const side of [-1,1])for(const [a,b,c,d] of [[-1.775,-.055,-1.802,.002],[-1.759,-.062,-1.775,-.055]])carbon.quad(...across(side,[[c,y+d,0],[a,y+b,0],[a,y+b,.372],[c,y+d,.372]]),CARBON);
    // How far out the hull side is at a height above the chine.
    const side_=(x,h)=>{const c=L.chineY(x),w=L.chineZ(x),r=D.rail(x)-.012;return mix(w,D.half(x)-.018,clamp((h-c)/(r-c),-.35,1));};
    for(const side of [-1,1]){
      const both=points=>points.map(p=>[p[0],p[1],p[2]*side]),plate=(kit,face,back,color)=>slab(kit,side>0?both(face):both(face).reverse(),side>0?both(back):both(back).reverse(),color);
      // Corner boxes with the two exhaust pipes under them.
      const xs=range(-1.812,-1.625,5),zs=range(0,1,5),lid=xs.map((x,i)=>zs.map(k=>{const z=mix(mix(.372,.415,i/5),mix(.535,.505,i/5),k);return [x,crown(D,x,z)+.011-(i===5||k===0||k===1?.008:0),z];})),face_=(a,b,c,d)=>carbon.quad(...across(side,[a,b,c,d]),CARBON);
      for(let i=0;i<5;i++)for(let j=0;j<5;j++)face_(lid[i][j],lid[i][j+1],lid[i+1][j+1],lid[i+1][j]);
      const drop=p=>[p[0]+.012,y-.075,p[2]];for(let j=0;j<5;j++)face_(drop(lid[0][j]),drop(lid[0][j+1]),lid[0][j+1],lid[0][j]);
      for(let i=0;i<2;i++)face_(drop(lid[i][5]),[lid[i+1][5][0],y-.030-.02*i,lid[i+1][5][2]],lid[i+1][5],lid[i][5]);
      for(const z of [.418,.492]){const x=-1.822,h=y-.040,q=side*z;
        metal.place(new T.CylinderGeometry(.035,.035,.070,16,1,true),STEEL,x,h,q,0,0,Math.PI/2);kit.place(new T.CylinderGeometry(.031,.031,.068,16,1,true).scale(-1,1,1),'#0b0c0d',x,h,q,0,0,Math.PI/2);
        metal.place(new T.TorusGeometry(.033,.0042,6,16),'#eef2f3',x-.035,h,q,0,Math.PI/2,0);kit.place(new T.CylinderGeometry(.032,.032,.004,18),'#050606',x+.022,h,q,0,0,Math.PI/2);}
      // The sponson outside the chine aft: a rounded blade held by four bolts.
      const out=x=>side_(x,.06)+.030,upper=straight([[-1.575,-.075],[-1.43,.084],[-.90,.086]]),lower=straight([[-1.575,-.122],[-1.42,-.130],[-1.02,-.062],[-.90,.078]]);
      sweep(kit,range(-1.575,-.90,14).map((x,i)=>{const h=upper(x),l=lower(x),m=(h+l)/2,z=out(x),k=i===0||i===14?.35:1;
        return [[x,h,z-.014],[x,h-.006,z+.022*k],[x,mix(m,h,.25),z+.034*k],[x,mix(m,l,.25),z+.034*k],[x,l+.006,z+.022*k],[x,l,z-.014]].map(p=>[p[0],p[1],p[2]*side]);}),'#2b3134',side<0);
      pipe(kit,[[-.74,.074],[-.90,.078],[-1.02,-.056],[-1.20,-.092],[-1.42,-.124]].map(([x,h])=>[x,h,side*(out(x)+.018)]),.009,RUBBER,{sides:6,steps:3,round:.05});
      for(const x of [-1.02,-1.14,-1.26,-1.38])metal.ball(x,.032,side*(out(x)+.033),.011,.011,.006,STEEL,6);
      // An eye for a line, and the drain.
      soft(kit,-1.806,.040,side*.27,.014,.050,.062,DARK,{r:.006,seg:3});metal.place(new T.TorusGeometry(.019,.0055,6,12),STEEL,-1.822,.034,side*.27);kit.place(new T.CylinderGeometry(.014,.016,.016,10),'#2b2f31',-.62,.085,side*(side_(-.62,.085)+.004),Math.PI/2);
    }
    const eye=mix(L.keel(1.70),L.chineY(1.70),.55);soft(kit,1.694,eye,0,.030,.062,.052,DARK,{r:.012,seg:3});metal.place(new T.TorusGeometry(.022,.0062,7,14),STEEL,1.713,eye,0,0,0,0,1.2,1,1);
    // The boarding step, folded down on its two hinges under the stern.
    for(const z of [-.215,-.065]){soft(kit,-1.812,.085,z,.032,.040,.030,DARK,{r:.008,seg:3});metal.ball(-1.830,.085,z,.006,.009,.009,STEEL,6);}
    pipe(metal,[[-1.822,.085,-.215],[-1.868,.000,-.215],[-1.868,.000,-.065],[-1.822,.085,-.065]],.010,ALLOY,{sides:7,round:.035,steps:3,caps:false});
    soft(kit,-1.868,.004,-.140,.052,.022,.130,RUBBER,{r:.009,seg:3});for(const z of [-.18,-.14,-.10])soft(kit,-1.868,.017,z,.044,.006,.012,RIB,{r:.003,seg:3});
    // The rubber strip where the deck meets the hull, round the stern too.
    const bond=[-1.80,...range(-1.60,1.20,16),...range(1.30,1.86,7)].map(x=>D.section(x)[2]);
    for(const side of [-1,1])pipe(kit,bond.map(p=>[p[0],p[1]-.004,(p[2]+.002)*side]),.0125,RUBBER,{sides:6,steps:0});
    pipe(kit,[-1,1].map(side=>{const p=bond[0];return [p[0]-.002,p[1]-.004,p[2]*side];}),.0125,RUBBER,{sides:6,caps:false});
    // Inlet with its grate, ride plate, and the end of the pump.
    const inlet=L.keel(-1.05);kit.box(-1.05,inlet+.012,0,.42,.012,.150,'#060707');for(let i=-3;i<=3;i++)pipe(metal,[[-1.26,inlet+.008,i*.020],[-1.20,inlet-.002,i*.020],[-.90,inlet-.002,i*.020],[-.84,inlet+.008,i*.020]],.0045,ALLOY,{sides:5,steps:0,caps:false});for(const x of [-1.27,-.83])soft(kit,x,inlet+.006,0,.040,.014,.170,'#2a2e30',{r:.006,seg:3});
    soft(kit,-1.555,-.262,0,.46,.014,.300,'#2a2e30',{r:.006});for(const side of [-1,1]){kit.box(-1.555,-.236,side*.146,.44,.045,.010,'#1c1f20');for(const x of [-1.36,-1.56,-1.74])metal.drum(x,-.2705,side*.115,.007,.003,STEEL);}
    kit.place(new T.CylinderGeometry(.088,.098,.10,24),'#3a4043',-1.775,-.13,0,0,0,Math.PI/2);metal.place(new T.CylinderGeometry(.072,.086,.07,24,1,true),'#aab1b3',-1.80,-.13,0,0,0,Math.PI/2);
    for(let i=0;i<6;i++){const a=i*Math.PI/3;metal.ball(-1.826,-.13+.082*Math.sin(a),.082*Math.cos(a),.007,.007,.007,STEEL,6);}
  }

  // A mirror on each side of the hood, on a short stalk.
  function mirrors(T,kit,gloss,metal){
    for(const side of [-1,1]){
      pipe(kit,[[.93,.625,side*.155],[.890,.682,side*.225],[.868,.706,side*.285]],.019,DARK,{sides:7,round:.04,steps:3,caps:false});
      // A rounded wing of a housing, its glass facing aft and a little in.
      const m=new T.Matrix4().makeRotationY(-side*.30).setPosition(.864,.718,side*.335),put=(k,g,color)=>k.add(g,color,m);
      put(gloss,new T.SphereGeometry(1,16,10,0,Math.PI*2,0,Math.PI).rotateZ(-Math.PI/2).scale(.052,.043,.098),DARK);
      put(kit,new T.TorusGeometry(1,.09,4,20).rotateY(Math.PI/2).scale(.010,.033,.080).translate(-.044,0,0),RUBBER);
      put(metal,new T.CircleGeometry(1,20).rotateY(-Math.PI/2).scale(1,.033,.080).translate(-.0525,0,0),'#aebcc4');
    }
  }

  // The gauge behind the windscreen: across, up its face, and out to the rider.
  const DASH={x:.832,y:.770,tilt:.72};
  const gauge=(u,v,w)=>{const c=Math.cos(DASH.tilt),s=Math.sin(DASH.tilt);return [DASH.x+v*c-w*s,DASH.y+v*s+w*c,u];};
  function dash(T,kit,gloss,carbon){
    const ring=(k,w)=>[[-.070,-.058],[-.042,-.082],[.042,-.082],[.070,-.058],[.070,.036],[.046,.066],[-.046,.066],[-.070,.036]].map(([u,v])=>gauge(u*k,v*k,w)),foot=ring(1.18,0).map(p=>[p[0]+.055,p[1]-.075,p[2]*1.25]);
    wall(carbon,foot,ring(1.18,0),CARBON);wall(gloss,ring(1.18,0),ring(1.06,.010),ORANGE);wall(gloss,ring(1.06,.010),ring(.93,.006),ORANGE);wall(gloss,ring(.93,.006),ring(.60,-.002),DARK);
    // Starter and key on the tongue, with the cord to the rider's wrist.
    kit.place(new T.CylinderGeometry(.021,.024,.020,18),RUBBER,.500,.754,0,0,0,.18);kit.place(new T.CylinderGeometry(.009,.010,.012,12),'#c8281f',.499,.766,0,0,0,.18);
    soft(kit,.565,.764,0,.055,.026,.050,RUBBER,{r:.010,rz:.06});pipe(kit,[[.570,.775,.022],[.560,.800,.040],[.520,.775,.050],[.480,.752,.034]],.003,'#c8281f',{round:.03,sides:5,caps:false});
  }
  function windscreen(scene,T,kit){
    const glass=new global.SailingBoatDetails.Kit(T),n=8,rows=[[1.215,.634,.118,.040],[1.130,.686,.138,.040],[1.010,.758,.146,.036],[.905,.822,.134,.028],[.884,.834,.106,.016]];
    const at=([x,y,w,bow],t)=>[x-bow*t*t*1.6,y-bow*t*t*.5,w*t],grid=rows.map(r=>range(-1,1,n).map(t=>at(r,t)));
    for(let i=0;i<grid.length-1;i++)for(let j=0;j<n;j++)glass.quad(grid[i][j+1],grid[i][j],grid[i+1][j],grid[i+1][j+1],'#0c1012');
    for(const t of [-1,1])pipe(kit,rows.map(r=>at(r,t)),.0045,RUBBER,{round:.02,sides:6});pipe(kit,range(-1,1,n).map(t=>at(rows.at(-1),t)),.0045,RUBBER,{round:.02,sides:6});
    for(const side of [-1,1])kit.place(new T.CylinderGeometry(.009,.009,.010,10),'#2b2f31',1.12,.694,side*.104,0,0,.4);
    const mesh=glass.build(new T.MeshStandardMaterial({color:'#8d989d',vertexColors:true,transparent:true,opacity:.94,roughness:.08,metalness:.1,envMapIntensity:1.1,side:T.DoubleSide}));mesh.name='jetski-windscreen';scene.hull.add(mesh);
  }

  /* The handlebar, drawn where it stands with the nozzle straight and then put
     on the post it turns about. */
  function bars(scene,T,mats){
    const Kit=global.SailingBoatDetails.Kit,kit=new Kit(T),carbon=new Kit(T),{x,y,z}=HELM.grip,inner=[x+.022,y-.006,.232],outer=[x-.022,y+.006,.392];
    kit.rod([.625,.735,0],[.582,.832,0],.030,DARK,14,.024);soft(kit,.590,.806,0,.096,.074,.130,DARK,{r:.032,rz:HELM.post.lean});
    for(const s of [-1,1])kit.rod([.612,.752,s*.034],[.578,.838,s*.046],.010,DARK,8);
    // The hooded screen in the middle: across, up its face, and out to the rider.
    const at=(a,b,w)=>[.560+.785*b-.620*w,.866+.620*b+.785*w,a],bezel=[[-.096,-.030],[-.078,-.046],[.078,-.046],[.096,-.030],[.096,.022],[.062,.047],[-.062,.047],[-.096,.022],[-.096,-.030]];
    soft(kit,...at(0,0,-.040),.056,.112,.232,DARK,{r:.028,rz:-Math.atan2(.785,.620)});
    pipe(carbon,bezel.map(([a,b])=>at(a,b,-.006)),.012,CARBON,{sides:8,round:.022,steps:3,caps:false});
    const axis=new T.Vector3(0,1,0);
    for(const s of [-1,1]){
      const S=p=>[p[0],p[1],p[2]*s],I=S(inner),O=S(outer),run=new T.Vector3(...O).sub(new T.Vector3(...I)),long=run.length();
      // Padded arms from the screen out to the switches.
      pipe(kit,[[.590,.840,s*.040],[.556,.868,s*.130],I],.0175,'#1f2325',{sides:9,round:.06,caps:false});
      // A rubber grip with a flange, a waist for the palm, ribs and an end weight.
      const shape=[[0,0],[.027,0],[.027,.012],[.019,.020],[.021,.045],[.0185,.058],[.0205,.072],[.018,.085],[.0205,.099],[.0185,.112],[.021,.128],[.019,.152],[.022,.162],[.022,.170],[.017,.180],[0,.182]].map(([r,v])=>new T.Vector2(r,v*long/.170));
      kit.add(new T.LatheGeometry(shape,12),RUBBER,new T.Matrix4().compose(new T.Vector3(...I),new T.Quaternion().setFromUnitVectors(axis,run.normalize()),new T.Vector3(1,1,1)));
      // Switch housing, button, the lever ahead of the grip and its cable.
      soft(kit,.522,.894,s*.222,.062,.052,.050,'#1f2325',{r:.022,ry:s*.27,rz:.5});soft(kit,.505,.920,s*.222,.024,.012,.028,s<0?'#c8281f':ORANGE,{r:.006,ry:s*.27,rz:.62,seg:3});
      pipe(kit,[[.545,.896,s*.220],[.566,.890,s*.250],[.548,.892,s*.300],[.530,.896,s*.352]],.0058,'#2b2f31',{round:.03,sides:6,steps:3});kit.ball(.530,.896,s*.352,.009,.009,.009,'#2b2f31',8);
      pipe(kit,[[.530,.878,s*.214],[.570,.850,s*.170],[.590,.830,s*.080]],.0045,RUBBER,{round:.05,sides:5,steps:3,caps:false});
    }
    const group=new T.Group(),turn=new T.Group();group.position.set(HELM.post.x,HELM.post.y,0);group.rotation.z=HELM.post.lean;group.updateMatrix();group.add(turn);const back=group.matrix.clone().invert();
    const screen=new T.Mesh(face(T,[at(-.070,-.030,-.010),at(.070,-.030,-.010),at(.070,.030,-.010),at(-.070,.030,-.010)],0,.5),mats.screen);
    for(const mesh of [kit.build(mats.paint),weave(T,carbon.build(mats.carbon)),screen]){mesh.geometry.applyMatrix4(back);turn.add(mesh);}
    group.name='jetski-bars';scene.hull.add(group);
    // Where the hands take hold, in the frame that turns.
    return {group,turn,hold:[1,-1].map(s=>new T.Vector3(x-.012,y+.006,s*z).applyMatrix4(back)),along:[1,-1].map(s=>new T.Vector3(outer[0]-inner[0],outer[1]-inner[1],outer[2]-inner[2]).multiplyScalar(s).multiply(new T.Vector3(s,s,-s)).transformDirection(back))};
  }
  // Four corners from the lower left, with a band of the picture of the gauges.
  function face(T,corners,low,high){
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(corners.flat(),3));g.setAttribute('uv',new T.Float32BufferAttribute([0,low,1,low,1,high,0,high],2));g.setIndex([0,1,2,0,2,3]);g.computeVertexNormals();return g;
  }

  // The nozzle that steers the jet, and the bucket that turns it round.
  function drive(scene,T,mats){
    const Kit=global.SailingBoatDetails.Kit,p=scene.model.propulsion.nozzle,trim=new T.Group(),steer=new T.Group(),bucket=new T.Group(),kit=new Kit(T),shell=new Kit(T),wrap=new Kit(T);
    trim.position.set(p.x,p.y,p.z);trim.name='jetski-nozzle';trim.add(steer);
    const ring=(x,r)=>range(0,1,24).slice(0,-1).map(t=>[x,r*Math.sin(t*Math.PI*2),r*Math.cos(t*Math.PI*2)]);
    // A long tapered tube with a bright lip, so it is plain from behind which way
    // it points: aft and to port when she turns to port.
    wall(kit,ring(.030,.082),ring(-.030,.078),'#4a5154');wall(kit,ring(-.030,.078),ring(-.270,.054),'#4a5154');wall(kit,ring(-.270,.054),ring(-.270,.044),ALLOY);wall(kit,ring(-.270,.044),ring(.020,.066),'#0a0b0c');
    for(const s of [-1,1]){kit.place(new T.CylinderGeometry(.013,.013,.022,12),ALLOY,0,s*.084,0);soft(kit,-.030,0,s*.084,.070,.034,.014,'#33393b',{r:.005});}
    kit.rod([.05,.03,.110],[-.05,.02,.092],.006,ALLOY,6);
    kit.place(new T.TorusGeometry(.049,.007,6,18),STEEL,-.270,0,0,0,Math.PI/2,0);
    soft(kit,.000,.010,.098,.040,.030,.022,'#33393b',{r:.008,seg:3});
    for(const s of [-1,1])kit.ball(0,0,s*.098,.009,.009,.006,STEEL,6);
    // A hood on two arms, its folds rounded off, longer than it is wide.
    const fold=[[-.030,.108],[-.168,.122],[-.274,.092],[-.314,.030],[-.302,-.040],[-.246,-.092]],row=(k,z,drop)=>fold.map(([x,y])=>[x*k,y*k-drop,z]),cut=[row(.80,-.128,.024),row(1,-.084,0),row(1,0,0),row(1,.084,0),row(.80,.128,.024)];
    const curved=cut.map(q=>bend(q,.045,3)),across_=curved[0].length,skin=new T.BufferGeometry(),index=[];
    for(let i=0;i<curved.length-1;i++)for(let j=0;j<across_-1;j++){const a=i*across_+j,b=a+across_;index.push(b,a,a+1,b,a+1,b+1);}
    skin.setAttribute('position',new T.Float32BufferAttribute(curved.flat(2),3));skin.setIndex(index);skin.computeVertexNormals();wrap.add(skin,CARBON);
    for(const s of [-1,1]){const edge=[[.026,-.026,.112],[.026,.020,.112],...cut.at(-1)],back=edge.map(q=>[q[0],q[1],(q[2]-.010)*s]);slab(shell,across(s,edge.slice().reverse()),s>0?back.reverse():back,DARK);shell.place(new T.CylinderGeometry(.015,.015,.022,12),ALLOY,.004,0,s*.116,Math.PI/2);}
    bucket.add(shell.build(mats.shell),weave(T,wrap.build(mats.hood)));steer.add(kit.build(mats.paint),bucket);scene.hull.add(trim);return {trim,steer,bucket};
  }

  // Woven cloth under lacquer: one small tile, laid on by place.
  function weave(T,mesh){
    const p=mesh.geometry.attributes.position,uv=new Float32Array(p.count*2),k=1/.018;for(let i=0;i<p.count;i++){const z=Math.abs(p.getZ(i));uv[2*i]=(p.getX(i)+z)*k;uv[2*i+1]=(p.getY(i)-z)*k;}
    mesh.geometry.setAttribute('uv',new T.BufferAttribute(uv,2));return mesh;
  }
  function cloth(T){
    const c=document.createElement('canvas');c.width=c.height=64;const q=c.getContext('2d');
    for(let i=0;i<4;i++)for(let j=0;j<4;j++){const over=((i+j)&3)<2,g=over?q.createLinearGradient(0,j*16,0,j*16+16):q.createLinearGradient(i*16,0,i*16+16,0),[a,b]=over?['#24282a','#3a4043']:['#0e1011','#1a1d1f'];g.addColorStop(0,a);g.addColorStop(.5,b);g.addColorStop(1,a);q.fillStyle=g;q.fillRect(i*16,j*16,16,16);}
    const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=8;return t;
  }

  // Names, laid on the paint. One picture holds them all.
  function lettering(scene,T,D){
    const c=document.createElement('canvas');c.width=1024;c.height=512;const q=c.getContext('2d');q.textBaseline='middle';q.lineJoin='round';
    const dashes=(rows,to,slope,h,ink)=>{for(const [y,a] of rows){q.beginPath();q.moveTo(a,y+slope);q.lineTo(to,y-slope);q.lineTo(to-6,y+h);q.closePath();q[ink]();}};
    q.font='italic 700 200px Arial, sans-serif';q.lineWidth=6;q.strokeStyle='#23282a';q.strokeText('jet 320',250,140);dashes([[88,40],[132,96],[176,20]],250,8,20,'stroke');
    q.fillStyle='#f4f5f1';q.font='italic 700 128px Arial, sans-serif';q.fillText('JET 320',120,350);dashes([[318,30],[350,58],[382,86]],140,6,10,'fill');
    q.font='600 104px Arial, sans-serif';q.fillText('DK 320',640,350);
    const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;const position=[],normal=[],uv=[],index=[];
    // A piece of the picture between two places along her and two heights.
    const lay=(at,x0,x1,low,high,[a0,b0,a1,b1])=>{for(const side of [-1,1]){const n=14,base=position.length/3;
      for(let i=0;i<=n;i++)for(let k=0;k<=3;k++){const x=mix(x0,x1,i/n),v=mix(low(x),high(x),k/3),p=at(x,v),m=cross(less(at(x+.004,v),p),less(at(x,v+.03),p)),t=side>0?i/n:1-i/n;
        position.push(p[0]+m[0]*.0035,p[1]+m[1]*.0035,(p[2]+m[2]*.0035)*side);normal.push(m[0],m[1],m[2]*side);uv.push(mix(a0,a1,t)/1024,1-mix(b1,b0,k/3)/512);}
      for(let i=0;i<n;i++)for(let k=0;k<3;k++){const a=base+i*4+k;if(side>0)index.push(a,a+4,a+1,a+1,a+4,a+5);else index.push(a,a+1,a+4,a+1,a+5,a+4);}}};
    const level=(at,h)=>x=>{const a=at(x,0)[1],b=at(x,1)[1];return clamp((h-a)/(b-a),0,1);},flank=between(D,6),band=between(D,2);
    lay(flank,.03,.93,level(flank,.232),level(flank,.392),[0,20,1010,250]);lay(band,-1.56,-1.02,()=>.20,()=>.82,[0,280,600,420]);lay(band,.98,1.36,()=>.16,()=>.60,[620,280,1010,420]);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setAttribute('normal',new T.Float32BufferAttribute(normal,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(index);
    const mesh=scene.mesh(g,new T.MeshStandardMaterial({map,transparent:true,depthWrite:false,roughness:.45,envMapIntensity:.4,polygonOffset:true,polygonOffsetFactor:-2}),scene.hull);mesh.name='jetski-name';mesh.receiveShadow=true;
  }

  // Speed, revs and trim, written afresh a few times a second for the player.
  function instruments(T){
    const c=document.createElement('canvas');c.width=c.height=256;const q=c.getContext('2d'),map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;let last='';
    const type=(size,text,x,y)=>{q.font=size+'px Arial, sans-serif';q.fillText(text,x,y);};
    const draw=(speed,revs,trim,astern)=>{const key=speed+'|'+revs+'|'+trim+'|'+astern;if(key===last)return;last=key;q.textAlign='center';q.textBaseline='middle';
      // Upper half: the gauge behind the windscreen. Lower half: the bar screen.
      q.fillStyle='#a9b8b0';q.fillRect(0,0,256,128);q.fillStyle='#1d2624';type('700 74',speed,128,58);type('600 17','KNOB',206,92);type('700 22',astern?'R':'F',40,92);
      for(let i=0;i<14;i++){q.globalAlpha=i/14<revs/100?1:.16;q.fillRect(18+i*16,110,12,12);}q.globalAlpha=1;
      q.fillStyle='#07131d';q.fillRect(0,128,256,128);q.lineWidth=5;
      for(const [x,v,value,label] of [[60,revs/100,Math.round(revs*.8)/10,'OMDR'],[196,clamp(speed/70,0,1),speed,'KNOB']]){
        for(const [part,ink] of [[1,'#28475c'],[v,ORANGE]]){q.beginPath();q.arc(x,190,42,Math.PI*.75,Math.PI*(.75+1.5*part));q.strokeStyle=ink;q.stroke();}
        q.fillStyle='#dfeaf0';type('700 26',value,x,190);type('600 12',label,x,224);}
      q.fillStyle='#dfeaf0';type('600 14','TRIM',128,152);for(let i=0;i<5;i++){q.fillStyle=i===trim?ORANGE:'#28475c';q.fillRect(112,214-i*12,32,8);}
      map.needsUpdate=true;};
    draw(0,0,2,false);return {map,draw,due:0};
  }

  /* A helmet, goggles and gloves for the shared figure. Only this one person's
     cap, brim and glasses are changed for them. */
  function dress(T,person){
    const kit=new global.SailingBoatDetails.Kit(T),n=30,rows=18,position=[],index=[],angle=i=>.02+i/rows*2.70;
    // Round over the crown, straighter down to the neck, and out at the chin.
    const at=(t,a,out=0)=>{const low=clamp((t-1.57)/1.15,0,1),wide=t<1.57?Math.sin(t):mix(1,.80,low*low),front=Math.max(0,Math.sin(a)),chin=smooth(1.75,2.3,t)*front**4;return [-Math.cos(a)*wide*(.116+out),-.008+Math.cos(t)*(.134+out),Math.sin(a)*wide*(.140+.044*chin+out)-.012];};
    for(let i=0;i<=rows;i++)for(let j=0;j<=n;j++)position.push(...at(angle(i),j/n*Math.PI*2));
    // Open for the eyes.
    for(let i=0;i<rows;i++)for(let j=0;j<n;j++){if(Math.sin((j+.5)/n*Math.PI*2)>.50&&i>=8&&i<13)continue;const b=i*(n+1)+j,d=b+n+1;index.push(b,d,b+1,b+1,d,d+1);}
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(position,3));g.setIndex(index);g.computeVertexNormals();kit.add(g,'#1b1e20');
    // A stripe over the crown, from the brow to the neck.
    const over=q=>q<0?at(-q,Math.PI*1.5,.0012):at(q,Math.PI/2,.0012),stripe=(half,lift,color)=>{const list=range(-2.3,1.15,16).map(q=>{const p=over(q);return [[-half,p[1]+lift*Math.cos(q),p[2]+lift*Math.sin(q)],[half,p[1]+lift*Math.cos(q),p[2]+lift*Math.sin(q)]];});for(let i=0;i<list.length-1;i++)kit.quad(list[i][0],list[i+1][0],list[i+1][1],list[i][1],color);};
    stripe(.034,.000,WHITE);stripe(.020,.0008,ORANGE);
    const peak=new T.BufferGeometry(),p=[],q=[];for(let i=0;i<=4;i++)for(let j=0;j<=8;j++){const t=j/4-1,o=i/4;p.push(t*mix(.092,.066,o),mix(.022,.046,o)-.020*t*t,mix(-.030,.112,o)-.030*t*t*o);}
    for(let i=0;i<4;i++)for(let j=0;j<8;j++){const a=i*9+j;q.push(a,a+9,a+1,a+1,a+9,a+10);}peak.setAttribute('position',new T.Float32BufferAttribute(p,3));peak.setIndex(q);peak.computeVertexNormals();
    const wear=(part,geometry,material)=>{part.geometry=geometry;part.material=material;part.scale.set(1,1,1);part.castShadow=true;};
    wear(person.cap,kit.build(null).geometry,new T.MeshPhysicalMaterial({vertexColors:true,roughness:.42,clearcoat:.6,envMapIntensity:.5,side:T.DoubleSide}));
    wear(person.brim,peak,new T.MeshStandardMaterial({color:'#1b1e20',roughness:.5,envMapIntensity:.4,side:T.DoubleSide}));
    wear(person.glasses,new T.CylinderGeometry(.096,.094,.060,16,1,true,-1.0,2.0).translate(0,.010,-.002),new T.MeshPhysicalMaterial({color:'#20160f',roughness:.10,metalness:.35,clearcoat:1,envMapIntensity:1.2,side:T.DoubleSide}));
    person.torso.material.color.set('#c3cf35');const glove=new T.MeshStandardMaterial({color:'#232729',roughness:.85,envMapIntensity:.2});for(const hand of person.hands)hand.material=glove;
  }

  function build(scene){
    const T=scene.T,Kit=global.SailingBoatDetails.Kit,D=deckLines(),gloss=new Kit(T),carbon=new Kit(T),meter=instruments(T),tile=cloth(T);
    const mats={paint:new T.MeshStandardMaterial({vertexColors:true,roughness:.62,envMapIntensity:.35}),
      gloss:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.30,clearcoat:1,clearcoatRoughness:.04,envMapIntensity:.80}),
      shell:new T.MeshPhysicalMaterial({vertexColors:true,roughness:.34,clearcoat:1,envMapIntensity:.6,side:T.DoubleSide}),
      carbon:new T.MeshPhysicalMaterial({map:tile,roughness:.42,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:.6}),
      hood:new T.MeshPhysicalMaterial({map:tile,roughness:.42,clearcoat:1,clearcoatRoughness:.08,envMapIntensity:.6,side:T.DoubleSide}),
      screen:new T.MeshStandardMaterial({map:meter.map,emissiveMap:meter.map,emissive:'#ffffff',emissiveIntensity:.35,roughness:.25,envMapIntensity:.5})};
    scene.deckMaterial=mats.paint;scene.hullMesh=shell(scene);scene.laserHullSurfaces=[scene.hullMesh];deck(T,D,gloss);hood(T,gloss,carbon);lettering(scene,T,D);
    const bar=bars(scene,T,mats),jet=drive(scene,T,mats);scene.rudder=jet.steer;
    const dial=new T.Mesh(face(T,[gauge(-.046,-.052,.002),gauge(.046,-.052,.002),gauge(.046,.042,.002),gauge(-.046,.042,.002)],.5,1),mats.screen);dial.name='jetski-gauge';scene.hull.add(dial);
    // The rider is the same figure that sails the other boats.
    scene.buildSailor();const person=scene.person;scene.helmPerson=person;if(person.cap)dress(T,person);
    const lamps=[['#3dff8b',1],['#ff4030',-1]].map(([color,side])=>{const mesh=scene.mesh(new T.SphereGeometry(.014,8,6),new T.MeshBasicMaterial({color}),scene.hull);mesh.position.set(1.02,.572,side*.258);mesh.visible=false;return mesh;});
    const effects=new global.TackFastWater(scene);
    scene.craft={loose:{D,gloss,carbon,mats},outlets:outlets(D),bars:bar,jet,meter,lamps,person,ride:new Ride(),rider:new global.TackJetRider(),effects,helm:null,time:null,trim:null,bucket:null,top:1.0,seat:null,off:null,hand:[new T.Vector3(),new T.Vector3()],along:[P3(0,0,1),P3(0,0,-1)],grips:grips(scene,lamps),lit:{motor:[jet.trim],bridge:[bar.turn]},detach:()=>effects.dispose()};
    scene.boatRoot.userData.ferry=scene.craft;
  }
  // Where to take hold of her when a part is pressed. See part-grips.js.
  function grips(scene,lamps){
    const {x,y,z}=HELM.grip,n=scene.model.propulsion.nozzle,L=lines(),eye=mix(L.keel(1.70),L.chineY(1.70),.55),list=[{part:'bridge',a:[x,y,-z],b:[x,y,z],r:.13},{part:'motor',a:[n.x-.16,n.y-.05,0],b:[n.x+.06,n.y+.05,0],r:.16},{part:'moor',a:[1.66,eye,0],b:[1.80,eye+.12,0],r:.12}];
    for(const {position:p} of lamps)list.push({part:'lights',a:[p.x,p.y-.03,p.z],b:[p.x,p.y+.03,p.z],r:.08});
    for(const side of [-1,1])list.push({part:'moor',a:[-1.80,.04,side*.27],b:[-1.72,.08,side*.27],r:.10});
    return ()=>list;
  }

  const P3=(x,y,z)=>({x,y,z}),lerp=(a,b,t)=>P3(mix(a.x,b.x,t),mix(a.y,b.y,t),mix(a.z,b.z,t)),pairs=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t)];
  // Between two postures: hips, the way the back points, feet and hands.
  const blend=(a,b,t)=>({pelvis:lerp(a.pelvis,b.pelvis,t),up:lerp(a.up,b.up,t),elbow:lerp(a.elbow,b.elbow,t),feet:pairs(a.feet,b.feet,t),hands:pairs(a.hands,b.hands,t),knees:pairs(a.knees,b.knees,t),bow:mix(a.bow,b.bow,t),twist:mix(a.twist||0,b.twist||0,t),down:mix(a.down,b.down,t),yaw:mix(a.yaw,b.yaw,t),roll:mix(a.roll||0,b.roll||0,t),spread:mix(a.spread??.55,b.spread??.55,t)});
  /* The shoulders turn some of the way with the bars. When a hand still cannot
     reach its grip, the chest goes after it, and the hips a little too. */
  function reach(q){
    const c=Math.cos(q.twist),n=Math.sin(q.twist),{pelvis:h,up:u}=q;
    for(let step=0;step<8;step++){
      const l=Math.hypot(u.x,u.y,u.z);u.x/=l;u.y/=l;u.z/=l;const k=.49/Math.hypot(u.x+q.bow,u.y,u.z);let ax=0,ay=0,az=0;
      for(let i=0;i<2;i++){const side=i?-.19:.19,p=q.hands[i],x=p.x-h.x-(u.x+q.bow)*k+.02*c-side*n,y=p.y-h.y-u.y*k+.045,z=p.z-h.z-u.z*k-.02*n-side*c,d=Math.hypot(x,y,z),short=(d-.605)/d;if(short>0){ax+=x*short;ay+=y*short;az+=z*short;}}
      if(!ax&&!ay&&!az)break;u.x+=ax*1.9;u.y+=ay*1.9;u.z+=az*1.9;h.x+=ax*.15;h.z+=az*.35;
    }
    return q;
  }
  function put(scene,f,q,knuckles){
    const l=Math.hypot(q.up.x,q.up.y,q.up.z)||1,joint=global.SailingBoats.jointBetween,twist=q.twist||0,spread=q.spread??.55,pose=f.pose=body({pelvis:q.pelvis,up:P3(q.up.x/l,q.up.y/l,q.up.z/l),feet:q.feet,hands:q.hands,bow:q.bow,lookDown:q.down,lookYaw:q.yaw,elbow:q.elbow,spread});
    pose.knees=pose.hips.map((p,i)=>joint(p,pose.feet[i],.47,.47,q.knees[i]));pose.knuckles=knuckles&&q.free?[knuckles[0],null]:knuckles;pose.horizonRoll=q.roll||0;
    if(twist){const c=Math.cos(twist),n=Math.sin(twist);pose.facing=twist;for(let i=0;i<2;i++){const side=i?-1:1,a=pose.shoulders[i]=P3(pose.chest.x-.02*c+side*.19*n,pose.chest.y-.045,pose.chest.z+.02*n+side*.19*c),b=q.hands[i],d=Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z);pose.hands[i]=d>.625?lerp(a,b,.625/d):b;pose.elbows[i]=joint(a,pose.hands[i],.32,.31,P3(q.elbow.x,q.elbow.y,q.elbow.z+side*spread));}}
    scene.posePerson(f.person,pose);for(const foot of f.person.feet)foot.rotation.y=0;
  }
  /* In the saddle, or standing over it: see jetski-rider.js. */
  function seated(scene,f,s,m){
    const ride=f.ride.step(s,scene.P.axes(s.theta)),up=upright(scene.T,ride,scene.hull,.7),{group,turn,hold}=f.bars;
    group.updateMatrix();turn.updateMatrix();
    const hands=hold.map((p,i)=>{const v=f.hand[i].copy(p).applyMatrix4(turn.matrix).applyMatrix4(group.matrix);return P3(v.x,v.y,v.z);});
    const q=f.rider.step(s,m,ride,f.helm).pose(s,m,PLACE,up,hands,turn.rotation.y*.6);
    // The head keeps some of the horizon while the body leans in.
    q.roll=clamp(-.45*((s.heel||0)+Math.atan2(q.up.z,q.up.y)),-.45,.45);
    return reach(q);
  }
  const KNEES=[P3(1,.2,.25),P3(1,.2,-.25)];
  // Swimming, with the hips as origin: chest down, the arms by turns, the legs
  // kicking behind. Without way on, upright and treading water.
  function swimming(t,way){
    const lean=mix(.30,1.02,way),up=P3(Math.sin(lean),Math.cos(lean),0),x=up.x*.49,y=up.y*.49;
    return {pelvis:P3(0,0,0),up,bow:0,down:-.65*way-.05,yaw:0,elbow:P3(-.3,-.8,0),knees:KNEES,
      hands:[1,-1].map((k,i)=>{const a=t*4.6+i*Math.PI,b=t*3+i;return P3(x+mix(.34,.30+.26*Math.cos(a),way),y+mix(.02+.04*Math.sin(b),-.02+.16*Math.sin(a),way),k*(mix(.40,.22,way)+.06*Math.sin(b+i)));}),
      feet:[1,-1].map((k,i)=>{const a=t*7.5+i*Math.PI;return P3(mix(.10,-.70,way)+.10*Math.sin(a),mix(-.80,-.36,way)+.11*Math.cos(a),k*.13);})};
  }
  // Flung clear, with arms and legs out.
  const FLUNG={pelvis:P3(0,0,0),up:P3(-.35,.9,0),bow:0,down:.1,yaw:0,elbow:P3(-.3,.4,0),knees:KNEES,hands:[P3(.10,.62,.62),P3(-.05,.55,-.64)],feet:[P3(.42,-.52,.34),P3(.10,-.76,-.36)]};
  // Up over the stern: hands on the platform, a knee up, across to the seat.
  const CLIMB=[
    [.30,{pelvis:P3(-2.00,.10,0),up:P3(.62,.80,0),bow:0,down:-.15,yaw:0,elbow:P3(-.5,-.2,0),knees:KNEES,hands:[P3(-1.52,.27,.22),P3(-1.52,.27,-.22)],feet:[P3(-2.24,-.62,.13),P3(-2.30,-.58,-.13)]}],
    [.56,{pelvis:P3(-1.62,.66,0),up:P3(.80,.62,0),bow:0,down:-.25,yaw:0,elbow:P3(-.5,-.2,0),knees:[P3(1,.1,.5),P3(1,-.3,-.2)],hands:[P3(-1.12,.44,.20),P3(-1.12,.44,-.20)],feet:[P3(-1.56,.28,.20),P3(-2.02,.20,-.16)]}],
    [.80,{pelvis:P3(-.78,.93,0),up:P3(.42,.92,0),bow:0,down:0,yaw:0,elbow:P3(-.4,-.4,0),knees:[P3(1,.2,.5),P3(1,.2,-.5)],hands:[P3(-.16,.66,.15),P3(-.16,.66,-.15)],feet:[P3(-.66,.24,.33),P3(-.70,.24,-.33)]}]];
  /* Thrown off. Until the rider takes hold of the stern the figure is drawn
     level with the sea, whatever the craft is doing, with the hips as origin. */
  function overboard(scene,f,s,m,env,ride){
    const T=scene.T,{away=0,side:thrown}=m.rider,side=thrown||1,total=global.SailingJet?.BACK??4.6,start=total*.725,hull=scene.hull.quaternion,sailor=scene.sailor,axes=scene.P.axes(s.theta);
    const o=f.off||(f.off={from:new T.Quaternion(),level:new T.Quaternion(),turn:new T.Quaternion(),back:new T.Quaternion(),hips:new T.Vector3(),up:new T.Vector3(0,1,0)});
    if(!o.on){const q=f.seat||ride,h=q.pelvis,from=p=>P3(p.x-h.x,p.y-h.y,p.z-h.z);o.on=true;o.from.copy(hull);o.hips.set(h.x,h.y,h.z).applyQuaternion(hull);o.spec={...q,pelvis:P3(0,0,0),hands:q.hands.map(from),feet:q.feet.map(from)};}
    o.back.copy(hull).invert();
    // From where the splash was, astern and round to the middle of the stern.
    const u=smooth(.95,start,away),w=1-u,A=[o.hips.x-.35,1.62*side],B=[-1.75,1.72*side],C=[-3.35,0],E=[-2.55,0],at=k=>w*w*w*A[k]+3*w*w*u*B[k]+3*w*u*u*C[k]+u*u*u*E[k],slope=k=>w*w*(B[k]-A[k])+2*w*u*(C[k]-B[k])+u*u*(E[k]-C[k]);
    let angle=Math.atan2(-slope(1)*side,slope(0));if(angle<-.6)angle+=Math.PI*2;
    const fall=clamp(away/.55,0,1);let x=mix(o.hips.x,at(0),fall),z=mix(o.hips.z,at(1),fall);
    // Beside a quay or a pile the swimmer keeps clear of it.
    const dry=global.SailingContact?.wade(s.x+x*axes.fx+z*axes.rx,s.y+x*axes.fy+z*axes.ry);if(dry){const u=dry.x-s.x,v=dry.y-s.y;x=mix(x,u*axes.fx+v*axes.fy,fall*fall);z=mix(z,u*axes.rx+v*axes.ry,fall*fall);}
    const level=scene.P.waveHeightAt(s.x+x*axes.fx+z*axes.rx,s.y+x*axes.fy+z*axes.ry,s.time,env)-s.heave;
    const way=smooth(.9,1.5,away)*(1-smooth(start-.5,start,away)),wet=smooth(.75,1.25,away),rest=mix(-.50,-.24,way)+.025*Math.sin(s.time*3.1);
    // Under where the splash is, and up again with the vest.
    const y=fall<1?mix(o.hips.y,level-.30,fall*fall)+.88*fall*(1-fall):level+rest-.55*Math.exp(-(((away-.80)/.20)**2))*smooth(.55,.70,away)+(-.30-rest)*(1-smooth(.55,.80,away));
    const swim=swimming(s.time,way),pose=wet<1?blend(blend(o.spec,FLUNG,smooth(0,.28,away)),swim,wet):swim;o.turn.setFromAxisAngle(o.up,angle*side);
    if(away<start){sailor.quaternion.copy(o.back).multiply(o.level.copy(o.from).slerp(o.turn,smooth(.05,.95,away)));sailor.position.set(x,y,z).applyQuaternion(o.back);put(scene,f,pose);return;}
    // Over the stern, in the craft's own frame.
    const k=clamp((away-start)/(total-start),0,1),shift=p=>P3(p.x+x,p.y+y,p.z+z),first={...pose,pelvis:P3(x,y,z),hands:pose.hands.map(shift),feet:pose.feet.map(shift)},keys=[[0,first],...CLIMB,[1,ride]];
    let i=1;while(i<keys.length-1&&k>keys[i][0])i++;const [t0,q0]=keys[i-1],[t1,q1]=keys[i];
    sailor.position.set(0,0,0);sailor.quaternion.copy(o.back).slerp(o.turn.identity(),smooth(0,.35,k));put(scene,f,blend(q0,q1,smooth(0,1,(k-t0)/(t1-t0))),k>.93?f.along:undefined);
  }
  // Where water leaves her: the pipes under the corner boxes, and the tell-tale
  // on the port side of the hull.
  function outlets(D){
    const L=lines(),h=D.rail(-1.80)-.056,x=-1.30,c=L.chineY(x),w=L.chineZ(x),r=D.rail(x)-.012;
    return {pipes:[-.455,.455].map(z=>({x:-1.86,y:h,z})),tell:{x,y:.13,z:-mix(w,D.half(x)-.018,clamp((.13-c)/(r-c),-.35,1))-.012}};
  }
  // The pump and engine under the seat buzz through hull and bars.
  function shake(scene,s,f){f.bars.turn.rotation.x=global.TackShake.hull('jetski',scene,s,Math.abs(s.motor?.engines?.[0]?.rpm||0)).roll*1.4;}
  function update(scene,s,env){
    const f=scene.craft,m=s.motor||{},c=scene.model;
    scene.boatRoot.position.set(s.x,s.heave,-s.y);scene.heading.rotation.y=s.theta;scene.hull.rotation.set(s.heel,0,s.pitch||0,'ZXY');
    const dt=f.time!=null&&s.time>f.time&&s.time-f.time<.5?s.time-f.time:0;f.time=s.time;const ease=(now,to,tau)=>dt&&now!=null?now+(to-now)*(1-Math.exp(-dt/tau)):to;
    f.helm=ease(f.helm,(s.rudder||0)/c.rudderMax,.05);f.trim=ease(f.trim,m.trim||0,.12);f.bucket=ease(f.bucket,m.bucket??1,.06);
    f.bars.turn.rotation.y=-f.helm*HELM.turn;f.jet.steer.rotation.y=s.rudder||0;f.jet.trim.rotation.z=-f.trim;
    shake(scene,s,f);
    // The bucket is up over the nozzle, half way, or right down across it.
    f.jet.bucket.rotation.z=.10-1.36*clamp((f.bucket+1)/2,0,1);
    for(const lamp of f.lamps)lamp.visible=!!m.lights;
    if(!scene.isRemoteActor&&(s.time>f.meter.due||s.time<f.meter.due-1)){f.meter.due=s.time+.25;f.meter.draw(Math.round(Math.hypot(s.vx||0,s.vy||0)*1.944),Math.round((m.engines?.[0]?.shown||0)/c.propulsion.limit*20)*5,clamp(Math.round((m.trim||0)/.105)+1,0,4),(m.bucket??1)<-.3);}
    const ride=seated(scene,f,s,m);
    f.bars.along.forEach((v,i)=>{const q=f.hand[i].copy(v).transformDirection(f.bars.turn.matrix).transformDirection(f.bars.group.matrix);f.along[i].x=q.x;f.along[i].y=q.y;f.along[i].z=q.z;});
    if(m.rider&&!m.rider.on)overboard(scene,f,s,m,env,ride);
    else{if(f.off?.on){f.off.on=false;scene.sailor.position.set(0,0,0);scene.sailor.quaternion.identity();}f.seat=ride;put(scene,f,ride,f.along);}
    // Seen from the saddle, the camera stands where the head is.
    const p=f.person,inside=scene.cameraMode===2&&m.rider?.on!==false;p.head.visible=p.cap.visible=p.brim.visible=!inside;if(inside)p.glasses.visible=false;
    // In the water the eyes look past the body in any direction, so it is left out.
    const own=scene.cameraMode===4&&m.rider?.on===false;if(own!==!!f.own){f.own=own;for(const part of scene.sailor.children)part.visible=!own;}
    f.effects.update(scene,s,dt,env);
    global.TackExhaust.jetski(scene,s,dt,env,f.outlets);
  }
  // Fixed gear: matt parts and metal go into the shared kits.
  function fittings(kit,metal,scene){
    const T=scene.T,{D,gloss,carbon,mats}=scene.craft.loose;seat(T,D,kit,gloss,carbon);trim(T,D,kit,metal,carbon);dash(T,kit,gloss,carbon);mirrors(T,kit,gloss,metal);windscreen(scene,T,kit);
    const paint=gloss.build(mats.gloss),cover=weave(T,carbon.build(mats.carbon));paint.name='jetski-paint';cover.name='jetski-weave';scene.hull.add(paint,cover);
    // Hull and paint both darken where the sea wets them.
    scene.laserHullSurfaces.push(paint);scene.craft.loose=null;return {vane:false,vaneAt:[1,.40,0],vaneSize:.01};
  }
  global.TackJetski={build,update,fittings,HELM};
  Object.assign(global.TackBoatViews??={},{jetski:global.TackJetski});
})(globalThis);
