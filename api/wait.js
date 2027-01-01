'use strict';
/* api/wait.js â€” le visiteur attend l'Ã©tape poussÃ©e par le panneau
 * -----------------------------------------------------------------
 * Attente active (Â« long poll Â») : la requÃªte est gardÃ©e jusqu'Ã  8 s et rend
 * la main dÃ¨s qu'une commande arrive. Le panneau n'a donc plus Ã  espÃ©rer que
 * le prochain sondage tombe juste â€” un clic se voit en moins d'une seconde â€”
 * et un onglet inactif ne gÃ©nÃ¨re qu'environ 7 requÃªtes par minute. */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const page = require('../lib/page');
const store = require('../lib/store');
const wait = require('../lib/wait-url');

const HOLD = Number(process.env.PART1_WAIT_MS || 7000);
const TICK = 400;

module.exports = run(async (req, res, S) => {
  const ip = util.clientIp(req);
  const given = util.cleanToken(req.query.t || '');
  const tok = S.vtoken || given;              /* cookie signÃ© = rÃ©fÃ©rence */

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
