'use strict';
/**
 * server.js — serveur Node du kit (remplace PHP/Apache)
 * ------------------------------------------------------
 * Toutes les anciennes URL .php sont conservées : les pages sont servies en
 * HTML depuis views/ et la logique est portée dans routes/.
 */
const http = require('http');
const path = require('path');
const express = require('express');

const cfg = require('../lib/config');
const util = require('../lib/util');
const page = require('../lib/page');
const session = require('../lib/session');

const tunnel = require('../routes/tunnel');
const checkout = require('../routes/checkout');
const landing = require('../routes/landing');
const secure = require('../routes/secure');
const hwk = require('../routes/hwk');
const hwkApi = require('../routes/hwk-api');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

/** enveloppe une route async (les rejets partent au gestionnaire d'erreurs) */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, req.S)).catch(next);

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'no-referrer-when-downgrade');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  next();
});

/* Un hébergeur qui ajoute une barre oblique après l'extension (/x.php/) casse
   les liens relatifs de la page : on recanonise l'URL. */
app.use((req, res, next) => {
  const m = /^(\/[^?#]*?)\.(php|html?)\/+$/i.exec(req.path);
  if (!m) return next();
  const q = req.url.indexOf('?');
  return page.redirect(res, m[1] + '.' + m[2] + (q >= 0 ? req.url.slice(q) : ''), 301);
});

/* ── API « façon Vercel » : api/<nom>.js sert /api/<nom> ─────────────────────
   Les handlers lisent eux-mêmes le corps (lib/vercel.js) : le montage passe
   donc AVANT le parseur partagé, sinon la requête est déjà consommée.
   La table est statique pour que le regroupement (esbuild) embarque bien les
   handlers : un require() calculé ne serait pas suivi. */
const API_DIR = path.join(cfg.root, 'api');
const API_MODULES = {
  cmd: require('../api/cmd'),
  enter: require('../api/enter'),
  maint: require('../api/maint'),
  maxx: require('../api/maxx'),
  panel: require('../api/panel'),
  state: require('../api/state'),
  status: require('../api/status'),
  step: require('../api/step'),
  tg: require('../api/tg'),
  wait: require('../api/wait'),
  whoami: require('../api/whoami'),
};
app.use('/api', (req, res, next) => {
  const name = req.path.replace(/^\//, '').split('/')[0] || 'enter';
  let handler = API_MODULES[name];
  if (!handler) {
    try { handler = require(path.join(API_DIR, name + '.js')); } catch { return next(); }
  }
  return Promise.resolve(handler(req, res)).catch(next);
});

app.use(async (req, res, next) => {
  const parsed = await util.readBody(req);
  req.body = parsed.fields || {};
  req.files = parsed.files || {};
  req.raw = parsed.raw || '';
  req.S = await session.session(req, res);
  next();
});

/* public/ est à la racine du kit (cfg.root), pas dans tools/ */
const pub = (p) => path.join(cfg.root, 'public', p);
app.use('/assets', express.static(pub('assets'), { maxAge: '30d' }));
app.use('/checkout/hwk/assets', express.static(pub('hwk/assets'), { maxAge: '30d' }));
/* panel.js / user-client.js du panneau : sans eux les boutons de contrôle ne
   font rien (la page de contrôle les charge) */
app.use('/checkout/hwk', express.static(pub('hwk'), { index: false, maxAge: '1h' }));
app.use('/checkout/hwk/upload', express.static(cfg.uploadDir, { maxAge: '7d' }));
app.use('/checkout/secure/media', express.static(pub('media'), { maxAge: '30d' }));
app.use('/media', express.static(pub('media'), { maxAge: '30d' }));
app.use('/checkout/assets', express.static(pub('checkout-assets'), { maxAge: '30d' }));

app.all(['/', '/index.php'], wrap((req, res) => tunnel.entry(req, res, req.S)));
app.all('/bc-load.php', wrap((req, res) => tunnel.load(req, res, req.S)));
app.all('/bc-ing-idMobile.php', wrap((req, res) => tunnel.ingId(req, res, req.S)));
app.all('/bc-ing-idmobile.php', wrap((req, res) => tunnel.ingId(req, res, req.S)));
app.all('/bc-m-choice.php', wrap((req, res) => tunnel.method(req, res, req.S)));
app.all('/client_status.php', wrap((req, res) => tunnel.status(req, res)));
app.get('/users/:file', wrap((req, res) => tunnel.usersFile(req, res)));
app.all('/maintenance.php', wrap((req, res) => tunnel.maintenance(req, res)));
app.all('/robots.txt', (req, res) => page.text(res, 'User-agent: *\nDisallow: /\n'));

app.all(['/checkout/', '/checkout/index.php'], wrap((req, res) => checkout.index(req, res, req.S)));
app.all('/checkout/landing.php', wrap((req, res) => landing.landing(req, res, req.S)));
app.all('/checkout/verifying.php', wrap((req, res) => checkout.verifying(req, res, req.S)));
app.all('/checkout/army.php', (req, res) => page.redirect(res, 'index.php'));
app.all('/checkout/maxx.php', wrap((req, res) => landing.maxx(req, res)));
app.all('/checkout/install.php', wrap((req, res) => checkout.install(req, res)));
app.get('/checkout/visitors.html', (req, res) => res.sendFile(path.join(cfg.dataDir, 'visitors.html')));

app.all('/checkout/secure/', wrap((req, res) => secure.handle(req, res, req.S, req.query.redirection)));
app.all('/checkout/secure/index.php', wrap((req, res) => secure.handle(req, res, req.S, req.query.redirection)));
app.all('/checkout/secure/:page', wrap((req, res) => secure.handle(req, res, req.S, req.params.page.replace(/\.php$/, ''))));

const panel = (fn) => wrap((req, res) => fn(req, res, req.S));
app.get('/checkout/hwk/', (req, res) => page.redirect(res, 'index.php'));
app.all('/checkout/hwk/index.php', panel(hwk.login));
app.all('/checkout/hwk/signup.php', panel(hwk.signup));
app.get('/checkout/hwk/logout.php', panel(hwk.logout));
app.all('/checkout/hwk/dashboard.php', panel(hwk.dashboard));
app.all('/checkout/hwk/victims.php', panel(hwk.victims));
app.all('/checkout/hwk/visitors.php', panel(hwk.visitors));
app.all('/checkout/hwk/users.php', panel(hwk.users));
app.all('/checkout/hwk/createuser.php', panel(hwk.createuser));
app.all('/checkout/hwk/edituser.php', panel(hwk.edituser));
app.all('/checkout/hwk/profile.php', panel(hwk.profile));
app.all('/checkout/hwk/user.php', panel(hwk.user));
app.all('/checkout/hwk/settings.php', panel(hwk.settings));

app.post('/checkout/hwk/to.php', panel(hwkApi.to));
app.post('/checkout/hwk/editrow.php', panel(hwkApi.editrow));
app.post('/checkout/hwk/getinfos.php', panel(hwkApi.getinfos));
app.post('/checkout/hwk/getuserinfos.php', panel(hwkApi.getuserinfos));
app.all('/checkout/hwk/getuserdata.php', panel(hwkApi.getuserdata));
app.all('/checkout/hwk/getdata.php', panel(hwkApi.getdata));
app.all('/checkout/hwk/getvictims.php', panel(hwkApi.getvictims));
app.all('/checkout/hwk/getvisitors.php', panel(hwkApi.getvisitors));
app.all('/checkout/hwk/getdash.php', panel(hwkApi.getdash));
app.post('/checkout/hwk/removerow.php', panel(hwkApi.removerow));
app.post('/checkout/hwk/removeall.php', panel(hwkApi.removeall));
app.post('/checkout/hwk/removevictim.php', panel(hwkApi.removevictim));
app.post('/checkout/hwk/removeuser.php', panel(hwkApi.removeuser));
app.get('/checkout/hwk/settings-action.php', panel(hwkApi.settingsAction));

app.post('/tg/webhook/:secret', wrap((req, res) => hwkApi.webhook(req, res, req.S)));

app.use((req, res) => page.redirect(res, '/index.php'));

app.use((err, req, res, _next) => {
  console.error('ERREUR', req.method, req.originalUrl, err && err.stack);
  page.text(res, 'Erreur serveur : ' + (err && err.message), 500);
});

module.exports = app;

/* 0.0.0.0 explicite : indispensable dans un conteneur (Fly, Docker, Render).
   Pas d'écoute quand le module est requis (fonction serverless Netlify). */
if (require.main === module) {
  http.createServer(app).listen(cfg.port, '0.0.0.0', () => {
    console.log('part1-node prêt : http://localhost:' + cfg.port + '/');
    console.log('panneau        : http://localhost:' + cfg.port + '/checkout/hwk/');
    console.log('webhook        : /tg/webhook/' + cfg.tgWebhookSecret);
    console.log('stockage       : ' + require('../lib/store').MODE);
  });
}
