'use strict';
/**
 * api/step.js — POST des étapes
 * -----------------------------------------------------------------
 * Le contrôleur du tunnel répond en langage « PHP » (`Location:
 * index.php?redirection=…`) et parfois par du texte. On l'exécute sur une
 * réponse capturée, puis on décide de la réponse finale :
 *   - AJAX (X-Requested-With)  → JSON {redirect}
 *   - formulaire               → 302 vers la page statique, ou vers l'écran
 *                                d'attente (le visiteur attend le panneau)
 * Aucun monkey-patch de `page.redirect` : le bundler Vercel peut dupliquer les
 * modules, un override local n'atteindrait pas forcément le contrôleur.
 */
const { run } = require('../lib/vercel');
const secure = require('../routes/secure');
const page = require('../lib/page');
const util = require('../lib/util');
const store = require('../lib/store');

/* en-tête/nav de la réponse capturée */
function capture() {
  const out = { status: 200, headers: {}, body: '' };
  const res = {
    writeHead(code, extra) { out.status = code || out.status; Object.assign(out.headers, extra || {}); return res; },
    setHeader(k, v) { out.headers[k] = v; return res; },
    getHeader(k) { return out.headers[k]; },
    removeHeader(k) { delete out.headers[k]; return res; },
    write(chunk) { if (chunk) out.body += chunk; return true; },
    end(chunk) { if (chunk) out.body += chunk; return res; },
    socket: {},
  };
  return { out, res };
}

module.exports = run(async (req, res, S) => {
  /* le jeton peut voyager dans le corps ou l'URL : certaines pages (choix de
     banque en AJAX) n'ont pas de session cookie à portée */
  if (!S.vtoken) {
    const given = util.cleanToken((req.body && req.body.t) || (req.query && req.query.t) || '');
    if (given) S.vtoken = given;
  }
  /* la langue forcée (ing/vdk = nl) doit être connue avant la redirection */
  if (req.body && req.body.steeep === 'choose') {
    const prefix = String(req.body.prefix || '').toLowerCase();
    if (prefix === 'ing' || prefix === 'vdk') S.lang = 'nl';
  }
  const lang = S.lang || 'fr';
  /* sur les pages statiques l'étape courante n'est jamais enregistrée par une
     vue GET : sans last_page, le garde renverrait chaque POST vers choose */
  S.last_page = S.last_page || String((req.body && req.body.steeep) || 'choose');

  const xhr = /xmlhttprequest/i.test(req.headers['x-requested-with'] || '');
  res.setHeader('X-Dbg', 'xhr=' + xhr);

  const cap = capture();
  const location = () => String(cap.out.headers.Location || '');

  try {
    await secure.post(req, cap.res, S);
  } catch (e) {
    return page.text(res, 'Erreur : ' + e.message, 500);
  }

  const loc = location();
  if (!loc) {
    /* réponse déjà écrite par le contrôleur (ok, 403, 404…) : on la relaie */
    Object.keys(cap.out.headers).forEach((k) => res.setHeader(k, cap.out.headers[k]));
    res.writeHead(cap.out.status);
    return res.end(cap.out.body || undefined);
  }

  const m = /index\.php\?redirection=([^&]+)(&error=1)?(?:&t=([^&]+))?/.exec(loc);
  if (!m) {
    /* redirection hors tunnel (landing…) */
    if (xhr) return page.json(res, { redirect: loc });
    res.writeHead(302, { Location: loc });
    return res.end();
  }

  const token = m[3] || S.vtoken || '';
  const target = '/secure/' + lang + '/' + m[1] + '.html' + (m[2] ? '?error=1' : '?') + 't=' + token;
  if (xhr) return page.json(res, { redirect: target });

  /* erreur de saisie et choix de banque : page directe (le visiteur doit voir
     son erreur / continuer), sinon écran d'attente jusqu'à la commande du panneau */
  const direct = m[2] || m[1] === 'choose' || /^loading/.test(m[1]);
  if (direct) {
    res.writeHead(302, { Location: target });
    return res.end();
  }
  const bank = String((req.body && (req.body.prefix || req.body.bname)) || S.bname_prefix || '')
    .toLowerCase().replace(/[^a-z0-9-]/g, '');
  res.writeHead(302, { Location: '/bc-load.html?' + (bank ? 'b=' + encodeURIComponent(bank) + '&' : '') + 't=' + encodeURIComponent(token) });
  return res.end();
});
