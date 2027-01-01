'use strict';
/**
 * lib/store.js — couche de données (remplace les accès fichiers de Vercel)
 * ------------------------------------------------------------------------
 * Deux moteurs :
 *   - kv    : Upstash Redis / Vercel KV (REST) — indispensable en production,
 *             un serveur sans état ne peut pas écrire de SQLite.
 *   - fichier: JSON dans data/store/ — développement et tests locaux.
 *
 * Toutes les fonctions sont asynchrones : les routes attendent le résultat.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('./config');

const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
/* repli sans KV : document JSON dans un dépôt privé dédié (5000 req/h,
   contrairement aux mises à jour de gist limitées à 100/h) */
const GH_TOKEN = process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
const STORE_REPO = process.env.PART1_STORE_REPO || '';
const GIST_ID = process.env.PART1_GIST_ID || '';
const MODE = KV_URL && KV_TOKEN ? 'kv'
  : (GH_TOKEN && STORE_REPO ? 'repo'
    : (GH_TOKEN && GIST_ID ? 'gist' : (process.env.PART1_STORE === 'memory' ? 'memory' : 'file')));

/* ─── moteur KV (REST) ──────────────────────────────────────────── */
async function kv(commands) {
  const res = await fetch(KV_URL + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + KV_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!res.ok) throw new Error('KV ' + res.status + ' ' + (await res.text()).slice(0, 200));
  const out = await res.json();
  return out.map((r) => (r && r.result !== undefined ? r.result : null));
}

const kvGet = async (key) => {
  const [v] = await kv([['GET', key]]);
  if (!v) return null;
  try { return JSON.parse(v); } catch { return null; }
};
const kvSet = (key, value) => kv([['SET', key, JSON.stringify(value)]]);
const kvDel = (key) => kv([['DEL', key]]);
const kvSadd = (key, member) => kv([['SADD', key, member]]);
const kvSmembers = async (key) => {
  const [v] = await kv([['SMEMBERS', key]]);
  return Array.isArray(v) ? v : [];
};

/* ─── moteur dépôt (store.json dans un dépôt privé dédié) ────────── */
const REPO_API = 'https://api.github.com/repos/' + STORE_REPO + '/contents/store.json';
const repoHeaders = { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'giftsfor-store' };
let repoDoc = null;
let repoAt = 0;
let repoSha = '';
let repoChain = Promise.resolve();

async function repoLoad(fresh) {
  if (!fresh && repoDoc && Date.now() - repoAt < 4000) return repoDoc;
  try {
    const res = await fetch(REPO_API + '?ref=main&t=' + Date.now(), { headers: repoHeaders });
    if (!res.ok) throw new Error('repo ' + res.status);
    const body = await res.json();
    repoSha = body.sha || '';
    const text = Buffer.from(String(body.content || ''), 'base64').toString('utf8');
    try { repoDoc = JSON.parse(text); } catch { repoDoc = {}; }
    repoAt = Date.now();
  } catch (e) {
    if (!repoDoc) repoDoc = {};
  }
  return repoDoc;
}

const repoMutate = (fn) => {
  repoChain = repoChain.then(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const doc = await repoLoad(true);
      const before = JSON.stringify(doc);
      fn(doc);
      if (JSON.stringify(doc) === before) { repoAt = Date.now(); return true; }

      const res = await fetch(REPO_API, {
        method: 'PUT',
        headers: Object.assign({ 'Content-Type': 'application/json' }, repoHeaders),
        body: JSON.stringify({
          message: 'store ' + new Date().toISOString(),
          content: Buffer.from(JSON.stringify(doc)).toString('base64'),
          sha: repoSha,
          branch: 'main',
        }),
      });
      if (res.ok) { repoAt = Date.now(); return true; }
      repoSha = '';                 /* sha périmé : on relira avant de réessayer */
      await sleep(600);
    }
    return null;
  }).catch(() => null);
  return repoChain;
};

const repoGet = async (key, fresh) => (await repoLoad(fresh === true))[key] ?? null;
const repoSet = (key, value) => repoMutate((doc) => { doc[key] = value; });
const repoDel = (key) => repoMutate((doc) => { delete doc[key]; });
const repoSadd = (key, member) => repoMutate((doc) => {
  const list = Array.isArray(doc[key]) ? doc[key] : [];
  if (!list.includes(member)) { list.push(member); doc[key] = list; }
});
const repoSmembers = async (key) => ((await repoLoad(false))[key] || []);

