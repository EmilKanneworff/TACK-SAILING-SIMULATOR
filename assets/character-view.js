/* The sailor's own figure in multiplayer: one of the four people of the crew
 * menu (guests-view.js) at the helm, in one of five colours. It is the boat's
 * own sailor, with that figure's build and clothes, so he still sits, hikes and
 * holds the tiller as before. Only the look changes: the helm weighs the same. */
(function(global){
'use strict';
const PEOPLE=['mand','dame','pige','dreng'];
const COLOURS=[{name:'Rød',hex:'#d8473c'},{name:'Blå',hex:'#2f6fd0'},{name:'Grøn',hex:'#2f9a5a'},{name:'Gul',hex:'#e8b021'},{name:'Lilla',hex:'#8a5cc2'}];
// What came over the line, or nothing when it names no figure we have.
const look=info=>info&&PEOPLE.includes(info.who)&&COLOURS[info.tint]?info.who+':'+info.tint:null;
const between=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k});
const moved=(p,from,to)=>({x:p.x+to.x-from.x,y:p.y+to.y-from.y,z:p.z+to.z-from.z});
/* The pose of a smaller or narrower figure. He sits where he sat and keeps hands
 * and feet on the tiller, the wheel and the floor; back, head, shoulders and hips
 * are his own. */
