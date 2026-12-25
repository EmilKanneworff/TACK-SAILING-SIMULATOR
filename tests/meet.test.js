'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const createMeet = require('../server/meet');
const sdp = name => 'v=0\r\no=- 1 1 IN IP4 127.0.0.1\r\ns=' + name + '\r\n';
const ok = ({ status, body }) => { assert.equal(status, 200, JSON.stringify(body)); return body; };

test('a guest and a host get each other\'s address by a code of six digits', async () => {
  const meet = createMeet(createMeet.memory());
  const room = ok(await meet({ action: 'open' }));
  assert.match(room.code, /^\d{6}$/);
  assert.deepEqual(ok(await meet({ action: 'listen', ...room })).offers, []);
  const { id } = ok(await meet({ action: 'knock', code: room.code, sdp: sdp('guest') }));
  assert.equal(ok(await meet({ action: 'fetch', id })).sdp, null);
  const heard = ok(await meet({ action: 'listen', ...room }));
  assert.deepEqual(heard.offers, [{ id, sdp: sdp('guest') }]);
  assert.deepEqual(ok(await meet({ action: 'listen', ...room, bell: heard.bell })).offers, []);
  ok(await meet({ action: 'answer', ...room, id, sdp: sdp('host') }));
  assert.equal(ok(await meet({ action: 'fetch', id })).sdp, sdp('host'));
});

test('three guests who knock at once are all heard', async () => {
  const meet = createMeet(createMeet.memory()), room = ok(await meet({ action: 'open' }));
  const ids = [];
  for (const name of ['a', 'b', 'c']) ids.push(ok(await meet({ action: 'knock', code: room.code, sdp: sdp(name) })).id);
  const { offers } = ok(await meet({ action: 'listen', ...room }));
  assert.deepEqual(offers.map(o => o.id).sort(), ids.sort());
});

test('a bell that comes before its note is asked about again', async () => {
  const store = createMeet.memory(), meet = createMeet(store), room = ok(await meet({ action: 'open' }));
  const id = 'a'.repeat(32);
  await store.set('bell:' + room.code, id, 60);
  const early = ok(await meet({ action: 'listen', ...room }));
  assert.deepEqual(early.offers, []);
  await store.set(`door:${room.code}:3`, { id, sdp: sdp('late') }, 60);
  assert.equal(ok(await meet({ action: 'listen', ...room, bell: early.bell })).offers.length, 1);
});

test('only the host hears the knocks, and a closed or forgotten game is not found', async () => {
  let time = 1e6;
  const meet = createMeet(createMeet.memory(() => time)), room = ok(await meet({ action: 'open' })), key = 'b'.repeat(32);
  assert.equal((await meet({ action: 'listen', code: room.code, key })).status, 404);
  assert.equal((await meet({ action: 'answer', code: room.code, key, id: key, sdp: sdp('thief') })).status, 404);
  ok(await meet({ action: 'close', code: room.code, key }));
  ok(await meet({ action: 'knock', code: room.code, sdp: sdp('guest') }));
  ok(await meet({ action: 'close', ...room }));
  assert.equal((await meet({ action: 'knock', code: room.code, sdp: sdp('guest') })).body.code, 'not-found');
  // The host may take his own code back, nobody else.
  ok(await meet({ action: 'open', ...room }));
  assert.equal((await meet({ action: 'open', code: room.code, key })).status, 404);
  time += 301e3;
  assert.equal((await meet({ action: 'knock', code: room.code, sdp: sdp('guest') })).status, 404);
});

test('nonsense and guessing are turned away', async () => {
  const meet = createMeet(createMeet.memory());
  for (const m of [null, 'x', {}, { action: 'knock', code: '12', sdp: sdp('x') }, { action: 'knock', code: '123456', sdp: 'x'.repeat(99) }, { action: 'fetch', id: '../x' }])
    assert.equal((await meet(m, '1.1.1.1')).status, 400);
  let last;
  for (let n = 0; n < 70; n++) last = await meet({ action: 'knock', code: '000000', sdp: sdp('x') }, '2.2.2.2');
  assert.equal(last.status, 429);
  assert.equal((await meet({ action: 'open' }, '3.3.3.3')).status, 200);
});

test('a game is still found when the shared memory is a moment behind', async () => {
  const store = createMeet.memory(), get = store.get;
  let blind = 0;
  store.get = async key => blind-- > 0 ? null : get(key);
  const meet = createMeet(store, { looks: 3 }), room = ok(await meet({ action: 'open' }));
  blind = 2;
  ok(await meet({ action: 'knock', code: room.code, sdp: sdp('guest') }));
  blind = 2;
  ok(await meet({ action: 'listen', ...room }));
  blind = 9;
  assert.equal((await meet({ action: 'knock', code: room.code, sdp: sdp('guest') })).status, 404);
});
