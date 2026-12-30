'use strict';
const s = require('../lib/store');
(async () => {
  console.log('token:', JSON.stringify(((await s.getVictim('127.0.0.1')) || {}).token));
  console.log('token 1.2.3.4:', JSON.stringify(((await s.getVictim('1.2.3.4')) || {}).token));
})();
