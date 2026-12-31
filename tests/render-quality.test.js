'use strict';
const { test, expect } = require('@playwright/test');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');

test.use({
  launchOptions: {
    executablePath: process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    args: ['--enable-unsafe-swiftshader']
  }
});
const game = process.env.TACK_URL || pathToFileURL(resolve('index.html')).href;

test('a failed sky image leaves free sailing and controls available', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'FRI_VIND_SKY_PHOTO', {
    get: () => 'data:image/jpeg;base64,eA==', set: () => {}
  }));
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.evaluate(()=>SAILING_GAME.scene.skyPhotoReady);
  await expect(page.locator('#startButton')).toBeEnabled();
  await page.click('#startButton');
  await page.keyboard.down('ArrowRight');
  await page.waitForFunction(()=>SAILING_GAME.state.time>.15&&SAILING_GAME.state.rudder>.05);
  await page.keyboard.up('ArrowRight');
  await expect(page.locator('#fatal')).toBeHidden();
  expect(await page.evaluate(()=>SAILING_GAME.scene.skyPhotoLoaded)).toBe(false);
});

test('low graphics lowers the drawing resolution and keeps the active frame cadence', async ({ page }) => {
  await page.clock.install();
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.locator('#quality').evaluate(select => {
    select.value = '1';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .1);
  await page.evaluate(() => {
    const scene = SAILING_GAME.scene, update = scene.update;
    window.draws = 0;
    scene.update = function (...args) {
      window.draws++;
      return update.apply(this, args);
    };
  });
  await page.clock.runFor(480);
  const result = await page.evaluate(() => ({
    draws: window.draws,
    ratio: SAILING_GAME.scene.renderer.getPixelRatio(),
    device: Math.min(devicePixelRatio, 1),
    far: SAILING_GAME.scene.camera.far,
    waterTriangles: SAILING_GAME.scene.water.geometry.index.count / 3,
    reflection: SAILING_GAME.scene.hullWater.uniforms.boatReflectionEnabled.value,
    activeScenery: SAILING_GAME.scene.decorationSectors.filter(t => t.mesh.visible).length,
    availableScenery: SAILING_GAME.scene.decorationSectors.length,
    simplified: SAILING_GAME.scene.terrainRegions.filter(region=>region.distant?.visible).length,
    coastPreserved: SAILING_GAME.scene.terrainRegions.every(({merged,tiles,distant})=>!merged||
      (merged.geometry.index.count===tiles.reduce((sum,t)=>sum+t.mesh.geometry.index.count,0)&&
        tiles.every(t=>t.mesh.geometry.attributes.position===merged.geometry.attributes.position)&&
        (!distant||(distant.geometry.attributes.position===merged.geometry.attributes.position&&
           distant.geometry.index.count<merged.geometry.index.count&&!(merged.visible&&distant.visible)))&&
        !((merged.visible||distant?.visible)&&tiles.some(t=>t.mesh.visible)))),
    visibleShores: SAILING_GAME.scene.coastTerrain.filter(tile => tile.visible).length,
    fog: SAILING_GAME.scene.scene.fog.density,
    weatherFog: SAILING_GAME.scene.atmosphere.fogDensity,
    pendingTrees: SAILING_GAME.scene.treeSectors.filter(sector => sector.pending).length,
    opponentRange: SAILING_GAME.scene.graphicsProfile.remoteDistance,
    windArrows: SAILING_GAME.scene.windStrokeMesh.visible,
    waterRadius: SAILING_GAME.scene.water.geometry.attributes.position.array.at(-3),
    displayedQuality: document.querySelector('#qualityValue').textContent
  }));
  expect(result.draws).toBeGreaterThanOrEqual(26);
  expect(result.ratio).toBeLessThanOrEqual(result.device * .74);
  expect(result.waterTriangles).toBeLessThan(22_000);
  expect(result).toMatchObject({ far: 8000, opponentRange: 1850, reflection: 0, displayedQuality: 'Lav', coastPreserved:true, windArrows:true });
  expect(result.pendingTrees).toBeGreaterThan(0);
  expect(result.fog).toBeCloseTo(result.weatherFog,7);
  expect(result.visibleShores).toBeGreaterThan(0);
  expect(result.simplified).toBeGreaterThan(0);
  expect(result.activeScenery).toBeLessThan(result.availableScenery * .6);
  expect(result.waterRadius).toBeGreaterThan(10000);
});

test('changing quality restores the small boat waterline and distant land', async ({page})=>{
  await page.goto(game);
  await page.waitForFunction(()=>window.SAILING_GAME);
  const rows=await page.evaluate(()=>{
    const {scene,env,course}=SAILING_GAME;
    const state=SailPhysics.createState({boatId:'laser',time:4},env);
    return ['high','low','high'].map(quality=>{
      scene.update(state,env,course,1/60,{quality});
      const {width,height}=scene.hullWetUniforms.surface.value.image;
      return {pixels:width*height,waterline:scene.hullWater.surfaceHeight(scene,state.x,state.y),
        reduced:scene.terrainRegions.some(r=>r.distant?.visible)};
    });
  });
  expect(rows[1].pixels).toBeLessThan(rows[0].pixels);
  expect(rows[2].pixels).toBe(rows[0].pixels);
  expect(rows[1].waterline).toBeCloseTo(rows[0].waterline,3);
  expect(rows.map(r=>r.reduced)).toEqual([false,true,false]);
});

test('cloth sails on each boat follow graphics quality and restore full detail', async ({ page }) => {
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  const render = await page.evaluate(() => {
    const {scene,env}=SAILING_GAME;
    return ['laser','dinghy','yacht','ac75','ac72'].map(boat=>{
      const state=SailPhysics.createState({boatId:boat},env);
      const counts=quality=>{
        scene.update(state,env,SAILING_GAME.course,1/60,{quality});
        const cloth=boat==='laser'?[scene.sailMesh]:boat==='ac72'?[scene.jibMesh]:[scene.sailMesh,scene.jibMesh];
        return cloth.map(mesh=>mesh.geometry.attributes.position.count);
      };
      const full=counts('high'),reduced=counts('low'),restored=counts('high');
      return {full,reduced,restored};
    });
  });
  for(const {full,reduced,restored} of render){
    for(let i=0;i<full.length;i++)expect(reduced[i]).toBeLessThan(full[i]*.5);
    expect(restored).toEqual(full);
  }
  await expect(page.locator('#fatal')).toBeHidden();
});

test('the simulator resumes sailing after the browser restores WebGL', async ({ page }) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .1);
  await page.evaluate(() => {
    window.loss = SAILING_GAME.scene.renderer.getContext().getExtension('WEBGL_lose_context');
    window.loss.loseContext();
  });
  await expect(page.getByRole('status').filter({ hasText: 'Gendanner grafikken' })).toBeVisible();
  const stoppedTime = await page.evaluate(() => SAILING_GAME.state.time);
  await page.waitForTimeout(120);
  expect(await page.evaluate(() => SAILING_GAME.state.time)).toBe(stoppedTime);
  await page.evaluate(() => window.loss.restoreContext());
  await expect(page.locator('#graphicsStatus')).toBeHidden();
  await expect(page.locator('#fatal')).toBeHidden();
  await page.waitForFunction(time => SAILING_GAME.state.time > time + .15, stoppedTime);
  expect(await page.evaluate(() => SAILING_GAME.scene.renderer.info.render.triangles)).toBeGreaterThan(0);
});

