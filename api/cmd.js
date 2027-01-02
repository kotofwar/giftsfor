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
  const tok = util.cleanToken(req.query.t || S.vtoken || '');

  /* même logique que /api/wait : un jeton orphelin (page précédente) ne bloque
     plus rien, on le rattache au dossier */
  let victim = await store.getVictimCached(ip);
  const drifted = Boolean(victim && victim.token && victim.token !== tok);
  if (!victim || drifted) {
    const origin = await store.getIpByToken(tok);
    if (origin && origin !== ip) victim = (await store.getVictimCached(origin)) || null;
    else if (victim && !origin && victim.ip) await store.aliasToken(tok, victim.ip);
  }
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];

  if (dbg) {
    const trace = [];
    for (const k of keys) trace.push(k + '=' + JSON.stringify(await store.getQueue(k)));
    /* sonde d'écriture : montre l'erreur réelle du stockage au lieu d'un silence */
    let probe = 'ok';
    try {
      await store.set('q:dbgprobe', [{ v: 'cc', at: Date.now() }]);
      const back = await store.get('q:dbgprobe', true);
      probe = 'write ok, relecture=' + JSON.stringify(back);
      /* même chose via la vraie fonction de file, pour situer la panne */
      if (req.query.w) {
        const ipW = util.cleanIp(req.query.ip || '') || keys[0] || '';
        const r = await store.setGoto(ipW, 'wtest');
        const q = await store.getQueue(ipW);
        const raw = await store.get('q:' + ipW, true);
        probe += ' | setGoto=' + JSON.stringify(r) + ' file=' + JSON.stringify(q) + ' brut=' + JSON.stringify(raw);
      }
    } catch (e) { probe = String((e && e.message) || e).slice(0, 200); }
    return page.json(res, {
      env: { repo: !!process.env.PART1_STORE_REPO, gh: !!process.env.GH_TOKEN, gist: !!process.env.PART1_GIST_ID, kv: !!process.env.KV_REST_API_URL, blobs: !!process.env.PART1_STORE, shape: process.env.PART1_BLOBS_SHAPE || '', site: process.env.PART1_BLOBS_SITEID || '', deploy: process.env.PART1_BLOBS_DEPLOY || '' },
      client: store.debugUrl(),
      store: store.health, probe, keys, trace,
    });
  }

  const out = req.query.hold === '0'
    ? await wait.deliver(S, keys, victim)
    : await wait.hold(S, keys, HOLD, TICK, victim);
  page.text(res, out.url || '0');
});
