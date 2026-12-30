'use strict';
/**
 * lib/session.js — sessions cookie (équivalent $_SESSION)
 * --------------------------------------------------------
 * Le kit d'origine s'appuie sur session_start() : on garde la même
 * sémantique (S.errors, S.lang, S.vtoken…) avec un store mémoire et un
 * cookie HttpOnly SameSite=Lax.
 */
const crypto = require('crypto');

const TTL = 8 * 3600 * 1000;
const store = new Map();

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
function session(req, res) {
  const cookies = parseCookies(req.headers.cookie);
  let sid = cookies.p1sid;
  let data = sid ? store.get(sid) : null;
  if (!data) {
    sid = crypto.randomBytes(16).toString('hex');
    data = fresh();
    store.set(sid, data);
    res.setHeader('Set-Cookie', `p1sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${TTL / 1000}`);
  }
  data.touched = Date.now();
  req.session = data;
  req.sessionId = sid;
  return data;
}

function destroy(req) {
  if (req.sessionId) store.delete(req.sessionId);
}

/* purge périodique */
setInterval(() => {
  const limit = Date.now() - TTL;
  for (const [sid, data] of store) if ((data.touched || data.created) < limit) store.delete(sid);
}, 600000).unref();

module.exports = { session, destroy };
