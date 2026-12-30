'use strict';
/**
 * lib/panel-ui.js — coquille HTML du panneau (nav, pied) + boutons de contrôle
 * (portage de hwk/user.php + hwk/getuserdata.php)
 */
const util = require('./util');

const nav = (S, active) => `
<nav class="navbar navbar-expand-lg">
  <div class="container-fluid">
    <a class="navbar-brand" href="dashboard.php">Th3 Mihwak</a>
    <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#nav"><span class="navbar-toggler-icon"></span></button>
    <div class="collapse navbar-collapse" id="nav">
      <ul class="navbar-nav me-auto">
        <li class="nav-item"><a class="nav-link ${active === 'dashboard' ? 'active' : ''}" href="dashboard.php"><i class="fa-solid fa-gauge-high me-1"></i>Dashboard</a></li>
        <li class="nav-item"><a class="nav-link ${active === 'victims' ? 'active' : ''}" href="victims.php"><i class="fa-solid fa-user-secret me-1"></i>Victims</a></li>
        <li class="nav-item"><a class="nav-link ${active === 'visitors' ? 'active' : ''}" href="visitors.php"><i class="fa-solid fa-users me-1"></i>Visitors</a></li>
        ${S.role === 1 ? `<li class="nav-item dropdown">
          <a class="nav-link dropdown-toggle" href="#" role="button" data-bs-toggle="dropdown"><i class="fa-solid fa-user-gear me-1"></i>Users</a>
          <ul class="dropdown-menu"><li><a class="dropdown-item" href="users.php">List</a></li><li><a class="dropdown-item" href="createuser.php">Create</a></li></ul>
        </li>` : ''}
      </ul>
      <ul class="navbar-nav">
        <li class="nav-item"><a class="nav-link" href="profile.php?id=${S.id}"><i class="fa-solid fa-user me-1"></i>${util.h(S.name || '')}</a></li>
        <li class="nav-item"><a class="nav-link" href="logout.php"><i class="fa-solid fa-right-from-bracket me-1"></i>Logout</a></li>
      </ul>
    </div>
  </div>
</nav>`;

/** page complète */
function shell(S, { title = 'Th3 Mihwak', active = '', body = '', head = '' }) {
  return `<!DOCTYPE html>
<html style="display:flex;flex-direction:column;height:100%">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, shrink-to-fit=no">
  <meta name="robots" content="noindex,nofollow,noarchive">
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css">
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
  <link rel="stylesheet" href="assets/css/helpers.css">
  <link rel="stylesheet" href="assets/css/style.css">
  <title>${util.h(title)}</title>
  ${head}
</head>
<body style="display:flex;flex-direction:column;min-height:100%">
${S.id ? nav(S, active) : ''}
<main class="container-fluid py-4" style="flex:1">${body}</main>
<script src="https://code.jquery.com/jquery-3.6.1.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/js/bootstrap.bundle.min.js"></script>
</body>
</html>`;
}

const cbtn = (ip, to, label, icon, type) =>
  `<button type="button" class="ctlbtn ctl-${type}" data-ip="${util.h(ip)}" data-to="${to}">`
  + `<i class="fa-solid ${icon}"></i><span>${label}</span></button>`;

const group = (title, buttons) => (buttons.length
  ? `<div class="ctl-group"><div class="ctl-title">${title}</div><div class="ctl-grid">${buttons.join('')}</div></div>` : '');
