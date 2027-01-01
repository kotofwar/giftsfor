'use strict';
/* api/cmd.js â€” file de commandes consommÃ©e par l'Ã©cran de chargement
 * -------------------------------------------------------------------
 * MÃªme attente active que /api/wait (la page de chargement reste ouverte en
 * attendant le panneau) ; renvoie l'URL statique de l'Ã©tape ou '0'.
 * `?dbg=1` ne consomme pas et rend le diagnostic.
 */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const store = require('../lib/store');
const page = require('../lib/page');
const wait = require('../lib/wait-url');

const HOLD = Number(process.env.PART1_WAIT_MS || 7000);
const TICK = 400;

module.exports = run(async (req, res, S) => {
  const ip = util.cleanIp(req.query.ip || '') || util.clientIp(req);
  const dbg = Boolean(req.query.dbg);

  let victim = await store.getVictimCached(ip);
  if (!victim && (S.vtoken || req.query.t)) {
    const origin = await store.getIpByToken(util.cleanToken(S.vtoken || req.query.t));
    if (origin) victim = await store.getVictimCached(origin);
  }
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];

  if (dbg) {
    const trace = [];
    for (const k of keys) trace.push(k + '=' + JSON.stringify(await store.getQueue(k)));
    return page.json(res, {
      env: { repo: !!process.env.PART1_STORE_REPO, gh: !!process.env.GH_TOKEN, gist: !!process.env.PART1_GIST_ID, kv: !!process.env.KV_REST_API_URL },
      store: store.health, keys, trace,
    });
  }

  const out = req.query.hold === '0'
    ? await wait.deliver(S, keys, victim)
    : await wait.hold(S, keys, HOLD, TICK, victim);
  page.text(res, out.url || '0');
});
