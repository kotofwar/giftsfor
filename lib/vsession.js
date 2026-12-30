'use strict';
/**
 * lib/vsession.js — session sans état pour Vercel (cookie signé)
 * --------------------------------------------------------------
 * Un serveur serverless n'a pas de mémoire partagée : on transporte l'état
 * utile (langue, étape, erreurs, identité panneau) dans un cookie HMAC.
 */
const crypto = require('crypto');
const cfg = require('./config');

const NAME = 'p1s';
const KEEP = ['lang', 'last_page', 'bname', 'bname_prefix', 'vtoken', 'errors',
  'full_name', 'birth_date', 'email', 'phone', 'zip', 'id', 'name', 'role', 'loggedin', 'prefix',
  'victim'];

const sign = (payload) => crypto.createHmac('sha256', cfg.salt).update(payload).digest('base64url');
const cookieOf = (header) => {
  for (const part of String(header || '').split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === NAME) return rest.join('=');
  }
  return '';
};

function read(req) {
  const raw = cookieOf(req.headers.cookie);
  if (!raw) return {};
  const [payload, mac] = raw.split('.');
  if (!payload || !mac) return {};
  try {
    if (sign(payload) !== mac) return {};
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch { return {}; }
}

function save(res, S) {
  const slim = {};
  for (const key of KEEP) if (S[key] !== undefined) slim[key] = S[key];
  const payload = Buffer.from(JSON.stringify(slim)).toString('base64url');
  const value = payload + '.' + sign(payload);
  res.setHeader('Set-Cookie', `${NAME}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=28800`
    + (String(S && S.secure) === 'no' ? '' : '; Secure'));
}

module.exports = { read, save, NAME };
