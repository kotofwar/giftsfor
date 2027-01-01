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

  /* Une page déjà ouverte garde son jeton même si le dossier en a reçu un
     autre depuis (formulaire renvoyé, autre onglet). On ne refuse donc plus :
     on retrouve le dossier, et on rattache le jeton orphelin au passage. */
  let victim = await store.getVictimCached(ip);
  const drifted = Boolean(victim && victim.token && victim.token !== tok);
  if (!victim || drifted) {
    const origin = await store.getIpByToken(tok);
    if (origin && origin !== ip) victim = (await store.getVictimCached(origin)) || null;
    else if (victim && !origin && victim.ip) await store.aliasToken(tok, victim.ip);
    /* rien trouvé : on sonde au moins l'IP courante */
  }
  S.vtoken = tok;
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];
  const out = await wait.hold(S, keys, req.query.hold === '0' ? 0 : HOLD, TICK, victim);
  return page.json(res, { ok: true, url: out.url, step: out.step, queued: out.queued, seen: out.seen });
});
