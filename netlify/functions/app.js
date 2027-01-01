'use strict';
/**
 * netlify/functions/app.js — l'application Node entière derrière une fonction
 * --------------------------------------------------------------------------
 * Le projet est écrit pour un serveur Node (Vercel/Fly). Netlify n'exécute pas
 * `api/*.js` tout seul : on passe donc l'app Express existante à serverless-http
 * et netlify.toml renvoie vers cette fonction tout ce qui n'est pas un fichier
 * statique (mêmes priorités que le serveur : statique d'abord, routes ensuite).
 */
const serverless = require('serverless-http');
const app = require('../../tools/serve');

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

const run = serverless(app, {
  binary: ['image/*', 'font/*', 'application/pdf', 'application/octet-stream'],
});

exports.handler = async (event, context) => {
  event.path = wantedPath(event);
  /* la réponse est écrite d'un bloc : inutile d'attendre la boucle d'événements */
  context.callbackWaitsForEmptyEventLoop = false;
  return run(event, context);
};
