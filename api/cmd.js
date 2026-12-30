'use strict';
/* api/cmd.js — équivalent de users/<ip>.txt (file de commandes) */
const { run } = require('../lib/vercel');
const util = require('../lib/util');
const store = require('../lib/store');

module.exports = run(async (req, res) => {
  const ip = util.cleanIp(req.query.ip || '') || util.clientIp(req);
  const value = (await store.getGoto(ip)) || '0';
  res.writeHead(200, { 'Content-Type': 'text/plain; charset=UTF-8', 'Cache-Control': 'no-store' });
  res.end(value);
});
