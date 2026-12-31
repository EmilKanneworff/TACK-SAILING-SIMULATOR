'use strict';
// Husfabrik, step 2b: read houses off their oblique photographs.
//   node scripts/husfabrik-laes.cjs <area> --ids id,id --fotos <folder>      new houses
//   node scripts/husfabrik-laes.cjs --kendte --fotos <folder>                the houses already read, as a test
// More: --navn claude-haiku-5-5[,claude-sonnet-5-6]  --px 10  --pr-kald 4  --kurs 7
//       --send --max-kr 10     SENDS, AND COSTS MONEY
//       --svar <folder>        take answers from files <id>.json instead (read by hand)
// Without --send and --svar nothing leaves the machine: it cuts the pictures,
// prints what would be sent and what it would cost, and stops.
// The key is read from ANTHROPIC_API_KEY= in the repository's .env, and only
// there; it is never printed.
// Photographs come first (husfabrik-fotos.py); the folder lies outside the
// repository. New houses are kept one a line in
// data/husfabrik/laesninger/<area>.jsonl with the photographs' date. With
// --kendte the answers go to <folder>/svar-<model>.jsonl, nothing in the
// repository is touched, and they are scored against the readings there. Either
// way a house is never read twice from the same photographs, so a run that
// stops can simply be started again (it picks up its batch).
const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..'),DATA=path.join(root,'data/husfabrik'),DIR=path.join(DATA,'laesninger');
const {all,check}=require('./husfabrik-beskriv.cjs');
const API='https://api.anthropic.com/v1/messages',VERSION='2026-10-21';
// USD a million tokens before the batch halving: in, out, cache read (checked
// against platform.claude.com/docs/en/about-claude/pricing, 30 December 2026).
// A 1 hour cache write costs twice the input price. Haiku's prices are for
// prompts up to 100.000 tokens, far above ours.
const PRICES={'claude-haiku-5-5':{in:.1,out:.5,read:.01},'claude-sonnet-5-6':{in:2,out:10,read:.1},'claude-opus-5-6':{in:4,out:20,read:.2}};
// Tokens of answer a house: expected (about 300 of JSON and some thinking at
// low effort), and the most the request allows.
const OUT=900,MOST=2000;
const key=(id,date)=>id+'_'+date;
function todo(ids,dates,done){const have=new Set(done.map(r=>key(r.i,r.d)));return ids.filter(id=>!have.has(key(id,dates[id])));}
const groups=(list,n)=>Array.from({length:Math.ceil(list.length/n)},(_,k)=>list.slice(k*n,(k+1)*n));
// The JSON objects in a model's text, however it wraps or breaks them.
function answers(text){
 const found=[];let depth=0,from=0,quoted=false;
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(quoted){if(c==='\\')i++;else if(c==='"')quoted=false;continue;}
  if(c==='"'&&depth)quoted=true;
  else if(c==='{'){if(!depth++)from=i;}
  else if(c==='}'&&depth&&!--depth){try{const o=JSON.parse(text.slice(from,i+1));if(o.i)found.push(o);}catch{}}
 }
 return found;
}
const imageTokens=([w,h])=>Math.ceil(w/28)*Math.ceil(h/28);
const textTokens=text=>Math.ceil(text.length/3);
// `calls` are {own: tokens not shared, houses}; `shared` is the cached prefix.
// Expected: one cache write, then reads. Ceiling: every call writes the cache
// and every answer is as long as it may be.
function estimate(calls,shared,model){
 const p=PRICES[model];if(!p)throw Error('No price for '+model);
 const own=calls.reduce((n,c)=>n+c.own,0),houses=calls.reduce((n,c)=>n+c.houses,0),half=.5/1e6;
 return {input:own+shared*calls.length,output:houses*OUT,
  usd:(own*p.in+shared*(2*p.in+Math.max(0,calls.length-1)*p.read)+houses*OUT*p.out)*half,
  most:(own*p.in+shared*calls.length*2*p.in+houses*MOST*p.out)*half};
}
// What each house is: the boxes the game builds, and its outline.
function jobs(ids){
 const world={};for(const n of ['archipelago','sea-chart','island-towns','house-factory'])require(root+'/assets/'+n)(world);
 const data=fs.readdirSync(DATA).filter(f=>f.endsWith('.json')&&f!=='beskyttet.json').flatMap(f=>JSON.parse(fs.readFileSync(path.join(DATA,f))).huse||[]);
 const game=[...world.SeaChart.ports.flatMap(p=>[...p.buildings||[],...p.town||[]]),...world.IslandTowns.flatMap(t=>t.houses)];
 return ids.map(id=>{
  const h=data.find(h=>h.id===id),tuple=h&&game.find(b=>b[0]===h.spilId);
  if(!tuple)throw Error('No house '+id+' in the game');
  const [,,,eaves,angle,...p]=tuple;
  return {id,s:h.spilId,angle,eaves:eaves/10,boxes:Array.from({length:p.length/4},(_,k)=>p.slice(k*4,k*4+4)),ring:h.omrids.v.map(q=>[q[0],q[1]]),top:Math.max(h.hoejdeKip.v||(h.hoejdeTagkant.v||3)+3,eaves/10+3)};
 });
}
// The boxes in words: cheaper than a drawn plan.
function words(job){
 const [first]=job.boxes,n=v=>Math.round(v);
 return `House ${job.id}. Eaves about ${job.eaves} m. `+job.boxes.map(([x,y,w,d],k)=>`Wing ${k}: ${n(w)} x ${n(d)} m, long side ${Math.abs(Math.cos(job.angle+(d>w?Math.PI/2:0)))>.7?'east-west':'north-south'}`+(k?`, centre ${n(x-first[0])} m east and ${n(y-first[1])} m north of wing 0`:'')).join('. ')+'.';
}
function request(model,guide,group,sizes,folder){
 const content=group.flatMap(job=>[{type:'text',text:words(job)},...Object.keys(sizes[job.id]).flatMap(side=>[{type:'text',text:'Facade '+side+':'},{type:'image',source:{type:'base64',media_type:'image/jpeg',data:fs.readFileSync(`${folder}/${job.id}_${side}_udsnit.jpg`).toString('base64')}}])]);
 return {model,max_tokens:MOST*group.length,output_config:{effort:'low'},system:[{type:'text',text:guide,cache_control:{type:'ephemeral',ttl:'1h'}}],messages:[{role:'user',content}]};
}
// ANTHROPIC_API_KEY from the .env of this checkout, or of the main one when
// this is a worktree.
function apiKey(){
 const places=[root];
 try{places.push(path.dirname(path.resolve(root,execFileSync('git',['rev-parse','--git-common-dir'],{cwd:root,encoding:'utf8'}).trim())));}catch{}
 for(const place of places){
  const file=path.join(place,'.env');if(!fs.existsSync(file))continue;
  const line=fs.readFileSync(file,'utf8').split('\n').find(l=>/^\s*ANTHROPIC_API_KEY\s*=/.test(l));
  const value=line&&line.slice(line.indexOf('=')+1).trim().replace(/^["']|["']$/g,'');
  if(value)return value;
 }
 return null;
}
async function call(url,secret,body){
 const r=await fetch(url,{method:body?'POST':'GET',headers:{'x-api-key':secret,'anthropic-version':VERSION,'content-type':'application/json'},body:body&&JSON.stringify(body)});
 if(!r.ok)throw Error('API '+r.status+': '+(await r.text()).slice(0,300));
 return r;
}
// Sends one batch, or picks up the one already sent, and returns the texts.
async function batch(requests,secret,state){
 let id=fs.existsSync(state)?fs.readFileSync(state,'utf8').trim():null;
 if(!id){id=(await (await call(API+'/batches',secret,{requests:requests.map((params,k)=>({custom_id:'huse-'+k,params}))})).json()).id;fs.writeFileSync(state,id);}
 console.log('Batch',id,'sendt. Venter; kommandoen kan stoppes og startes igen.');
 let status;
 while((status=await (await call(API+'/batches/'+id,secret)).json()).processing_status!=='ended')await new Promise(ok=>setTimeout(ok,30000));
 const lines=(await (await call(status.results_url,secret)).text()).split('\n').filter(Boolean).map(l=>JSON.parse(l));
 fs.unlinkSync(state);
 const texts=[],used={};
 for(const {custom_id,result} of lines){
  if(result.type!=='succeeded'){console.log(custom_id,result.type,JSON.stringify(result.error||'').slice(0,200));continue;}
  const m=result.message;if(m.stop_reason!=='end_turn')console.log(custom_id,'stopped:',m.stop_reason);
  for(const [k,v] of Object.entries(m.usage))if(typeof v==='number')used[k]=(used[k]||0)+v;
  texts.push(m.content.filter(b=>b.type==='text').map(b=>b.text).join('\n'));
 }
 return {texts,used};
}
async function main(argv){
 const opt={navn:'claude-haiku-5-5,claude-sonnet-5-6',px:'10','pr-kald':'4',kurs:'7',python:'python3'};
 let area=null;
 for(let i=0;i<argv.length;i++){
  if(!argv[i].startsWith('--')){area=argv[i];continue;}
  const name=argv[i].slice(2);opt[name]=name==='send'||name==='kendte'?true:argv[++i];
 }
 if(!opt.fotos||!opt.kendte&&(!area||!opt.ids))throw Error('usage: husfabrik-laes.cjs (<area> --ids id,id | --kendte) --fotos <folder>');
 const readings=all(),ids=opt.kendte?readings.map(r=>r.i):opt.ids.split(',');
 const dates=Object.fromEntries(ids.map(id=>[id,Object.values(JSON.parse(fs.readFileSync(`${opt.fotos}/${id}_kamera.json`)).fotos).map(f=>f.dato).sort().at(-1)]));
 // Answers read by hand are one reading, whatever models are named.
 const models=opt.svar&&!opt.kendte?['svar']:opt.navn.split(','),guide=fs.readFileSync(path.join(__dirname,'husfabrik-vejledning.txt'),'utf8');
 const store=model=>opt.kendte?path.join(opt.fotos,'svar-'+model+'.jsonl'):path.join(DIR,area+'.jsonl');
 const stored=file=>fs.existsSync(file)?fs.readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)):[];
 const save=(model,made,found)=>{
  for(const r of found){
   const job=made.find(j=>j.id===r.i);
   if(!job){console.log('Svar om et hus, der ikke blev spurgt om:',r.i);continue;}
   const record={s:job.s,d:dates[job.id],...r};
   try{check(record);}catch(e){
    console.log('Kan ikke bygges:',e.message);
    // In a test the bad answer is kept: the score shows it.
    if(!opt.kendte)continue;
   }
   fs.mkdirSync(path.dirname(store(model)),{recursive:true});fs.appendFileSync(store(model),JSON.stringify(record)+'\n');
  }
 };
 for(const model of models){
  const left=todo(ids,dates,opt.kendte?stored(store(model)):all());
  console.log(`\n== ${model}: ${ids.length-left.length} læst, ${left.length} mangler`);
  if(opt.svar){
   save(model,jobs(left),left.flatMap(id=>{const f=`${opt.svar}/${id}.json`;return fs.existsSync(f)?answers(fs.readFileSync(f,'utf8')):[];}));
  }else if(left.length){
   const made=jobs(left),list=path.join(opt.fotos,'kasser.json');
   fs.writeFileSync(list,JSON.stringify(made));
   execFileSync(opt.python,['-E',path.join(__dirname,'husfabrik-udsnit.py'),list,opt.fotos,opt.px],{stdio:'inherit'});
   const sizes=JSON.parse(fs.readFileSync(path.join(opt.fotos,'udsnit.json')));
   const packs=groups(made,+opt['pr-kald']);
   const calls=packs.map(group=>({houses:group.length,own:group.reduce((n,j)=>n+textTokens(words(j))+Object.values(sizes[j.id]).reduce((m,s)=>m+imageTokens(s)+4,0),0)}));
   const shared=textTokens(guide),e=estimate(calls,shared,model),kr=v=>(v*+opt.kurs).toFixed(2)+' kr';
   const images=left.reduce((n,id)=>n+Object.values(sizes[id]).reduce((m,s)=>m+imageTokens(s),0),0);
   const show=path.join(opt.fotos,'sendes-'+model+'.json');
   fs.writeFileSync(show,JSON.stringify(packs.map((group,k)=>{const r=request(model,guide,group,sizes,opt.fotos);for(const c of r.messages[0].content)if(c.type==='image')c.source.data=`<${c.source.data.length} tegn base64>`;return {custom_id:'huse-'+k,params:r};}),null,1));
   console.log(`POST ${API}/batches  anthropic-version ${VERSION}`);
   console.log(`model ${model}, effort low, max_tokens ${MOST} pr. hus, fælles vejledning (${shared} tokens) i cache i 1 time`);
   packs.forEach((group,k)=>console.log(`huse-${k} (${calls[k].own} tokens + vejledning)\n`+group.map(j=>`   ${words(j)}\n   billeder: ${Object.entries(sizes[j.id]).map(([side,s])=>`${side} ${s[0]}x${s[1]} (${imageTokens(s)})`).join(', ')}`).join('\n')));
   console.log(`Alt, der sendes: ${show} og ${path.join(__dirname,'husfabrik-vejledning.txt')}`);
   console.log(`Skøn: ${Math.round(e.input/left.length)} tokens ind pr. hus (heraf billeder ${Math.round(images/left.length)}), ${OUT} ud. I alt ${kr(e.usd)} (${e.usd.toFixed(3)} USD). Loft, hvis alt går galt: ${kr(e.most)}. Kurs ${opt.kurs}. 1.000 huse: ca. ${kr(e.usd/left.length*1000)}.`);
   if(!opt.send){console.log('Intet er sendt.');continue;}
   const limit=Number(opt['max-kr']);
   if(!(limit>0))throw Error('--send kræver --max-kr <kroner>');
   if(e.most*+opt.kurs>limit)throw Error(`Sender ikke: loftet ${kr(e.most)} er over --max-kr ${limit}`);
   const secret=apiKey();if(!secret)throw Error('Sender ikke: ANTHROPIC_API_KEY står ikke i .env');
   const {texts,used}=await batch(packs.map(group=>request(model,guide,group,sizes,opt.fotos)),secret,path.join(opt.fotos,`batch-${opt.kendte?'kendte':area}-${model}.txt`));
   save(model,made,texts.flatMap(answers));
   const p=PRICES[model],real=((used.input_tokens||0)*p.in+(used.cache_creation_input_tokens||0)*2*p.in+(used.cache_read_input_tokens||0)*p.read+(used.output_tokens||0)*p.out)/2e6;
   console.log('Forbrugt:',JSON.stringify(used),'=',kr(real));
  }
  if(opt.kendte&&(opt.send||opt.svar))require('./husfabrik-score.cjs').report(store(model));
 }
}
module.exports={todo,groups,answers,estimate,imageTokens,words,apiKey};
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exit(1);});
