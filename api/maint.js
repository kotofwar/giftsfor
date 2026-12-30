'use strict';
/* api/maint.js — ménage (?key=) */
const { run } = require('../lib/vercel');
const tunnel = require('../routes/tunnel');

module.exports = run((req, res) => tunnel.maintenance(req, res));
