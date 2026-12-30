'use strict';
/* tools/render-all.js — rend toutes les vues pour détecter les erreurs de template */
const fs = require('fs');
const path = require('path');
const { render, VIEWS } = require('../lib/render');
const tpl = require('../lib/tpl');

const req = { headers: { 'user-agent': 'test', host: 'localhost' }, socket: {}, url: '/checkout/secure/index.php', query: {}, body: {} };
const S = { errors: {}, lang: 'fr', last_page: 'choose', vtoken: 'tok' };
const ctx = tpl.buildCtx(req, S, {
  infos: { code: '123456', code2: '22', code3: '3', image: 'x.png' }, image: 'x.png',
  TOKEN: 't', IP: '1.2.3.4', Q: '', QS: '', ERROR: '', HOLD: false,
  JSON_HEX_TAG: 0, JSON_HEX_AMP: 0, DECOY_URL: 'https://www.ing.be/fr',
  SITE_HOST: 'localhost', CLOAK_DISABLED: false, CFG_HOLD_MAX: 75,
  lang: 'fr', t: require('../lib/landing-i18n').fr, conf_hcaptcha_site_key: 'site', BANK: '', bnk: '',
});

const dirs = ['', 'checkout', 'checkout/secure/distributor', 'hwk'];
let fail = 0, ok = 0;
for (const dir of dirs) {
  const full = path.join(VIEWS, dir);
  if (!fs.existsSync(full)) continue;
  for (const f of fs.readdirSync(full)) {
    if (!f.endsWith('.html')) continue;
    const rel = (dir ? dir + '/' : '') + f.replace(/\.html$/, '');
    try {
      const out = render(rel, ctx);
      if (/<%|<%-/.test(out)) { console.log('RESTE', rel); fail++; } else ok++;
    } catch (e) {
      console.log('KO', rel, e.message);
      fail++;
    }
  }
}
console.log(`\n${ok} vue(s) OK, ${fail} en échec`);
process.exit(fail ? 1 : 0);
