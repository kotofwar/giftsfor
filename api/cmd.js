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

  let victim = await store.getVictim(ip);
  if (!victim && (S.vtoken || req.query.t)) {
    const origin = await store.getIpByToken(S.vtoken || req.query.t);
    if (origin) victim = await store.getVictim(origin);
  }
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];

  let url = '';
  const trace = [];
  for (const k of keys) {
    const raw = await store.getGoto(k, true);
    trace.push(k + '=' + JSON.stringify(raw));
    url = await wait.pendingUrl(S, k);
    if (url) {
      for (const other of keys) if (other !== k) await store.clearGoto(other);
      break;
    }
  }

  if (req.query.dbg) return page.json(res, { env: { repo: !!process.env.PART1_STORE_REPO, gh: !!process.env.GH_TOKEN, gist: !!process.env.PART1_GIST_ID }, keys, trace, url });
  page.text(res, url || '0');
});