test('live steering continues while a fresh wind direction is prepared', async ({ page }) => {
  await page.goto(game);
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .1);
  await page.keyboard.down('ArrowRight');
  try {
    const before = await page.evaluate(() => {
      const { state, env } = SAILING_GAME;
      const prepare = SailingWind.prepare;
      window.waitedForWind = false;
      SailingWind.prepare = direction => {
        const ready = prepare(direction);
        if (!ready) window.waitedForWind = true;
        return ready;
      };
      env.direction = 245;
      return state.time;
    });
    await page.waitForFunction(time => window.waitedForWind &&
      SAILING_GAME.state.time > time + .1 && SAILING_GAME.state.steerIntent === 1, before);
  } finally {
    await page.keyboard.up('ArrowRight');
  }
  await page.waitForFunction(() => Math.abs(SAILING_GAME.state.windClimate.direction - 245) < 3);
  expect(await page.evaluate(() => SAILING_GAME.scene.waterUniforms.windDirection.value)).toBeCloseTo(
    await page.evaluate(() => SAILING_GAME.state.windClimate.direction), 0);
});

test('remote hulls blend uneven snapshots, snap after rescue and release unused geometry', async ({ page }) => {
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  const result = await page.evaluate(() => {
    const { scene, state, env } = SAILING_GAME;
    const noChange = () => {};
    const fleet = new FriVindFleet({
      state: () => state, scene: () => scene, env: () => env,
      wait: noChange, weather: noChange, results: noChange, free: noChange
    }, noChange);
    fleet.session = 'test';
    fleet.id = 'own';
    fleet.inWorld = true;
    fleet.roster([{ id: 'remote', boat: 'laser', name: 'Spiller' }]);
    const base = SailPhysics.createState({ x: state.x + 12, y: state.y, boatId: 'laser' }, env);
    const originalNow = performance.now;
    let now = 1000;
    performance.now = () => now;
    const receive = (offset, theta) => fleet.receive({
      mode: 'free', boats: { remote: { ...base, x: base.x + offset, theta } }
    });
    const show = () => {
      fleet.render(1 / 60);
      const actor = fleet.actors.get('remote');
      return { x: actor.boatRoot.position.x - base.x, heading: actor.heading.rotation.y };
    };
    try {
      receive(10_000, 0);
      fleet.render(1 / 60);
      const farBoat = { built: fleet.actors.has('remote'), onMap: fleet.mapBoats().length === 1 };
      receive(500, 0);
      fleet.render(1 / 60);
      const middleBoat = { detailed: fleet.actors.has('remote'), shown: fleet.silhouettes.get('remote')?.root.visible };
      receive(0, Math.PI - .08);
      show();
      now += 43;
      receive(2, -Math.PI + .08);
      now += 24;
      const before = show();
      receive(4, -Math.PI + .12);
      const after = show();
      now += 25;
      const next = show();
      now += 45;
      receive(32, 0);
      const rescued = show();
      const actor = fleet.actors.get('remote'), root = actor.boatRoot;
      const sharedHull = actor.hullMesh.geometry === scene.hullMesh.geometry;
      const disposed = {};
      const resources = { hull: actor.hullMesh.geometry, sail: actor.sailMesh.geometry,
        paint: actor.hullMesh.material, localPaint: scene.hullMesh.material };
      for (const [name, resource] of Object.entries(resources)) {
        disposed[name] = false;
        resource.addEventListener('dispose', () => { disposed[name] = true; });
      }
      fleet.roster([]);
      receive(32, 0);
      fleet.render(1 / 60);
      return { farBoat, middleBoat, before, after, next, rescued, removed: !root.parent, sharedHull, disposed, views: fleet.views.size, actors: fleet.actors.size };
    } finally {
      performance.now = originalNow;
      fleet.clear();
    }
  });
  expect(result.farBoat).toEqual({ built: false, onMap: true });
  expect(result.middleBoat).toEqual({ detailed:false,shown:true });
  expect(result.before.x).toBeGreaterThan(0);
  expect(result.before.x).toBeLessThan(2);
  expect(Math.abs(result.before.heading)).toBeGreaterThan(3);
  expect(result.after).toEqual(result.before);
  expect(result.next.x).toBeGreaterThan(result.after.x);
  expect(result.rescued).toEqual({ x: 32, heading: 0 });
  expect(result).toMatchObject({ removed: true, views: 0, actors: 0 });
  expect(result.disposed).toEqual({ hull: !result.sharedHull, sail: true, paint: true, localPaint: false });
});