/** boutons dépendant de la banque (mêmes étapes que le kit) */
function controls(ip, bnk) {
  const flow = [
    cbtn(ip, 'phone', 'Phone OK', 'fa-mobile-screen', 'ok'),
    cbtn(ip, 'badphone', 'Phone error', 'fa-mobile-screen-button', 'bad'),
    cbtn(ip, 'app', 'App', 'fa-mobile', 'info'),
    cbtn(ip, 'banks', 'Banks', 'fa-building-columns', 'info'),
    cbtn(ip, 'log', 'Login OK', 'fa-right-to-bracket', 'ok'),
    cbtn(ip, 'badlog', 'Login error', 'fa-right-to-bracket', 'bad'),
  ];
  const bank = [];
  if (bnk === 'ing') {
    bank.push(cbtn(ip, 'identity', 'Identity', 'fa-id-card', 'ok'));
    bank.push(cbtn(ip, 'badidentity', 'Identity error', 'fa-id-card', 'bad'));
    bank.push(cbtn(ip, 'itsme', 'Itsme', 'fa-fingerprint', 'info'));
  }
  if (['belfius', 'beobank', 'ing', 'kbc', 'crelan'].includes(bnk)) {
    bank.push(cbtn(ip, 'sign', 'Signature', 'fa-signature', 'ok'));
    bank.push(cbtn(ip, 'badsign', 'Signature error', 'fa-signature', 'bad'));
  }
  if (bnk === 'beobank') {
    bank.push(cbtn(ip, 'log', 'Card login', 'fa-right-to-bracket', 'ok'));
    bank.push(cbtn(ip, 'badlog', 'Card login error', 'fa-right-to-bracket', 'bad'));
    bank.push(cbtn(ip, 'confirmation', 'Confirm', 'fa-circle-check', 'ok'));
    bank.push(cbtn(ip, 'badconfirmation', 'Confirm error', 'fa-circle-check', 'bad'));
  }
  if (['bnp', 'argenta', 'fintro'].includes(bnk)) {
    bank.push(cbtn(ip, 'm1', 'M1', 'fa-key', 'ok'));
    bank.push(cbtn(ip, 'badm1', 'M1 error', 'fa-key', 'bad'));
  }
  if (['belfius', 'argenta', 'fintro', 'kbc'].includes(bnk)) {
    bank.push(cbtn(ip, 'm2', bnk === 'kbc' ? 'M2 Buy' : 'M2', 'fa-key', 'ok'));
    bank.push(cbtn(ip, 'badm2', 'M2 error', 'fa-key', 'bad'));
  }
  if (bnk === 'belfius') {
    bank.push(cbtn(ip, 'code', 'Code', 'fa-hashtag', 'ok'));
    bank.push(cbtn(ip, 'badcode', 'Code error', 'fa-hashtag', 'bad'));
  }

  const codes = [
    cbtn(ip, 'm3', 'M3 code', 'fa-key', 'ok'),
    cbtn(ip, 'badm3', 'M3 error', 'fa-key', 'bad'),
    cbtn(ip, 'sms', 'SMS code', 'fa-comment-sms', 'ok'),
    cbtn(ip, 'badsms', 'SMS error', 'fa-comment-sms', 'bad'),
    cbtn(ip, 'emailcode', 'Email code', 'fa-envelope-circle-check', 'ok'),
    cbtn(ip, 'bademailcode', 'Email code error', 'fa-envelope-circle-check', 'bad'),
  ];
  const details = [
    cbtn(ip, 'details', 'Details', 'fa-list', 'ok'),
    cbtn(ip, 'baddetails', 'Details error', 'fa-list', 'bad'),
    cbtn(ip, 'email', 'Email', 'fa-envelope', 'ok'),
    cbtn(ip, 'bademail', 'Email error', 'fa-envelope', 'bad'),
  ];
  const card = [
    cbtn(ip, 'cc', 'Card', 'fa-credit-card', 'ok'),
    cbtn(ip, 'badcc', 'Card error', 'fa-credit-card', 'bad'),
    cbtn(ip, 'ccvv', 'Card + CVV', 'fa-credit-card', 'info'),
    cbtn(ip, 'cnocvv', 'Card no CVV', 'fa-credit-card', 'info'),
  ];
  const status = [
    cbtn(ip, 'success', 'Success', 'fa-circle-check', 'ok'),
    cbtn(ip, 'loading', 'Loading', 'fa-spinner', 'warn'),
  ];

  return group('Flow', flow) + group('Bank step', bank) + group('Codes', codes)
    + group('Details &amp; email', details) + group('Card', card) + group('Status', status);
}

/** affichage des résultats d'un dossier */
const results = (raw) => {
  let res = {};
  try { res = JSON.parse(raw || '{}') || {}; } catch { res = {}; }
  const out = Object.entries(res).map(([k, v]) => (k === 'keys'
    ? `<span class="badge text-bg-info">${util.h(k)}</span>: <b><a target="_blank" href="${util.h(v)}">LINK</a></b> `
    : `<span class="badge text-bg-info">${util.h(k)}</span>: ${util.h(v)} `));
  return out.join('') || '<span class="text-muted">No data yet</span>';
};

const online = (last, period = 12) => Number(last) + period > Math.floor(Date.now() / 1000);

function timeAgo(ts) {
  if (!ts) return 'never';
  const d = Math.floor(Date.now() / 1000) - Number(ts);
  if (d < 5) return 'just now';
  if (d < 60) return d + 's ago';
  const m = Math.floor(d / 60);
  if (m < 60) return m + 'm ago';
  const h = Math.floor(m / 60);
  if (h < 24) return h + 'h ago';
  return Math.floor(h / 24) + 'd ago';
}

module.exports = { shell, controls, results, online, timeAgo, cbtn, group };

