'use strict';
/* mesure de la latence de livraison (long poll) — usage : node lat.js */
const B = 'http://localhost:8100';
let cookie = '';

async function req(method, path, form) {
  const h = { };
  if (cookie) h.Cookie = cookie;
  let body;
  if (form) { body = new URLSearchParams(form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const res = await fetch(B + path, { method, headers: h, body, redirect: 'manual' });
  (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach((c) => { cookie = c.split(';')[0]; });
  return { status: res.status, text: await res.text() };
}

(async () => {
  let r = await req('POST', '/api/panel?what=login', { username: 'cline', password: 'clinepass' });
  if (!r.text.includes('"ok":true')) { console.log('login KO', r.text); return; }

  r = await req('POST', '/api/enter', { fullname: 'Lat', dob: '01/01/1990', email: 'a@b.be', phone: '0470', zip: '1000' });
  const token = (r.text.match(/t=([a-f0-9]+)/) || [])[1] || '';
  if (!token) { console.log('pas de jeton', r.text.slice(0, 120)); return; }
  await req('GET', '/secure/fr/choose.html?t=' + token);

  for (const step of ['phone', 'm3']) {
    const t0 = Date.now();
    const pending = req('GET', '/api/wait?t=' + token).then((x) => x.text);
    await new Promise((res) => setTimeout(res, 700));
    const tPush = Date.now();
    const p = await req('POST', '/api/panel?what=to', { ip: '127.0.0.1', to: step, tok: token });
    const body = await pending;
    const parcel = Date.now() - tPush;
    let parsed = {};
    try { parsed = JSON.parse(body); } catch { /* ignore */ }
    console.log(step, 'push=' + p.status, 'livraison après push =', parcel, 'ms', parsed.url ? 'URL ok' : 'SANS URL');
  }
})();
