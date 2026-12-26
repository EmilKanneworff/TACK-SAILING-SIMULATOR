'use strict';
/* The meeting place on Vercel. The notes lie in the Runtime Cache, which all
 * running copies of this function in the region share. */
const { getCache } = require('@vercel/functions');
const createMeet = require('../server/meet');

// A call to the cache now and then hangs for many seconds. Ask again instead.
const PATIENCE_MS = 1500, TRIES = 3;
async function soon(ask) {
  for (let n = 1; ; n++) {
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error('late'), { name: 'CacheLate' })), PATIENCE_MS); });
    try { return await Promise.race([ask(), late]); }
    catch (error) { if (n === TRIES) throw error; }
    finally { clearTimeout(timer); }
  }
}

let meet;
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ code: 'invalid', message: 'Ugyldig besked.' });
  meet ??= (() => {
    const cache = getCache({ namespace: 'tack-meet' });
    return createMeet({
      get: key => soon(() => cache.get(key)),
      set: (key, value, ttl) => soon(() => cache.set(key, value, { ttl })),
      delete: key => soon(() => cache.delete(key))
    }, { looks: 4 });
  })();
  let body = null;
  try { body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; } catch { /* refused below */ }
  try {
    const { status, body: reply } = await meet(body, String(req.headers['x-forwarded-for'] || '').split(',')[0].trim());
    res.status(status).json(reply);
  } catch (error) {
    console.error(JSON.stringify({ event: 'meet-error', error: error.name }));
    res.status(503).json({ code: 'meet', message: 'Mødestedet er midlertidigt utilgængeligt.' });
  }
};
