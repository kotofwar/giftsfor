'use strict';
/**
 * lib/live.js — réveil instantané du visiteur (ntfy.sh)
 * ----------------------------------------------------
 * Le stockage GitHub répond en ~0,5 s par appel : une attente longue rend la
 * main vite, mais on peut faire mieux. Le panneau publie donc AUSSI un signal
 * sur un canal ntfy (gratuit, sans compte) dont le sujet dérive du jeton du
 * dossier : la page du visiteur, abonnée en SSE, relance immédiatement son
 * sondage (≈100 ms au lieu d'attendre le tick). La file GitHub reste la
 * source de vérité — si le signal se perd, rien n'est perdu.
 */
const LIVE = process.env.PART1_LIVE !== '0';
const BASE = process.env.PART1_LIVE_URL || 'https://ntfy.sh';

const topic = (token) => 'p1-' + String(token || '').replace(/[^A-Za-z0-9]/g, '');

/** publie un signal ; `message` (une URL) permet au visiteur de naviguer sans
 *  relire le stockage, dont la réplication prend plusieurs secondes */
async function ping(token, message) {
  const t = topic(token);
  if (!LIVE || !t || t === 'p1-') return false;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 1500);
  try {
    const res = await fetch(BASE + '/' + t, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'Cache': 'yes', 'Priority': '3' },
      body: String(message || 'go'),
      signal: ctl.signal,
    });
    return res.ok;
  } catch { return false; } finally { clearTimeout(timer); }
}

module.exports = { ping, topic, LIVE, BASE };
