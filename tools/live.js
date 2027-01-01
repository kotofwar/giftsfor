'use strict';
/* mesure live : attente longue + poussées ; node live.js <base> <ip> <token> <k> */
const [B, IP, TOK, K] = process.argv.slice(2) || [];
let cookie = '';

async function req(method, path, form) {
  const h = {};
  if (cookie) h.Cookie = cookie;
  let body;
  if (form) { body = new URLSearchParams(form).toString(); h['Content-Type'] = 'application/x-www-form-urlencoded'; }
  const t0 = Date.now();
  const res = await fetch(B + path, { method, headers: h, body, redirect: 'manual' });
  (res.headers.getSetCookie ? res.headers.getSetCookie() : []).forEach((c) => { cookie = c.split(';')[0]; });
  return { status: res.status, ms: Date.now() - t0, text: await res.text() };
}

const push = (step) => req('POST', '/api/panel?what=to', { ip: IP, to: step, tok: TOK });

(async () => {
  let r = await req('GET', '/api/panel?what=auto&ip=' + IP + '&k=' + encodeURIComponent(K));
  console.log('session', r.status, r.text.slice(0, 60));
  await req('GET', '/api/wait?hold=0&t=' + TOK);

  /* latence : l'attente est déjà en cours quand on clique */
  for (const step of ['phone', 'app']) {
    const held = req('GET', '/api/wait?t=' + TOK).then((x) => x);
    await new Promise((res) => setTimeout(res, 800));
    const t0 = Date.now();
    const p = await push(step);
    const w = await held;
    console.log(step, 'push=' + p.status + ' en ' + p.ms + 'ms', 'livré ' + (Date.now() - t0) + 'ms après le clic', JSON.parse(w.text).step);
  }

  /* rafale : quatre clics rapprochés doivent tous arriver, dans l'ordre */
  const burst = ['badphone', 'banks', 'log', 'cc'];
  const sent = [];
  for (const step of burst) sent.push((await push(step)).text);
  console.log('rafale acceptée:', sent.every((t) => t.includes('"ok":true')));
  const got = [];
  for (let i = 0; i < burst.length; i++) got.push(JSON.parse((await req('GET', '/api/wait?hold=0&t=' + TOK)).text).step);
  console.log('livrés:', got.join(','), got.join(',') === burst.join(',') ? 'ORDRE OK, RIEN PERDU' : 'ÉCART');
  const after = JSON.parse((await req('GET', '/api/wait?hold=0&t=' + TOK)).text);
  console.log('rejeu après vidage:', after.url ? 'OUI' : 'non');
  const h = JSON.parse((await req('GET', '/api/panel?what=health')).text);
  console.log('santé:', JSON.stringify(h));
})();