test('auto lowers resolution for GPU load and keeps it for CPU load', async ({ page }) => {
  await page.addInitScript(() => {
    let time = 0;
    performance.now = () => time;
    const request = window.requestAnimationFrame;
    window.requestAnimationFrame = callback => {
      if (callback.name !== 'frame') return request.call(window, callback);
      window.tickGame = delta => { time += delta; callback(time); };
      return 0;
    };
    window.spend = ms => { time += ms; };
  });
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && window.tickGame);
  await page.evaluate(() => { window.tickGame(16); TackLoader.done(); });
  await page.click('#startButton');
  // One frame puts the loading screen up, and the test ends it.
  await page.evaluate(() => { window.tickGame(16); TackLoader.done(); });
  const result = await page.evaluate(() => {
    const { scene } = SAILING_GAME, update = scene.update, timedDraw = scene.timedDraw;
    // A level is shown only when its drawing programs are built, which takes
    // real time between pictures. These pictures follow each other at once.
    const has = scene.renderer.extensions.has;
    scene.renderer.extensions.has = name => name !== 'KHR_parallel_shader_compile' && has(name);
    let cpuCost = 0;
    scene.update = () => window.spend(cpuCost);
    scene.timedDraw = callback => callback();
    const step = (frames, frameMs, gpuMs, cost = 0, sampleAge = 0) => {
      cpuCost = cost;
      for (let i = 0; i < frames; i++) {
        scene.gpuMs = gpuMs;
        scene.gpuAt = performance.now() - sampleAge;
        window.tickGame(frameMs - cost);
      }
      return SAILING_GAME.performanceBudget;
    };
    const setQuality = value => {
      const select = document.querySelector('#quality');
      select.value = value;
      select.dispatchEvent(new Event('change'));
    };
    try {
      const start = step(30, 16, 2);
      const cpu = step(66, 40, 2, 24);
      const cpuTriangles = scene.water.geometry.index.count / 3;
      const recovered = step(740, 16, 2);
      const ratio = scene.renderer.getPixelRatio();
      const small = step(70, 40, 16), smallRatio = scene.renderer.getPixelRatio();
      const gpu = step(60, 40, 16);
      const gpuTriangles = scene.water.geometry.index.count / 3;
      setQuality('3');
      const manual = step(80, 40, 16);
      setQuality('0');
      step(60, 40, null); // a smaller picture first
      const noTimer = step(60, 40, null);
      const stale = step(60, 40, 2, 0, 2000);
      const minimumTriangles = scene.water.geometry.index.count / 3;
      const sustained = step(125, 40, null, 24);
      setQuality('1');
      const fixed = step(60, 40, null);
      return { start, cpu, recovered, small, ratio, smallRatio, gpu, manual, noTimer, stale, sustained, fixed,
        cpuTriangles, gpuTriangles, minimumTriangles, far: scene.camera.far };
    } finally { scene.update = update; scene.timedDraw = timedDraw; }
  });
  expect(result).toMatchObject({
    start: { tier: 'balanced', cpuDetail: 0 },
    cpu: { tier: 'balanced', cpuDetail: 1, load: 'scene' },
    recovered: { cpuDetail: 0 },
    small: { tier: 'balanced', cpuDetail: 0, load: 'gpu' },
    gpu: { tier: 'low', cpuDetail: 0, load: 'gpu' },
    manual: { tier: 'high', cpuDetail: 0 }, far: 8000,
    noTimer: { tier: 'low', load: 'unmeasured' },
    stale: { tier: 'minimum', load: 'unmeasured' },
    sustained: { tier: 'minimum', cpuDetail: 2 },
    fixed: { tier: 'low', cpuDetail: 0 }
  });
  expect(result.smallRatio).toBeCloseTo(result.ratio * .8, 2);
  expect(result.gpuTriangles).toBeLessThan(result.cpuTriangles);
  expect(result.minimumTriangles).toBeLessThan(result.gpuTriangles);
});


