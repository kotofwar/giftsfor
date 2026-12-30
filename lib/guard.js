'use strict';
/**
 * lib/guard.js — verrou d'entrée du tunnel (équivalent guard.php)
 */
const util = require('./util');

/** jeton porté par l'URL ou le POST */
function guardToken(req) {
  const t = util.cleanToken(req.query.token || (req.body && req.body.token) || '');
  return t.length >= 16 ? t : '';
}

function guardQs(req) {
  const keep = {};
  const token = guardToken(req);
  const ip = util.cleanIp(req.query.ip || '');
  if (token) keep.token = token;
  if (ip) keep.ip = ip;
  return keep && Object.keys(keep).length ? '?' + util.qs(keep) : '';
}

/** marque la session comme entrée dans le tunnel */
const guardMark = (S) => { S.funnel_entry = true; };

/** refuse l'accès direct aux pages d'étape sans session ni jeton */
function guardEnter(req, res, S, fallback = '/') {
  if (S.funnel_entry || guardToken(req)) { S.funnel_entry = true; return true; }
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  res.writeHead(302, { Location: fallback + guardQs(req) });
  res.end();
  return false;
}

module.exports = { guardEnter, guardMark, guardToken, guardQs };
