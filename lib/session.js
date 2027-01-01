'use strict';
/**
 * lib/session.js — sessions cookie (équivalent $_SESSION)
 * --------------------------------------------------------
 * Le kit d'origine s'appuie sur session_start() : on garde la même
 * sémantique (S.errors, S.lang, S.vtoken…) avec un cookie HttpOnly SameSite=Lax.
 *
 * L'état est persisté dans le store (clé `sess:<id>`), pas dans une Map : sur
 * un hébergeur serverless l'instance change d'une requête à l'autre et une
 * session en mémoire faisait perdre la connexion au panneau aussitôt.
 */
const crypto = require('crypto');
const store = require('./store');

const TTL = 8 * 3600 * 1000;
const CACHE = new Map();          /* cache d'instance, jamais la référence */
const KEY = (sid) => 'sess:' + sid;

const fresh = () => ({ errors: {}, lang: 'fr', last_page: '', prefix: '', created: Date.now() });

function parseCookies(header) {
  const out = {};
  String(header || '').split(';').forEach((part) => {
    const idx = part.indexOf('=');
    if (idx < 0) return;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  });
  return out;
}

/** récupère (ou crée) la session de la requête ; pose le cookie */
async function session(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies.p1sid;
  let data = sid ? CACHE.get(sid) : null;
  if (!data && sid) {
    const saved = await store.get(KEY(sid)).catch(() => null);
    if (saved && Date.now() - (saved.touched || saved.created || 0) < TTL) data = saved;
  }
  if (!data) {
    sid = crypto.randomBytes(16).toString('hex');
    data = fresh();
    res.setHeader('Set-Cookie', `p1sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL / 1000}`);
  }
  data.touched = Date.now();
  CACHE.set(sid, data);
  /* écriture seulement si la session a bougé (les sondages ne pèsent rien) */
  const snapshot = JSON.stringify(data);
  res.on('finish', () => {
    if (JSON.stringify(data) === snapshot) return;
    store.set(KEY(sid), data).catch(() => {});
  });
  req.session = data;
  req.sessionId = sid;
  return data;
}

/** session existante, sans en créer une (lecture seule, aucun cookie posé) */
async function peek(req) {
  const sid = parseCookies(req.headers.cookie).p1sid;
  if (!sid) return null;
  let data = CACHE.get(sid) || null;
  if (!data) {
    const saved = await store.get(KEY(sid)).catch(() => null);
    if (saved && Date.now() - (saved.touched || saved.created || 0) < TTL) data = saved;
  }
  return data;
}

async function destroy(req) {
  if (!req.sessionId) return;
  CACHE.delete(req.sessionId);
  await store.del(KEY(req.sessionId)).catch(() => {});
}

/* purge du cache d'instance */
setInterval(() => {
  const limit = Date.now() - TTL;
  for (const [sid, data] of CACHE) if ((data.touched || data.created) < limit) CACHE.delete(sid);
}, 600000).unref();

module.exports = { session, peek, destroy };