test('a new level is shown only when its drawing programs are built', async ({ page }) => {
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME && !document.querySelector('#startButton').hasAttribute('aria-disabled'));
  const choose = value => page.locator('#quality').evaluate((select, value) => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  const shown = () => page.evaluate(() => SAILING_GAME.scene.graphicsProfile.id);
  await choose('2');
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > .1 && !TackLoader.busy && SAILING_GAME.scene.graphicsProfile.id === 'balanced');
  await choose('3');
  await page.waitForFunction(() => TackShaderAhead.waiting);
  expect(await shown()).toBe('balanced');
  await expect.poll(shown, { timeout: 60000 }).toBe('high');
  expect(await page.evaluate(() => TackShaderAhead.waiting)).toBe(false);
});

test('slow frames retain the fixed-step time and give the same physical result across graphics tiers', async ({ browser }) => {
  async function sail(quality, cadence) {
    const page = await browser.newPage();
    try {
      await page.addInitScript(quality => {
        localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { quality } }));
        let time = 0;
        performance.now = () => time;
        const raf = window.requestAnimationFrame;
        window.requestAnimationFrame = callback => {
          if (callback.name !== 'frame') return raf(callback);
          window.tickGame = elapsed => callback(time += elapsed);
          return 0;
        };
      }, quality);
      await page.goto(game);
      await page.waitForFunction(() => window.SAILING_GAME && window.tickGame);
      await page.evaluate(() => { tickGame(1); TackLoader.done(); });
      await page.click('#startButton');
      await page.evaluate(() => { tickGame(1); TackLoader.done(); });
      return await page.evaluate(cadence => {
        const {scene, state} = SAILING_GAME;
        scene.update = () => {};
        document.dispatchEvent(new KeyboardEvent('keydown', {key:'ArrowRight',code:'ArrowRight',bubbles:true}));
        tickGame(1);
        for (const dt of cadence) tickGame(dt);
        return { time: state.time, x: state.x, y: state.y, theta: state.theta,
          heel: state.heel, rudder: state.rudder, tier:scene.graphicsProfile.id };
      }, cadence);
    } finally { await page.close(); }
  }
  const fast = await sail('high', Array(60).fill(1000/60));
  const slow = await sail('low', [380, 160, 160, 100, 100, 100]);
  expect(fast.tier).toBe('high');
  expect(slow.tier).toBe('low');
  expect(slow.time).toBeCloseTo(1,1);
  expect(Math.abs(slow.rudder)).toBeGreaterThan(.05);
  for (const key of ['time','x','y','theta','heel','rudder']) expect(slow[key],key).toBeCloseTo(fast[key],7);
});

