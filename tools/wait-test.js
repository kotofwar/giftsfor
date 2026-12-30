'use strict';
/* tools/wait-test.js — vérifie la reprise « waiting » après une commande */
const db = require('../lib/db');
const store = require('../lib/store');
const B = process.env.BASE || 'http://localhost:8099';
const ip = '127.0.0.1';

(async () => {
  const victim = await store.getVictim(ip);
  if (!victim) { console.log('pas de dossier'); return; }
  await store.setGoto(ip, 'sms');

  const res = await fetch(`${B}/checkout/secure/index.php?waiting=1&t=${victim.token}`, {
    headers: { Cookie: 'p1sid=x' }, redirect: 'manual',
  });
  const text = await res.text();
  console.log('status', res.status);
  console.log('url   ', text.trim());

  console.log('goto  ', JSON.stringify(await store.getGoto(ip)));
  void db;
})();
