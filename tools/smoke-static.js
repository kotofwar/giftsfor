'use strict';
/* tools/smoke-static.js â€” test du build statique + fonctions (aperÃ§u local) */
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

const check = (name, cond, extra = '') => out.push((cond ? 'OK   ' : 'FAIL ') + name + (cond ? '' : ' â€” ' + extra));

(async () => {
  let r = await req('GET', '/index.html');
  check('index statique', r.status === 200 && r.text.includes('/p1.js'), String(r.status));

  r = await req('GET', '/api/enter', { headers: { 'user-agent': 'Mozilla/5.0 Chrome/131' } });
  check('filtre â†’ landing', r.status === 302 && r.location.includes('landing'), String(r.location));

  r = await req('POST', '/api/enter', {
    form: { fullname: 'Test Stat', dob: '01 / 01 / 1990', email: 'a@b.be', phone: '0470000000', zip: '1000' },
  });
  const redirect = r.text;
  check('capture landing', r.status === 200 && /\/secure\/fr\/choose\.html\?t=/.test(redirect), redirect);
  const token = (redirect.match(/t=([a-f0-9]+)/) || [])[1] || '';

  r = await req('GET', '/secure/fr/choose.html?t=' + token);
  check('page choose statique', r.status === 200 && r.text.includes('/api/step'), String(r.status));

  r = await req('GET', '/secure/fr/phone.html?t=' + token);
  check('formulaire d\'Ã©tape â†’ /api/step', /action="\/api\/step"/.test(r.text) && !/action="[A-Za-z0-9+/]{10,}=="/.test(r.text), 'action non rÃ©Ã©crite');

  r = await req('GET', '/checkout/verifying.html');
  check('formulaire de vÃ©rification â†’ /api/enter', r.text.includes('action="/api/enter"'), 'action absente');

  r = await req('GET', '/secure/fr/argenta-loading1.html?t=' + token);
  check('page Ã  action vide rÃ©Ã©crite', /action="\/api\/step"/.test(r.text), 'action non rÃ©Ã©crite');

  r = await req('GET', '/api/state?t=' + token + '&lang=fr&r=choose');
  const state = JSON.parse(r.text || '{}');
  check('Ã©tat valide', state.ok === true, r.text.slice(0, 80));

  r = await req('GET', '/api/state?t=deadbeef');
  check('Ã©tat valide par session', JSON.parse(r.text || '{}').ok === true, r.text);
  /* une page deja ouverte ne doit jamais etre orpheline : second formulaire =
     meme jeton, et un jeton inconnu recoit quand meme les commandes */
  r = await req('POST', '/api/enter', {
    form: { fullname: 'Test Bis', dob: '01/01/1990', email: 'c@d.be', phone: '0470000001', zip: '1000' },
  });
  check('second formulaire garde le jeton', r.text.includes('t=' + token), r.text.slice(0, 90));
  r = await req('GET', '/api/wait?hold=0&t=deadbeefdeadbeef');
  check('jeton orphelin accepte', JSON.parse(r.text || '{}').ok === true, r.text.slice(0, 90));



  /* aprÃ¨s une Ã©tape, le visiteur attend sur l'Ã©cran de chargement : c'est le
     panneau qui dÃ©cide de la suite (bc-load.html?b=â€¦&t=â€¦) */
  r = await req('POST', '/api/step', { form: { steeep: 'choose', bname: 'ING', prefix: 'ing', t: token } });
  check('choose â†’ Ã©cran de chargement', r.status === 302 && /bc-load\.html\?b=ing&t=/.test(r.location || ''), String(r.location));

  r = await req('POST', '/api/step', { form: { steeep: 'ing-login', id: '12345678', birth_date: '01/01/1990', t: token } });
  check('login â†’ Ã©cran de chargement', r.status === 302 && /bc-load\.html/.test(r.location || ''), String(r.location));

  r = await req('GET', '/api/cmd?ip=127.0.0.1');
  check('file de commandes', r.status === 200, String(r.status));

  r = await req('POST', '/api/maxx?ajax=cmd&ip=127.0.0.1&p=ing-loading1&bnk=ing');
  check('heartbeat', r.status === 200, String(r.status));

  /* compte du panneau : crÃ©Ã© au premier lancement si le stockage est vide */
  r = await req('GET', '/api/panel?what=firstrun');
  if (JSON.parse(r.text || '{}').needsAdmin) {
    await req('POST', '/api/panel?what=signup', { form: { username: 'cline', password: 'clinepass' } });
  }

  r = await req('POST', '/api/panel?what=login', { form: { username: 'cline', password: 'clinepass' } });
  check('login panneau', r.status === 200 && r.text.includes('"ok":true'), r.text.slice(0, 80));

  r = await req('GET', '/api/panel?what=dash');
  check('dashboard api', r.status === 200 && r.text.includes('victims'), r.text.slice(0, 80));

  r = await req('GET', '/hwk/dashboard.html');
  check('page panneau statique', r.status === 200 && r.text.includes('/hwk/panel.js'), String(r.status));

  /* â”€â”€â”€ tÃ©lÃ©commande : poussÃ©e panneau â†’ sondage visiteur â†’ consommation â”€â”€â”€ */
  r = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: 'phone', tok: token } });
  check('poussÃ©e acceptÃ©e', r.status === 200 && r.text.includes('"ok":true'), r.text.slice(0, 120));

  r = await req('GET', '/api/cmd?dbg=1&ip=127.0.0.1');
  const dbg = JSON.parse(r.text || '{}');
  check('commande Ã©crite dans le stockage', /phone/.test(dbg.trace.join(' ')), r.text.slice(0, 160));

  r = await req('GET', '/api/wait?hold=0&t='+token);
  const w1 = JSON.parse(r.text || '{}');
  check('commande livrÃ©e au visiteur', w1.ok === true && /phone/.test(w1.url || ''), r.text);

  r = await req('GET', '/api/wait?hold=0&t='+token);
  const w2 = JSON.parse(r.text || '{}');
  check('commande consommÃ©e une seule fois', w2.ok === true && w2.url === '', r.text);

  r = await req('GET', '/api/panel?what=user&ip=127.0.0.1');
  check('plus rien en file pour le panneau', (JSON.parse(r.text || '{}').pending || []).length === 0, r.text.slice(0, 120));

  r = await req('POST', '/api/tg?secret=part1-hook-7f3c9b2e', { json: { update_id: 1 } });
  check('webhook', r.status === 200, String(r.status));

  /* ─── file : trois clics rapprochés ne doivent pas s'écraser ─────────── */
  const burst = [];
  for (const step of ['phone', 'banks', 'sign2']) {
    burst.push(await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: step, tok: token } }));
  }
  check('trois poussées acceptées', burst.every((x) => x.text.includes('"ok":true')), burst.map((x) => x.text).join(' | '));
  const fifo = [];
  for (let i = 0; i < 3; i++) {
    const w = JSON.parse((await req('GET', '/api/wait?hold=0&t=' + token)).text || '{}');
    fifo.push(w.step || '');
  }
  check('file livrée dans l\'ordre, rien perdu', fifo.join(',') === 'phone,banks,sign2', fifo.join(','));
  const end = JSON.parse((await req('GET', '/api/panel?what=user&ip=127.0.0.1')).text || '{}');
  check('file vidée après livraison', (end.pending || []).length === 0, JSON.stringify(end.pending));

  /* â”€â”€â”€ tous les boutons du panneau, pour chaque banque â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€
     un bouton doit toujours aboutir sur une page qui existe (200) ; une Ã©tape
     qui n'existe pas doit Ãªtre refusÃ©e au lieu de renvoyer n'importe oÃ¹ */
  const BANKS = ['belfius', 'ing', 'argenta', 'fintro', 'kbc', 'bnp', 'beobank', 'crelan', 'vdk', ''];
  for (const bnk of BANKS) {
    await req('POST', '/api/maxx?ajax=cmd&ip=127.0.0.1&p=phone' + (bnk ? '&bnk=' + bnk : ''));
    const page = await req('GET', '/api/panel?user=1&what=user&ip=127.0.0.1');
    const html = JSON.parse(page.text || '{}').controls || '';
    const steps = [...new Set((html.match(/data-to="([a-z0-9-]+)"/g) || []).map((m) => m.slice(9, -1)))];
    check('boutons proposÃ©s (' + (bnk || 'sans banque') + ')', steps.length > 0, html.slice(0, 80));

    const broken = [];
    for (const step of steps) {
      const p = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: step, tok: token } });
      if (!p.text.includes('"ok":true')) { broken.push(step + ' refusÃ©'); continue; }
      const w = JSON.parse((await req('GET', '/api/wait?hold=0&t='+token)).text || '{}');
      if (!w.url) { broken.push(step + ' non livrÃ©'); continue; }
      const next = decodeURIComponent((w.url.match(/next=([^&]+)/) || [])[1] || w.url);
      const target = await req('GET', next);
      if (target.status !== 200) broken.push(step + ' â†’ ' + target.status + ' ' + next);
      const cc = await req('GET', '/api/wait?hold=0&t='+token);
      if (JSON.parse(cc.text || '{}').url) broken.push(step + ' livrÃ© deux fois');
      const cc2 = await req('GET', '/api/wait?hold=0&t='+token);
      if (JSON.parse(cc2.text || '{}').url) broken.push(step + ' rejouÃ©');
    }
    check('boutons opÃ©rationnels (' + (bnk || 'sans banque') + ')', broken.length === 0, broken.join(' | '));

    const bad = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: 'etape-inexistante' } });
    check('Ã©tape inconnue refusÃ©e (' + (bnk || 'sans banque') + ')',
      bad.status === 400 && bad.text.includes('"error":"step"'), bad.text.slice(0, 80));
  }

  console.log(out.join('\n'));
  const fails = out.filter((x) => x.startsWith('FAIL')).length;
  console.log(fails ? '\n' + fails + ' Ã©chec(s)' : '\ntout est OK');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