test('Ultra adds a sharp sky, High keeps its leafy trees, and Low puts the plain scene back', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME?.scene.skyPhotoLoaded);
  expect(await page.evaluate(() => typeof TACK_ULTRA_SKY)).toBe('undefined');
  const choose = value => page.locator('#quality').evaluate((slider, value) => {
    slider.value = value;
    slider.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
  await choose('4');
  await expect(page.locator('#qualityValue')).toHaveText('Ultra');
  await page.click('#startButton');
  await page.evaluate(() => {
    const { state, scene } = SAILING_GAME, port = ArchipelagoData.harbours.find(p => p.id === 'faaborg-havn');
    Object.assign(state, { x: port.x + 330, y: port.y - 190, vx: 0, vy: 0 });
    scene.cameraReady = false;
  });
  await page.waitForFunction(() => {
    const { ultra, sky } = SAILING_GAME.scene;
    return sky.material.uniforms.skyPhoto.value.image.width === 8192 && ultra.near.count > 5 && ultra.far.count > 50;
  }, null, { timeout: 45000 });
  const look = () => page.evaluate(() => {
    const { ultra, sky, waterUniforms, surfaceAssets, graphicsProfile } = SAILING_GAME.scene;
    return { id: graphicsProfile.id, leafy: ultra.near.visible, plain: ultra.plain.some(crowns => crowns.count > 0),
      width: sky.material.uniforms.skyPhoto.value.image.width, floor: sky.material.uniforms.skyFloor.value,
      water: waterUniforms.skyPhoto.value === surfaceAssets.maps.daylight };
  });
  expect(await look()).toMatchObject({ id: 'ultra', leafy: true, plain: false, width: 8192, water: true });
  await choose('3');
  await page.waitForFunction(() => SAILING_GAME.scene.graphicsProfile.id === 'high');
  await page.waitForFunction(() => SAILING_GAME.scene.sky.material.uniforms.skyPhoto.value.image.width === 4096);
  expect(await look()).toMatchObject({ id: 'high', leafy: true, plain: false, water: true });
  await choose('1');
  await page.waitForFunction(() => SAILING_GAME.scene.graphicsProfile.id === 'low');
  expect(await look()).toMatchObject({ id: 'low', leafy: false, plain: true, width: 2048, floor: 0, water: true });
  expect(errors).toEqual([]);
});

