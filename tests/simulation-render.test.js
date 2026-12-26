'use strict';

const { test, expect } = require('@playwright/test');
const { introOption, openDial, chooseReef } = require('../scripts/browser-setup.cjs');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const game = process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href;

test.use({ launchOptions: {
  executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  args: ['--enable-unsafe-swiftshader']
} });

test('normal drawing accepts immutable physical snapshots for all five boats', async ({ page }) => {
  await page.clock.install();
  await page.goto(process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href);
  await page.locator('#startButton:enabled').waitFor();
  for (const boat of ['laser','dinghy','yacht','ac75','ac72']) {
    if (boat === 'laser') await page.click('#startButton');
    else {
      await page.keyboard.press('KeyB');
      await page.locator('[data-boat="' + boat + '"]').click();
    }
    await page.clock.runFor(250);
    const result = await page.evaluate(() => {
      const { scene, state, course, env } = SAILING_GAME;
      function freeze(object) {
        if (!object || typeof object !== 'object' || Object.isFrozen(object) || ArrayBuffer.isView(object)) return object;
        for (const value of Object.values(object)) freeze(value);
        return Object.freeze(object);
      }
      const before = [state.x, state.y, state.theta, state.heel, state.pitch, state.time, state.heave];
      const input = freeze(structuredClone(state));
      scene.update(input, env, course, 1 / 60, { quality: 'low' });
      const after = [state.x, state.y, state.theta, state.heel, state.pitch, state.time, state.heave];
      return { before, after, displayed: [scene.boatRoot.position.x, -scene.boatRoot.position.z, scene.heading.rotation.y],
        boat: scene.boatId };
    });
    expect(result.boat).toBe(boat);
    expect(result.after).toEqual(result.before);
    expect(result.displayed).toEqual(result.before.slice(0, 3));
  }
});

test('a hard crew command survives the safety posture during righting', async ({ page }) => {
  await page.clock.install();
  await page.goto(process.env.TACK_URL || pathToFileURL(path.resolve('index.html')).href);
  await page.locator('#startButton:enabled').waitFor();
  await (await introOption(page,'#introWeatherEdit')).click();
  await page.locator('#windSpeed').fill('0');
  await page.keyboard.press('Escape');
  await page.click('#startButton');
  await page.clock.pauseAt(await page.evaluate(() => Date.now()+100));
  await page.keyboard.press('Digit2');
  await page.keyboard.press('KeyE');
  await page.keyboard.press('KeyX');
  await page.clock.runFor(900);
  await expect(page.locator('#foreAftSetting')).toHaveValue('50');
  await page.evaluate(() => {
    SAILING_GAME.state.heel = 2;
    SAILING_GAME.state.heelRate = 0;
  });
  await page.clock.runFor(450);
  expect(await page.evaluate(()=>!!SAILING_GAME.state.capsizeMotion&&!SAILING_GAME.state.recovering)).toBe(true);
  for(let i=0;i<32&&!await page.evaluate(()=>SAILING_GAME.state.recovering);i++)await page.clock.runFor(100);
  await page.clock.runFor(100);
  const during = await page.evaluate(() => ({
    recovering: SAILING_GAME.state.recovering,
    actual: SAILING_GAME.state.crewPose,
    command: SAILING_GAME.state.crewTarget.pose
  }));
  expect(during).toEqual({ recovering: true, actual: 1, command: 2 });
  await expect(page.locator('#pose2')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#crewStarboard')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#foreAftSetting')).toHaveValue('50');
  await page.clock.runFor(11200);
  const after = await page.evaluate(() => ({
    command: SAILING_GAME.state.crewTarget.pose,
    pose: SAILING_GAME.state.crewPose,
    side: SAILING_GAME.state.crewSide,
    recovering: SAILING_GAME.state.recovering
  }));
  expect(after).toEqual({ command: 2, pose: 2, side: 1, recovering: false });
  await expect(page.locator('#foreAftSetting')).toHaveValue('50');
});

test('Turbåd 43 moves the rendered and physical crew onto the side deck from the normal controls', async ({ page }) => {
 // The weight stays where the player puts it.
 await page.addInitScript(()=>localStorage.setItem('fri-vind.settings.v3',JSON.stringify({personal:{crewReflex:false}})));
  await page.clock.install();
  await page.goto(game);
  await page.click('#startButton');
  await page.keyboard.press('KeyB');
  await page.locator('[data-boat="yacht"]').click();
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 400));
  await page.evaluate(() => {
    const { env, state } = SAILING_GAME;
    Object.assign(env, { speed: 10, direction: 180, gusts: 0, waveHeight: 0, chop: 0, shelter: false });
    Object.assign(state, SailPhysics.createState({ boatId: 'yacht', x: 0, y: -5000, theta: 0,
      vx: 10 / 1.9438444924, vy: 0, heel: -25 * SailPhysics.DEG, sheet: .65, crewPose: 2, crewSide: 1 }, env));
    state.windClimate = { speed: 10, direction: 180, gusts: 0 };
    SailingWeather.initialize(state, env);
  });
  const read = () => page.evaluate(() => {
    const { state, scene } = SAILING_GAME;
    return { pose: state.crewPoseBlend, side: state.crewSide, physicalZ: state.crewCG.z,
      visibleZ: scene.visibleCrewPose.cg.z, people: scene.visibleCrewPose.members.length };
  });
  await page.keyboard.press('1');
  await page.clock.runFor(1500);
  const inside = await read();
  await openDial(page, 'crew');
  await page.locator('.part-card [data-act=pose3]').click();
  await page.keyboard.press('Escape');
  await page.clock.runFor(1900);
  const onDeck = await read();
  expect(inside.pose).toBeLessThan(1.01);
  expect(inside.visibleZ).toBeLessThan(.2);
  expect(onDeck.pose).toBeGreaterThan(2.98);
  // Mean of three sailors on the side deck and one at the wheel.
  expect(onDeck.physicalZ - inside.physicalZ).toBeGreaterThan(1.3);
  expect(onDeck.visibleZ).toBeCloseTo(onDeck.physicalZ, 1);
  expect(onDeck).toMatchObject({ side: 1, people: 4 });
});

