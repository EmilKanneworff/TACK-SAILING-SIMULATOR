'use strict';
// Husfabrik: how close a model's readings come to the ones in the repository.
//   node scripts/husfabrik-score.cjs <answers.jsonl>
// The readings in data/husfabrik/laesninger are the yardstick. They were made
// by a larger model looking at the same photographs, not measured on site, so
// 100 means "the same reading", not "the truth".
const fs=require('node:fs');
const {all}=require('./husfabrik-beskriv.cjs');
const parts=require('../assets/house-parts.js');
const WEIGHT={vinduer:35,doere:15,skorstene:10,tagform:15,vaegfarve:10,tagfarve:10,etager:5};
// Openings facade by facade, as built from a reading.
function openings(r){
 const v=parts.unpack(r),windows={},doors={};
 const add=(to,at,n)=>to[at]=(to[at]||0)+n;
 v.floeje.forEach((wing,i)=>{for(const [side,s] of Object.entries(wing.sider)){add(windows,i+side,(s.vinduer||[]).reduce((n,row)=>n+row.x.length,0));add(doors,i+side,(s.doere||[]).length+(s.porte||[]).length);}});
 for(const a of v.tilbygninger||[]){add(windows,a.floej+a.side,(a.vinduer||[]).reduce((n,row)=>n+row.x.length,0));add(doors,a.floej+a.side,(a.doere||[]).length);}
 return {windows,doors,chimneys:v.skorstene.length};
}
// 1 when every facade has the right number; less for each missing or invented one.
function share(want,got){
 let right=0,total=0;
 for(const at of new Set([...Object.keys(want),...Object.keys(got)])){right+=Math.min(want[at]||0,got[at]||0);total+=Math.max(want[at]||0,got[at]||0);}
 return total?right/total:1;
}
const sum=o=>Object.values(o).reduce((a,b)=>a+b,0);
// 1 for colours the eye takes for the same, 0 for clearly different ones.
function colour(a,b){
 const rgb=h=>[1,3,5].map(i=>parseInt(String(h).slice(i,i+2),16)),d=Math.hypot(...rgb(a).map((v,i)=>v-rgb(b)[i]));
 return Number.isFinite(d)?Math.max(0,Math.min(1,(110-d)/80)):0;
}
function score(want,got){
 const nothing={fields:Object.fromEntries(Object.keys(WEIGHT).map(k=>[k,0])),total:0,counts:null};
 if(!got)return nothing;
 try{
  const a=openings(want),b=openings(got);
  const fields={vinduer:share(a.windows,b.windows),doere:share(a.doors,b.doors),skorstene:Math.max(a.chimneys,b.chimneys)?Math.min(a.chimneys,b.chimneys)/Math.max(a.chimneys,b.chimneys):1,
   tagform:+(want.t[0]===got.t[0]),vaegfarve:colour(want.v[0],got.v[0]),tagfarve:colour(want.t[1],got.t[1]),etager:+(want.e===got.e)};
  return {fields,total:Object.entries(WEIGHT).reduce((n,[k,w])=>n+w*fields[k],0),
   counts:{vinduer:[sum(b.windows),sum(a.windows)],doere:[sum(b.doors),sum(a.doors)],skorstene:[b.chimneys,a.chimneys]}};
 }catch{return nothing;}
}
function report(file){
 const got=new Map(fs.readFileSync(file,'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).map(r=>[r.i,r]));
 const rows=all().map(want=>({id:want.i,name:want.n||want.i,answered:got.has(want.i),...score(want,got.get(want.i))}));
 const pc=v=>String(Math.round(v*100)).padStart(3);
 console.log('\nhus                                       score  vind døre skor  form væg  tag  etg   vinduer døre skorst (svar/vores)');
 for(const r of rows)console.log(r.name.slice(0,40).padEnd(40),String(Math.round(r.total)).padStart(5),' ',Object.keys(WEIGHT).map(k=>pc(r.fields[k])).join('  '),' ',r.counts?Object.values(r.counts).map(c=>c.join('/')).join('  '):(r.answered?'kan ikke bygges':'intet svar'));
 const mean=f=>rows.reduce((n,r)=>n+f(r),0)/rows.length;
 const totals={houses:rows.length,answered:rows.filter(r=>r.answered).length,score:Math.round(mean(r=>r.total)),fields:Object.fromEntries(Object.keys(WEIGHT).map(k=>[k,Math.round(mean(r=>r.fields[k])*100)]))};
 console.log('\nI ALT',totals.score,'af 100;',totals.answered,'af',totals.houses,'huse besvaret;',JSON.stringify(totals.fields));
 fs.writeFileSync(file.replace(/\.jsonl$/,'')+'-score.json',JSON.stringify({totals,rows},null,1));
 return totals;
}
module.exports={score,report,WEIGHT};
if(require.main===module){if(!process.argv[2])throw Error('usage: husfabrik-score.cjs <answers.jsonl>');report(process.argv[2]);}