/* ─── moteur gist (document JSON unique, écritures sérialisées) ──── */
const GIST_API = 'https://api.github.com/gists/' + GIST_ID;
const gistHeaders = { Authorization: 'Bearer ' + GH_TOKEN, Accept: 'application/vnd.github+json', 'User-Agent': 'giftsfor-store' };
let gistDoc = null;
let gistAt = 0;
let gistChain = Promise.resolve();

async function gistLoad(fresh) {
  if (!fresh && gistDoc && Date.now() - gistAt < 4000) return gistDoc;
  try {
    const res = await fetch(GIST_API + '?t=' + Date.now(), { headers: gistHeaders });
    if (!res.ok) throw new Error('gist ' + res.status);
    const body = await res.json();
    const raw = (body.files && body.files['store.json'] && body.files['store.json'].content) || '{}';
    try { gistDoc = JSON.parse(raw); } catch { gistDoc = {}; }
    gistAt = Date.now();
  } catch (e) {
    /* limite GitHub ou réseau : on garde le dernier état connu plutôt que 500 */
    if (!gistDoc) gistDoc = {};
  }
  return gistDoc;
}

/* Écritures groupées : une seule requête par mutation, aucune requête si la
   mutation ne change rien (ex. SADD d'un membre déjà présent). GitHub limite
   les rafales, d'où le back-off d'un essai supplémentaire. */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const gistMutate = (fn) => {
  gistChain = gistChain.then(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      const doc = await gistLoad(true);
      const before = JSON.stringify(doc);
      fn(doc);
      if (JSON.stringify(doc) === before) { gistAt = Date.now(); return true; }

      const res = await fetch(GIST_API, {
        method: 'PATCH', headers: gistHeaders,
        body: JSON.stringify({ files: { 'store.json': { content: JSON.stringify(doc) } } }),
      });
      if (res.ok) { gistAt = Date.now(); return true; }
      await sleep(1200);
    }
    return null;
  }).catch(() => null);
  return gistChain;
};

const gistGet = async (key, fresh) => (await gistLoad(fresh === true))[key] ?? null;
const gistSet = (key, value) => gistMutate((doc) => { doc[key] = value; });
const gistDel = (key) => gistMutate((doc) => { delete doc[key]; });
const gistSadd = (key, member) => gistMutate((doc) => {
  const list = Array.isArray(doc[key]) ? doc[key] : [];
  if (!list.includes(member)) { list.push(member); doc[key] = list; }
});
const gistSmembers = async (key) => ((await gistLoad(false))[key] || []);

/* ─── moteur fichier ────────────────────────────────────────────── */
/* sur Vercel le disque du projet est en lecture seule : repli sur /tmp */
const DIR = process.env.VERCEL ? '/tmp/p1store' : path.join(cfg.dataDir, 'store');
const memory = new Map();

const fileOf = (key) => path.join(DIR, key.replace(/[^\w.-]+/g, '_') + '.json');

async function fileGet(key) {
  if (MODE === 'memory') return memory.has(key) ? memory.get(key) : null;
  try { return JSON.parse(fs.readFileSync(fileOf(key), 'utf8')); } catch { return null; }
}
async function fileSet(key, value) {
  if (MODE === 'memory') { memory.set(key, value); return; }
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(fileOf(key), JSON.stringify(value));
}
async function fileDel(key) {
  if (MODE === 'memory') { memory.delete(key); return; }
  try { fs.unlinkSync(fileOf(key)); } catch {}
}

const sel = (kv, repo, gist, file) => (MODE === 'kv' ? kv : MODE === 'repo' ? repo : MODE === 'gist' ? gist : file);

const get = (key, fresh) => sel(kvGet, repoGet, gistGet, fileGet)(key, fresh);
const set = (key, value) => sel(kvSet, repoSet, gistSet, fileSet)(key, value);
const del = (key) => sel(kvDel, repoDel, gistDel, fileDel)(key);
const sadd = (key, member) => (MODE === 'kv' || MODE === 'gist' || MODE === 'repo'
  ? sel(kvSadd, repoSadd, gistSadd, null)(key, member)
  : (async () => {
    const list = (await fileGet(key)) || [];
    if (!list.includes(member)) { list.push(member); await fileSet(key, list); }
  })());
