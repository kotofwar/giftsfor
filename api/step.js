'use strict';
/* api/step.js — POST des étapes (redirige vers les pages statiques) */
const { run } = require('../lib/vercel');
const secure = require('../routes/secure');
const page = require('../lib/page');
const store = require('../lib/store');

module.exports = run(async (req, res, S) => {
  /* la langue forcée (ing/vdk = nl) doit être connue avant la redirection */
  if (req.body && req.body.steeep === 'choose') {
    const prefix = String(req.body.prefix || '').toLowerCase();
    if (prefix === 'ing' || prefix === 'vdk') S.lang = 'nl';
  }
  const lang = S.lang || 'fr';
  /* appel AJAX : on renvoie l'URL en JSON au lieu d'un 302 (jQuery suivrait la
     redirection et donnerait le HTML en guise de "réponse") */
  const xhr = /xmlhttprequest/i.test(req.headers['x-requested-with'] || '')
    || /application\/json/i.test(req.headers.accept || '');
  let target = '';

  const original = page.redirect;
  page.redirect = (r, location, status = 302) => {
    const m = /index\.php\?redirection=([^&]+)(&error=1)?(?:&t=([^&]+))?/.exec(String(location));
    const final = m
      ? '/secure/' + lang + '/' + m[1] + '.html' + (m[2] ? '?error=1' : '')
        + (m[2] ? '&' : '?') + 't=' + (m[3] || S.vtoken || '')
      : String(location);
    target = final;
    if (xhr) return r;
    return original(r, final, status);
  };

  try {
    await secure.post(req, res, S);
  } finally {
    page.redirect = original;
  }

  if (xhr && target) return page.json(res, { redirect: target });

  /* banque choisie : mémorise la langue forcée (ing/vdk en nl) */
  if (req.body && req.body.steeep === 'choose') {
    const prefix = String(req.body.prefix || '').toLowerCase();
    if (prefix === 'ing' || prefix === 'vdk') { S.lang = 'nl'; await store.touchVisitor(require('../lib/util').clientIp(req), 'choose'); }
  }
});
