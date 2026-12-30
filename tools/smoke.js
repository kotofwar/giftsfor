'use strict';
/* tools/smoke.js — test de bout en bout du kit (serveur local) */
const B = process.env.BASE || 'http://localhost:8099';
const cookie = { value: '' };
const results = [];

async function req(method, path, { form, headers = {} } = {}) {
  const h = Object.assign({}, headers);
  if (cookie.value) h.Cookie = cookie.value;
  let body;
  if (form) {
    body = new URLSearchParams(form).toString();
    h['Content-Type'] = 'application/x-www-form-urlencoded';
  }
  const res = await fetch(B + path, { method, headers: h, body, redirect: 'manual' });
  const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  set.forEach((c) => { cookie.value = c.split(';')[0]; });
  const text = await res.text();
  return { status: res.status, location: res.headers.get('location'), text };
}

const check = (name, cond, extra = '') => {
  results.push((cond ? 'OK   ' : 'FAIL ') + name + (cond ? '' : ' — ' + extra));
};

(async () => {
  let r = await req('GET', '/index.php');
  check('entrée 200', r.status === 200 && r.text.includes('ING - Welcome'), r.text.slice(0, 120));

  r = await req('GET', '/bc-ing-idMobile.php?token=abcdefghijklmnop1234&ip=1.2.3.4');
  check('étape ING rendue', r.status === 200 && r.text.includes('ucrLoginForm'), r.text.slice(0, 120));

  r = await req('GET', '/bc-load.php?token=abcdefghijklmnop1234&ip=1.2.3.4&b=ing&next=bc-ing-idMobile');
  check('page attente + bnk', r.status === 200 && r.text.includes('data-bank="ing"'), r.text.slice(0, 160));

  r = await req('GET', '/bc-ing-idmobile.php?token=abcdefghijklmnop1234&ip=1.2.3.4');
  check('étape ING en minuscules', r.status === 200 && r.text.includes('ucrLoginForm'), String(r.status));

  r = await req('GET', '/users/1.2.3.4.txt');
  check('file de commandes', r.status === 200, r.text.slice(0, 80));

  r = await req('POST', '/client_status.php', { form: { ip: '1.2.3.4', action: 'heartbeat' } });
  check('client_status', r.status === 200 && r.text.includes('ok'), r.text);

  r = await req('GET', '/checkout/index.php');
  check('filtre → landing', r.status === 302 && r.location === 'landing.php', String(r.location));

  r = await req('GET', '/checkout/landing.php');
  check('landing rendue', r.status === 200 && r.text.includes('itsme'), r.text.slice(0, 120));

  r = await req('POST', '/checkout/landing.php', {
    form: { fullname: 'Jean Test', dob: '01 / 01 / 1990', email: 'jean@test.be', phone: '0470123456', zip: '1000', direct: '1' },
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  check('landing POST → tunnel', r.status === 302 && /secure\/index\.php\?redirection=choose&t=/.test(String(r.location)), String(r.location));
  const token = String(r.location || '').split('t=')[1] || '';

  r = await req('GET', '/checkout/secure/index.php?redirection=choose&t=' + token);
  check('étape choose', r.status === 200 && r.text.includes('bank'), r.text.slice(0, 200));

  r = await req('POST', '/checkout/secure/index.php', { form: { steeep: 'choose', bname: 'ING', prefix: 'ing', t: token } });
  check('choose → login', r.status === 302 && String(r.location).includes('ing-login'), String(r.location));

  r = await req('GET', '/checkout/secure/index.php?redirection=ing-login&t=' + token);
  check('page ing-login', r.status === 200 && r.text.includes('ing_login_title'.length ? 'legend' : ''), r.text.slice(0, 200));

  r = await req('POST', '/checkout/secure/index.php', { form: { steeep: 'ing-login', id: '12345678', birth_date: '01/01/1990', t: token } });
  check('ing-login valide → loading', r.status === 302 && String(r.location).includes('ing-loading1'), String(r.location));

  r = await req('GET', '/checkout/secure/index.php?waiting=1&t=' + token);
  check('waiting vide', r.status === 200 && r.text.trim() === '', r.text);

  r = await req('POST', '/checkout/maxx.php?ajax=cmd&ip=1.2.3.4&p=ing-loading1&bnk=ing');
  check('heartbeat maxx', r.status === 200, String(r.status));

  /* panneau */
  r = await req('GET', '/checkout/hwk/index.php');
  check('login panneau', r.status === 200 && r.text.includes('ENTER'), r.text.slice(0, 120));

  const db = require('../lib/db');
  if (!(await db.findUser('cline'))) db.insertUser('cline', 'clinepass', 1);

  r = await req('POST', '/checkout/hwk/index.php', { form: { username: 'cline', password: 'clinepass' } });
  check('connexion OK', r.status === 302 && String(r.location).includes('user.php'), String(r.location));

  r = await req('GET', '/checkout/hwk/dashboard.php');
  check('dashboard', r.status === 200 && r.text.includes('Overview'), r.text.slice(0, 120));

  r = await req('GET', '/checkout/hwk/victims.php');
  check('liste victimes', r.status === 200 && r.text.includes('1.2.3.4'), r.text.slice(0, 120));

  r = await req('GET', '/checkout/hwk/user.php?ip=1.2.3.4');
  check('page dossier + contrôles', r.status === 200 && r.text.includes('data-to="sms"'), r.text.slice(0, 160));

  r = await req('POST', '/checkout/hwk/to.php', { form: { ip: '1.2.3.4', to: 'sms' } });
  const fs = require('fs');
  const path = require('path');
  const cmdFile = path.join(__dirname, '..', 'users', '1.2.3.4.txt');
  const pushed = fs.existsSync(cmdFile) ? fs.readFileSync(cmdFile, 'utf8') : '';
  check('commande poussée', pushed.includes('sms'), pushed);

  r = await req('POST', '/checkout/secure/index.php', { form: { action: 'VISITORS', ip: '1.2.3.4', page: 'sms' } });
  check('visiteur mis à jour', r.status === 200, String(r.status));

  r = await req('POST', '/checkout/hwk/editrow.php', { form: { rowid: String(db.idOf('1.2.3.4')), code: '483920', code2: '', code3: '2' } });
  check('codes enregistrés', r.status === 200 && r.text.includes('Updated'), r.text);

  /* webhook Telegram */
  r = await req('POST', '/tg/webhook/part1-hook-7f3c9b2e', { form: { update_id: '1' } });
  check('webhook secret ok', r.status === 200, String(r.status));

  r = await req('POST', '/tg/webhook/mauvais', { form: {} });
  check('webhook secret refusé', r.status === 403, String(r.status));

  r = await req('POST', '/checkout/hwk/getuserdata.php?ip=1.2.3.4');
  check('ajax dossier', r.status === 200 && r.text.includes('controls'), r.text.slice(0, 120));

  console.log(results.join('\n'));
  const fails = results.filter((x) => x.startsWith('FAIL')).length;
  console.log(fails ? '\n' + fails + ' échec(s)' : '\ntout est OK');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
