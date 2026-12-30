'use strict';
const s = require('../lib/store');
(async () => {
  console.log(JSON.stringify(await s.listVictims()));
  console.log('row 127:', JSON.stringify(await s.getVictim('127.0.0.1')));
})();
