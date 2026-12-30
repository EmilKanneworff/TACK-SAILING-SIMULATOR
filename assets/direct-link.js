/* Multiplayer from browser to browser. The host's window keeps the room, with
 * the same rules as the live service, and every guest has a line of his own to
 * it. The meeting place is only asked while they look for each other.
 *
 * TackDirect.open(first) gives an object that behaves like a WebSocket, so the
 * lobby need not know which of the two it speaks through. */
(() => {
  'use strict';
  const assets = new URL('.', document.currentScript.src);
  // Public servers that only tell a browser which address it is seen under.
  const ICE = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  const FIND_MS = 25000, LOST_MS = 6000, MOST_IN = 128 * 1024, A_SECOND = 100, BURST = 400;
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const place = () => globalThis.TACK_MEET_URL || '';
  const trouble = (code, message) => Object.assign(Error(message), { code });

  async function meet(action, fields) {
    let reply, body;
    try {
      reply = await fetch(place(), { method: 'POST', cache: 'no-store', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...fields, action }) });
      body = await reply.json();
    } catch { throw trouble('no-meeting', 'Mødestedet svarer ikke. Prøv igen om lidt.'); }
    if (!reply.ok) throw trouble(body?.code || 'no-meeting', body?.message || 'Mødestedet svarer ikke. Prøv igen om lidt.');
    return body;
  }

  // Words over a line. Long ones are packed, and all keep their order.
  let lastText, lastPacked;
  const through = (stream, data) => new Response(new Blob([data]).stream().pipeThrough(stream)).arrayBuffer();
  const pack = text => {
    // The same picture goes to every guest: pack it once.
    if (text !== lastText) { lastText = text; lastPacked = through(new CompressionStream('deflate-raw'), text); }
    return lastPacked;
  };
  function speak(channel, hear) {
    let out = Promise.resolve(), into = Promise.resolve(), held = 0;
    channel.binaryType = 'arraybuffer';
    channel.addEventListener('message', ({ data }) => {
      // Unpacking starts at once and only the handing over waits its turn. A busy
      // window takes many turns to unpack, and one at a time the queue only grew.
      const fits = (data.length ?? data.byteLength) <= MOST_IN;
      const text = !fits ? null : typeof data === 'string' ? data
        : new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      text?.catch?.(() => {});
      into = into.then(async () => {
        if (!fits) throw Error('Too long');
        hear(await text);
      }).catch(() => channel.close());
    });
    return {
      get waiting() { return channel.bufferedAmount + held; },
      say(text) {
        const size = text.length; held += size;
        const parcel = size > 900 ? pack(text) : text;
        out = out.then(async () => { const ready = await parcel; held -= size; if (channel.readyState === 'open') channel.send(ready); }).catch(() => channel.close());
      }
    };
  }

  const gathered = pc => new Promise(done => {
    if (pc.iceGatheringState === 'complete') return done();
    const stop = setTimeout(done, 2500);
    pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(stop); done(); } });
  });
  // A line that has been silent for some seconds is lost.
  function watch(pc, lost) {
    let timer;
    pc.addEventListener('connectionstatechange', () => {
      clearTimeout(timer);
      if (['failed', 'closed'].includes(pc.connectionState)) lost();
      else if (pc.connectionState === 'disconnected') timer = setTimeout(lost, LOST_MS);
    });
  }

  class Line extends EventTarget {
    constructor() { super(); this.readyState = 0; this.ends = []; }
    get bufferedAmount() { return 0; }
    opened() { if (this.readyState) return; this.readyState = 1; this.dispatchEvent(new Event('open')); }
    deliver(data) { if (this.readyState < 2) this.dispatchEvent(new MessageEvent('message', { data })); }
    fail(error) { this.deliver({ type: 'error', code: error.code || 'direct', message: error.message }); this.close(); }
    close() {
      if (this.readyState > 1) return;
      this.readyState = 3;
      for (const end of this.ends) end();
      setTimeout(() => this.dispatchEvent(new Event('close')));
    }
  }

  const load = name => new Promise((done, failed) => {
    const script = document.createElement('script');
    script.src = new URL(name, assets); script.onload = done; script.onerror = () => failed(trouble('load', 'Rummet kunne ikke hentes. Prøv igen.'));
    document.head.append(script);
  });
  let rules;
  const loadRules = () => rules ??= Promise.all([globalThis.TackLiveRoom || load('simulation/live-room.js'), globalThis.TackLiveRooms || load('live-rooms.js')])
    .catch(error => { rules = null; throw error; });

  // The host's own end: a room in this window.
  async function host(line, first) {
    await loadRules();
    let seat = await meet('open'), closed = false;
    const { RoomSimulation, Sim, neutral, roomWeather } = globalThis.TackLiveRoom;
    const id = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const live = globalThis.TackLiveRooms({ Sim, RoomSimulation, neutral, roomWeather, id, hostLeaves: true, maxBuffer: 192 * 1024, log: () => {},
      identity: { protocol: globalThis.TackLiveProtocol, build: 'direct', world: Sim.map.version, authority: 'browser', capacity: 8 },
      validCode: () => true, newCode: () => seat.code, randomInt: (low, high) => low + Math.floor(Math.random() * (high - low)) });
    const guests = new Set(), own = { local: true, ip: 'host', readyState: 1, bufferedAmount: 0, terminate: () => line.close(), close: () => line.close(),
      send: m => { const mail = m.type === 'snapshot' ? { ...m, state: { ...m.state, env: structuredClone(m.state.env) } } : structuredClone(m); queueMicrotask(() => line.deliver(mail)); } };
    line.local = true;
    line.send = m => live.handle(own, m);
    const timers = [setInterval(live.watchHosts, 1000), setInterval(live.sweep, 10000)];
    const leave = () => navigator.sendBeacon?.(place(), new Blob([JSON.stringify({ action: 'close', ...seat })], { type: 'application/json' }));
    addEventListener('pagehide', leave);
    line.ends.push(() => {
      closed = true; timers.forEach(clearInterval); removeEventListener('pagehide', leave); leave();
      for (const guest of guests) setTimeout(() => guest.close(), 400);
    });

    async function welcome({ id: guest, sdp }) {
      const pc = new RTCPeerConnection({ iceServers: ICE }); guests.add(pc);
      const end = () => { guests.delete(pc); pc.close(); };
      const patience = setTimeout(end, FIND_MS);
      pc.addEventListener('datachannel', ({ channel }) => {
        let allowance = BURST, at = Date.now();
        const talk = speak(channel, text => {
          const now = Date.now(); allowance = Math.min(BURST, allowance + (now - at) * A_SECOND / 1000); at = now;
          if (--allowance < 0) return channel.close();
          try { live.handle(ws, JSON.parse(text)); } catch { live.fail(ws, 'Ugyldig besked.'); }
        });
        const ws = { ip: guest, get readyState() { return channel.readyState === 'open' ? 1 : 3; }, get bufferedAmount() { return talk.waiting; },
          send: text => talk.say(text), close: () => channel.close(), terminate: () => channel.close() };
        channel.addEventListener('open', () => clearTimeout(patience));
        if (channel.readyState === 'open') clearTimeout(patience);
        const lost = () => { live.disconnect(ws); end(); };
        channel.addEventListener('close', lost); watch(pc, lost);
      });
      try {
        await pc.setRemoteDescription({ type: 'offer', sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        await meet('answer', { ...seat, id: guest, sdp: pc.localDescription.sdp });
      } catch { clearTimeout(patience); end(); }
    }
    (async () => {
      let bell, rest = 1200;
      while (!closed) {
        try {
          const heard = await meet('listen', { ...seat, bell }); bell = heard.bell;
          heard.offers.forEach(welcome);
          // Under way few come in, and one who lost his line has half a minute.
          const room = [...live.rooms.values()][0], missing = room && [...room.players.values()].some(p => !p.ws);
          rest = room?.sim.phase === 'lobby' || missing ? 1200 : 4000;
        } catch (error) {
          if (error.code === 'gone') seat = await meet('open', seat).catch(() => seat);
          rest = Math.min(15000, rest * 1.6);
        }
        await wait(rest);
      }
    })();
    line.opened();
  }

  // A guest's end: one line to the host.
  async function guest(line, first) {
    const pc = new RTCPeerConnection({ iceServers: ICE }), channel = pc.createDataChannel('tack');
    line.ends.push(() => { channel.close(); setTimeout(() => pc.close(), 200); });
    const talk = speak(channel, text => line.deliver(text));
    line.send = text => talk.say(text);
    Object.defineProperty(line, 'bufferedAmount', { get: () => talk.waiting });
    channel.addEventListener('open', () => line.opened());
    channel.addEventListener('close', () => line.close());
    watch(pc, () => line.close());
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const { id } = await meet('knock', { code: first.code, sdp: pc.localDescription.sdp });
    const until = Date.now() + FIND_MS;
    for (let sdp = null; line.readyState < 2; await wait(700)) {
      if (!sdp) {
        sdp = (await meet('fetch', { id })).sdp;
        if (sdp) await pc.setRemoteDescription({ type: 'answer', sdp });
      }
      if (line.readyState === 1) return;
      if (Date.now() > until) throw sdp
        ? trouble('direct', 'Der kunne ikke laves en direkte forbindelse til værten. Det sker på nogle mobil- og firmanet. Prøv et andet net.')
        : trouble('direct', 'Værten svarer ikke. Værtens fane skal være åben.');
    }
  }

  globalThis.TackDirect = {
    get ready() { return Boolean(place()) && typeof RTCPeerConnection === 'function' && typeof CompressionStream === 'function'; },
    open(first) {
      const line = new Line();
      line.direct = true;
      (first.type === 'create' ? host : guest)(line, first).catch(error => line.fail(error));
      return line;
    }
  };
})();
