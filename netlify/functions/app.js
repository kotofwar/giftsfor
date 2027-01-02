'use strict';
/**
 * netlify/functions/app.js — l'application Node entière derrière une fonction
 * --------------------------------------------------------------------------
 * Le projet est écrit pour un serveur Node (Vercel/Fly). Netlify n'exécute pas
 * `api/*.js` tout seul : on passe donc l'app Express existante à serverless-http
 * et netlify.toml renvoie vers cette fonction tout ce qui n'est pas un fichier
 * statique (mêmes priorités que le serveur : statique d'abord, routes ensuite).
 */
/* chargement paresseux : une erreur d'amorçage doit ressortir dans la réponse,
   sinon Netlify ne renvoie qu'un 500 au corps vide */
let run = null;
let bootError = null;

const fail = (tag, e) => ({
  statusCode: 500,
  headers: { 'content-type': 'text/plain; charset=utf-8' },
  body: tag + '\n' + ((e && e.stack) || String(e)),
});

function boot() {
  if (run) return run;
  if (bootError) throw bootError;
  try {
    const serverless = require('serverless-http');
    const app = require('../../tools/serve');
    run = serverless(app, {
      binary: ['image/*', 'font/*', 'application/pdf', 'application/octet-stream'],
    });
    return run;
  } catch (e) {
    bootError = e;
    throw e;
  }
}

/* Netlify réécrit event.path vers la fonction ; event.rawUrl garde l'URL
   réellement demandée par le visiteur, c'est elle qu'Express doit voir. */
const wantedPath = (event) => {
  try {
    const u = new URL(event.rawUrl);
    return u.pathname;
  } catch {
    return event.path || '/';
  }
};

/* Netlify Blobs : le contexte d'accès (siteID + jeton) arrive dans l'événement.
   On le repose à CHAQUE appel : le jeton dure ~15 min et une instance chaude
   plus longtemps que ça échouerait sinon en silence. Le client du store est
   reconstruit dans la foulée pour reprendre le jeton neuf. */
const connectBlobs = (event) => {
  if (!event || !event.blobs) return;
  try {
    const api = require('@netlify/blobs');
    const data = JSON.parse(Buffer.from(event.blobs, 'base64').toString('utf8'));
    const h = event.headers || {};
    process.env.PART1_BLOBS_SHAPE = JSON.stringify(data);
    process.env.PART1_BLOBS_SITEID = String(h['x-nf-site-id'] || 'none');
    process.env.PART1_BLOBS_DEPLOY = String(h['x-nf-deploy-id'] || 'none');
    api.setEnvironmentContext({
      siteID: h['x-nf-site-id'],
      deployID: h['x-nf-deploy-id'],
      token: data.token,
      edgeURL: data.url,
      uncachedEdgeURL: data.url_uncached || data.url,
    });
    require('../../lib/store').resetBlobs();
  } catch { /* mode sans blobs : le store retombera sur son repli */ }
};

exports.handler = async (event, context) => {
  connectBlobs(event);
  event.path = wantedPath(event);
  /* la réponse est écrite d'un bloc : inutile d'attendre la boucle d'événements */
  context.callbackWaitsForEmptyEventLoop = false;
  let fn;
  try {
    fn = boot();
  } catch (e) {
    return fail('BOOT', e);
  }
  try {
    const out = await fn(event, context);
    /* les écritures de store parties pendant la réponse doivent être posées */
    try { await require('../../lib/store').flush(); } catch {}
    return out;
  } catch (e) {
    return fail('RUN', e);
  }
};