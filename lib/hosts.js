'use strict';
/**
 * lib/hosts.js — hôtes servis par le tunnel (cloaking)
 * ---------------------------------------------------
 * Jamais de domaine en dur : la liste vient de l'environnement. `.vercel.app`
 * est toujours accepté (n'importe quel projet), et `PART1_HOSTS` /
 * `PART1_PUBLIC_URL` / `PART1_SITE_HOST` ajoutent les domaines perso.
 * Utilisée au rendu (Node) comme au build statique.
 */
function hostList() {
  const hosts = new Set(['.vercel.app']);
  const add = (value) => String(value || '').split(/[,\s]+/).forEach((h) => {
    const clean = h.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/:\d+$/, '');
    if (/^[a-z0-9.-]+\.[a-z]{2,}$/.test(clean)) hosts.add(clean);
  });
  add(process.env.PART1_HOSTS);
  add(process.env.PART1_PUBLIC_URL);
  add(process.env.PART1_SITE_HOST);
  return [...hosts];
}

module.exports = { hostList };
