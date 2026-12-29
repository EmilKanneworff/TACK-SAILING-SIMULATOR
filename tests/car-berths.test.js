'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');

// The simulation builds its own scope; the chart hands it to the test.
const chartPath = require.resolve('../assets/sea-chart');
const installChart = require(chartPath);
let scope;
require.cache[chartPath].exports = target => { installChart(target); scope = target; };
const sim = require('../assets/simulation/node').createSimulation();
require.cache[chartPath].exports = installChart;
const port = id => scope.SeaChart.ports.find(p => p.id === id);
const berths = id => scope.SailingFerry.berths(id);

test('the Bjørnø ferry keeps her own berths, a single object each', () => {
  assert.deepEqual(berths('ferry').map(b => b.id), ['faaborg-havn', 'dyreborg-havn', 'bjorno-havn']);
  for (const b of berths('ferry')) {
    const { x, y, heading, quayX, quayY } = port(b.id).ferryBerth;
    assert.deepEqual([b.x, b.y, b.heading, b.quayX, b.quayY], [x, y, heading, quayX, quayY]);
  }
  assert.deepEqual(port('faaborg-havn').ferryBerth, { x: -24.14, y: 90.19, heading: 1.131, quayX: -27.1, quayY: 83.9 });
});

test('Faaborg III berths 190 m from her in Faaborg, and at Avernakø and Lyø', () => {
  const list = berths('faaborg3');
  assert.deepEqual(list.map(b => b.id).sort(), ['avernako-havn', 'faaborg-havn', 'lyo-havn']);
  const home = list.find(b => b.id === 'faaborg-havn');
  assert.equal(home.quayX, 108);
  assert.ok(Math.hypot(home.quayX - port('faaborg-havn').ferryBerth.quayX, home.quayY - port('faaborg-havn').ferryBerth.quayY) > 150);
});

test('there is water enough under her at all three berths', () => {
  for (const b of berths('faaborg3')) {
    const c = Math.cos(b.quayHeading), s = Math.sin(b.quayHeading);
    for (let d = 5; d <= 40; d += 5) for (const a of [-2, 0, 2]) {
      const x = b.quayX + c * d + s * (a + 1.2), y = b.quayY + s * d - c * (a + 1.2);
      assert.ok(sim.terrain.floorAt(x, y) < -1.9, `${b.id} is ${sim.terrain.floorAt(x, y)} at ${d} m out`);
    }
  }
});

test('she has two bollards at the berths on Lyø and Avernakø, and Lillebjørn none there', () => {
  for (const id of ['lyo-havn', 'avernako-havn']) {
    const list = sim.terrain.mooringsOf(id).filter(q => q.carFerry || q.ferry);
    assert.deepEqual(list.map(q => q.carFerry).sort(), [-1, 1], id);
  }
});

test('each berth in Faaborg has its own two bollards', () => {
  const list = sim.terrain.mooringsOf('faaborg-havn');
  assert.deepEqual(list.filter(q => q.ferry).map(q => q.ferry).sort(), [-1, 1]);
  assert.deepEqual(list.filter(q => q.carFerry).map(q => q.carFerry).sort(), [-1, 1]);
});
