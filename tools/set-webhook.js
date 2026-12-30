'use strict';
/* tools/set-webhook.js — enregistre le webhook Telegram
 * usage : node tools/set-webhook.js https://mon-domaine.com
 *         node tools/set-webhook.js --info
 *         node tools/set-webhook.js --delete
 */
const cfg = require('../lib/config');
const tg = require('../lib/tg');
const { setWebhook } = require('../lib/tg-hook');

(async () => {
  const arg = process.argv[2] || '';

  if (arg === '--info') {
    console.log(JSON.stringify(await tg.api('getWebhookInfo', {}), null, 2));
    return;
  }
  if (arg === '--delete') {
    console.log(JSON.stringify(await tg.api('deleteWebhook', { drop_pending_updates: true }), null, 2));
    return;
  }

  const base = arg || cfg.publicUrl;
  if (!base) {
    console.error('URL publique manquante : node tools/set-webhook.js https://mon-domaine.com');
    process.exit(1);
  }
  const out = await setWebhook(base);
  console.log(JSON.stringify(out, null, 2));
})();
