'use strict';
/* Optager alle både under ens forhold og logger tallene bag billederne.
 *
 *   node scripts/optag-baade.cjs --ud MAPPE [--baade laser,dinghy] [--vind 6,12,20]
 *        [--scener bidevind,halvvind,laens,sloer,acceleration,vending,bomning]
 *        [--kamera side,agter,top] [--port 5303] [--arbejdere 1] [--del 1/3]
 *        [--log]      kun tal, ingen browser (hurtigt, kører i Node)
 *        [--polar]    fart for hver vindvinkel i Node, skrives til polar-BÅD.csv
 *        [--side lae|luv] [--kvalitet high] [--bredde 960] [--hojde 540]
 *
 * Fysikken går i faste skridt på 1/60 sekund, og spillets egen klokke er slået
 * fra. Samme kommando giver derfor samme sejlads hver gang, uanset maskinens
 * fart. Vinden er den, spillet viser (2 meters højde). I 10 meters højde, hvor
 * tabeller for rigtige både gælder, er den 17 % højere.
 * Hver optagelse giver BÅD-VIND-SCENE.csv og .json, og for hvert kamera en
 * .mp4 og tre stillbilleder. Læg mappen uden for projektet.
 */
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');

const BAADE=['laser','dinghy','yacht','ac75','ac72','ferry'];
const SCENER=['bidevind','halvvind','laens','sloer','acceleration','vending','bomning'];
// Bølgerne følger vinden: signifikant højde i meter i åbent, dansk farvand.
const BOELGER={6:.12,12:.40,20:.90};
const HOEJDER=[.02,.10,.2,.32,.44,.56,.68,.8,.9,1];

/* Et helt forløb. Funktionen er uden bindinger udadtil, så præcis den samme
 * kode kan køre i Node og i browseren. */