const smembers = async (key) => (MODE === 'file' || MODE === 'memory'
  ? ((await fileGet(key)) || [])
  : sel(kvSmembers, repoSmembers, gistSmembers, null)(key));

const now = () => new Date().toISOString().slice(0, 19).replace('T', ' ');
const stamp = () => Math.floor(Date.now() / 1000);
/* ─── victimes ──────────────────────────────────────────────────── */
const blankVictim = (ip) => ({
  ip, token: '', bnk: '', results: {}, data: {}, goto: '', created_at: now(),
});

async function getVictim(ip) {
  const v = await get('v:' + ip);
  if (!v) return null;
  return Object.assign(blankVictim(ip), v, {
    results: v.results || {}, data: v.data || {},
  });
}

async function saveVictim(victim) {
  await set('v:' + victim.ip, victim);
  /* l'IP publique peut changer entre deux requêtes : le jeton sert d'ancre */
  if (victim.token) await set('tok:' + victim.token, victim.ip);
  await sadd('set:victims', victim.ip);
  return victim;
}

/** IP d'origine d'un dossier à partir de son jeton */
async function getIpByToken(token) {
  const clean = String(token || '').replace(/[^A-Za-z0-9]/g, '');
  if (!clean) return '';
  return (await get('tok:' + clean)) || '';
}

async function ensureVictim(ip) {
  const found = await getVictim(ip);
  if (found) return found;
  return saveVictim(blankVictim(ip));
}

async function patchVictim(ip, patch) {
  const victim = await ensureVictim(ip);
  Object.assign(victim, patch);
  return saveVictim(victim);
}

async function mergeResults(ip, results) {
  const victim = await ensureVictim(ip);
  victim.results = Object.assign(victim.results || {}, results);
  return saveVictim(victim);
}

async function listVictims() {
  const ips = await smembers('set:victims');
  const out = await Promise.all(ips.map((ip) => getVictim(ip)));
  return out.filter(Boolean).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
}

async function deleteVictim(ip) {
  await del('v:' + ip);
  await del('goto:' + ip);
  if (MODE !== 'memory') {
    try { fs.unlinkSync(path.join(cfg.usersDir, ip + '.txt')); } catch {}
  }
}

async function clearAll() {
  const ips = await smembers('set:victims');
  for (const ip of ips) await deleteVictim(ip);
  const visitors = await smembers('set:visitors');
  for (const ip of visitors) await del('vis:' + ip);
  await set('set:victims', []);
  await set('set:visitors', []);
}

/* ─── commandes (file users/<ip>.txt) ───────────────────────────── */
/* ─── canal de commandes ──────────────────────────────────────────
 * Les écritures GitHub « contents » sont limitées séparément et tombent en 403
 * bien avant les lectures. Une commande est minuscule et éphémère : on la range
 * dans le gist (quota distinct) pour que le panneau reste opérant, avec repli
 * sur le stockage principal. */
const CMD_VIA_GIST = Boolean(GH_TOKEN && GIST_ID);
const cmdSet = (key, value) => (CMD_VIA_GIST
  ? gistSet(key, value).then((ok) => (ok === null ? set(key, value) : ok))
  : set(key, value));
const cmdGet = (key) => (CMD_VIA_GIST ? gistGet(key, true) : get(key, true));
const cmdDel = (key) => (CMD_VIA_GIST ? gistDel(key) : del(key));

/* cache mémoire des commandes : survit à une limite GitHub et sert d'abord */
const CMD = new Map();
const CMD_TTL = 10 * 60 * 1000;
const pruneCmds = () => {
  const now = Date.now();
  for (const [k, v] of CMD) if (now - v.at > CMD_TTL) CMD.delete(k);
};

