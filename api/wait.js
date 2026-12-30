'use strict';
/* api/wait.js — le visiteur interroge l'étape poussée par le panneau */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const page = require('../lib/page');
const store = require('../lib/store');
const wait = require('../lib/wait-url');

module.exports = run(async (req, res, S) => {
  const ip = util.clientIp(req);
  const victim = await store.getVictim(ip);
  const given = String(req.query.t || '').replace(/[^A-Za-z0-9]/g, '');
  const need = victim ? String(victim.token || '') : '';

  res.setHeader('Cache-Control', 'no-store');
  if (!need || (given !== need && S.vtoken !== need)) return page.json(res, { ok: false, url: '' });

  S.vtoken = need;
  const url = await wait.pendingUrl(S, ip);
  return page.json(res, { ok: true, url });
});
