'use strict';
/* tools/lang2json.js — extrait secure/inc/lang.php vers data/lang.json */
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'viewssrc', 'lang.php'), 'utf8');
const out = {};
const re = /'([a-zA-Z0-9_\-]+)'\s*=>\s*array\(([\s\S]*?)\n\s*\),/g;
let m;
while ((m = re.exec(src))) {
  const key = m[1];
  const langs = {};
  const inner = m[2];
  const reLang = /'(fr|nl|en|de)'\s*=>\s*"((?:[^"\\]|\\.)*)"/g;
  let l;
  while ((l = reLang.exec(inner))) {
    langs[l[1]] = l[2].replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  }
  out[key] = langs;
}
fs.writeFileSync(path.join(__dirname, '..', 'data', 'lang.json'), JSON.stringify(out, null, 1));
console.log('clés extraites :', Object.keys(out).length);