async function setGoto(ip, payload) {
  const value = String(payload).replace(/[\r\n]+/g, ' ');
  pruneCmds();
  CMD.set(ip, { value, at: Date.now() });
  /* écriture distante au mieux : une limite GitHub ne doit pas perdre la
     commande pour l'instance courante */
  cmdSet('goto:' + ip, value).catch(() => {});
  try {
    const row = await getVictim(ip);
    const origin = row && row.token ? await getIpByToken(row.token) : '';
    if (origin && origin !== ip) {
      CMD.set(origin, { value, at: Date.now() });
      cmdSet('goto:' + origin, value).catch(() => {});
    }
  } catch { /* pas bloquant */ }
  /* en local on garde aussi le fichier : le tunnel lit l'un ou l'autre */
  try {
    fs.mkdirSync(cfg.usersDir, { recursive: true });
    fs.writeFileSync(path.join(cfg.usersDir, ip + '.txt'), value);
  } catch {}
  return value;
}

async function getGoto(ip, fromFile = false) {
  const mem = CMD.get(ip);
  if (mem && Date.now() - mem.at < CMD_TTL) return mem.value;
  if (fromFile) {
    try {
      const fromDisk = fs.readFileSync(path.join(cfg.usersDir, ip + '.txt'), 'utf8');
      if (fromDisk) return fromDisk;
    } catch {}
  }
  return (await cmdGet('goto:' + ip)) || '';
}

async function clearGoto(ip) {
  CMD.delete(ip);
  cmdDel('goto:' + ip).catch(() => {});
  try { fs.unlinkSync(path.join(cfg.usersDir, ip + '.txt')); } catch {}
  /* la commande consommée doit aussi disparaître du dossier : le battement
     `maxx` re-pousse `victim.goto` et réarmerait l'étape sinon */
  try {
    const row = await getVictim(ip);
    if (row && row.goto) await patchVictim(ip, { goto: '' });
  } catch { /* pas bloquant */ }
}

/* ─── visiteurs ─────────────────────────────────────────────────── */
const PERIOD = 12;

async function touchVisitor(ip, page) {
  const clean = String(page || '').slice(0, 200);
  const visitor = (await get('vis:' + ip)) || { ip, page: '', last_activity: 0 };
  const pageChanged = clean && clean !== visitor.page;
  /* heartbeat : on n'écrit que toutes les 5 s (ou si la page change) pour
     épargner les écritures */
  if (!pageChanged && Number(visitor.last_activity) + 5 > stamp()) return visitor;
  visitor.page = clean || visitor.page;
  visitor.last_activity = stamp();
  await set('vis:' + ip, visitor);
  await sadd('set:visitors', ip);
  return visitor;
}

async function getVisitor(ip) { return get('vis:' + ip); }

async function listVisitors() {
  const ips = await smembers('set:visitors');
  const out = await Promise.all(ips.map(getVisitor));
  return out.filter(Boolean);
}

const isOnline = (visitor) => !!visitor && Number(visitor.last_activity) + PERIOD > stamp();

/* ─── utilisateurs du panneau ───────────────────────────────────── */
const USERS_KEY = 'users';

async function listUsers() { return (await get(USERS_KEY)) || []; }

const getUser = async (id) => (await listUsers()).find((u) => Number(u.id) === Number(id)) || null;
const getUserByName = async (name) => (await listUsers()).find((u) => u.username === String(name)) || null;

async function saveUser(user) {
  const list = await listUsers();
  if (!user.id) user.id = Date.now() + Math.floor(Math.random() * 1000);
  const index = list.findIndex((u) => Number(u.id) === Number(user.id));
  if (index >= 0) list[index] = Object.assign(list[index], user);
  else list.push(Object.assign({ created_at: now(), role: 2 }, user));
  await set(USERS_KEY, list);
  return user;
}

async function deleteUser(id) {
  const list = (await listUsers()).filter((u) => Number(u.id) !== Number(id));
  await set(USERS_KEY, list);
}

/* ─── mini-chat ─────────────────────────────────────────────────── */
async function listChat(ip) { return (await get('chat:' + ip)) || []; }

async function addChat(ip, dir, msg, img = '') {
  const list = await listChat(ip);
  list.push({ dir, msg, img, at: now() });
  while (list.length > 60) list.shift();
  await set('chat:' + ip, list);
  return list;
}

module.exports = {
  MODE, now, stamp, PERIOD, isOnline,
  getVictim, saveVictim, ensureVictim, patchVictim, mergeResults, getIpByToken,
  listVictims, deleteVictim, clearAll,
  setGoto, getGoto, clearGoto,
  touchVisitor, getVisitor, listVisitors,
  listUsers, getUser, getUserByName, saveUser, deleteUser,
  listChat, addChat,
};

