'use strict';
// GeoDanmark for one box from Dataforsyningen's Download API (CC BY 4.0).
// The key is read from a file outside the repo (or DATAFORSYNING_TOKEN) and is
// never printed; the finished file is fetched without it.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process');
const SERVER='https://download.dataforsyningen.dk';
const KEY_FILE=path.join(os.homedir(),'Documents/TACK-referencer/byer/dataforsyningen-token.txt');
const PROCESS='danmarks-geografi---geodanmark:a2c2f901';
module.exports=async function hent(bbox,dir,outputCrs='CRS84'){
 const key=(process.env.DATAFORSYNING_TOKEN||fs.readFileSync(KEY_FILE,'utf8')).trim(),auth={Authorization:'Bearer '+key};
 const call=async(url,init={})=>{const r=await fetch(url,{...init,headers:{...auth,...init.headers}});if(!r.ok)throw Error('Download-API svarede '+r.status+' på '+new URL(url).pathname);return r.json();};
 const started=await call(`${SERVER}/processes/${PROCESS}/execution`,{method:'POST',headers:{'Content-Type':'application/json',Prefer:'respond-async'},
  body:JSON.stringify({inputs:{area:{bbox,crs:'EPSG:25832'},format:'gpkg',outputCrs}})});
 let job=started;
 for(let i=0;i<120&&['accepted','running'].includes(job.status);i++){await new Promise(done=>setTimeout(done,3000));job=await call(`${SERVER}/jobs/${started.jobID}`);}
 if(job.status!=='successful')throw Error('Jobbet endte som '+job.status);
 const results=await call(`${SERVER}/jobs/${started.jobID}/results`);
 const links=[];(function find(v){if(!v||typeof v!=='object')return;if(typeof v.href==='string')links.push(v.href);Object.values(v).forEach(find);})(results);
 if(!links.length)throw Error('Ingen fil i svaret');
 fs.mkdirSync(dir,{recursive:true});
 for(const [n,href] of links.entries()){
  const r=await fetch(href);if(!r.ok)throw Error('Filen kunne ikke hentes: '+r.status);
  const body=Buffer.from(await r.arrayBuffer());
  if(body.subarray(0,2).toString()==='PK'){const zip=path.join(dir,`gd${n}.zip`);fs.writeFileSync(zip,body);execFileSync('unzip',['-o','-q','-j',zip,'-d',dir]);fs.unlinkSync(zip);}
  else fs.writeFileSync(path.join(dir,`gd${n}.gpkg`),body);
 }
};