test('the Laser mounts its Blender model, waterline materials and skinned sailor', async ({page}) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.scene.hullWetUniforms?.active.value === 1);
  const art = await page.evaluate(() => {
    const {scene} = SAILING_GAME, {person} = scene;
    const hull = scene.hull.getObjectByName('Laser · Hull'), bounds = new THREE.Box3();
    for (const mesh of hull.children) {
      mesh.geometry.computeBoundingBox();
      bounds.union(mesh.geometry.boundingBox);
    }
    const wetted = hull.children.every(mesh =>
      mesh.material.customProgramCacheKey() === 'local-hull-water-film' && mesh.layers.isEnabled(7));
    return {detailed: scene.laserDetailed, vest: person.detailedVest.visible,
      bones: person.rig.bones.length, wetted,
      length: bounds.max.x - bounds.min.x,
      beam: bounds.max.z - bounds.min.z};
  });
  expect(art.detailed).toBe(true);
  expect(art.vest).toBe(true);
  expect(art.bones).toBe(14);
  expect(art.wetted).toBe(true);
  expect(art.length).toBeCloseTo(4.23, 3);
  expect(art.beam).toBeCloseTo(1.37, 3);
});

test('the Laser sails with the local fallback when the model is missing', async ({page}) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(window, 'TackLaserGlb', {get: () => null, set: () => {}});
  });
  await page.goto(game);
  await page.click('#startButton');
  await page.locator('#sea').focus();
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(() => SAILING_GAME.state.rudder > .03);
  await page.keyboard.up('ArrowRight');
  expect(await page.evaluate(() => {
    const {scene} = SAILING_GAME;
    return !scene.laserDetailed && scene.hullMesh.isMesh && scene.person.rig.mesh.isSkinnedMesh;
  })).toBe(true);
  expect(errors).toEqual([]);
});