function forloeb(Sim,P,B,job){
  const D=Math.PI/180,FIN=job.fin??60,id=job.id,model=B.get(id),foiler=model.kind==='foiler',motor=model.kind==='motor';
  const env={...P.DEFAULT_ENV,...(job.env||{}),boatId:id,difficulty:'easy',helmHold:true,ironsHelp:false,speed:job.vind/1.94384,windReferenceHeight:2,direction:0,gusts:0,
    shelter:false,waveHeight:job.boelge,chop:.35,clouds:.2,rain:0,fog:0,daylight:0};
  delete env.waves;
  const kryds=foiler?55:45,slaek=foiler?140:id==='laser'?160:150;
  const vinkel=job.twa??{bidevind:kryds,halvvind:90,laens:foiler?140:170,sloer:140,acceleration:90,vending:kryds,bomning:slaek}[job.scene];
  const v=job.scene==='acceleration'?0:job.fart??(foiler?Math.max(4,job.vind*.7):motor?3:2.5);
  // Vinden kommer fra nord. Båden får den ind fra bagbord på hele turen.
  const fra=(90-vinkel)*D,s=Sim.createBoat(id,{x:0,y:-13000,theta:fra,vx:v*Math.cos(fra),vy:v*Math.sin(fra),
    sheet:P.sheetFromTrim(job.trim??.6,id),crewPose:2},env);
  let maal=fra,sum=0,t=0;
  const styr=()=>{
    const fejl=P.wrap(maal-s.theta);
    if(Math.abs(fejl)<12*D)sum=Math.max(-.5,Math.min(.5,sum+fejl/60));else sum=0;
    // Positivt ror drejer mod styrbord, altså mod mindre theta.
    return P.clamp(-(foiler?2.2:3.2)*fejl+(foiler?1.0:1.3)*s.omega-1.1*sum,-1,1);
  };
  return {s,env,model,get tid(){return t;},
    trin(){
      if(job.scene==='vending'&&t>=job.start)maal=(90+vinkel)*D;
      if(job.scene==='bomning'&&t>=job.start)maal=(90-(360-vinkel))*D+0;
      // Den korteste vej fra 150 til -150 grader går gennem læns.
      const steer=styr();
      const trimmaal=P.sheetFromTrim(job.trim??.6,id);
      const ekstra=job.scene==='sloer'&&!!model.extraSails;
      Sim.stepBoat(s,{steer,steerDigital:false,trim:0,sheetTarget:trimmaal,trimFast:false,crewPose:2,difficulty:'easy',helmHold:false,
        spinnaker:ekstra,downwindType:'gennaker',motor:motor?{throttle:job.gas??.75,bow:0}:undefined},env,1/FIN);
      t+=1/FIN;
      return s;
    }};
}
/* En linje i loggen. Krængning er positiv til læ, trim er positiv med stævnen oppe. */
function maaling(P,s,model,t){
  const D=Math.PI/180,g=9.81,f=s.forces||{},w=s.wind||{},cos=Math.cos(s.theta),sin=Math.sin(s.theta);
  const frem=s.vx*cos+s.vy*sin,tvaers=s.vx*sin-s.vy*cos,lae=-Math.sign(w.twa||1),sail=s.sail||{};
  const n=v=>Number.isFinite(v)?v:0;
  return {t,fart_kn:s.speed*1.94384,frem_kn:frem*1.94384,vmg_kn:s.vy*1.94384,twa:n(w.twa)/D,tws_kn:n(w.tws)*1.94384,awa:n(w.awa)/D,aws_kn:n(w.aws)*1.94384,
    kraengning:n(s.heel)/D*lae,trim:n(s.pitch)/D,afdrift:Math.abs(frem)>.3?Math.atan2(tvaers*lae,Math.abs(frem))/D:0,
    kurs:(((90-s.theta/D)%360)+360)%360,drej:-n(s.omega)/D,ror:n(s.rudder)/D,skoede:n(s.sheet),bom:n(s.boom)/D,hoejde_m:n(s.heave),
    sejl_frem_N:n(sail.drive),sejl_side_N:n(sail.sideForce),skrog_N:n(f.hullF),hud_N:n(f.skinF),boelgemodstand_N:n(f.ownWaveF),soe_N:n(f.waveForward),
    koel_side_N:n(f.board?.side),ror_side_N:n(f.rudder?.side??f.rudder?.force?.y),plan_andel:n(f.planingLift)/(model.mass*g),
    foil_andel:n(s.foiling?.liftFraction),skrog_vaadt:n(s.foiling?.hullWetFraction??(s.foiling?0:1)),neddykket_m3:n(s.hydro?.submergedVolume),
    vaegt_N:model.mass*g,gast:n(s.crewPoseBlend),gast_side:n(s.crewSideBlend),gast_langs:n(s.crewForeAft),gast_z:n(s.crewCG?.z??s.crew),
    ekstrasejl:n(s.spinnaker?.hoist),kaentret:s.capsized||s.recovering?1:0};
}

const snit=(r,k)=>r.reduce((a,q)=>a+q[k],0)/Math.max(1,r.length);
const spred=(r,k)=>{const m=snit(r,k);return Math.sqrt(r.reduce((a,q)=>a+(q[k]-m)**2,0)/Math.max(1,r.length));};
const rund=v=>typeof v==='number'?+v.toFixed(3):v;

