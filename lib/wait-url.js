'use strict';
/**
 * lib/wait-url.js â€” Ã©tape poussÃ©e par le panneau â†’ URL statique
 * -------------------------------------------------------------
 * Reprend la table de routes/secure.js (waiting) mais renvoie une URL
 * `/secure/<langue>/<page>.html` utilisable par les pages statiques.
 */
const store = require('./store');
const map = require('./pages.json');

/* Ã©quivalences : une Ã©tape peut exister sous plusieurs noms selon la banque */
const ALIASES = {
  cc: ['cc', 'cc-cvv', 'cc-nocvv'],
  badcc: ['cc', 'cc-cvv', 'cc-nocvv'],
  ccvv: ['cc-cvv', 'cc'],
  cnocvv: ['cc-nocvv', 'cc'],
  code: ['code', 'm1', 'm2', 'm3'],
  badcode: ['code', 'm1', 'm2', 'm3'],
  log: ['login', 'log'],
  badlog: ['login', 'log'],
  banks: ['choose'],
  itsme: ['identity', 'loading'],
};

const KNOWN = ['argenta', 'belfius', 'beobank', 'bnp', 'crelan', 'fintro', 'ing', 'kbc', 'vdk'];

/** Ã©tape (banque, nom) â†’ page rÃ©ellement gÃ©nÃ©rÃ©e + drapeau d'erreur.
 *  `page` vaut '' quand l'Ã©tape n'existe pas pour cette banque : le panneau
 *  s'en sert pour ne proposer que des boutons qui aboutissent quelque part. */
function resolve(bank, step) {
  const clean = String(step || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  if (!clean) return { page: '', err: false };
  const err = /^bad/.test(clean);
  const base = err ? clean.slice(3) : clean;
  const b = String(bank || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const has = (bankCode, name) => (map.banks[bankCode] || []).includes(name)
    || (bankCode === '' && map.generic.includes(name));
  for (const name of (ALIASES[base] || [base])) {
    if (b && has(b, name)) return { page: b + '-' + name, err };
    if (has('', name)) return { page: name, err };
  }
  return { page: '', err };
}

/** page existante pour (banque, Ã©tape), sinon '' */
const pageFor = (bank, step) => resolve(bank, step).page;

/** consomme la commande en attente et renvoie l'URL Ã  charger ('' si aucune)
 *  `raw` Ã©vite une seconde lecture du store quand l'appelant l'a dÃ©jÃ  faite,
 *  `consume = false` sert aux sondes de diagnostic (sans vider la file) */
async function pendingUrl(S, ip, raw, consume = true, known, row) {
  const value = String(raw === undefined || raw === null ? (await store.getGoto(ip, true)) || '' : raw).trim();
  if (!value || value === '0') return '';
  const goto = String(value.split('#|#')[0] || '').trim().toLowerCase();
  /* une URL déjà prête (commande poussée sous forme de chemin) part telle
     quelle : elle ne correspond à aucun nom d'étape et bloquait la file */
  if (goto.charAt(0) === '/') {
    if (!/^\/[a-z0-9/._-]*$/.test(goto.split('?')[0])) return '';
    const rowForUrl = row || (await store.getVictim(ip));
    if (consume) await store.clearGoto(ip, rowForUrl, value, known);
    const sep = goto.includes('?') ? '&' : '?';
    return S.vtoken && !/[?&]t=/.test(goto) ? goto + sep + 't=' + encodeURIComponent(S.vtoken) : goto;
  }
  if (!/^[a-z0-9-]+$/.test(goto)) return '';

  const victim = row || (await store.getVictim(ip));
  if (consume) await store.clearGoto(ip, victim, value, known);
  const bank = String(S.bname_prefix || (victim && victim.bnk) || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const lang = ['fr', 'nl', 'en', 'de'].includes(S.lang) ? S.lang : 'fr';

  /* une Ã©tape inconnue de la banque retombe sur la liste des banques plutÃ´t
     que sur une page au hasard */
  const found = resolve(bank, goto);
  const page = found.page || 'choose';
  const err = found.page ? found.err : false;

  const qs = [];
  if (err) qs.push('error=1');
  if (S.vtoken) qs.push('t=' + encodeURIComponent(S.vtoken));
  const target = '/secure/' + lang + '/' + page + '.html' + (qs.length ? '?' + qs.join('&') : '');

  /* Ã©cran de chargement avant l'Ã©tape (comportement d'origine), sauf pour le
     choix de banque lui-mÃªme */
  if (page === 'choose' || page === 'loading') return target;
  const load = ['auto=1400'];
  if (bank) load.push('b=' + encodeURIComponent(bank));
  load.push('next=' + encodeURIComponent(target));
  if (S.vtoken) load.push('t=' + encodeURIComponent(S.vtoken));
  return '/bc-load.html?' + load.join('&');
}

/**
 * livre la premiÃ¨re commande en attente d'une des IP (consommation atomique)
 * â†’ { url, step, queued } ; `url` vide quand il n'y a rien Ã  livrer.
 */
async function deliver(S, keys, victim, pass = 0) {
  const seen = [];
  for (const ip of keys) {
    const list = await store.getQueue(ip);
    const head = list[0];
    seen.push(ip + '=' + list.length + (head ? ':' + head.v : ''));
    if (!head) continue;
    const url = await pendingUrl(S, ip, head.v, true, list, victim);
    seen.push('url=' + JSON.stringify(url));
    if (!url) continue;
    for (const other of keys) if (other !== ip) await store.clearGoto(other, null, head.v);
    return { url, step: String(head.v).split('#|#')[0].trim(), queued: Math.max(0, list.length - 1) };
  }
  /* file lue vide : les bords de cache peuvent avoir une longueur de retard,
     on repasse une fois plutôt que de rendre la main tout de suite */
  if (!pass) {
    await new Promise((r) => setTimeout(r, 180));
    const retry = await deliver(S, keys, victim, 1);
    retry.seen = (seen.join(' | ') + ' → ' + (retry.seen || '')).trim();
    return retry;
  }
  return { url: '', step: '', queued: 0, seen: seen.join(' | ') };
}

/** attente active : rend la main dÃ¨s qu'une commande arrive (ou au dÃ©lai) */
async function hold(S, keys, ms = 7000, tick = 400, victim) {
  const deadline = Date.now() + ms;
  for (;;) {
    const out = await deliver(S, keys, victim);
    if (out.url) return out;
    if (Date.now() + tick > deadline) return out;
    await new Promise((r) => setTimeout(r, tick));
  }
}

module.exports = { pendingUrl, pageFor, resolve, deliver, hold };
