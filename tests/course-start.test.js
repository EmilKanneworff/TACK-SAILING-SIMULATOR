const {test,expect}=require('@playwright/test');
const path=require('path'),{pathToFileURL}=require('url');
test.use({launchOptions:{executablePath:process.env.CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',args:['--enable-unsafe-swiftshader']}});
const game=pathToFileURL(path.resolve('index.html')).href;

const race=async page=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  await page.click('#startButton');await page.click('#raceButton');
  if(await page.locator('#racePreview').isVisible())await page.locator('#racePreview .primary').click();
  await page.waitForFunction(()=>SAILING_GAME.course.phase==='countdown');
};
const tapOnMap=async(page,point)=>{
  const position=await page.evaluate(point=>SAILING_GAME.startLocationMap.worldToScreen(point),point);
  await page.locator('#startLocationMap').click({position});
};
const read=page=>page.evaluate(()=>{const {state:s,course:c}=SAILING_GAME;
  return {x:s.x,y:s.y,phase:c.phase,index:c.index,valid:c.valid,next:c.target()?.label,capsized:s.capsized,ground:!!s.ground?.contact};});

test('a press on the big map in the menu chooses where on the course to start',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await race(page);
  await page.setViewportSize({width:1000,height:700});await page.click('#preferencesButton');
  await expect(page.locator('#lobbyButton span')).toBeVisible();
  await page.click('#startLocationButton');
  const map=await page.locator('#startLocationMap').boundingBox();
  expect(map.width*map.height).toBeGreaterThan(1000*700*.5);
  const places=await page.evaluate(()=>{
    const {model,route}=SAILING_GAME.course,L=model.startLine,n=L.normal,d={x:L.b.x-L.a.x,y:L.b.y-L.a.y};
    const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k});
    return {line:{x:L.a.x+d.x*.8-n.x*12,y:L.a.y+d.y*.8-n.y*12},leg:mix(L.centre,route[0],.5),mark:{x:model.buoys[0].x,y:model.buoys[0].y}};
  });
  // On top of a mark there is no room.
  await tapOnMap(page,places.mark);await expect(page.locator('#startAtLocation')).toBeDisabled();
  await tapOnMap(page,places.line);await expect(page.locator('#startLocationStatus')).toContainText('30 sekunders');
  await page.click('#startAtLocation');await expect(page.locator('#startLocationPicker')).toBeHidden();
  const line=await read(page);expect(line).toMatchObject({phase:'countdown',valid:true,index:0});
  expect(Math.hypot(line.x-places.line.x,line.y-places.line.y)).toBeLessThan(2);
  // Out on the course: straight to it, as practice, with the next mark of one's choice.
  await page.click('#preferencesButton');await page.click('#startLocationButton');
  await tapOnMap(page,places.leg);
  await expect(page.locator('#startLeg')).not.toHaveValue('0');
  await page.selectOption('#startLeg','3');await expect(page.locator('#startLocationStatus')).toContainText('Træning');
  await page.click('#startAtLocation');
  const leg=await read(page);expect(leg).toMatchObject({phase:'racing',index:2,valid:false,capsized:false,ground:false});
  expect(Math.hypot(leg.x-places.leg.x,leg.y-places.leg.y)).toBeLessThan(3);
  await page.waitForTimeout(600);expect((await read(page)).index).toBe(2);
  // A new race keeps the place until the normal start is chosen again.
  await page.evaluate(() => document.querySelector('#restartButton').click());expect(await read(page)).toMatchObject({phase:'racing',index:2});
  await page.click('#preferencesButton');await page.click('#startLocationButton');
  await page.selectOption('#startLeg','normal');await page.click('#startAtLocation');
  expect(await read(page)).toMatchObject({phase:'countdown',index:0,valid:true});
  expect(errors).toEqual([]);
});

test('the nearest leg is found for every boat and course',async({page})=>{
  await page.goto(game);await page.waitForFunction(()=>window.SAILING_GAME);
  const bad=await page.evaluate(()=>{
    const bad=[];
    for(const boatId of ['laser','dinghy','yacht','ac75','ac72','ferry','rib','jetski','mahogni','windsurfer','skiff','29er','longship','gummi','minijet','optimist','speedboat','faaborg3'])for(const type of ['gates','triangle'])for(const direction of [0,90,225]){
      const c=new SailingCourse({...SAILING_GAME.env,boatId,courseType:type,direction},'course',type),s=c.model.spawn;
      if(c.legAt(s)!==0)bad.push([boatId,type,direction,'line']);
      const a=c.model.startLine.centre,b=c.route[0];
      if(c.legAt({x:a.x+(b.x-a.x)*.25,y:a.y+(b.y-a.y)*.25})<1)bad.push([boatId,type,direction,'beat']);
      if(type==='triangle'){const p=c.route[0],q=c.route[1];if(c.legAt({x:(p.x+q.x)/2,y:(p.y+q.y)/2})!==2)bad.push([boatId,type,direction,'reach']);}
    }
    return bad;
  });
  expect(bad).toEqual([]);
});
