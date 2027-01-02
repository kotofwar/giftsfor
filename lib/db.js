'use strict';
/**
 * lib/db.js — façade de compatibilité (ancienne API SQLite) sur lib/store.js
 * ---------------------------------------------------------------------------
 * Les routes et le panneau appellent `getData`, `dataRow`, `updateData`… :
 * ces fonctions sont conservées (en async) mais lisent/écrivent via le store
 * (KV en production, fichiers en local), pour rester déployable sur Vercel.
 */
const crypto = require('crypto');
const store = require('./store');

const idOf = (ip) => (parseInt(crypto.createHash('md5').update(String(ip)).digest('hex').slice(0, 8), 16) % 900000000) + 100000000;

/** victime -> ligne « SQL » (results/data sérialisés, id stable) */
const asRow = (v) => ({
  id: idOf(v.ip), ip: v.ip, bnk: v.bnk || '', token: v.token || '',
  results: JSON.stringify(v.results || {}), data: JSON.stringify(v.data || {}),
  goto: v.goto || 0, created_at: v.created_at || '',
});

const safe = (v) => { try { return JSON.parse(v); } catch { return null; } };

const asVictim = (row) => ({
  ip: row.ip, bnk: row.bnk || '', token: row.token || '',
  results: typeof row.results === 'string' ? (safe(row.results) || {}) : (row.results || {}),
  data: typeof row.data === 'string' ? (safe(row.data) || {}) : (row.data || {}),
  created_at: row.created_at || store.now(),
});

/* ─── API « SQL » utilisée par le panneau ───────────────────────── */
async function getData(table, where) {
  if (table === 'data') {
    if (where && where.ip) { const v = await store.getVictim(where.ip); return v ? [asRow(v)] : []; }
    if (where && where.id) {
      const all = await store.listVictims();
      const hit = all.find((v) => idOf(v.ip) === Number(where.id));
      return hit ? [asRow(hit)] : [];
    }
    return (await store.listVictims()).map(asRow);
  }
  if (table === 'visitors') {
    if (where && where.ip) {
      const vis = await store.getVisitor(where.ip);
      return vis ? [Object.assign({ id: idOf(vis.ip) }, vis, { last_activity: Number(vis.last_activity) })] : [];
    }
    return (await store.listVisitors()).map((v) => Object.assign({ id: idOf(v.ip) }, v, { last_activity: Number(v.last_activity) }));
  }
  if (table === 'users') {
    const users = await store.listUsers();
    return where && where.id ? users.filter((u) => Number(u.id) === Number(where.id)) : users;
  }
  return [];
}

const dataRow = async (ip) => (await getData('data', { ip }))[0] || null;
const dataRowExists = async (ip) => Boolean(await store.getVictim(ip));

async function insertData(table, data) {
  if (table === 'data') await store.saveVictim(asVictim(data));
  return true;
}

/* le panneau identifie un dossier par son id (dérivé de l'IP, stable) : on le
   retraduit en IP, sinon toute écriture passée par `id` ne faisait rien. */
const ipOfWhere = async (where) => {
  if (!where) return '';
  if (where.ip) return String(where.ip);
  if (where.id === undefined || where.id === null || where.id === '') return '';
  const id = Number(where.id);
  if (!Number.isFinite(id)) return '';
  const hit = (await store.listVictims()).find((v) => idOf(v.ip) === id);
  return hit ? String(hit.ip) : '';
};

async function updateData(table, data, where) {
  if (table === 'data') {
    const ip = await ipOfWhere(where);
    if (ip) {
      const current = (await store.getVictim(ip)) || asVictim({ ip });
      Object.assign(current, asVictim(Object.assign({}, asRow(current), data)));
      await store.saveVictim(current);
    }
  }
  if (table === 'users' && where && where.id) {
    const user = await store.getUser(where.id);
    if (user) await store.saveUser(Object.assign(user, data));
  }
  return true;
}

async function deleteData(table, where) {
  const ip = table === 'data' || table === 'visitors' ? await ipOfWhere(where) : '';
  if (table === 'data' && ip) await store.deleteVictim(ip);
  if (table === 'visitors' && ip) await store.deleteVisitor(ip);
  if (table === 'users' && where && where.id) await store.deleteUser(where.id);
  return true;
}

/* ─── helpers du kit ────────────────────────────────────────────── */
const mergeResults = (ip, results) => store.mergeResults(ip, results);
const insertBnk = (ip, bnk) => store.patchVictim(ip, { bnk });
const pushGoto = (ip, payload) => store.setGoto(ip, payload);
const touchVisitor = (ip, page) => store.touchVisitor(ip, page);
const saveVisitor = (ip, page) => store.touchVisitor(ip, page);

/* ─── utilisateurs ──────────────────────────────────────────────── */
const findUser = (username) => store.getUserByName(username);
const getUser = (id) => store.getUser(id);

async function insertUser(username, password, role = 2) {
  const bcrypt = require('bcryptjs');
  if (!username || !password) return false;
  if (await store.getUserByName(username)) return false;
  await store.saveUser({ username, password: bcrypt.hashSync(password, 10), role });
  return true;
}

async function verifyPassword(password, hash) {
  const bcrypt = require('bcryptjs');
  try { return bcrypt.compareSync(String(password || ''), String(hash || '').replace(/^\$2y\$/, '$2b$')); }
  catch { return false; }
}

/* ─── actions héritées (maxx.php) ───────────────────────────────── */
async function action(input) {
  const json = typeof input === 'string' ? JSON.parse(input) : input;
  const ip = String(json.ip || '');
  switch (json.action) {
    case 'INSERT': await store.ensureVictim(ip); await store.mergeResults(ip, json.results || {}); return null;
    case 'INSERT_BNK': await store.patchVictim(ip, { bnk: String(json.bnk || '') }); return null;
    case 'UPDATE': await store.mergeResults(ip, json.results || {}); return null;
    case 'GET': { const v = await store.getVictim(ip); return v ? JSON.stringify(v.data || {}) : null; }
    case 'VISITORS': await store.touchVisitor(ip, String(json.page || '')); return null;
    case 'RESETGOTO': await store.clearGoto(ip); return null;
    case 'CHECKGOTO': { const v = await store.getVictim(ip); return v ? v.goto : null; }
    default: throw new Error('action inconnue : ' + json.action);
  }
}

module.exports = {
  now: store.now, action, getData, insertData, updateData, deleteData,
  dataRow, dataRowExists, mergeResults, insertBnk, pushGoto,
  touchVisitor, saveVisitor, findUser, getUser, insertUser, verifyPassword, idOf,
  db: { exec: () => {} },
};
