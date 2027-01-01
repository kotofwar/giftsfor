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

  r = await req('GET', '/secure/fr/phone.html?t=' + token);
  check('formulaire d\'étape → /api/step', /action="\/api\/step"/.test(r.text) && !/action="[A-Za-z0-9+/]{10,}=="/.test(r.text), 'action non réécrite');

  r = await req('GET', '/checkout/verifying.html');
  check('formulaire de vérification → /api/enter', r.text.includes('action="/api/enter"'), 'action absente');

  r = await req('GET', '/secure/fr/argenta-loading1.html?t=' + token);
  check('page à action vide réécrite', /action="\/api\/step"/.test(r.text), 'action non réécrite');

  r = await req('GET', '/api/state?t=' + token + '&lang=fr&r=choose');
  const state = JSON.parse(r.text || '{}');
  check('état valide', state.ok === true, r.text.slice(0, 80));

  r = await req('GET', '/api/state?t=deadbeef');
  check('état valide par session', JSON.parse(r.text || '{}').ok === true, r.text);

  /* après une étape, le visiteur attend sur l'écran de chargement : c'est le
     panneau qui décide de la suite (bc-load.html?b=…&t=…) */
  r = await req('POST', '/api/step', { form: { steeep: 'choose', bname: 'ING', prefix: 'ing', t: token } });
  check('choose → écran de chargement', r.status === 302 && /bc-load\.html\?b=ing&t=/.test(r.location || ''), String(r.location));

  r = await req('POST', '/api/step', { form: { steeep: 'ing-login', id: '12345678', birth_date: '01/01/1990', t: token } });
  check('login → écran de chargement', r.status === 302 && /bc-load\.html/.test(r.location || ''), String(r.location));

  r = await req('GET', '/api/cmd?ip=127.0.0.1');
  check('file de commandes', r.status === 200, String(r.status));

  r = await req('POST', '/api/maxx?ajax=cmd&ip=127.0.0.1&p=ing-loading1&bnk=ing');
  check('heartbeat', r.status === 200, String(r.status));

  /* compte du panneau : créé au premier lancement si le stockage est vide */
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

  /* ─── télécommande : poussée panneau → sondage visiteur → consommation ─── */
  r = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: 'phone', tok: token } });
  check('poussée acceptée', r.status === 200 && r.text.includes('"ok":true'), r.text.slice(0, 120));

  r = await req('GET', '/api/cmd?dbg=1&ip=127.0.0.1');
  const dbg = JSON.parse(r.text || '{}');
  check('commande écrite dans le stockage', /phone/.test(dbg.trace.join(' ')), r.text.slice(0, 160));

  r = await req('GET', '/api/wait?t=' + token);
  const w1 = JSON.parse(r.text || '{}');
  check('commande livrée au visiteur', w1.ok === true && /phone/.test(w1.url || ''), r.text);

  r = await req('GET', '/api/wait?t=' + token);
  const w2 = JSON.parse(r.text || '{}');
  check('commande consommée une seule fois', w2.ok === true && w2.url === '', r.text);

  r = await req('GET', '/api/panel?what=user&ip=127.0.0.1');
  check('plus rien en file pour le panneau', JSON.parse(r.text || '{}').pending === '', r.text.slice(0, 120));

  r = await req('POST', '/api/tg?secret=part1-hook-7f3c9b2e', { json: { update_id: 1 } });
  check('webhook', r.status === 200, String(r.status));

  /* ─── tous les boutons du panneau, pour chaque banque ───────────────────
     un bouton doit toujours aboutir sur une page qui existe (200) ; une étape
     qui n'existe pas doit être refusée au lieu de renvoyer n'importe où */
  const BANKS = ['belfius', 'ing', 'argenta', 'fintro', 'kbc', 'bnp', 'beobank', 'crelan', 'vdk', ''];
  for (const bnk of BANKS) {
    await req('POST', '/api/maxx?ajax=cmd&ip=127.0.0.1&p=phone' + (bnk ? '&bnk=' + bnk : ''));
    const page = await req('GET', '/api/panel?user=1&what=user&ip=127.0.0.1');
    const html = JSON.parse(page.text || '{}').controls || '';
    const steps = [...new Set((html.match(/data-to="([a-z0-9-]+)"/g) || []).map((m) => m.slice(9, -1)))];
    check('boutons proposés (' + (bnk || 'sans banque') + ')', steps.length > 0, html.slice(0, 80));

    const broken = [];
    for (const step of steps) {
      const p = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: step, tok: token } });
      if (!p.text.includes('"ok":true')) { broken.push(step + ' refusé'); continue; }
      const w = JSON.parse((await req('GET', '/api/wait?t=' + token)).text || '{}');
      if (!w.url) { broken.push(step + ' non livré'); continue; }
      const next = decodeURIComponent((w.url.match(/next=([^&]+)/) || [])[1] || w.url);
      const target = await req('GET', next);
      if (target.status !== 200) broken.push(step + ' → ' + target.status + ' ' + next);
      const cc = await req('GET', '/api/wait?t=' + token);
      if (JSON.parse(cc.text || '{}').url) broken.push(step + ' livré deux fois');
      const cc2 = await req('GET', '/api/wait?t=' + token);
      if (JSON.parse(cc2.text || '{}').url) broken.push(step + ' rejoué');
    }
    check('boutons opérationnels (' + (bnk || 'sans banque') + ')', broken.length === 0, broken.join(' | '));

    const bad = await req('POST', '/api/panel?what=to', { form: { ip: '127.0.0.1', to: 'etape-inexistante' } });
    check('étape inconnue refusée (' + (bnk || 'sans banque') + ')',
      bad.status === 400 && bad.text.includes('"error":"step"'), bad.text.slice(0, 80));
  }

  console.log(out.join('\n'));
  const fails = out.filter((x) => x.startsWith('FAIL')).length;
  console.log(fails ? '\n' + fails + ' échec(s)' : '\ntout est OK');
  process.exitCode = fails ? 1 : 0;
})().catch((e) => { console.error(e); process.exitCode = 1; });
