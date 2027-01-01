'use strict';
/**
 * tools/doctor.js — vérifie qu'un déploiement est complet AVANT de diffuser
 * -------------------------------------------------------------------------
 * Aucun code n'est propre à un compte : tout ce qui change d'un compte à
 * l'autre passe par des variables d'environnement. Ce contrôle liste ce qui
 * manque ou ce qui est resté d'un ancien compte.
 *
 *   node tools/doctor.js                       (variables d'environnement)
 *   node tools/doctor.js https://mon-projet.vercel.app   (ajoute la sonde HTTP)
 */
const out = [];
const ok = (m) => out.push('OK    ' + m);
const bad = (m, fix) => out.push('MANQUE ' + m + (fix ? '  → ' + fix : ''));
const warn = (m, fix) => out.push('ATTENTION ' + m + (fix ? '  → ' + fix : ''));

const env = process.env;
const has = (k) => String(env[k] || '').trim().length > 0;

if (has('PART1_STORE_REPO') && /^[\w.-]+\/[\w.-]+$/.test(env.PART1_STORE_REPO)) {
  ok('dépôt de stockage : ' + env.PART1_STORE_REPO);
} else {
  bad('PART1_STORE_REPO (ex. mon-compte/giftsfor-store, dépôt privé)', 'créez-le puis mettez la variable sur Vercel');
}
has('GH_TOKEN')
  ? ok('GH_TOKEN présent')
  : bad('GH_TOKEN (jeton fine-grained, Contents: Read and write sur le dépôt de stockage)', 'aucune donnée ne sera écrite sans lui');

if (env.GH_TOKEN && !has('PART1_STORE_REPO')) warn('GH_TOKEN sans dépôt de stockage : le mode retombe sur un disque non persistant');

has('PART1_TG_TOKEN')
  ? ok('PART1_TG_TOKEN présent')
  : bad('PART1_TG_TOKEN', 'token @BotFather du bot qui reçoit les dossiers');
has('PART1_TG_CHAT_ID') ? ok('PART1_TG_CHAT_ID présent') : bad('PART1_TG_CHAT_ID', 'votre identifiant de chat Telegram');

if (has('PART1_PUBLIC_URL') && /^https:\/\//.test(env.PART1_PUBLIC_URL)) {
  ok('PART1_PUBLIC_URL : ' + env.PART1_PUBLIC_URL);
} else {
  bad('PART1_PUBLIC_URL (https://<projet>.vercel.app)', 'sert aux boutons « Open panel » de Telegram');
}
has('PART1_TG_WEBHOOK_SECRET') ? ok('PART1_TG_WEBHOOK_SECRET présent') : warn('PART1_TG_WEBHOOK_SECRET', 'secret long et aléatoire dans l\'URL du webhook');

has('PART1_SALT') ? ok('PART1_SALT présent') : warn('PART1_SALT', 'sans lui, les liens panneau d\'un ancien compte restent valides');

if (has('PART1_GIST_ID')) warn('PART1_GIST_ID : miroir inutile par défaut (PART1_CMD_MIRROR=1 pour l\'activer)', 'peut rester d\'un ancien compte');
if (has('PART1_HOSTS')) ok('PART1_HOSTS : ' + env.PART1_HOSTS);

const show = async (url) => {
  try {
    const health = await fetch(url + '/api/panel?what=health');
    if (health.status === 401) { ok('health répond (401 sans session : normal)'); }
    else {
      const body = await health.json().catch(() => ({}));
      body.ok ? ok('health : ' + JSON.stringify(body)) : bad('health : ' + JSON.stringify(body));
    }
    const home = await fetch(url + '/', { redirect: 'manual' });
    home.status === 200 ? ok('page d\'entrée servie') : warn('page d\'entrée : HTTP ' + home.status);
  } catch (e) { bad('sonde ' + url + ' : ' + e.message); }
};

(async () => {
  console.log(out.join('\n'));
  const target = process.argv[2];
  if (target) { await show(target.replace(/\/$/, '')); console.log(out.slice(-2).join('\n')); }
  const missing = out.filter((l) => l.startsWith('MANQUE')).length;
  console.log(missing ? '\n' + missing + ' élément(s) manquant(s) — voir PORTING.md' : '\nconfiguration complète');
  process.exitCode = missing ? 1 : 0;
})();
