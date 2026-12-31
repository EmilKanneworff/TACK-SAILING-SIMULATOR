'use strict';
// Husfabrik, the quick way: one short line a house, read off contact sheets of
// its oblique photographs.
//   node scripts/husfabrik-grov.cjs <table.txt> <area> <photo year>
// A line of the table:
//   id kind wall roof form storeys roofing door chimneys [kv=N2] [ov=S3] [p=E2]
// kind: see KINDS in assets/house-parts.js. wall and roof: a word below or
// #rrggbb. form: sadel valm halvvalm fladt ensidig. door: the side it is on.
// Writes data/husfabrik/grov/<area>.jsonl; run husfabrik-beskriv.cjs after.
// Everything on a line is read off a photograph. Where the windows and doors sit
// is guessed by the rules; a full reading in laesninger/ replaces the line.
const fs=require('node:fs'),path=require('node:path');
const {check}=require('./husfabrik-beskriv.cjs');
const WALL={white:['#ece9e1','puds'],cream:['#e4d9ba','puds'],yellow:['#dcbb6a','puds'],grey:['#a3a29c','puds'],
 redbrick:['#9c5643','mursten'],yellowbrick:['#c3a46c','mursten'],whitebrick:['#e6e3da','mursten'],
 brown:['#6a4a3a','brædder'],black:['#35322f','brædder'],green:['#66735a','brædder'],redwood:['#8c3f33','brædder'],frame:['#e8e4d8','bindingsværk']};
const ROOF={red:'#a85a42',orange:'#c0714a',brown:'#7c5b4a',black:'#3a3c3f',grey:'#80817e',dark:'#565759',rust:'#93563d',green:'#6f8570',light:'#c4c6c3',thatch:'#7d705a'};
function read(line,date){
 const [id,k,wall,roof,form,e,mat,door,sk,...more]=line.trim().split(/\s+/);
 const paint=WALL[wall]||[wall,'puds'],r={i:id,s:+id,d:date,k,v:paint,t:[form,ROOF[roof]||roof,mat],e:+e,do:door,sk:+sk};
 for(const part of more){const [name,list]=part.split('=');r[name]=Object.fromEntries(list.split(',').map(x=>[x[0],+x.slice(1)]));}
 check(r);return r;
}
module.exports={read};
if(require.main===module){
 const [table,area,date]=process.argv.slice(2);
 if(!date)throw Error('usage: husfabrik-grov.cjs <table.txt> <area> <photo year>');
 const out=fs.readFileSync(table,'utf8').split('\n').filter(l=>l.trim()&&!l.startsWith('#')).map(l=>read(l,date));
 const dir=path.resolve(__dirname,'../data/husfabrik/grov');fs.mkdirSync(dir,{recursive:true});
 fs.writeFileSync(path.join(dir,area+'.jsonl'),out.map(r=>JSON.stringify(r)).join('\n')+'\n');
 console.log(out.length,'houses');
}
