'use strict';
/* api/maxx.js — heartbeat / saisie / chat */
const { run } = require('../lib/vercel');
const landing = require('../routes/landing');

module.exports = run((req, res) => landing.maxx(req, res));
