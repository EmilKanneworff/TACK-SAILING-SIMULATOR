'use strict';
// Husfabrik, step 2b: read houses off their oblique photographs.
//   node scripts/husfabrik-laes.cjs <area> --ids id,id --fotos <folder outside the repo>
//     [--model mock|svar|api] [--svar <folder>] [--send] [--navn claude-opus-5-6] [--pr-kald 4] [--python python3]
// Photographs come first (husfabrik-fotos.py). Answers are kept one house a
// line in data/husfabrik/laesninger/<area>.jsonl with the photographs' date, so
// a house is never read twice from the same photographs, and a run that stops
// can simply be started again.
//   mock  (default) makes the sheets and says what the calls would cost. No call.
//   svar  takes answers from files in --svar (read by hand, or saved earlier).
//   api   the Message Batches API. COSTS MONEY: nothing is sent without --send.
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),DIR=path.join(root,'data/husfabrik/laesninger');
const {all,check}=require('./husfabrik-beskriv.cjs');
// USD per million tokens, in and out, before the batch halving (December 2026).
const PRICES={'claude-opus-5-6':[4,20],'claude-sonnet-5-6':[2,10],'claude-haiku-5-5':[.1,.5]};
const key=(id,date)=>id+'_'+date;
// Houses still to read: not already read from photographs of this date.
function todo(ids,dates,done){const have=new Set(done.map(r=>key(r.i,r.d)));return ids.filter(id=>!have.has(key(id,dates[id])));}
const groups=(list,n)=>Array.from({length:Math.ceil(list.length/n)},(_,k)=>list.slice(k*n,(k+1)*n));
// The houses' answers in a model's text: one JSON object a line.
const answers=text=>text.split('\n').map(l=>l.trim()).filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
function estimate(sheets,perCall,guideChars,outPerHouse=900){
 const calls=Math.ceil(sheets.length/perCall),image=sheets.reduce((n,s)=>n+s.w*s.h/750,0),text=calls*guideChars/3.5,out=sheets.length*outPerHouse;
 return {calls,input:Math.round(image+text),output:Math.round(out),usd:Object.fromEntries(Object.entries(PRICES).map(([m,[i,o]])=>[m,((image+text)*i+out*o)/2e6]))};
}
// What each house is, for its sheet: the boxes the game builds, and its outline.
function jobs(area,ids){
 const world={};for(const n of ['archipelago','sea-chart','island-towns','house-factory'])require(root+'/assets/'+n)(world);
 const data=JSON.parse(fs.readFileSync(`${root}/data/husfabrik/${area}.json`)).huse;
 const game=[...world.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]]),...world.IslandTowns.flatMap(t=>t.houses)];
 return ids.map(id=>{
  const h=data.find(h=>h.id===id),tuple=h&&game.find(b=>b[0]===h.spilId);
  if(!tuple)throw Error('No house '+id+' in the game');
  const [,,,eaves,angle,...p]=tuple;
  return {id,s:h.spilId,angle,eaves:eaves/10,boxes:Array.from({length:p.length/4},(_,k)=>p.slice(k*4,k*4+4)),ring:h.omrids.v.map(q=>[q[0],q[1]]),top:h.hoejdeKip.v||(h.hoejdeTagkant.v||3)+3};
 });
}
async function main(argv){
 const [area,...rest]=argv,opt={model:'mock',navn:'claude-opus-5-6','pr-kald':'4',python:'python3'};
 for(let i=0;i<rest.length;i++){const name=rest[i].slice(2);opt[name]=name==='send'?true:rest[++i];}
 if(!area||!opt.ids||!opt.fotos)throw Error('usage: husfabrik-laes.cjs <area> --ids id,id --fotos <folder>');
 const file=path.join(DIR,area+'.jsonl'),ids=opt.ids.split(',');
 const meta=Object.fromEntries(ids.map(id=>[id,JSON.parse(fs.readFileSync(`${opt.fotos}/${id}_kamera.json`))]));
 const dates=Object.fromEntries(ids.map(id=>[id,Object.values(meta[id].fotos).map(f=>f.dato).sort().at(-1)]));
 const left=todo(ids,dates,all());
 console.log(ids.length-left.length,'already read,',left.length,'to read');
 if(!left.length)return;
 const made=jobs(area,left),list=path.join(opt.fotos,'kasser.json');
 fs.writeFileSync(list,JSON.stringify(made));
 execFileSync(opt.python,['-I',path.join(__dirname,'husfabrik-ark.py'),list,opt.fotos],{stdio:'inherit'});
 const guide=fs.readFileSync(path.join(__dirname,'husfabrik-vejledning.txt'),'utf8'),perCall=+opt['pr-kald'];
 const save=found=>{
  for(const r of found){
   const job=made.find(j=>j.id===r.i);
   if(!job){console.log('Answer for a house not asked about:',r.i);continue;}
   const record={s:job.s,d:dates[job.id],...r};
   try{check(record);fs.mkdirSync(DIR,{recursive:true});fs.appendFileSync(file,JSON.stringify(record)+'\n');}
   catch(e){console.log('Not saved, look at it by hand:',e.message);}
  }
 };
 if(opt.model==='svar'){
  save(left.flatMap(id=>{const f=`${opt.svar}/${id}.json`;return fs.existsSync(f)?answers(fs.readFileSync(f,'utf8')):[];}));
 }else if(opt.model==='api'&&opt.send){
  const Anthropic=require('@anthropic-ai/sdk'),client=new Anthropic();
  const batch=await client.messages.batches.create({requests:groups(left,perCall).map((group,k)=>({custom_id:'huse-'+k,params:{
   model:opt.navn,max_tokens:16000,output_config:{effort:'low'},
   system:[{type:'text',text:guide,cache_control:{type:'ephemeral'}}],
   messages:[{role:'user',content:group.flatMap(id=>[{type:'text',text:'House '+id},{type:'image',source:{type:'base64',media_type:'image/jpeg',data:fs.readFileSync(`${opt.fotos}/${id}_ark.jpg`).toString('base64')}}])}]
  }}))});
  console.log('Batch',batch.id);
  while((await client.messages.batches.retrieve(batch.id)).processing_status!=='ended')await new Promise(ok=>setTimeout(ok,60000));
  for await(const {result} of await client.messages.batches.results(batch.id))if(result.type==='succeeded')save(answers(result.message.content.filter(b=>b.type==='text').map(b=>b.text).join('\n')));else console.log('A call failed; run again to retry.');
 }else{
  const sheets=left.map(()=>({w:1540,h:900})),e=estimate(sheets,perCall,guide.length);
  console.log('Nothing sent.',e.calls,'calls,',e.input,'tokens in,',e.output,'out (assumed). Batch price:',Object.entries(e.usd).map(([m,v])=>m+' $'+v.toFixed(3)).join(', '));
 }
}
module.exports={todo,groups,answers,estimate};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exit(1);});
