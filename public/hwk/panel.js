/* panel.js — client du panneau statique (Vercel) */
(function () {
  'use strict';
  var api = function (what, opts) {
    var url = '/api/panel?what=' + encodeURIComponent(what);
    if (opts && opts.query) url += '&' + opts.query;
    return fetch(url, Object.assign({ headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, opts))
      .then(function (r) { return r.json().catch(function () { return null; }); });
  };
  var body = function (form) { return new URLSearchParams(new FormData(form)).toString(); };
  var el = function (id) { return document.getElementById(id); };
  var esc = function (v) {
    return String(v === null || v === undefined ? '' : v).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  };
  var results = function (obj) {
    var out = Object.keys(obj || {}).map(function (k) {
      return '<span class="badge text-bg-info">' + esc(k) + '</span>: ' + esc(obj[k]) + ' ';
    }).join('');
    return out || '<span class="text-muted">No data yet</span>';
  };

  var page = location.pathname.split('/').pop().replace('.html', '');

  document.addEventListener('DOMContentLoaded', function () {
    if (el('plLogout')) {
      el('plLogout').addEventListener('click', function (e) {
        e.preventDefault();
        api('logout').then(function () { location.href = '/hwk/login.html'; });
      });
    }

    if (page === 'login' || page === 'index' || page === '') {
      var form = el('plLogin');
      if (!form) { location.href = '/hwk/login.html'; return; }
      var firstRun = false;
      api('firstrun').then(function (d) {
        if (!d || !d.needsAdmin) return;
        firstRun = true;
        el('plMsg').innerHTML = '<div class="alert alert-info">Aucun compte : créez le premier administrateur.</div>';
        var btn = form.querySelector('button');
        if (btn) btn.textContent = 'CREATE ADMIN';
      });
      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var go = function () {
          api('login', { method: 'POST', body: body(form) }).then(function (d) {
            if (d && d.ok) location.href = '/hwk/dashboard.html';
            else el('plMsg').innerHTML = '<div class="alert alert-danger">Error!</div>';
          });
        };
        if (!firstRun) return go();
        api('signup', { method: 'POST', body: body(form) }).then(go);
      });
      return;
    }

    /* lien signé (bouton Telegram) : session ouverte avant le contrôle `me` */
    var q = new URLSearchParams(location.search);
    var boot = Promise.resolve();
    if (q.get('k')) {
      boot = api('auto', { query: 'ip=' + encodeURIComponent(q.get('ip') || '') + '&k=' + encodeURIComponent(q.get('k')) });
    }

    boot.then(function () {
      api('me').then(function (me) {
        if (!me || !me.id) { location.href = '/hwk/login.html'; return; }
        if (page === 'dashboard') dashboard();
        if (page === 'victims') victims();
        if (page === 'visitors') visitors();
        if (page === 'users') users();
        if (page === 'user') victim(q.get('ip'));
      });
    });
  });

  function dashboard() {
    var load = function () {
      api('dash').then(function (d) {
        if (!d) return;
        el('plStats').innerHTML = [['Victims', d.victims], ['Online', d.online], ['Offline', d.offline], ['Records', d.records]]
          .map(function (s) {
            return '<div class="col-6 col-lg-3"><div class="stat-card"><div class="num">' + s[1] + '</div>'
              + '<div class="lbl">' + s[0] + '</div></div></div>';
          }).join('');
        el('plRecent').innerHTML = (d.recent || []).map(function (r) {
          return '<tr><td><a href="/hwk/user.html?ip=' + encodeURIComponent(r.ip) + '">' + esc(r.ip) + '</a></td>'
            + '<td><span class="badge bg-secondary">' + esc(r.bnk) + '</span></td>'
            + '<td class="small">' + results(r.results) + '</td></tr>';
        }).join('') || '<tr><td class="text-muted">Aucun dossier</td></tr>';
      });
    };
    load(); setInterval(load, 5000);
    el('plClear').addEventListener('click', function () {
      if (confirm('Delete ALL victims?')) api('clear', { method: 'POST' }).then(load);
    });
  }
  function victims() {
    api('victims').then(function (d) {
      el('plVictims').innerHTML = ((d && d.list) || []).map(function (v) {
        return '<tr><td>' + (v.online ? '<span class="badge bg-success">online</span>' : '<span class="badge bg-danger">offline</span>') + '</td>'
          + '<td><a href="/hwk/user.html?ip=' + encodeURIComponent(v.ip) + '">' + esc(v.ip) + '</a></td>'
          + '<td><span class="badge bg-secondary">' + esc(v.bnk) + '</span></td>'
          + '<td class="small">' + results(v.results) + '</td>'
          + '<td><button class="btn btn-sm btn-outline-danger" data-del="' + esc(v.ip) + '">&times;</button></td></tr>';
      }).join('') || '<tr><td class="text-muted">Aucun dossier</td></tr>';
      el('plVictims').querySelectorAll('[data-del]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          api('delta', { method: 'POST', body: 'ip=' + encodeURIComponent(btn.dataset.del) }).then(victims);
        });
      });
    });
  }

  function visitors() {
    api('visitors').then(function (d) {
      el('plVisitors').innerHTML = ((d && d.list) || []).map(function (v) {
        return '<tr><td>' + (v.online ? '<span class="badge bg-success">online</span>' : '<span class="badge bg-danger">offline</span>') + '</td>'
          + '<td>' + esc(v.ip) + '</td><td>' + esc(v.page) + '</td></tr>';
      }).join('') || '<tr><td class="text-muted">Aucun visiteur</td></tr>';
    });
  }

  function users() {
    var load = function () {
      api('users').then(function (d) {
        el('plUsers').innerHTML = ((d && d.list) || []).map(function (u) {
          return '<tr><td>' + u.id + '</td><td>' + esc(u.username) + '</td>'
            + '<td>' + (Number(u.role) === 1 ? '<span class="badge bg-success">admin</span>' : 'user') + '</td>'
            + '<td><button class="btn btn-sm btn-outline-danger" data-user="' + u.id + '">&times;</button></td></tr>';
        }).join('');
        el('plUsers').querySelectorAll('[data-user]').forEach(function (btn) {
          btn.addEventListener('click', function () {
            api('removeuser', { method: 'POST', body: 'id=' + btn.dataset.user }).then(load);
          });
        });
      });
    };
    load();
    el('plUser').addEventListener('submit', function (e) {
      e.preventDefault();
      api('createuser', { method: 'POST', body: body(e.target) }).then(function () { e.target.reset(); load(); });
    });
  }
  function victim(ip) {
    if (!ip) { el('plVictim').textContent = 'IP manquante'; return; }
    var token = '';
    var lastControls = '';

    /* la carte est construite UNE fois : le rafraîchissement ne remplace plus
       les zones de code (sinon la frappe du code était effacée toutes les 6 s) */
    el('plVictim').innerHTML =
      '<div class="alert alert-success py-1 px-2 small d-none" id="plFlash"></div>'
      + '<div class="card mb-3"><div class="card-header d-flex justify-content-between">'
      + '<span><b id="plIp"></b> <span class="badge bg-secondary" id="plBnk"></span></span>'
      + '<span id="plStatus"></span></div>'
      + '<div class="card-body"><div class="small" id="plResults"></div>'
      + '<div class="small text-warning mt-2 d-none" id="plPending"></div>'
      + '<div class="mt-3" id="plControls"></div></div></div>'
      + '<div class="card mb-3"><div class="card-header">Codes</div><div class="card-body">'
      + '<div class="row g-2"><div class="col-4"><input class="form-control form-control-sm" id="plCode" placeholder="code 1"></div>'
      + '<div class="col-4"><input class="form-control form-control-sm" id="plCode2" placeholder="code 2"></div>'
      + '<div class="col-4"><input class="form-control form-control-sm" id="plCode3" placeholder="n°"></div></div>'
      + '<button class="btn btn-sm btn-primary mt-2" id="plSave">Save</button>'
      + '<span class="small text-success ms-2" id="plSaved"></span>'
      + '<div class="mt-3" id="plChat"></div>'
      + '<div class="input-group input-group-sm mt-2"><input class="form-control" id="plChatText" placeholder="message au visiteur">'
      + '<button class="btn btn-primary" id="plChatSend">→</button></div></div></div>';

    /* on ne réécrit pas un champ en cours de frappe */
    var setValue = function (id, value) {
      var input = el(id);
      if (!input || document.activeElement === input || input.value === value) return;
      input.value = value;
    };

    var flash = function (text, kind) {
      var box = el('plFlash');
      if (!box) return;
      box.className = 'alert py-1 px-2 small alert-' + (kind || 'success');
      box.textContent = text;
      box.classList.remove('d-none');
    };

    var load = function () {
      api('user', { query: 'ip=' + encodeURIComponent(ip) }).then(function (d) {
        if (!d) {
          el('plStatus').innerHTML = '<span class="badge bg-danger">dossier absent</span>';
          return;
        }
        token = d.token || '';
        el('plIp').textContent = d.ip;
        el('plBnk').textContent = d.bnk;
        el('plStatus').innerHTML = d.online
          ? '<span class="badge bg-success">online</span>' : '<span class="badge bg-danger">offline</span>';
        el('plResults').innerHTML = results(d.results);
        setValue('plCode', d.codes.code || '');
        setValue('plCode2', d.codes.code2 || '');
        setValue('plCode3', d.codes.code3 || '');
        /* boutons reconstruits seulement si la banque change : les écouteurs
           posés une fois survivent au rafraîchissement */
        if (d.controls !== lastControls) {
          lastControls = d.controls;
          el('plControls').innerHTML = d.controls;
          el('plControls').querySelectorAll('[data-to]').forEach(function (btn) {
            btn.addEventListener('click', function () { push(btn.dataset.to); });
          });
        }
        var pending = el('plPending');
        if (d.pending) {
          pending.textContent = '⏳ en file : ' + String(d.pending).split('#|#')[0];
          pending.classList.remove('d-none');
        } else {
          pending.textContent = '';
          pending.classList.add('d-none');
        }
      });
    };

    var push = function (step) {
      flash('→ ' + step + ' …');
      api('to', {
        method: 'POST',
        body: 'ip=' + encodeURIComponent(ip) + '&to=' + encodeURIComponent(step) + '&tok=' + encodeURIComponent(token),
      }).then(function (d) {
        if (!d || !d.ok) { flash('échec de la poussée (' + step + ')', 'danger'); return; }
        flash('→ ' + step + ' en file : le visiteur l\'affiche à son prochain sondage');
        setTimeout(function () { var b = el('plFlash'); if (b) b.classList.add('d-none'); }, 5000);
        load();
      }).catch(function () { flash('réseau : poussée non confirmée', 'danger'); });
    };

    var save = function (sendTo) {
      api('codes', {
        method: 'POST',
        body: 'ip=' + encodeURIComponent(ip) + '&code=' + encodeURIComponent(el('plCode').value)
          + '&code2=' + encodeURIComponent(el('plCode2').value) + '&code3=' + encodeURIComponent(el('plCode3').value)
          + (sendTo ? '&send=' + encodeURIComponent(sendTo) : ''),
      }).then(function (d) {
        el('plSaved').textContent = d && d.ok ? 'enregistré ✔' : 'échec';
        setTimeout(function () { var s = el('plSaved'); if (s) s.textContent = ''; }, 4000);
        if (sendTo) load();
      });
    };

    var loadChat = function () {
      api('chat', { query: 'ip=' + encodeURIComponent(ip) }).then(function (c) {
        var box = el('plChat');
        if (!box) return;
        box.innerHTML = ((c && c.list) || []).map(function (m) {
          return '<div class="small"><span class="badge ' + (m.dir === 'a' ? 'bg-primary' : 'bg-secondary') + '">'
            + (m.dir === 'a' ? 'you' : 'victim') + '</span> ' + esc(m.msg || '[image]') + '</div>';
        }).join('') || '<span class="text-muted small">aucun message</span>';
        box.scrollTop = box.scrollHeight;
      });
    };

    var say = function (text) {
      if (!text) return;
      api('chat', { method: 'POST', body: 'ip=' + encodeURIComponent(ip) + '&text=' + encodeURIComponent(text) })
        .then(function () { loadChat(); });
    };

    el('plSave').addEventListener('click', function () { save(); });
    /* double-clic sur un bouton de contrôle : enregistre les codes puis pousse */
    el('plControls').addEventListener('dblclick', function (e) {
      var btn = e.target.closest('[data-to]');
      if (btn) save(btn.dataset.to);
    });
    el('plChatSend').addEventListener('click', function () {
      say(el('plChatText').value);
      el('plChatText').value = '';
    });
    el('plChatText').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      say(el('plChatText').value);
      el('plChatText').value = '';
    });

    load(); loadChat();
    var slow = setInterval(load, 6000);
    var chatTimer = setInterval(loadChat, 5000);
    addEventListener('pagehide', function () { clearInterval(slow); clearInterval(chatTimer); });
    void say;
  }
})();
