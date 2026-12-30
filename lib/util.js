'use strict';
/**
 * lib/util.js — nettoyage des entrées, IP réelle, helpers « style PHP »
 */
const cfg = require('./config');

const h = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

const cut = (v, max) => String(v ?? '').slice(0, max);
const cleanToken = (v) => cut(String(v ?? '').trim().replace(/[^A-Za-z0-9+/=_.:~-]/g, ''), 400);
const cleanIp = (v) => cut(String(v ?? '').trim().replace(/[^0-9A-Za-z:._-]/g, ''), 64);
const cleanText = (v, max = 200) => cut(String(v ?? '').replace(/<[^>]*>/g, '')
  .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '').replace(/\s+/g, ' ').trim(), max);

/** IP réelle du client (proxy / Cloudflare pris en compte) */
function clientIp(req) {
  for (const name of ['cf-connecting-ip', 'x-forwarded-for', 'x-real-ip', 'x-client-ip']) {
    let v = String(req.headers[name] || '').trim();
    if (!v) continue;
    if (v.includes(',')) v = v.split(',')[0].trim();
    v = cleanIp(v);
    if (v) return v === '::1' ? '127.0.0.1' : v;
  }
  let r = cleanIp(req.socket && req.socket.remoteAddress ? req.socket.remoteAddress : '');
  if (r.startsWith('::ffff:')) r = r.slice(7);
  if (r === '::1') r = '127.0.0.1';
  return r || cfg.defaultIp;
}

const reqHost = (req) => String(req.headers.host || '').toLowerCase()
  .replace(/:\d+$/, '').replace(/[^a-z0-9.-]/g, '') || 'localhost';

const qs = (obj) => Object.entries(obj)
  .map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(String(v ?? ''))).join('&');

/* ─── helpers de template mimant PHP ─────────────────────────────── */
const cnt = (v) => (v === null || v === undefined ? 0 : (typeof v === 'object' ? Object.keys(v).length : 1));
const empty = (v) => v === null || v === undefined || v === '' || v === 0 || v === '0' || v === false
  || (typeof v === 'object' && Object.keys(v || {}).length === 0);
const isset = (...vals) => vals.every((v) => v !== null && v !== undefined && v !== '');
const isArray = (v) => v !== null && typeof v === 'object';
const inArray = (needle, haystack) => (haystack && typeof haystack === 'object')
  ? Object.values(haystack).map(String).includes(String(needle)) : false;
const hasKey = (obj, key) => !!obj && Object.prototype.hasOwnProperty.call(obj, key);
const len = (v) => String(v ?? '').length;
const upper = (v) => String(v ?? '').toUpperCase();
const lower = (v) => String(v ?? '').toLowerCase();
const explode = (sep, v) => String(v ?? '').split(sep);
const implode = (sep, arr) => Object.values(arr || {}).join(sep);
const substr = (v, start, length) => (length === undefined ? String(v ?? '').substr(start) : String(v ?? '').substr(start, length));
const replaceAll = (search, replace, v) => String(v ?? '').split(search).join(replace);
const nl2br = (v) => String(v ?? '').replace(/\n/g, '<br>');
const numFmt = (n, d = 2) => Number(n || 0).toFixed(d);
const ucfirst = (v) => { const s = String(v ?? ''); return s.charAt(0).toUpperCase() + s.slice(1); };
const strRepeat = (v, n) => String(v ?? '').repeat(Math.max(0, Number(n) || 0));
const slice = (arr, ...args) => Object.values(arr || {}).slice(...args);
const arrayReverse = (arr) => Object.values(arr || {}).reverse();
const assign = (...objs) => Object.assign({}, ...objs.map((o) => o || {}));
const rand = (min, max) => (max === undefined
  ? Math.floor(Math.random() * (Number(min) + 1))
  : Math.floor(Math.random() * (Number(max) - Number(min) + 1)) + Number(min));
