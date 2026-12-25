'use strict';
/* The place where two browsers find each other. A host leaves a code here and
 * listens for knocks; a guest leaves its address under the code and waits for
 * the host's. Once they have each other's, they talk directly and nothing of
 * the game passes by here. Every note is forgotten within minutes.
 *
 * store: get(key), set(key,value,seconds) and delete(key), all of them async.
 * One write carries one note, so two guests at once cannot wipe out each other. */
const crypto = require('node:crypto');

const ROOM_S = 300, NOTE_S = 60, DOORS = 8, MOST_SDP = 16000, A_MINUTE = 60;
const isCode = value => typeof value === 'string' && /^\d{6}$/.test(value);
const isId = value => typeof value === 'string' && /^[a-f0-9]{32}$/.test(value);
const isSdp = value => typeof value === 'string' && value.length > 20 && value.length <= MOST_SDP && value.startsWith('v=0');
const newId = () => crypto.randomBytes(16).toString('hex');
const answer = (status, body) => ({ status, body });
const refuse = (status, code, message) => answer(status, { code, message });

module.exports = function createMeet(store, { randomInt = crypto.randomInt, looks = 0 } = {}) {
  const seen = new Map();
  // Guessing codes is slow work. Counted for each running copy of this file.
  function tooMany(ip) {
    const now = Date.now();
    if (seen.size > 5000) seen.clear();
    const times = (seen.get(ip) || []).filter(at => now - at < 60000);
    times.push(now); seen.set(ip, times);
    return times.length > A_MINUTE;
  }
  // Another running copy may be a second behind with what this one has written,
  // so a room is only gone when it has been looked for a few times.
  async function find(code) {
    for (let n = 0; ; n++) {
      const room = await store.get('room:' + code);
      if (room || n === looks) return room;
      await new Promise(done => setTimeout(done, 400));
    }
  }
  const hosts = async m => {
    if (!isCode(m.code) || !isId(m.key)) return null;
    const room = await find(m.code);
    return room?.key === m.key ? room : null;
  };
  const gone = () => refuse(404, 'gone', 'Mødestedet kender ikke dette spil længere.');

  return async function meet(m, ip = '') {
    if (!m || typeof m !== 'object') return refuse(400, 'invalid', 'Ugyldig besked.');
    switch (m.action) {
      case 'open': {
        if (tooMany(ip)) return refuse(429, 'rate', 'For mange forsøg. Prøv igen senere.');
        // A host whose note has run out may take its own code back.
        if (isCode(m.code) && isId(m.key)) {
          const room = await store.get('room:' + m.code);
          if (room && room.key !== m.key) return gone();
          await store.set('room:' + m.code, { key: m.key, at: Date.now() }, ROOM_S);
          return answer(200, { code: m.code, key: m.key });
        }
        for (let n = 0; n < 20; n++) {
          const code = String(randomInt(1000000)).padStart(6, '0');
          if (await store.get('room:' + code)) continue;
          const key = newId();
          await store.set('room:' + code, { key, at: Date.now() }, ROOM_S);
          return answer(200, { code, key });
        }
        return refuse(503, 'full', 'Der er ingen ledige koder lige nu.');
      }
      case 'knock': {
        if (tooMany(ip)) return refuse(429, 'rate', 'For mange forsøg. Prøv igen senere.');
        if (!isCode(m.code) || !isSdp(m.sdp)) return refuse(400, 'invalid', 'Ugyldig besked.');
        if (!await find(m.code)) return refuse(404, 'not-found', 'Lobbyen findes ikke.');
        const id = newId(), first = randomInt(DOORS);
        for (let n = 0; n < DOORS; n++) {
          const door = `door:${m.code}:${(first + n) % DOORS}`;
          if (await store.get(door)) continue;
          await store.set(door, { id, sdp: m.sdp }, NOTE_S);
          await store.set('bell:' + m.code, id, NOTE_S);
          return answer(200, { id });
        }
        return refuse(503, 'busy', 'Mange prøver at komme ind på samme tid. Prøv igen om lidt.');
      }
      case 'listen': {
        const room = await hosts(m);
        if (!room) return gone();
        if (Date.now() - room.at > 90000) await store.set('room:' + m.code, { key: room.key, at: Date.now() }, ROOM_S);
        const bell = await store.get('bell:' + m.code);
        if (!bell || bell === m.bell) return answer(200, { bell: bell || null, offers: [] });
        const doors = await Promise.all(Array.from({ length: DOORS }, (_, n) => store.get(`door:${m.code}:${n}`)));
        const offers = doors.filter(Boolean);
        await Promise.all(doors.map((note, n) => note && store.delete(`door:${m.code}:${n}`)));
        // The note behind the bell may arrive a moment after it: ask again.
        return answer(200, { bell: offers.some(o => o.id === bell) ? bell : m.bell ?? null, offers });
      }
      case 'answer': {
        if (!await hosts(m)) return gone();
        if (!isId(m.id) || !isSdp(m.sdp)) return refuse(400, 'invalid', 'Ugyldig besked.');
        await store.set('answer:' + m.id, m.sdp, NOTE_S);
        return answer(200, {});
      }
      case 'fetch': {
        if (!isId(m.id)) return refuse(400, 'invalid', 'Ugyldig besked.');
        return answer(200, { sdp: await store.get('answer:' + m.id) || null });
      }
      case 'close': {
        if (await hosts(m)) await store.delete('room:' + m.code);
        return answer(200, {});
      }
      default: return refuse(400, 'invalid', 'Ukendt besked.');
    }
  };
};

// A store in the memory of one process, for development and tests.
module.exports.memory = (now = Date.now) => {
  const notes = new Map();
  return {
    async get(key) { const note = notes.get(key); if (note && note.until > now()) return structuredClone(note.value); notes.delete(key); return null; },
    async set(key, value, seconds) { notes.set(key, { value: structuredClone(value), until: now() + seconds * 1000 }); },
    async delete(key) { notes.delete(key); }
  };
};
