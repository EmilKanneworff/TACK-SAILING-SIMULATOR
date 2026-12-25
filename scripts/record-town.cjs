'use strict';
// Lists what stands in the streets of Faaborg, as the harbour is drawn, for
// assets/simulation/town.js. Run it again after moving a tree, a bench or a car:
//   node scripts/record-town.cjs [address of the game]
const {chromium}=require('@playwright/test');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage();await page.goto(process.argv[2]||'http://127.0.0.1:8080/');await page.waitForFunction(()=>window.SAILING_GAME);
 const list=await page.evaluate(()=>{
  const port=SeaChart.ports.find(p=>p.id==='faaborg-havn'),M=TackHarbourModel;M.record(port);
  const built=M.build(THREE,port,1);built.middle();built.small();return M.recorded();
 });
 await browser.close();
 // Upright poles and trunks as x, y and radius, the rest as boxes.
 const tidy=v=>+v.toFixed(2),round=list.filter(q=>q[3]===q[4]&&q[3]<.3).map(([x,y,,r])=>[tidy(x),tidy(y),r]),boxes=list.filter(q=>!(q[3]===q[4]&&q[3]<.3)).map(q=>q.map(tidy));
 const lines=(name,rows)=>{const out=[];let row=' ';for(const q of rows){const next=JSON.stringify(q)+',';if(row.length+next.length>220){out.push(row);row=' ';}row+=next;}out.push(row.replace(/,$/,''));return ` ${name}:[\n${out.join('\n')}\n ]`;};
 console.log(lines('poles',round)+',\n'+lines('things',boxes));
})();