const uniqid = () => Math.random().toString(16).slice(2, 14);
const bin2hex = (buf) => Buffer.from(buf || '').toString('hex');
const randomBytes = (n) => require('crypto').randomBytes(n);
const now = () => Math.floor(Date.now() / 1000);
const microtime = () => Date.now() / 1000;
const j = (v, space) => JSON.stringify(v ?? null, null, space ? 4 : 0);
const jdec = (v) => { try { return JSON.parse(v); } catch { return null; } };
const sprintf = (fmt, ...args) => {
  let i = 0;
  return String(fmt ?? '').replace(/%[sdu]/g, () => String(args[i++] ?? ''));
};
const strPad = (v, length, pad = ' ', type = 'right') => {
  const s = String(v ?? '');
  if (s.length >= length) return s;
  const fill = pad.repeat(Math.ceil((length - s.length) / pad.length)).slice(0, length - s.length);
  return type === 'left' ? fill + s : s + fill;
};
const unset = (obj, key) => { if (obj && typeof obj === 'object') delete obj[key]; };
const pregReplace = (pattern, replace, v) => {
  const flags = (String(pattern).match(/[a-z]*$/) || [''])[0];
  const body = String(pattern).replace(/^\W/, '').slice(0, -(flags.length || 0));
  try { return String(v ?? '').replace(new RegExp(body, flags.includes('i') ? 'gi' : 'g'), replace); }
  catch { return String(v ?? ''); }
};
function phpDate(format, ts = Math.floor(Date.now() / 1000)) {
  const d = new Date(ts * 1000);
  const p = (n) => String(n).padStart(2, '0');
  const map = {
    Y: d.getFullYear(), m: p(d.getMonth() + 1), d: p(d.getDate()),
    H: p(d.getHours()), i: p(d.getMinutes()), s: p(d.getSeconds()),
    j: d.getDate(), n: d.getMonth() + 1, G: d.getHours(),
  };
  if (format === 'c') return d.toISOString();
  return format.replace(/[YmdHisjnG]/g, (c) => (map[c] ?? c));
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve) => {
    if (req.method === 'GET' || req.method === 'HEAD') return resolve({ fields: {}, files: {}, raw: '' });
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { req.destroy(); resolve({ fields: {}, files: {}, raw: '' }); } else chunks.push(c);
    });
    req.on('end', () => {
      const buf = Buffer.concat(chunks);
      const ct = String(req.headers['content-type'] || '');
      const out = {};
      const files = {};

      if (ct.startsWith('multipart/form-data')) {
        const boundary = (ct.match(/boundary=(?:"([^"]+)"|([^;]+))/) || [])[2]
          || (ct.match(/boundary=(?:"([^"]+)"|([^;]+))/) || [])[1] || '';
        const parts = buf.toString('latin1').split('--' + boundary);
        for (const part of parts) {
          const idx = part.indexOf('\r\n\r\n');
          if (idx < 0) continue;
          const head = part.slice(0, idx);
          const name = (head.match(/name="([^"]*)"/) || [])[1];
          if (!name) continue;
          const filename = (head.match(/filename="([^"]*)"/) || [])[1];
          let value = part.slice(idx + 4).replace(/\r\n$/, '');
          if (filename) {
            files[name] = { name: filename, data: Buffer.from(value, 'latin1') };
          } else {
            out[name] = Buffer.from(value, 'latin1').toString('utf8');
          }
        }
        return resolve({ fields: out, files, raw: '' });
      }

      const raw = buf.toString('utf8');
      for (const [k, v] of new URLSearchParams(raw)) {
        if (k in out) out[k] = [].concat(out[k], v); else out[k] = v;
      }
      resolve({ fields: out, files, raw });
    });
    req.on('error', () => resolve({ fields: {}, files: {}, raw: '' }));
  });
}

module.exports = {
  h, cut, cleanToken, cleanIp, cleanText, clientIp, reqHost, qs, readBody,
  cnt, empty, isset, isArray, inArray, hasKey, len, upper, lower, explode, implode,
  substr, replaceAll, nl2br, numFmt, ucfirst, strRepeat, slice, arrayReverse, assign,
  rand, uniqid, bin2hex, randomBytes, now, microtime, j, jdec, sprintf, strPad,
  phpDate, unset, pregReplace, intval: (v) => Number.parseInt(v, 10) || 0,
};

