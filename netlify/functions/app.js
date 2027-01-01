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

exports.handler = async (event, context) => {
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
    return await fn(event, context);
  } catch (e) {
    return fail('RUN', e);
  }
};