'use strict';
/**
 * tools/preview.js — prévisualisation de dist/ + api/ (comme Vercel, en local)
 * Vercel n'est pas nécessaire : on monte les fichiers de api/ sur express.
 */
const path = require('path');
const express = require('express');
const cfg = require('../lib/config');

const app = express();
const DIST = path.join(__dirname, '..', 'dist');
const API = path.join(__dirname, '..', 'api');

app.use('/api', (req, res, next) => {
  const name = req.path.replace(/^\//, '').split('/')[0] || 'enter';
  let handler;
  try { handler = require(path.join(API, name + '.js')); } catch { return next(); }
  return handler(req, res);
});

app.use(express.static(DIST, { extensions: ['html'] }));
app.use((req, res) => {
  res.writeHead(302, { Location: '/index.html' });
  res.end();
});

app.listen(cfg.port + 1, () => console.log('aperçu : http://localhost:' + (cfg.port + 1) + '/'));