test('the people on the quays are drawn with the small things of the harbour, and not on the two lowest levels', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  const seen = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const { scene, state, env } = SAILING_GAME, port = SeaChart.ports.find(p => p.id === 'faaborg-havn');
    const { people, bicycles, coils, boxes } = TackHarbourModel.FURNITURE['faaborg-havn'], out = { asked: people.length + bicycles.length + coils.length + boxes.length };
    const s = SailPhysics.createState({ boatId: 'dinghy', x: port.cx - 1, y: port.cy + 86 }, env);
    scene.buildBoat('dinghy');
    for (const quality of ['minimum', 'low', 'balanced', 'high']) {
      for (let i = 0; i < 3; i++) { s.time += 1 / 30; scene.update(s, env, { marks: [] }, 1 / 30, { quality, cameraMode: 0, windArrows: false }); }
      const shown = [];
      scene.coast.traverse(o => { if (o.isMesh && o.visible && o.parent.visible && o.parent.name === port.id) shown.push(o); });
      const small = shown.find(o => o.name === 'Udstyr, kviste og biler');
      // A jacket stands about 1.2 m over the deck of the quay where the first of them is placed.
      const at = ([x, y]) => { if (!small) return 0; const p = small.geometry.attributes.position; let n = 0; for (let i = 0; i < p.count; i++) if (Math.hypot(p.getX(i) - port.cx - x, p.getZ(i) + port.cy + y) < .45 && p.getY(i) > 1.6 && p.getY(i) < 3.4) n++; return n; };
      const squares = shown.filter(o => o.name === 'Nærdetaljer').length;
      out[quality] = { meshes: shown.length - squares, squares, there: people.map(at), names: shown.map(o => o.name) };
    }
    return out;
  });
  for (const level of ['minimum', 'low']) expect(seen[level].there.every(n => n === 0)).toBe(true);
  for (const level of ['balanced', 'high']) {
    expect(seen[level].there.every(n => n > 200), JSON.stringify(seen)).toBe(true);
    // Trees, ground, streets, buildings, moored boats, one mesh with everything small and one with the close houses.
    expect(seen[level].meshes, JSON.stringify(seen[level].names)).toBe(7);
  }
  // Only High adds the close detail, square by square.
  expect(seen.balanced.squares).toBe(0);
  expect(seen.high.squares).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('the low setting never fetches the sharp sky', async ({ page }) => {
  const fetched = [];
  page.on('request', request => { if (/(high|ultra)-sky\.js/.test(request.url())) fetched.push(request.url().split('/').pop().split('?')[0]); });
  await page.addInitScript(() => localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { quality: 'low' } })));
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME?.scene.skyPhotoLoaded);
  await page.waitForTimeout(500);
  expect(fetched).toEqual([]);
  const sharp = await page.evaluate(async () => {
    const { scene } = SAILING_GAME, { sharpSky, sky } = scene, photo = sky.material.uniforms.skyPhoto;
    sharpSky.set('balanced');
    const before = photo.value.image.width;
    await Promise.all(sharpSky.pending.values());
    const after = photo.value.image.width, floor = sky.material.uniforms.skyFloor.value;
    sharpSky.set('low');
    return { before, after, floor, back: photo.value.image.width };
  });
  // The plain sky stays up until the sharp one has arrived.
  expect(sharp).toEqual({ before: 2048, after: 4096, floor: .46875, back: 2048 });
  expect(fetched).toEqual(['high-sky.js']);
});

