'use strict';
/* tools/maintenance.js — ménage (cron / planificateur Windows) */
const tunnel = require('../routes/tunnel');

console.log(new Date().toISOString());
tunnel.maintenance(null, null);
