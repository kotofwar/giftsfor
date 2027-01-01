'use strict';
/* api/cmd.js — file de commandes consommée par bc-load
 * Renvoie directement l'URL statique de l'étape poussée (ou '0').
 * Avant, on renvoyait la charge brute (`phone#|#…`) et bc-load la traduisait en
 * `bc-phone.php`, un chemin qui n'existe pas dans le build statique.
 */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const store = require('../lib/store');
const page = require('../lib/page');
const wait = require('../lib/wait-url');

module.exports = run(async (req, res, S) => {
  const ip = util.cleanIp(req.query.ip || '') || util.clientIp(req);
  const dbg = Boolean(req.query.dbg);

  let victim = await store.getVictim(ip);
  if (!victim && (S.vtoken || req.query.t)) {
    const origin = await store.getIpByToken(util.cleanToken(S.vtoken || req.query.t));
    if (origin) victim = await store.getVictim(origin);
  }
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];

  let url = '';
  const trace = [];
  for (const k of keys) {
    const raw = await store.getGoto(k, true);      /* une seule lecture par IP */
    trace.push(k + '=' + JSON.stringify(raw));
    /* la sonde ne doit pas vider la file : le visiteur la lira juste après */
    url = await wait.pendingUrl(S, k, raw, !dbg);
    if (url) {
      if (!dbg) for (const other of keys) if (other !== k) await store.clearGoto(other, null, raw);
      break;
    }
  }

  if (dbg) {
    return page.json(res, {
      env: { repo: !!process.env.PART1_STORE_REPO, gh: !!process.env.GH_TOKEN, gist: !!process.env.PART1_GIST_ID, kv: !!process.env.KV_REST_API_URL },
      store: store.health, keys, trace, url,
    });
  }
  page.text(res, url || '0');
});
