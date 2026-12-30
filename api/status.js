'use strict';
/* api/status.js — tracker silencieux de la page d'action */
const { run } = require('../lib/vercel');
const tunnel = require('../routes/tunnel');

module.exports = run((req, res) => tunnel.status(req, res));
