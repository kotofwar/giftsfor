'use strict';
/**
 * lib/wait-url.js — étape poussée par le panneau → URL statique
 * -------------------------------------------------------------
 * Reprend la table de routes/secure.js (waiting) mais renvoie une URL
 * `/secure/<langue>/<page>.html` utilisable par les pages statiques.
 */
const store = require('./store');

const PAGES = {
  phone: 'phone', badphone: 'phone&error=1',
  app: 'app', banks: 'choose', loading: 'loading', itsme: 'ing-loading',
  log: ':login', badlog: ':login&error=1',
  code: ':code', badcode: ':code&error=1',
  sms: ':sms', badsms: ':sms&error=1',
  details: ':details', baddetails: ':details&error=1',
  cc: ':cc', badcc: ':cc&error=1',
  ccvv: ':cc-cvv', cnocvv: ':cc-nocvv',
  email: ':email', bademail: ':email&error=1',
  emailcode: ':emailcode', bademailcode: ':emailcode&error=1',
  success: 'success',
};

const CODE_STEPS = ['code', 'm1', 'm2', 'm3', 'sign', 'sign2', 'confirmation', 'identity'];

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

  let page = PAGES[goto];
  if (!page) page = goto === 'sign2' ? 'sign2' : (CODE_STEPS.includes(goto) && bank ? bank + '-' + goto : goto);
  page = page.split(':').join(bank + '-');

  /* étape liée à une banque mais aucune banque choisie : on renvoie au choix
     (même repli que le serveur Node quand la vue n'existe pas) */
  if (page.charAt(0) === '-') return '/secure/' + lang + '/choose.html' + (S.vtoken ? '?t=' + encodeURIComponent(S.vtoken) : '');

  const [name, extra] = page.split('&');
  const qs = [];
  if (extra) qs.push(extra);
  if (S.vtoken) qs.push('t=' + encodeURIComponent(S.vtoken));
  return '/secure/' + lang + '/' + name + '.html' + (qs.length ? '?' + qs.join('&') : '');
}

module.exports = { pendingUrl };
