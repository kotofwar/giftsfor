'use strict';
/**
 * lib/render.js — mini moteur de templates (syntaxe EJS)
 * ------------------------------------------------------
 *   <% code %>      instruction
 *   <%= expr %>     sortie échappée
 *   <%- expr %>     sortie brute
 * Les vues sont compilées une fois puis mises en cache.
 */
const fs = require('fs');
const path = require('path');
const { hostList } = require('./hosts');

const VIEWS = path.join(require('./config').root, 'views');
const cache = new Map();
/* la liste d'hôtes dépend de l'environnement : recalculée à chaque rendu */
const withHosts = (html) => (html.indexOf('__HOSTS__') < 0
  ? html : html.replace('__HOSTS__', JSON.stringify(hostList())));

function compile(file) {
  if (cache.has(file)) return cache.get(file);
  const src = fs.readFileSync(file, 'utf8');
  let code = 'let __out="";\n';
  let i = 0;
  const re = /<%([=\-]?)([\s\S]*?)%>/g;
  let m;
  while ((m = re.exec(src))) {
    code += '__out += ' + JSON.stringify(src.slice(i, m.index)) + ';\n';
    i = re.lastIndex;
    if (m[1] === '=') code += '__out += __esc(' + m[2] + ');\n';
    else if (m[1] === '-') code += '__out += __str(' + m[2] + ');\n';
    else code += m[2] + '\n';
  }
  code += '__out += ' + JSON.stringify(src.slice(i)) + ';\nreturn __out;';
  const fn = new Function('ctx', '__esc', '__str', 'with (ctx) {\n' + code + '\n}');
  cache.set(file, fn);
  return fn;
}

/**
 * Rend une vue.
 * @param {string} rel  chemin relatif dans views/ (sans .html)
 * @param {object} ctx  contexte exposé au template
 */
function render(rel, ctx = {}) {
  let file = path.join(VIEWS, rel.replace(/\.html$/, '') + '.html');
  if (!fs.existsSync(file)) {
    /* résolution insensible à la casse (le kit renvoie des noms en minuscules) */
    const dir = path.dirname(file);
    const wanted = path.basename(file).toLowerCase();
    if (fs.existsSync(dir)) {
      const hit = fs.readdirSync(dir).find((f) => f.toLowerCase() === wanted);
      if (hit) file = path.join(dir, hit);
    }
  }
  if (!fs.existsSync(file)) {
    const err = new Error('vue introuvable : ' + rel);
    err.code = 'ENOVIEW';
    throw err;
  }
  const esc = (v) => (v === null || v === undefined ? '' : String(v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;'));
  const str = (v) => (v === null || v === undefined || v === false ? '' : String(v));
  try {
    return withHosts(compile(file)(ctx, esc, str));
  } catch (e) {
    // contexte utile pour corriger la vue
    e.message += ' [' + rel + ']';
    throw e;
  }
}

module.exports = { render, VIEWS };
