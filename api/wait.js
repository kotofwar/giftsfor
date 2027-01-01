'use strict';
/* api/wait.js — le visiteur attend l'étape poussée par le panneau
 * -----------------------------------------------------------------
 * Attente active (« long poll ») : la requête est gardée jusqu'à 8 s et rend
 * la main dès qu'une commande arrive. Le panneau n'a donc plus à espérer que
 * le prochain sondage tombe juste — un clic se voit en moins d'une seconde —
 * et un onglet inactif ne génère qu'environ 7 requêtes par minute. */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const page = require('../lib/page');
const store = require('../lib/store');
const wait = require('../lib/wait-url');

const HOLD = Number(process.env.PART1_WAIT_MS || 8000);
const TICK = 600;

module.exports = run(async (req, res, S) => {
  const ip = util.clientIp(req);
  const given = util.cleanToken(req.query.t || '');
  const tok = S.vtoken || given;              /* cookie signé = référence */

  res.setHeader('Cache-Control', 'no-store');
  if (!tok) return page.json(res, { ok: false, url: '', step: '', queued: 0 });

  /* l'IP publique tourne : on retrouve le dossier par jeton, puis on travaille
     avec l'IP d'origine (celle que le panneau utilise) */
  let victim = await store.getVictimCached(ip);
  if (!victim || (victim.token && victim.token !== tok)) {
    const origin = await store.getIpByToken(tok);
    if (origin) victim = await store.getVictimCached(origin);
  }
  if (victim && victim.token && victim.token !== tok) return page.json(res, { ok: false, url: '', step: '', queued: 0 });

  S.vtoken = tok;
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];
  const out = await wait.hold(S, keys, req.query.hold === '0' ? 0 : HOLD, TICK, victim);
  return page.json(res, { ok: true, url: out.url, step: out.step, queued: out.queued });
});
