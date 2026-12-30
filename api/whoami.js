'use strict';
/* api/whoami.js — IP vue par le serveur (les pages statiques l'utilisent) */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const page = require('../lib/page');
const store = require('../lib/store');

module.exports = run(async (req, res) => {
  const ip = util.clientIp(req);
  await store.touchVisitor(ip, 'whoami');
  page.json(res, { ip });
});