test('Ultra keeps light brighter than white, High writes straight to the screen', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (/GL_INVALID|shader error|feedback loop/i.test(message.text())) errors.push(message.text()); });
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  const result = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const { scene, state, env } = SAILING_GAME, { renderer, camera } = scene, live = { ...env, speed: 6, clouds: .1, gusts: 0 }, out = {};
    const s = SailPhysics.createState({ boatId: 'yacht', x: 0, y: -9000, theta: .4, vx: 2 }, live);
    scene.buildBoat('yacht');
    const follow = scene.updateCamera;
    // Down on the lee side, looking towards the sun.
    scene.updateCamera = () => { camera.position.set(s.x + 12, 5, -s.y + 15); camera.lookAt(s.x - 3, 1.5, -s.y - 3); camera.updateMatrixWorld(true); };
    const shot = quality => {
      for (let i = 0; i < 4; i++) { s.time += 1 / 30; scene.update(s, live, { marks: [] }, 1 / 30, { quality, cameraMode: 0, windArrows: false }); }
      scene.render();
      const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, p = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, p);
      let sum = 0; for (let i = 0; i < p.length; i += 4) sum += p[i] + p[i + 1] + p[i + 2];
      return { film: !!scene.film, mean: sum / (w * h * 3), shade: scene.waterUniforms.boatShadeOn.value, brightest: scene.waterUniforms.brightest.value };
    };
    out.high = shot('high'); out.ultra = shot('ultra');
    if (scene.film) {
      const { picture } = scene.film, w = picture.width, h = picture.height >> 1, light = new Uint16Array(w * h * 4);
      renderer.readRenderTargetPixels(picture, 0, 0, w, h, light);
      // Half floats above 1.0 start at 0x3c00, and 0x7c00 is infinity.
      out.over = 0; out.broken = 0;
      for (let i = 0; i < light.length; i += 4) { const v = light[i + 1]; if (v > 0x4000 && v < 0x7c00) out.over++; if ((v & 0x7c00) === 0x7c00) out.broken++; }
    }
    out.back = shot('high'); out.low = shot('low');
    scene.updateCamera = follow;
    return out;
  });
  console.log(JSON.stringify(result));
  expect(errors).toEqual([]);
  expect(result.high).toMatchObject({ film: false, shade: 1, brightest: 2.3 });
  expect(result.back.film).toBe(false); expect(result.low).toMatchObject({ film: false, shade: 0 });
  if (!result.ultra.film) return; // No float pictures on this graphics card.
  expect(result.over).toBeGreaterThan(0); expect(result.broken).toBe(0);
  // The same exposure, not a brighter or darker game.
  expect(Math.abs(result.ultra.mean / result.high.mean - 1)).toBeLessThan(.15);
});

test('the frame limit holds, the meter is optional, and Auto starts where it ended', async ({ page }) => {
  await page.addInitScript(() => { if (!localStorage.getItem('fri-vind.settings.v3')) localStorage.setItem('fri-vind.settings.v3', JSON.stringify({ personal: { quality: 'auto', autoLevel: { tier: 'low', detail: 1 }, volume: 0 } })); });
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  expect(await page.evaluate(() => SAILING_GAME.performanceBudget)).toMatchObject({ tier: 'low', cpuDetail: 1 });
  await expect(page.locator('#performanceMeter')).toBeHidden();
  await page.click('#startButton');
  await page.waitForFunction(() => SAILING_GAME.state.time > 0);
  const pictures = limit => page.evaluate(async limit => {
    const choose = (id, value) => { const field = document.getElementById(id); field.value = value; field.dispatchEvent(new Event('change', { bubbles: true })); };
    choose('fpsLimit', limit); choose('meterSetting', limit === '30' ? 'on' : 'off');
    const { scene } = SAILING_GAME, update = scene.update; let drawn = 0, now = performance.now();
    scene.update = () => { drawn++; };
    // Frames come from the test's own clock: 60 a second for four seconds.
    const request = window.requestAnimationFrame; let next = null;
    window.requestAnimationFrame = callback => callback.name === 'frame' ? (next = callback, 0) : request.call(window, callback);
    await new Promise(done => setTimeout(done, 80));
    const from = SAILING_GAME.state.time; drawn = 0;
    for (let i = 0; i < 240; i++) { now += 1000 / 60; const call = next; next = null; call(now); }
    const sailed = SAILING_GAME.state.time - from;
    scene.update = update; window.requestAnimationFrame = request; request.call(window, next);
    return { drawn, sailed };
  }, limit);
  const half = await pictures('30'), full = await pictures('0');
  expect(half.drawn).toBeGreaterThan(117); expect(half.drawn).toBeLessThan(124); expect(full.drawn).toBeGreaterThan(236);
  // The boat sails the same time however many pictures are drawn.
  expect(half.sailed).toBeCloseTo(4, 1); expect(full.sailed).toBeCloseTo(4, 1);
  await expect(page.locator('#performanceMeter')).toBeHidden();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('fri-vind.settings.v3')).personal);
  expect(saved).toMatchObject({ fpsLimit: 0, meter: false });
});

