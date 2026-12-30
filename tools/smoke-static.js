'use strict';
/* tools/smoke-static.js — test du build statique + fonctions (aperçu local) */
const B = process.env.BASE || 'http://localhost:8100';
const cookie = { value: '' };
const out = [];

async function req(method, path, { form, headers = {}, json } = {}) {
  const h = Object.assign({}, headers);
  if (cookie.value) h.Cookie = cookie.value;
  let body;
  if (form) { body = new URLSearchParams(form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  if (json) { body = JSON.stringify(json); h['Content-Type'] = 'application/json'; }
  const res = await fetch(B + path, { method, headers: h, body, redirect: 'manual' });
  (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach((c) => { cookie.value = c.split(';')[0]; });
  const text = await res.text();
  return { status: res.status, location: res.headers.get('location'), text };
}

const check = (name, cond, extra = '') => out.push((cond ? 'OK   ' : 'FAIL ') + name + (cond ? '' : ' — ' + extra));

(async () => {
  let r = await req('GET', '/index.html');
  check('index statique', r.status === 200 && r.text.includes('/p1.js'), String(r.status));

  r = await req('GET', '/api/enter', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/131' } });
  check('filtre → landing', r.status === 302 && r.location.includes('landing'), String(r.location));

  r = await req('POST', '/api/enter', {
    form: { fullname: 'Test Stat', dob: '01 / 01 / 1990', email: 'a@b.be', phone: '0470000000', zip: '1000' },
  });
  const redirect = r.text;
  check('capture landing', r.status === 200 && /\/secure\/fr\/choose\.html\?t=/.test(redirect), redirect);
  const token = (redirect.match(/t=([a-f0-9]+)/) || [])[1] || '';

  r = await req('GET', '/secure/fr/choose.html?t=' + token);
  check('page choose statique', r.status === 200 && r.text.includes('/api/step'), String(r.status));

  r = await req('GET', '/api/state?t=' + token + '&lang=fr&r=choose');
  const state = JSON.parse(r.text || '{}');
  check('état valide', state.ok === true, r.text.slice(0, 80));

  r = await req('GET', '/api/state?t=deadbeef');
  check('état valide par session', JSON.parse(r.text || '{}').ok === true, r.text);

  r = await req('POST', '/api/step', { form: { steeep: 'choose', bname: 'ING', prefix: 'ing', t: token } });
  check('choose → login nl', r.status === 302 && /\/secure\/nl\/ing-login\.html/.test(r.location), String(r.location));

  r = await req('POST', '/api/step', { form: { steeep: 'ing-login', id: '12345678', birth_date: '01/01/1990', t: token } });
  check('login → loading', r.status === 302 && r.location.includes('ing-loading1'), String(r.location));

  r = await req('GET', '/api/cmd?ip=127.0.0.1');
  check('file de commandes', r.status === 200, String(r.status));

  r = await req('POST', '/api/maxx?ajax=cmd&ip=127.0.0.1&p=ing-loading1&bnk=ing');
  check('heartbeat', r.status === 200, String(r.status));

  r = await req('POST', '/api/panel?what=login', { form: { username: 'cline', password: 'clinepass' } });
  check('login panneau', r.status === 200 && r.text.includes('"ok":true'), r.text.slice(0, 80));

  r = await req('GET', '/api/panel?what=dash');
  check('dashboard api', r.status === 200 && r.text.includes('victims'), r.text.slice(0, 80));

  r = await req('GET', '/hwk/dashboard.html');
  check('page panneau statique', r.status === 200 && r.text.includes('/hwk/panel.js'), String(r.status));

  r = await req('POST', '/api/tg?secret=part1-hook-7f3c9b2e', { json: { update_id: 1 } });
  check('webhook', r.status === 200, String(r.status));

  console.log(out.join('\n'));
  const fails = out.filter((x) => x.startsWith('FAIL')).length;
  console.log(fails ? '\n' + fails + ' échec(s)' : '\ntout est OK');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