test('a fully hiking Laser sailor reboards to windward, sets off and steers after righting', async ({page}) => {
  test.setTimeout(90000);
  await page.clock.install();
  await page.goto(game);
  await page.click('#startButton');
  await page.clock.pauseAt(await page.evaluate(() => Date.now()+1500));
  await page.evaluate(() => {
    const {state,env} = SAILING_GAME, P = SailPhysics;
    Object.assign(env,{speed:10.7,direction:0,gusts:0,waveHeight:0,chop:0,shelter:false,difficulty:'hard'});
    Object.assign(state,TackSimulation.createBoat('laser',{
      x:0,y:-5000,theta:(90-87)*P.DEG,vx:0,vy:0,sheet:.05,crewPose:1,crewSide:-1
    },env));
    SailingWeather.initialize(state,env);
    document.getElementById('sea').focus();
  });
  await chooseReef(page, 2);
  await page.locator('#sea').focus();
  await page.keyboard.press('Digit3');
  await page.keyboard.press('KeyE');
  await page.clock.runFor(350);
  expect(await page.evaluate(() => SAILING_GAME.state.crewSide)).toBe(1);
  await page.evaluate(() => {
    Object.assign(SAILING_GAME.state,{capsized:true,heel:1.8,heelRate:0});
  });
  await page.clock.runFor(11400);
  const result = await page.evaluate(() => {
    const {state,scene} = SAILING_GAME;
    return {recovering:state.recovering,recovered:!!state.lastRecovery,side:state.crewSide,
      windward:SailPhysics.windwardCrewSide(state.wind),shown:scene.visibleCrewPose?.side,
      seated:state.reboardedInside,pose:state.crewPose,previous:state.crewTarget.pose,reef:state.cruiserRig.reefTarget};
  });
  expect(result).toMatchObject({recovering:false,recovered:true,side:1,windward:1,seated:true,pose:1,previous:3,reef:2});
  expect(result.shown).toBeGreaterThan(.95);
  await expect(page.locator('#pose1')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('#reefSetting')).toHaveValue('2');
  await page.clock.runFor(4200);
  await page.locator('#sheetControl').fill('35');
  await page.locator('#sea').focus();
  await page.keyboard.press('Digit2');
  const read = () => page.evaluate(() => {
    const s=SAILING_GAME.state, axis=SailPhysics.axes(s.theta);
    return {pose:s.crewPose,side:s.crewSide,recoveries:s.lastRecovery.id,capsized:s.capsized,
      theta:s.theta,drive:s.sail.drive,angle:s.wind.twa/SailPhysics.DEG,heel:s.heel/SailPhysics.DEG,way:(s.vx-s.waterX)*axis.fx+(s.vy-s.waterY)*axis.fy};
  });
  await page.clock.runFor(1500);
  const sailing=await read();
  expect(sailing).toMatchObject({pose:2,side:1,recoveries:1,capsized:false});
  expect(sailing.way).toBeGreaterThan(1.2);
  expect(sailing.drive).toBeGreaterThan(0);
  await page.keyboard.down('ArrowLeft');
  await page.keyboard.press('Digit3');
  await page.clock.runFor(1650);
  await page.keyboard.up('ArrowLeft');
  await page.keyboard.press('Digit0');
  const steered=await read();
  const turn=steered.theta-sailing.theta;
  expect(Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI).toBeGreaterThan(4);
  expect(steered).toMatchObject({recoveries:1,capsized:false});
  await page.clock.runFor(2000);
  const underway=await read();
  expect(underway).toMatchObject({pose:3,side:1,recoveries:1,capsized:false});
  expect(underway.way).toBeGreaterThan(sailing.way);
});

test('the first sail impact produces spray at the waterline without modifying the physical state',async({page})=>{
  await page.goto(game);
  await page.click('#startButton');
  const result=await page.evaluate(()=>{
    const {scene,env,course}=SAILING_GAME,P=SailPhysics;
    const field={...env,boatId:'laser',speed:5,direction:0,gusts:.1,waveHeight:.22,chop:.4,
      shelter:false,difficulty:'hard',windReferenceHeight:2};
    const s=TackSimulation.createBoat('laser',{x:0,y:-8000,theta:0,heel:1.12,heelRate:1.4,vx:1.6,
      vy:0,crewSide:1,crewPose:2,sheet:.68},field);
    let at;
    for(let i=0;i<140;i++){
      P.step(s,{},field,1/60);
      at=s.hydro.immersedMain?.entry;
      if(at)break;
    }
    if(!at)return null;
    const before=JSON.stringify(s);
    scene.update(s,field,course,1/60,{quality:'low',cameraMode:0,windArrows:false});
    const drops=scene.spray.filter(d=>Math.hypot(at.x-d.x,at.y-d.y)<.2&&d.h>=at.height);
    return {drops:drops.length,stable:JSON.stringify(s)===before,wet:s.hydro.immersedMain.area};
  });
  expect(result).not.toBeNull();
  expect(result.drops).toBeGreaterThan(0);
  expect(result.stable).toBe(true);
  expect(result.wet).toBeGreaterThan(0);
});

