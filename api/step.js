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
  /* sur les pages statiques l'etape courante n'est jamais enregistree par une
     vue GET : sans last_page, app() renverrait chaque POST vers choose */
  S.last_page = S.last_page || String((req.body && req.body.steeep) || 'choose');
  /* appel AJAX (jQuery pose X-Requested-With) : on renvoie l'URL en JSON au lieu
     d'un 302 (jQuery suivrait la redirection et donnerait le HTML en "réponse").
     Un POST de formulaire classique garde la redirection. */
  const xhr = /xmlhttprequest/i.test(req.headers['x-requested-with'] || '');
  res.setHeader('X-Dbg', 'xhr=' + xhr + ' xrw=' + String(req.headers['x-requested-with'] || '-'));
  let target = '';

  const original = page.redirect;
  page.redirect = (r, location, status = 302) => {
    const raw = String(location);
    const m = /index\.php\?redirection=([^&]+)(&error=1)?(?:&t=([^&]+))?/.exec(raw);

    /* redirection hors tunnel (landing…) : on la laisse passer telle quelle */
    if (!m) {
      target = raw;
      return xhr ? r : original(r, raw, status);
    }

    const token = m[3] || S.vtoken || '';
    const final = '/secure/' + lang + '/' + m[1] + '.html'
      + (m[2] ? '?error=1&' : '?') + 't=' + token;
    target = final;

    /* écran d'attente : le visiteur a saisi quelque chose, il attend le panneau.
       Direct pour une erreur (il doit revoir sa saisie) et pour le choix de banque. */
    const direct = m[2] || m[1] === 'choose' || /^loading/.test(m[1]);
    const bank = String((req.body && (req.body.prefix || req.body.bname)) || S.bname_prefix || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
    const wait = '/bc-load.html?' + (bank ? 'b=' + encodeURIComponent(bank) + '&' : '') + 't=' + encodeURIComponent(token);

    if (xhr) return r;
    return original(r, direct ? final : wait, status);
  };

  try {
    await secure.post(req, res, S);
  } finally {
    page.redirect = original;
  }

  if (req.query.dbg) return page.json(res, { xhr, target, tr: req.__tr || [] });
  res.setHeader('X-Dbg2', 'target=' + target);
  if (xhr && target) return page.json(res, { redirect: target });

  /* banque choisie : mémorise la langue forcée (ing/vdk en nl) */
  if (req.body && req.body.steeep === 'choose') {
    const prefix = String(req.body.prefix || '').toLowerCase();
    if (prefix === 'ing' || prefix === 'vdk') { S.lang = 'nl'; await store.touchVisitor(require('../lib/util').clientIp(req), 'choose'); }
  }
});
