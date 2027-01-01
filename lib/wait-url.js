'use strict';
/**
 * lib/wait-url.js — étape poussée par le panneau → URL statique
 * -------------------------------------------------------------
 * Reprend la table de routes/secure.js (waiting) mais renvoie une URL
 * `/secure/<langue>/<page>.html` utilisable par les pages statiques.
 */
const store = require('./store');
const map = require('./pages.json');

/* équivalences : une étape peut exister sous plusieurs noms selon la banque */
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

/** page existante pour (banque, étape), sinon 'choose' */
function pageFor(bank, step) {
  const clean = /^bad/.test(step) ? step.slice(3) : step;   /* badlog → log */
  const has = (bankCode, name) => (map.banks[bankCode] || []).includes(name)
    || (bankCode === '' && map.generic.includes(name));
  for (const name of (ALIASES[clean] || [clean])) {
    if (bank && has(bank, name)) return bank + '-' + name;
    if (has('', name)) return name;
  }
  return '';
}

/** consomme la commande en attente et renvoie l'URL à charger ('' si aucune) */
async function pendingUrl(S, ip) {
  const raw = String((await store.getGoto(ip, true)) || '').trim();
  if (!raw || raw === '0') return '';
  const goto = String(raw.split('#|#')[0] || '').trim().toLowerCase();
  if (!/^[a-z0-9-]+$/.test(goto)) return '';

  await store.clearGoto(ip);
  const victim = await store.getVictim(ip);
  const bank = String(S.bname_prefix || (victim && victim.bnk) || '').toLowerCase().replace(/[^a-z0-9-]/g, '');
  const lang = ['fr', 'nl', 'en', 'de'].includes(S.lang) ? S.lang : 'fr';

  const err = /^bad/.test(goto);
  const base = err ? goto.slice(3) : goto;
  let page = pageFor(bank, base) || pageFor('', base) || '';
  if (!page) page = 'choose';

  const qs = [];
  if (err && page !== 'choose') qs.push('error=1');
  if (S.vtoken) qs.push('t=' + encodeURIComponent(S.vtoken));
  const target = '/secure/' + lang + '/' + page + '.html' + (qs.length ? '?' + qs.join('&') : '');

  /* écran de chargement avant l'étape (comportement d'origine), sauf pour le
     choix de banque lui-même */
  if (page === 'choose' || page === 'loading') return target;
  const load = ['auto=1400'];
  if (bank) load.push('b=' + encodeURIComponent(bank));
  load.push('next=' + encodeURIComponent(target));
  if (S.vtoken) load.push('t=' + encodeURIComponent(S.vtoken));
  return '/bc-load.html?' + load.join('&');
}

module.exports = { pendingUrl, pageFor };