test('the gear on deck answers the wind, the sheet and the crew', async ({ page }) => {
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.goto(game);
  await page.locator('#startButton:enabled').waitFor();
  await page.click('#startButton');
  const report = await page.evaluate(() => {
    const { scene, env } = SAILING_GAME, D = Math.PI / 180, dt = 1 / 60, out = {};
    Object.assign(env, { speed: 7, direction: 0, gusts: 0, difficulty: 'easy', shelter: false });
    for (const id of ['laser', 'dinghy', 'yacht', 'ac75', 'ac72']) {
      const h = 25 * D, v = id.startsWith('ac') ? 12 : 3;
      const s = SailPhysics.createState({ boatId: id, x: 0, y: -13000, theta: h, vx: v * Math.cos(h), vy: v * Math.sin(h), sheet: .3, crewPose: 2 }, env);
      const actor = scene.createBoatActor(id), fit = actor.fittings;
      const step = sheetTarget => { SailPhysics.step(s, { crewPose: 2, sheetTarget }, env, dt); actor.updateBoat(s, env, dt); };
      for (let i = 0; i < 120; i++) step(.3);
      const before = { turn: fit.turn, grind: fit.grind };
      let hauled = 0;
      for (let i = 0; i < 25; i++) { step(1); hauled = Math.max(hauled, fit.haul); }
      const vane = fit.vane.getWorldDirection(scene.V(0, 0, 0)) && scene.V(1, 0, 0).applyQuaternion(fit.vane.quaternion);
      const error = Math.acos(Math.min(1, vane.x * Math.cos(s.wind.awa) + vane.z * Math.sin(s.wind.awa))) / D;
      const static_ = ['boat-fittings', 'boat-metalwork'].map(name => actor.hull.getObjectByName(name).geometry.index.count / 3);
      const crank = fit.cranks?.[0]?.crank, hands = crank && fit.cranks[0].person.hands[1].position;
      out[id] = { error, hauled, turned: fit.turn !== before.turn, ground: fit.grind !== before.grind, triangles: static_[0] + static_[1],
        grip: crank ? Math.abs(Math.hypot(hands.x - crank.x, hands.y - crank.y) - crank.radius) : null,
        flag: fit.flag ? [...fit.flag.geometry.attributes.position.array].every(Number.isFinite) : null };
      actor.disposeBoat();
    }
    return out;
  });
  for (const [id, r] of Object.entries(report)) {
    const story = id + ' ' + JSON.stringify(r);
    expect(r.error, story).toBeLessThan(12);
    expect(r.hauled, story).toBeGreaterThan(.2);
    expect(r.turned, story).toBe(true);
    // The merged gear must stay cheap on a modest machine.
    expect(r.triangles, story).toBeLessThan(16000);
    if (r.grip !== null) { expect(r.ground, story).toBe(true); expect(r.grip, story).toBeLessThan(.05); }
  }
  expect(report.yacht.flag).toBe(true);
  expect(errors).toEqual([]);
});

// The quick routine must give the same light as the one in three.js, corner for corner.
test('sails, foils and flags are shaded by the very normals three.js works out', async ({ page }) => {
  await page.goto(game);
  await page.locator('#startButton:enabled').waitFor();
  await page.click('#startButton');
  for (const boat of ['laser','yacht','ac75','ac72']) {
    if (boat !== 'laser') { await page.keyboard.press('KeyB'); await page.locator('[data-boat="' + boat + '"]').click(); }
    await page.waitForTimeout(400);
    const seen = await page.evaluate(() => {
      let checked = 0, wrong = 0;
      SAILING_GAME.scene.scene.traverse(o => {
        const g = o.geometry; if (!g?.attributes.normal || !g.attributes.position || g.attributes.position.isInterleavedBufferAttribute || g.attributes.normal.isInterleavedBufferAttribute || g.attributes.position.count > 20000) return;
        const mine = g.clone(), theirs = g.clone(); SailingGraphics.smoothNormals(mine); theirs.computeVertexNormals(); checked++;
        if (!mine.attributes.normal.array.every((v, i) => v === theirs.attributes.normal.array[i])) wrong++;
      });
      return { checked, wrong, boat: SAILING_GAME.scene.model.id };
    });
    expect(seen.boat).toBe(boat); expect(seen.checked, boat).toBeGreaterThan(20); expect(seen.wrong, boat).toBe(0);
  }
});
