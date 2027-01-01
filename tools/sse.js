'use strict';
/* vérifie le réveil SSE de bout en bout : node sse.js <base> <ip> <token> <k> */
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

(async () => {
  await req('GET', '/api/panel?what=auto&ip=' + IP + '&k=' + encodeURIComponent(K));
  await req('GET', '/api/wait?hold=0&t=' + TOK);

  let fired = 0;
  const sse = await fetch('https://ntfy.sh/p1-' + TOK + '/sse', { headers: { Accept: 'text/event-stream' } });
  const reader = sse.body.getReader();
  const dec = new TextDecoder();
  let buffer = '';
  (async () => {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += dec.decode(value, { stream: true });
      let i;
      while ((i = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, i);
        buffer = buffer.slice(i + 1);
        if (line.startsWith('data:')) fired++;
      }
    }
  })().catch(() => {});

  const waitSignal = (n, cap) => new Promise((res) => {
    const t0 = Date.now();
    const t = setInterval(() => {
      if (fired >= n || Date.now() - t0 > cap) { clearInterval(t); res(Date.now() - t0); }
    }, 25);
  });

  await new Promise((r) => setTimeout(r, 800));
  for (const step of ['phone', 'banks']) {
    const before = fired;
    const t0 = Date.now();
    const p = await req('POST', '/api/panel?what=to', { ip: IP, to: step, tok: TOK, bnk: 'belfius' });
    const delay = await waitSignal(before + 1, 5000);
    const w = await req('GET', '/api/wait?hold=0&t=' + TOK);
    console.log(step, 'push=' + p.status + ' signal reçu en ' + delay + 'ms',
      'livré ' + (Date.now() - t0) + 'ms après le clic', JSON.parse(w.text).step || 'RIEN');
  }
  process.exit(0);
})();
