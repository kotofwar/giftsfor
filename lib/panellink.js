'use strict';
/**
 * lib/panellink.js — lien panneau signé (bouton Telegram), sans mot de passe
 * -------------------------------------------------------------------------
 * Le bouton « Open panel » ouvre /hwk/user?ip=…&k=<exp>.<hmac> : le client
 * échange ce jeton contre une session, ce qui évite de retaper le mot de passe
 * sur téléphone. La signature couvre l'IP et une échéance.
 */
const crypto = require('crypto');
const cfg = require('./config');

const DAY = 24 * 3600 * 1000;

const sign = (value) => crypto.createHmac('sha256', cfg.salt).update(value).digest('base64url');

function make(ip, ttl = 7 * DAY) {
  const clean = String(ip || '');
  const exp = Date.now() + ttl;
  return exp + '.' + sign('panel|' + clean + '|' + exp);
}

function check(ip, token) {
  const [exp, mac] = String(token || '').split('.');
  if (!exp || !mac) return false;
  if (Number(exp) < Date.now()) return false;
  const want = sign('panel|' + String(ip || '') + '|' + exp);
  const a = Buffer.from(want);
  const b = Buffer.from(mac);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

module.exports = { make, check };
