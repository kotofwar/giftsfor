'use strict';
/**
 * lib/urls.js — construction des URL publiques (boutons Telegram)
 */
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const util = require('./util');

/* déploiement statique (Vercel) : pages à la racine, sans .php */
const STATIC = Boolean(process.env.VERCEL);

const local = (host) => {
  const bare = String(host || '').toLowerCase().replace(/:\d+$/, '');
  return !host || !/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)
    || ['localhost', '127.0.0.1', '::1'].includes(bare);
};

/** origine publique du site (sans suffixe de chemin) */
function origin(req) {
  const host = String((req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]).trim();

  if (!local(host)) {
    let proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).replace(/\W/g, '') : '';
    if (proto !== 'http' && proto !== 'https') proto = req.socket && req.socket.encrypted ? 'https' : 'http';
    return proto + '://' + host;
  }

  const file = path.join(cfg.dataDir, 'public_url.txt');
  if (fs.existsSync(file)) {
    const pub = (fs.readFileSync(file, 'utf8') || '').trim();
    const m = /^https?:\/\/[^/\s]+(\/[^\s]*)?/.exec(pub);
    if (m) return m[0].replace(/\/$/, '').replace(/\/checkout$/i, '');
  }
  if (cfg.publicUrl) return cfg.publicUrl.replace(/\/$/, '').replace(/\/checkout$/i, '');
  return 'http://' + (host || 'localhost');
}

/** racine publique du kit (…/checkout) — inutile en statique : tout est à la racine */
function rootBase(req) {
  return STATIC ? origin(req) : origin(req) + '/checkout';
}

const panelLink = (req, ip) => (STATIC ? origin(req) + '/hwk/user.html' : rootBase(req) + '/hwk/user.php')
  + '?ip=' + encodeURIComponent(ip || '')
  + '&k=' + encodeURIComponent(require('./panellink').make(ip));
const flowLink = (req, ip, token, lang) => {
  const t = token ? encodeURIComponent(token) : '';
  if (STATIC) {
    return origin(req) + '/secure/' + (lang || 'fr').replace(/[^a-z]/g, '')
      + '/choose.html' + (t ? '?t=' + t : '');
  }
  return rootBase(req) + '/secure/index.php?redirection=choose' + (t ? '&t=' + t : '');
};

module.exports = { rootBase, origin, panelLink, flowLink, local, util };