function plan(id,scene,vind){
  const foiler=id.startsWith('ac'),job={id,scene,vind,boelge:BOELGER[vind]??Math.min(1.5,.0032*vind*vind+.02)};
  if(scene==='acceleration')return {...job,tilloeb:0,optag:foiler?30:20,start:0};
  if(scene==='vending'||scene==='bomning')return {...job,tilloeb:40,optag:foiler?16:12,start:41.5};
  return {...job,tilloeb:foiler?55:45,optag:5,start:0};
}
/* Det bedste skøde for hver vinkel findes ved prøvesejlads, så ingen båd taber på dårligt trim. */
function bedsteTrim(sim,job){
  if(job.id==='ferry')return .6;
  let bedst={fart:-9,trim:.6};
  const proeve=job.scene==='acceleration'?{...job,scene:'halvvind'}:job.scene==='vending'?{...job,scene:'bidevind'}:job.scene==='bomning'?{...job,scene:'halvvind',twa:job.id.startsWith('ac')?140:job.id==='laser'?160:150}:job;
  for(const trim of HOEJDER){
    const f=forloeb(sim,sim.physics,sim.profiles,{...proeve,trim});let sum=0,n=0;
    for(let i=0;i<30*60;i++){f.trin();if(f.s.capsized)break;if(i>20*60){sum+=f.s.speed;n++;}}
    const fart=f.s.capsized?-1:sum/n;
    if(fart>bedst.fart)bedst={fart,trim};
  }
  return bedst.trim;
}
function skrivLog(ud,navn,job,raekker){
  const felter=Object.keys(raekker[0]);
  fs.writeFileSync(path.join(ud,navn+'.csv'),felter.join(',')+'\n'+raekker.map(r=>felter.map(k=>rund(r[k])).join(',')).join('\n')+'\n');
  const optaget=raekker.filter(r=>r.t>=job.tilloeb),stabil=['bidevind','halvvind','laens','sloer'].includes(job.scene);
  const brug=stabil?raekker.filter(r=>r.t>=job.tilloeb-15):optaget;
  const resume={navn,...job,middel:Object.fromEntries(felter.filter(k=>k!=='t').map(k=>[k,rund(snit(brug,k))])),
    udsving:Object.fromEntries(['fart_kn','kraengning','trim','hoejde_m','kurs'].map(k=>[k,rund(spred(brug,k))])),
    max:Object.fromEntries(['fart_kn','kraengning','trim'].map(k=>[k,rund(Math.max(...brug.map(q=>q[k])))])),
    min:Object.fromEntries(['fart_kn','kraengning','trim'].map(k=>[k,rund(Math.min(...brug.map(q=>q[k])))])),
    kaentret:raekker.some(r=>r.kaentret)};
  if(job.scene==='acceleration'){
    const top=Math.max(...raekker.map(r=>r.frem_kn)),naar=d=>raekker.find(r=>r.frem_kn>=top*d)?.t;
    resume.acceleration={top_kn:rund(top),til50:rund(naar(.5)),til90:rund(naar(.9))};
  }
  if(job.scene==='vending'||job.scene==='bomning'){
    const foer=raekker.filter(r=>r.t<job.start&&r.t>job.start-5),efter=raekker.filter(r=>r.t>=job.start),ind=snit(foer,'fart_kn'),side=Math.sign(foer[0].twa);
    const igennem=efter.find(r=>Math.sign(r.twa)!==side&&(job.scene==='vending'?Math.abs(r.twa)<90:true));
    const lav=efter.reduce((a,r)=>r.fart_kn<a.fart_kn?r:a,efter[0]);
    resume.drejning={fart_ind:rund(ind),fart_lavest:rund(lav.fart_kn),lavest_efter_s:rund(lav.t-job.start),gennem_vinden_s:igennem?rund(igennem.t-job.start):null,
      gast_ovre_s:rund((efter.find(r=>Math.sign(r.gast_side)===-Math.sign(foer[0].gast_side)&&Math.abs(r.gast_side)>.9)?.t??NaN)-job.start),
      tilbage_90pct_s:rund((efter.find(r=>r.t>lav.t&&r.fart_kn>=.9*ind)?.t??NaN)-job.start),hurtigste_drej:rund(Math.max(...efter.map(r=>Math.abs(r.drej))))};
  }
  fs.writeFileSync(path.join(ud,navn+'.json'),JSON.stringify(resume,null,1));
  return resume;
}
const linje=r=>`${r.navn.padEnd(26)} skøde ${String(r.trim).padEnd(4)} fart ${r.middel.fart_kn.toFixed(1).padStart(5)} kn  krængning ${r.middel.kraengning.toFixed(0).padStart(3)}°  trim ${r.middel.trim.toFixed(1).padStart(5)}°  afdrift ${r.middel.afdrift.toFixed(1).padStart(4)}°${r.kaentret?'  KÆNTRET':''}${r.drejning?'  '+JSON.stringify(r.drejning):''}${r.acceleration?'  '+JSON.stringify(r.acceleration):''}`;

