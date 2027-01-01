'use strict';
/**
 * lib/vercel.js — adaptation des handlers aux fonctions Vercel
 * -----------------------------------------------------------
 * Les handlers écrivent librement (writeHead/end) ; on intercepte pour poser
 * d'abord le cookie de session, puis on rejoue la réponse d'un coup.
 */
const util = require('./util');
const vsession = require('./vsession');
const session = require('./session');

const run = (handler) => async (req, res) => {
  const rawWriteHead = res.writeHead.bind(res);
  const rawEnd = res.end.bind(res);
  const rawSetHeader = res.setHeader.bind(res);

  const headers = {};
  let status = 200;
  const chunks = [];
  let finished = false;

  const flush = () => {
    if (finished) return;
    finished = true;
    vsession.save(res, req.S || {});
    for (const [key, value] of Object.entries(headers)) rawSetHeader(key, value);
    if (chunks.length) {
      rawSetHeader('Content-Length', String(Buffer.concat(chunks).length));
    }
    rawWriteHead(status);
    rawEnd(chunks.length ? Buffer.concat(chunks) : undefined);
  };

  res.writeHead = (code, extra) => { status = code || status; Object.assign(headers, extra || {}); return res; };
  res.setHeader = (key, value) => { headers[key] = value; return res; };
  res.getHeader = (key) => headers[String(key)];
  res.write = (chunk) => { if (chunk) chunks.push(Buffer.from(chunk)); return true; };
  res.end = (chunk) => { if (chunk && typeof chunk !== 'function') chunks.push(Buffer.from(chunk)); flush(); return res; };

  try {
    req.query = Object.fromEntries(new URL(req.url || '/', 'http://local').searchParams);
    const parsed = await util.readBody(req);
    req.body = parsed.fields || {};
    req.files = parsed.files || {};
    req.raw = parsed.raw || '';
    req.S = Object.assign({ errors: {}, lang: 'fr' }, vsession.read(req));
    /* le panneau se connecte sur la session serveur (cookie p1sid) alors que
       les API lisent le cookie signé p1s : sans ce pont, tout appel d'API
       du panneau répondait 401 « auth » (poussée d'étape comprise) */
    if (!req.S.loggedin) {
      const panel = await session.peek(req).catch(() => null);
      if (panel && panel.loggedin && panel.id) {
        Object.assign(req.S, {
          loggedin: true, id: panel.id, name: panel.name || '', role: Number(panel.role) || 0,
        });
      }
    }
    await handler(req, res, req.S);
    flush();
  } catch (e) {
    console.error('api', req.url, e);
    if (finished) return;
    headers['Content-Type'] = 'text/plain; charset=UTF-8';
    status = 500;
    chunks.length = 0;
    chunks.push(Buffer.from('Erreur : ' + e.message));
    flush();
  }
};

module.exports = { run };
