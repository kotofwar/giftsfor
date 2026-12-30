'use strict';
/* tools/tg-test.js — simule des updates Telegram sur le webhook local */
const B = process.env.BASE || 'http://localhost:8099';
const SECRET = process.env.SECRET || 'part1-hook-7f3c9b2e';
const db = require('../lib/db');
const store = require('../lib/store');
const fs = require('fs');
const path = require('path');

const post = (body, secret = SECRET) => fetch(`${B}/tg/webhook/${secret}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
}).then((r) => r.status);

(async () => {
  const ip = '127.0.0.1';
  const victim = await store.getVictim(ip);
  const token = (victim && victim.token) || 'deadbeefdeadbeef';

  const msg = (text) => ({
    update_id: Date.now(),
    message: { message_id: 1, chat: { id: 1718508553, type: 'private' }, from: { id: 1718508553 }, text },
  });

  console.log('help     :', await post(msg('/help')));
  console.log('list     :', await post(msg('/list')));
  console.log('panel    :', await post(msg('/panel ' + ip)));
  console.log('code     :', await post(msg('/code ' + ip + ' 555777 12 3')));

  console.log('callback :', await post({
    update_id: Date.now(),
    callback_query: { id: 'cb1', from: { id: 1718508553 }, data: 'to:' + ip + ':sms' },
  }));

  const file = path.join(__dirname, '..', 'users', ip + '.txt');
  console.log('fichier  :', fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '(absent)');

  const infos = (await store.getVictim(ip)) || {};
  console.log('codes DB :', JSON.stringify(infos.data || {}));
  void db;

  console.log('secret KO:', await post(msg('/list'), 'nope'));
  process.exitCode = 0;
})();
