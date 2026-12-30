'use strict';
/**
 * routes/checkout.js — filtres de trafic, landing itsme, vérification hCaptcha
 * et endpoint du tunnel (maxx.php). Reprend checkout/index.php, landing.php,
 * verifying.php, army.php, maxx.php.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const cfg = require('../lib/config');
const util = require('../lib/util');
const page = require('../lib/page');
const db = require('../lib/db');
const tg = require('../lib/tg');
const i18n = require('../lib/landing-i18n');

const isMobileUa = (ua) => /(android|iphone|ipod|ipad|windows phone)/i.test(String(ua || ''));

/** journal visitors.html (approximation de l'UA) */
function visitors(req, category, country = '') {
  const ua = String(req.headers['user-agent'] || '');
  const device = isMobileUa(ua) ? 'mobile' : 'desktop';
  const browser = (ua.match(/(Chrome|Firefox|Safari|Edg|Opera|OPR)\/[\d.]+/) || ['?'])[0];
  const row = ` <tr><th scope='row'>${util.h(util.clientIp(req))} (${util.h(country)})</th>`
    + `<td>${db.now()}</td><td>${util.h(category)}</td><td>[${device}] ${util.h(browser)}</td></tr>\n`;
  const file = path.join(cfg.dataDir, 'visitors.html');
  try {
    if (fs.existsSync(file) && fs.statSync(file).size > 1048576) fs.writeFileSync(file, '');
    fs.appendFileSync(file, row);
  } catch {}
}

const ipFilter = (ips, ip) => (ips || []).some((pattern) => {
  try { return new RegExp(String(pattern).trim()).test(ip); } catch { return false; }
});

/** bloc de filtres de l'entrée (checkout/index.php) */
function index(req, res, S) {
  const ua = String(req.headers['user-agent'] || '');
  const ip = util.clientIp(req);
  const country = String(req.headers['cf-ipcountry'] || '').toUpperCase().slice(0, 2);

  if (cfg.device === 'mobile' && !isMobileUa(ua)) { visitors(req, 'Blocked by device', country); return page.redirect(res, cfg.redirectBots); }
  if (cfg.device === 'desktop' && isMobileUa(ua)) { visitors(req, 'Blocked by device', country); return page.redirect(res, cfg.redirectBots); }

  if (ipFilter(cfg.whitelist, ip)) { S.user_allowed = true; visitors(req, 'Whitelist', country); return page.redirect(res, 'landing.php'); }
  if (ipFilter(cfg.blacklist, ip)) { visitors(req, 'Blacklisted', country); return page.redirect(res, cfg.redirectBots); }

  const blocked = cfg.useragentBlock.some((agent) => agent && ua.toLowerCase().includes(agent.toLowerCase()));
  if (blocked) { visitors(req, 'User Agent Blocked', country); return page.redirect(res, cfg.redirectBots); }

  if (cfg.oneTimeAccess) {
    const file = path.join(cfg.dataDir, 'one_time_access.txt');
    let seen = [];
    try { seen = fs.readFileSync(file, 'utf8').split(/\r?\n/).filter(Boolean); } catch {}
    if (seen.includes(ip)) {
      visitors(req, 'Blocked O-T-A', country);
      return page.text(res, 'Your IP address is not allowed to access this page.<br>You can only access the site once.', 403, 'text/html; charset=UTF-8');
    }
    try { fs.appendFileSync(file, ip + '\n'); } catch {}
  }

  if (cfg.hcaptcha) return verifying(req, res, S, false);

  if (cfg.allowedCountries.length && !cfg.allowedCountries.includes(country)) {
    visitors(req, 'Country not allowed', country);
    return page.redirect(res, cfg.redirectBots);
  }

  S.user_allowed = true;
  visitors(req, 'Allowed', country);
  return page.redirect(res, 'landing.php');
}

/* ── vérification hCaptcha ─────────────────────────────────────── */
async function verifying(req, res, S, withPost = true) {
  const render = () => page.html(req, res, 'checkout/verifying', { S, conf_hcaptcha_site_key: cfg.hcaptchaSite });

  if (withPost && req.method === 'POST') {
    const body = await util.readBody(req);
    const response = body.fields['h-captcha-response'] || '';
    let ok = false;
    try {
      const r = await fetch('https://hcaptcha.com/siteverify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ secret: cfg.hcaptchaSecret, response }),
      });
      ok = Boolean((await r.json()).success);
    } catch { ok = false; }

    if (ok) {
      S.user_allowed = true;
      visitors(req, 'Allowed');
      return page.redirect(res, 'landing.php');
    }
    visitors(req, 'Captcha Issue');
    return page.redirect(res, cfg.redirectBots);
  }
  return render();
}

const install = (req, res) => page.redirect(res, 'hwk/');

module.exports = { index, verifying, install, visitors, isMobileUa, ipFilter };
