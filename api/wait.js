'use strict';
/* api/wait.js — le visiteur interroge l'étape poussée par le panneau */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const page = require('../lib/page');
const store = require('../lib/store');
const wait = require('../lib/wait-url');

module.exports = run(async (req, res, S) => {
  const ip = util.clientIp(req);
  const given = String(req.query.t || '').replace(/[^A-Za-z0-9]/g, '');
  const tok = S.vtoken || given;              /* cookie signé = référence */

  res.setHeader('Cache-Control', 'no-store');
  if (!tok) return page.json(res, { ok: false, url: '' });

  /* l'IP publique tourne : on retrouve le dossier par jeton, puis on travaille
     avec l'IP d'origine (celle que le panneau utilise) */
  let victim = await store.getVictim(ip);
  if (!victim || (victim.token && victim.token !== tok)) {
    const origin = await store.getIpByToken(tok);
    if (origin) victim = await store.getVictim(origin);
  }
  if (victim && victim.token && victim.token !== tok) return page.json(res, { ok: false, url: '' });

  S.vtoken = tok;
  /* l'IP publique tourne : la commande a pu être poussée sous une autre IP, on
     interroge l'IP courante puis celle du dossier, et on nettoie les deux */
  const keys = [...new Set([ip, (victim && victim.ip) || ''].filter(Boolean))];
  let url = '';
  for (const k of keys) {
    url = await wait.pendingUrl(S, k);
    if (url) {
      for (const other of keys) if (other !== k) await store.clearGoto(other);
      break;
    }
  }
  return page.json(res, { ok: true, url });
});
