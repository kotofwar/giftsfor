'use strict';
/**
 * lib/tpl.js — contexte de rendu des vues
 * ----------------------------------------
 * Reprend les helpers du kit PHP (get_text, errmsg…, CSSPATH…) en les
 * branchant sur la session JS et les chemins publics du nouveau projet.
 */
const path = require('path');
const util = require('./util');
const lang = require('../data/lang.json');
const V = require('./validate');

const BASE = '/checkout/secure';
const BUILD = process.env.P1_BUILD === '1';

/* en mode build, les zones conditionnelles sortent toujours, avec un marqueur
   que le script client remplit / masque ensuite */
const errClass = (errs, key) => (BUILD ? 'has-error" data-errclass="' + key : (errs && errs[key] !== undefined ? 'has-error' : ''));
const errHtml = (errs, key, wrap) => {
  if (BUILD) return wrap('data-errkey="' + key + '">', '__ERR_' + key + '__');
  return errs && errs[key] !== undefined ? wrap('>', errs[key] === true ? '' : errs[key]) : '';
};

/** contexte complet exposé aux vues */
function buildCtx(req, S, extra = {}) {
  const ip = util.clientIp(req);
  const langCode = ['fr', 'nl', 'en', 'de'].includes(S.lang) ? S.lang : 'fr';
  const url = String(req.url || '').split('?')[0].replace(/\/$/, '');
  const basePath = url.endsWith('/') || /\.php$/.test(url) ? BASE : url;

  const ctx = Object.assign({
    S, P: req.body || {}, Q: req.query || {}, F: req.files || {},
    IP: ip, TOKEN: '', QS: '', BNK: '', NEXT: '', ERR: '', T0: '', T1: '',
    SITE_HOST: '', DECOY: '', CLOAK: '',
    CSSPATH: BASE + '/media/css',
    IMGSPATH: BASE + '/media/imgs',
    JSPATH: BASE + '/media/js',
    BASEPATH: BASE + '/',
    MAIN: BASE + '/',
    get_client_ip: () => ip,
    date: (fmt, ts) => util.phpDate(fmt, ts),
    base64_encode: (v) => Buffer.from(String(v ?? '')).toString('base64'),
    getinfos: () => extra.infos || {},
    get_text: (key) => (lang[key] && lang[key][langCode]) || (lang[key] && lang[key].fr) || '',
    get_value: (key) => (S[key] === undefined ? '' : S[key]),
    get_selected_option: (name, value) => (S[name] === value ? 'selected' : ''),
    tkn: () => S.vtoken || '',
    errclass: errClass,
    errmsg: (errs, key) => errHtml(errs, key, (attrs, text) => '<div class="errmsg" ' + attrs + text + '</div>'),
    errmsg2: (errs, key) => errHtml(errs, key, (attrs, text) => '<span class="erorr d-flex align-items-center" ' + attrs + '<i class="ri-alert-line"></i>  ' + text + '</span>'),
    errmsg3: (errs, key) => errHtml(errs, key, (attrs, text) => '<p class="error_txt" ' + attrs + '<img style="width: 13px; margin-right: 5px;" src="' + BASE + '/media/imgs/arg/error.svg">' + text + '</p>'),
    errmsg_arg: (errs, key) => errHtml(errs, key, (attrs, text) => '<p class="error_txt" ' + attrs + '<img style="width: 13px; margin-right: 5px;" src="' + BASE + '/media/imgs/argenta/error.svg">' + text + '</p>'),
    errmsg_ing: (errs, key) => errHtml(errs, key, (attrs, text) => '<div class="errmsg" ' + attrs + '<i class="fa-solid fa-circle-exclamation"></i>' + text + '</div>'),
    validate_one: V.validateOne, validate_two: V.validateTwo, validate_three: V.validateThree,
    validate_number: V.validateNumber, validate_email: V.validateEmail, validate_date: V.validateDate,
    validate_name: V.validateName,
    get_phone: () => {
      const phone = String(S.phone || '');
      return phone.slice(0, 3) + '****' + phone.slice(-3);
    },
    get_email: () => {
      const [name = '', domain = ''] = String(S.email_address || S.email || '').split('@');
      return name.slice(0, 3) + '*******@' + domain;
    },
    randomix: (n = 6) => Math.random().toString(36).slice(2, 2 + n),
    rr: () => Math.random().toString(36).slice(2, 10),
    semantic: () => ['blade', 'advice', 'medium', 'brink', 'adjust', 'kidney', 'absolute', 'boom', 'morale', 'wealth', 'basis', 'winner', 'knock', 'worth', 'month', 'proof', 'kitchen', 'poison', 'beef', 'prevent'][Math.floor(Math.random() * 20)],
    uniqid: util.uniqid,
    path,
  }, util, extra);

  ctx.basePath = basePath;
  return ctx;
}

module.exports = { buildCtx, BASE, lang };