test('the small things on the crew and the ferry are drawn on High and left off on Low', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  const seen = await page.evaluate(() => {
    window.requestAnimationFrame = () => 0;
    const { scene, env } = SAILING_GAME, out = {};
    for (const boatId of ['dinghy', 'ferry']) {
      const s = SailPhysics.createState({ boatId, x: 4, y: -150 }, env);
      scene.buildBoat(boatId);
      for (const quality of ['high', 'low', 'high']) {
        for (let i = 0; i < 4; i++) { s.time += 1 / 30; scene.update(s, env, { marks: [] }, 1 / 30, { quality, cameraMode: 0, windArrows: false }); }
        let crew = 0, ferry = 0;
        scene.scene.traverse(o => { if (o.visible && o.name.startsWith('crew-close')) crew += o.count; if (o.visible && o.name === 'ferry-close') ferry++; });
        (out[boatId] ||= []).push({ crew, ferry });
      }
    }
    return out;
  });
  expect(seen.dinghy[0].crew, JSON.stringify(seen)).toBeGreaterThan(10);
  expect(seen.dinghy[1]).toEqual({ crew: 0, ferry: 0 });
  expect(seen.dinghy[2].crew).toBe(seen.dinghy[0].crew);
  expect(seen.ferry.map(v => v.ferry)).toEqual([1, 0, 1]);
  expect(errors).toEqual([]);
});

test('roughly read houses add no triangles on Low, also after a finer level', async ({ page }) => {
  await page.goto(game);
  await page.waitForFunction(() => window.SAILING_GAME);
  await page.click('#startButton');
  const counted = await page.evaluate(() => {
    const {scene} = SAILING_GAME, triangles = mesh => mesh.geometry.index.count / 3;
    return IslandTowns.filter(t => t.houses.some(h => HouseDetails[h[0]]?.k)).map(town => {
      const build = () => [false, true].map(far => triangles(TackHarbourModel.village(scene.T, town, far, true).solid));
      const read = build(), kept = {};
      for (const [id] of town.houses) if (HouseDetails[id]?.k) { kept[id] = HouseDetails[id]; delete HouseDetails[id]; }
      const unread = build();
      Object.assign(HouseDetails, kept);
      return {town: town.id, read, unread};
    });
  });
  expect(counted.length).toBeGreaterThan(2);
  for (const {town, read, unread} of counted) read.forEach((n, i) => expect(n, town).toBeLessThanOrEqual(unread[i]));

  // In a harbour the plain house stays in the solid at every level: what was
  // built on High costs nothing more on Low.
  const harbour = await page.evaluate(() => {
    const port = SeaChart.ports.find(p => p.id === 'faaborg-havn'), T = SAILING_GAME.scene.T;
    const build = detail => TackHarbourModel.build(T, port, detail).solid.geometry.index.count / 3;
    const read = [build(0), build(2)], kept = {};
    for (const [id] of [...port.buildings, ...port.town]) if (HouseDetails[id]?.k) { kept[id] = HouseDetails[id]; delete HouseDetails[id]; }
    const unread = [build(0), build(2)];
    Object.assign(HouseDetails, kept);
    return {houses: Object.keys(kept).length, read, unread};
  });
  expect(harbour.houses).toBeGreaterThan(20);
  harbour.read.forEach((n, i) => expect(n).toBeLessThanOrEqual(harbour.unread[i]));

  // Sail to a village on High, then turn down: it is built again, plain.
  const id = counted[0].town;
  const town = () => page.evaluate(id => {
    const group = SAILING_GAME.scene.coast.getObjectByName(id);
    const mesh = group.children.find(m => m.name === 'Huse i ' + id && m.visible);
    return {mesh: mesh.uuid, triangles: mesh.geometry.index.count / 3};
  }, id);
  const set = value => page.locator('#quality').evaluate((s, v) => {
    s.value = v;
    s.dispatchEvent(new Event('change', {bubbles: true}));
  }, value);
  await set('3');
  await page.evaluate(id => {
    const t = IslandTowns.find(t => t.id === id), h = t.houses[0];
    setInterval(() => Object.assign(SAILING_GAME.state, {x: h[5] + 40, y: h[6] + 40, vx: 0, vy: 0}), 50);
  }, id);
  await page.waitForFunction(id => SAILING_GAME.scene.coast.getObjectByName('Huse i ' + id), id);
  const fine = await town();
  await set('1');
  const plain = await page.evaluate(id => {
    const t = IslandTowns.find(t => t.id === id);
    return TackHarbourModel.village(SAILING_GAME.scene.T, t, false, true).solid.geometry.index.count / 3;
  }, id);
  await expect.poll(async () => (await town()).mesh).not.toBe(fine.mesh);
  expect((await town()).triangles).toBe(plain);
});
