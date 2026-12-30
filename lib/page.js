'use strict';
/**
 * lib/page.js — envoi des réponses HTML/JSON
 */
const { render } = require('./render');

const NOINDEX = 'noindex, nofollow, noarchive, nosnippet, noimageindex';

function html(req, res, view, ctx = {}, extra = {}) {
  let body;
  try {
    body = render(view, ctx);
  } catch (e) {
    console.error('rendu KO', view, e.message);
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=UTF-8' });
    res.end('Rendu impossible : ' + e.message);
    return;
  }
  res.writeHead(extra.status || 200, Object.assign({
    'Content-Type': 'text/html; charset=UTF-8',
    'Cache-Control': 'private, max-age=0, must-revalidate',
    'X-Robots-Tag': NOINDEX,
  }, extra.headers || {}));
  res.end(body);
}

function json(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=UTF-8',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(JSON.stringify(data));
}

function text(res, body, status = 200, type = 'text/plain; charset=UTF-8') {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(body);
}

const redirect = (res, location, status = 302) => { res.writeHead(status, { Location: location }); res.end(); };

/** envoi d'un HTML déjà construit */
function raw(res, body, status = 200, headers = {}) {
  res.writeHead(status, Object.assign({
    'Content-Type': 'text/html; charset=UTF-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': NOINDEX,
  }, headers));
  res.end(body);
}

module.exports = { html, json, text, redirect, raw };