function fit(person,body){
  const {size,wide,hips}=person.build,{pelvis}=body,chest=between(pelvis,body.chest,size);
  const shoulders=body.shoulders.map(p=>between(chest,moved(p,body.chest,chest),size*wide));
  const hip=body.hips.map(p=>between(pelvis,p,size*hips));
  // Shorter and narrower legs stand closer. A rider astride keeps his, or they
  // would go into the seat.
  const stance=person.astride?1:size*Math.min(1,hips);
  const close=p=>({x:pelvis.x+(p.x-pelvis.x)*stance,y:p.y,z:pelvis.z+(p.z-pelvis.z)*stance});
  const fitted={...body,chest,head:between(chest,moved(body.head,body.chest,chest),size),shoulders,hips:hip,
    elbows:body.elbows.map((p,i)=>between(p,moved(p,body.shoulders[i],shoulders[i]),.6)),
    knees:body.knees.map(close),feet:body.feet.map(close)};
  return person.sit?person.sit(person,fitted):fitted;
}
// Thinner arms and legs, the legs in the figure's trousers and the arms in the
// chosen colour. The mesh is the sailor's own copy.
function clothes(T,person,top,legs,thin){
  const mesh=person.rig.mesh,old=mesh.geometry,shaded=old.userData.sharedGraphics;
  const own=mesh.geometry=old.clone(),p=own.attributes.position,c=own.attributes.color,half=p.count/2;
  own.userData={};
  const arm=new T.Color(top),leg=new T.Color(legs);
  for(let i=0;i<p.count;i++){
    const lower=i<half,mid=Math.sign(p.getX(i))*(lower?.16:.19),shade=shaded?c.getX(i):.9,tone=lower?leg:arm;
    p.setX(i,mid+(p.getX(i)-mid)*thin);p.setZ(i,p.getZ(i)*thin);
    c.setXYZ(i,tone.r*shade,tone.g*shade,tone.b*shade);
  }
  mesh.material=mesh.material.clone();mesh.material.vertexColors=true;mesh.material.color.set('#ffffff');
}
function dress(scene,person,who,tint){
  const T=scene.T,L=global.TackGuestsView.LOOKS[who],top=COLOURS[tint].hex;
  const paint=(more={})=>new T.MeshStandardMaterial({color:top,roughness:.88,envMapIntensity:.2,...more});
  const size=L.size,head=size*L.head;
  person.build={size,head,wide:L.shoulder/.20,hips:L.hip/.145};
  person.chosen=true;person.astride=scene.boatId==='jetski';
  // The vest or jersey, whatever this boat had dressed him in.
  if(person.torso.isMesh){
    const colours=person.torso.geometry.attributes.color;
    person.torso.material=paint({vertexColors:!!person.torso.geometry.userData.sharedGraphics&&!!colours});
  }else person.torso.traverse(o=>{if(o.isMesh)o.material=paint();});
  for(const axis of ['x','z'])person.torso.scale[axis]*=size*L.shoulder/.20;
  person.belt.scale.multiplyScalar(size*L.hip/.145);person.belt.material=paint({color:L.legs});
  clothes(T,person,top,L.legs,size);
  person.head.scale.multiplyScalar(head);person.neck.scale.x*=size;person.neck.scale.z*=size;
  for(const part of [...person.hands,...person.feet])part.scale.multiplyScalar(size);
  // A helmet stays a helmet, only his size. Otherwise the cap is the boy's red
  // one, and on the others it is their own hair.
  const helmet=scene.isFoiler||person.cap.material.vertexColors;
  person.cap.scale.multiplyScalar(head);person.brim.scale.multiplyScalar(head);person.glasses.scale.multiplyScalar(head);
  if(who!=='mand'&&who!=='dame')person.glasses.material=paint({transparent:true,opacity:0,depthWrite:false});
  if(helmet)return;
  person.cap.material=paint({color:L.cap||L.hair,roughness:.95});
  if(!L.cap)person.brim.material=paint({transparent:true,opacity:0,depthWrite:false});
  // Long hair down the neck, or a tail on each side. They ride on the head.
  const hair=paint({color:L.hair,roughness:.95}),lock=(x,y,z,a,b,c,colour=hair)=>{
    const part=new T.Mesh(new T.SphereGeometry(1,10,8),colour);part.position.set(x,y,z);part.scale.set(a,b,c);part.castShadow=true;person.head.add(part);
  };
  if(L.long){lock(0,-.045,-.062,.088,.125,.052);lock(0,-.125,-.085,.074,.085,.038);}
  if(L.tails)for(const side of [-1,1]){lock(side*.108,-.02,-.035,.040,.072,.042);lock(side*.092,.04,-.025,.022,.022,.022,paint({color:'#d9466f'}));}
}
// The same figure as a small drawing for the lobby, with its own build and hair.
function icon(who,tint){
  const L=global.TackGuestsView.LOOKS[who],top=COLOURS[tint].hex,s=L.size,r=8*s*L.head,w=L.shoulder*70*s,h=L.hip*70*s,head=58-44*s-r;
  const rect=(x,y,a,b,fill,round=3)=>`<rect x="${x}" y="${y}" width="${a}" height="${b}" rx="${round}" fill="${fill}"/>`,dot=(x,y,a,fill)=>`<circle cx="${x}" cy="${y}" r="${a}" fill="${fill}"/>`;
  return '<svg viewBox="0 0 40 60" aria-hidden="true">'
    +(L.long?rect(20-r*1.1,head-r*.5,r*2.2,r*2.6,L.hair,r*.8):'')
    +(L.tails?dot(20-r*1.1,head,r*.45,L.hair)+dot(20+r*1.1,head,r*.45,L.hair):'')
    +rect(20-h,58-24*s,h*.85,24*s,L.legs)+rect(20+h*.15,58-24*s,h*.85,24*s,L.legs)
    +rect(20-w,58-44*s,w*2,21*s,top,5*s)+dot(20,head,r,'#d7a27e')
    +`<path d="M${20-r} ${head}a${r} ${r} 0 0 1 ${2*r} 0q${-r} ${-r*.55} ${-2*r} 0z" fill="${L.cap||L.hair}"/>`
    +(L.cap?rect(20,head-r*.45,r*1.35,r*.25,L.cap,1):'')+'</svg>';
}
// Called before her picture is drawn. A change of figure builds the boat anew.
function update(scene){
  if(!scene.hull)return;
  const want=scene.look||'';
  if((scene.hull.userData.look||'')===want)return;
  if(scene.hull.userData.look!==undefined||(scene.builtLook||'')!==want)scene.buildBoat(scene.boatId);
  scene.hull.userData.look=want;
  const person=scene.helmPerson||scene.person;
  let there=person?.torso;while(there&&there!==scene.hull)there=there.parent;
  if(!want||!there)return;
  const [who,tint]=want.split(':');dress(scene,person,who,+tint);
}
global.TackCharacterView={PEOPLE,COLOURS,look,fit,icon,dress,update};
})(globalThis);