/* ---------- Browserdelen ---------- */
function klargoer(){
  // Spillets egen løkke stopper her. Fra nu af flytter kun optageren tiden.
  window.requestAnimationFrame=()=>0;
}
function begynd({kode,maalekode,job,side}){
  const G=SAILING_GAME,sc=G.scene,P=SailPhysics;
  const f=(0,eval)('('+kode+')')(TackSimulation,P,SailingBoats,job),maal=(0,eval)('('+maalekode+')');
  sc.lastTime=-1;
  const tegn=window.__tegn||(window.__tegn=sc.render.bind(sc)),spejl=window.__spejl||(window.__spejl=sc.hullWater.reflect.bind(sc.hullWater));
  sc.render=()=>{};sc.hullWater.reflect=()=>{};
  const m=f.model,L=m.length,H=Math.min(m.mastTop,L*1.6);
  const steder={
    side:[[.10,.10,1.30],[0,.13,0],44],agter:[[-1.35,.22,.10],[0,.10,0],44],top:[[-1.35,1.55,.02],[-.55,0,0],50],
    rig:[[.35,.35,2.3],[0,.62,0],46]};
  const vinklet=navn=>{
    const c=sc.camera,s=f.s,[fra,til,fov]=steder[navn],lae=-Math.sign(s.wind.twa||1)*(side==='luv'?-1:1);
    // Kameraet følger kursen, men ikke krængning og vip. Så kan bådens bevægelse ses.
    const cos=Math.cos(s.theta),sin=Math.sin(s.theta);
    const punkt=q=>[s.x+(q[0]*cos+q[2]*lae*sin)*L,q[1]*L,-(s.y+(q[0]*sin-q[2]*lae*cos)*L)];
    const a=punkt(fra),b=punkt(til);
    const vand=P.waveAt(a[0],-a[2],s.time,{...f.env,waveCurrent:s.seaState,waveProfile:s.waveProfile}).height||0;
    c.up.set(0,1,0);c.position.set(a[0],Math.max(a[1],vand+.35),a[2]);c.lookAt(b[0],b[1],b[2]);c.fov=fov;
    c.near=.1;c.updateProjectionMatrix();c.updateMatrixWorld(true);sc.sky?.position.copy(c.position);
  };
  sc.updateCamera=function(){vinklet(window.__kamera||'side');};
  const log=[];let sidst=-1,naesteLog=0;
  const billede=dt=>{sidst=f.s.time;sc.update(f.s,f.env,{marks:[]},dt,{quality:window.__kvalitet,cameraMode:0,windArrows:false,look:null});};
  window.__optager={
    // Kør et antal fysikskridt. Kølvandet skal have sit spor med, også uden billeder.
    koer(trin,vis){for(let i=0;i<trin;i++){f.trin();if(vis&&i%2===1)billede(1/30);if(f.tid>=naesteLog){log.push(maal(P,f.s,m,f.tid));naesteLog+=.1;}}return f.tid;},
    skyd(kameraer){
      const ud=[];
      for(const navn of kameraer){
        window.__kamera=navn;vinklet(navn);
        sc.hullWater.publish(f.s,sc.camera);
        spejl(f.s,f.env);tegn();ud.push(sc.renderer.domElement.toDataURL('image/jpeg',.88).split(',')[1]);
      }
      return ud;
    },
    log:()=>log};
  return {L,H};
}
async function optag(browser,job,o){
  const page=await browser.newPage({viewport:{width:o.bredde,height:o.hojde},deviceScaleFactor:1}),fejl=[];
  page.on('pageerror',e=>fejl.push(e.message));page.on('console',m=>{if(m.type()==='error'&&!/Failed to load/.test(m.text()))fejl.push(m.text().slice(0,300));});
  const navn=`${job.id}-${job.vind}kn-${job.scene}`,fps=15;
  try{
    await page.addInitScript(({job,q})=>localStorage.setItem('fri-vind.settings.v3',JSON.stringify({
      weather:{speed:job.vind/1.94384,windReferenceHeight:2,direction:0,gusts:0,waveHeight:job.boelge,chop:.35,clouds:.2,rain:0,fog:0,daylight:0},
      personal:{quality:q,difficulty:'easy',windArrows:false,volume:0}})),{job,q:o.kvalitet});
    await page.goto(`http://127.0.0.1:${o.port}/`);
    await page.waitForFunction(()=>window.SAILING_GAME,null,{timeout:30000});
    await page.evaluate(id=>{const e=document.getElementById('introBoat');e.value=id;e.onchange();},job.id);
    await page.click('#startButton',{force:true});await page.waitForTimeout(1800);
    await page.evaluate(klargoer);await page.evaluate(q=>{window.__kvalitet=q;},o.kvalitet);await page.waitForTimeout(150);
    await page.evaluate(begynd,{kode:forloeb.toString(),maalekode:maaling.toString(),job,side:o.side});
    // Vandet får sit spor de sidste 20 sekunder før optagelsen.
    const stille=Math.max(0,job.tilloeb-20);
    for(let t=0;t<stille;t+=5)await page.evaluate(n=>__optager.koer(n,false),Math.round(Math.min(5,stille-t)*60));
    for(let t=stille;t<job.tilloeb;t+=2)await page.evaluate(n=>__optager.koer(n,true),Math.round(Math.min(2,job.tilloeb-t)*60));
    const film=Object.fromEntries(o.kamera.map(k=>[k,spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-c:v','mjpeg','-r',String(fps),'-i','-','-c:v','libx264','-preset','veryfast','-crf','21','-pix_fmt','yuv420p',path.join(o.ud,`${navn}-${k}.mp4`)],{stdio:['pipe','inherit','inherit']})]));
    const antal=job.optag*fps,still=new Set([.12,.5,.88].map(a=>Math.floor(a*antal)));
    for(let i=0;i<antal;i++){
      const ark=await page.evaluate(({n,k})=>{__optager.koer(n,true);return __optager.skyd(k);},{n:60/fps,k:o.kamera});
      ark.forEach((b,j)=>{const data=Buffer.from(b,'base64'),k=o.kamera[j];film[k].stdin.write(data);
        if(still.has(i))fs.writeFileSync(path.join(o.ud,`${navn}-${k}-${(job.tilloeb+(i+1)/fps).toFixed(1)}s.jpg`),data);});
    }
    await Promise.all(Object.values(film).map(p=>new Promise((ja,nej)=>{p.on('close',c=>c?nej(Error('ffmpeg '+c)):ja());p.stdin.end();})));
    const r=skrivLog(o.ud,navn,job,await page.evaluate(()=>__optager.log()));
    console.log(linje(r));
  }finally{if(fejl.length)console.log(navn,'FEJL',[...new Set(fejl)].slice(0,3).join(' | '));await page.close();}
}

/* ---------- Kommandolinje ---------- */
function valg(){
  const a=process.argv.slice(2),o={};
  for(let i=0;i<a.length;i++)if(a[i].startsWith('--'))o[a[i].slice(2)]=a[i+1]&&!a[i+1].startsWith('--')?a[++i]:true;
  const liste=(k,std)=>typeof o[k]==='string'?o[k].split(','):std;
  if(typeof o.ud!=='string'){console.log(fs.readFileSync(__filename,'utf8').split('*/')[0].slice(16));process.exit(1);}
  return {ud:path.resolve(o.ud),baade:liste('baade',BAADE),vind:liste('vind',['6','12','20']).map(Number),scener:liste('scener',SCENER),kamera:liste('kamera',['side','agter','top']),
    port:+(o.port||5303),arbejdere:Math.min(3,+(o.arbejdere||1)),del:typeof o.del==='string'?o.del.split('/').map(Number):[1,1],
    side:o.side||'lae',kvalitet:o.kvalitet||'high',bredde:+(o.bredde||960),hojde:+(o.hojde||540),log:!!o.log,polar:!!o.polar};
}
async function main(){
  const o=valg();fs.mkdirSync(o.ud,{recursive:true});
  const sim=require('../assets/simulation/node.js').createSimulation();
  if(o.polar){
    for(const id of o.baade){
      const linjer=['vind_vist_kn,vind_10m_kn,twa,skoede,fart_kn,vmg_kn,kraengning,trim,afdrift'];
      for(const vind of o.vind)for(const twa of [45,52,60,75,90,110,135,150,175]){
        const job={...plan(id,twa>100&&twa<160?'sloer':'halvvind',vind),twa,boelge:0};let bedst=null;
        for(const trim of twa<65?[.68,.8,.9,1]:twa<115?[.32,.44,.56,.68,.8]:[.02,.10,.2,.32,.44]){
          const f=forloeb(sim,sim.physics,sim.profiles,{...job,trim}),r=[];
          for(let i=0;i<40*60;i++){f.trin();if(f.s.capsized)break;if(i>30*60&&i%6===0)r.push(maaling(sim.physics,f.s,f.model,f.tid));}
          if(f.s.capsized||!r.length)continue;
          const q={trim,fart:snit(r,'fart_kn'),k:snit(r,'kraengning'),p:snit(r,'trim'),a:snit(r,'afdrift'),vmg:snit(r,'vmg_kn')};
          if(!bedst||q.fart>bedst.fart)bedst=q;
        }
        linjer.push(bedst?[vind,(vind*1.175).toFixed(1),twa,bedst.trim,...[bedst.fart,Math.abs(bedst.vmg),bedst.k,bedst.p,bedst.a].map(q=>q.toFixed(2))].join(','):[vind,(vind*1.175).toFixed(1),twa,'kæntret'].join(','));
      }
      fs.writeFileSync(path.join(o.ud,`polar-${id}.csv`),linjer.join('\n')+'\n');console.log(id+'\n'+linjer.join('\n'));
    }
    return;
  }
  let jobs=o.baade.flatMap(id=>o.vind.flatMap(vind=>o.scener.filter(scene=>!(scene==='sloer'&&!sim.profiles.get(id).extraSails)).map(scene=>plan(id,scene,vind))));
  jobs=jobs.filter((_,i)=>i%o.del[1]===o.del[0]-1);
  // Det fundne skøde gemmes, så billeder og tal kommer fra den samme sejlads.
  const trimfil=j=>path.join(o.ud,`skoede-${j.id}-${j.vind}-${j.scene}.txt`);
  const medTrim=j=>{if(!fs.existsSync(trimfil(j)))fs.writeFileSync(trimfil(j),String(bedsteTrim(sim,j)));return {...j,trim:+fs.readFileSync(trimfil(j),'utf8')};};
  if(o.log){
    for(const j of jobs){
      const job=medTrim(j),f=forloeb(sim,sim.physics,sim.profiles,job),r=[];let naeste=0;
      for(let i=0;i<(job.tilloeb+job.optag)*60;i++){f.trin();if(f.tid>=naeste){r.push(maaling(sim.physics,f.s,f.model,f.tid));naeste+=.1;}}
      console.log(linje(skrivLog(o.ud,`${job.id}-${job.vind}kn-${job.scene}`,job,r)));
    }
    return;
  }
  const {chromium}=require('@playwright/test');
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']});
  const arbejder=async()=>{while(jobs.length){const j=jobs.shift();try{await optag(browser,medTrim(j),o);}catch(e){console.log(j.id,j.vind,j.scene,'MISLYKKET',e.message.slice(0,300));}}};
  try{await Promise.all(Array.from({length:o.arbejdere},arbejder));}finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exit(1);});
