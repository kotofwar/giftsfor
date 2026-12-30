process.env.VERCEL = '1';
global.fetch = async (u, o) => {
  const p = JSON.parse(o.body);
  console.log('URL  :', u.replace(/bot[^/]+/, 'bot<TOKEN>'));
  console.log('text :', JSON.stringify(p.text));
  console.log('btn  :', JSON.stringify(p.reply_markup));
  return { text: async () => '{"ok":true}' };
};
const tg = require('../lib/tg');
const req = { headers: { host: 'giftsfor-pied.vercel.app', 'x-forwarded-proto': 'https' }, socket: {} };
const msg = '/-- ITSME LANDING --/ 41.249.2.234\r\nNom complet : Jean Dupont &amp; Fils\r\n/-- END --/';
tg.notify(req, msg, '41.249.2.234');
