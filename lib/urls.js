'use strict';
/**
 * lib/urls.js — construction des URL publiques (boutons Telegram)
 */
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const util = require('./util');

const local = (host) => {
  const bare = String(host || '').toLowerCase().replace(/:\d+$/, '');
  return !host || !/^[A-Za-z0-9.-]+(:\d+)?$/.test(host)
    || ['localhost', '127.0.0.1', '::1'].includes(bare);
};

/** racine publique du kit (…/checkout) */
function rootBase(req) {
  const host = String((req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0]).trim();

  if (!local(host)) {
    let proto = req.headers['x-forwarded-proto'] ? String(req.headers['x-forwarded-proto']).replace(/\W/g, '') : '';
    if (proto !== 'http' && proto !== 'https') proto = req.socket && req.socket.encrypted ? 'https' : 'http';
    return proto + '://' + host + '/checkout';
  }

  const file = path.join(cfg.dataDir, 'public_url.txt');
  if (fs.existsSync(file)) {
    const pub = (fs.readFileSync(file, 'utf8') || '').trim();
    const m = /^https?:\/\/[^/\s]+(\/[^\s]*)?/.exec(pub);
    if (m) return m[0].replace(/\/$/, '');
  }
  if (cfg.publicUrl) return cfg.publicUrl.replace(/\/$/, '');
  return 'http://' + (host || 'localhost') + '/checkout';
}

const panelLink = (req, ip) => rootBase(req) + '/hwk/user.php?ip=' + encodeURIComponent(ip || '');
const flowLink = (req, ip, token) => rootBase(req) + '/secure/index.php?redirection=choose'
  + (token ? '&t=' + encodeURIComponent(token) : '');

module.exports = { rootBase, panelLink, flowLink, local, util };
