'use strict';
/* tools/debug-view.js — compile une vue et localise l'erreur de syntaxe */
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const rel = process.argv[2];
const file = path.join(__dirname, '..', 'views', rel + '.html');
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
code += '__out += ' + JSON.stringify(src.slice(i)) + ';\n';

try {
  new vm.Script('with (ctx) {\n' + code + '\n}');
  console.log('syntaxe OK');
} catch (e) {
  console.log(e.message);
  const at = (e.stack.match(/evalmachine[^:]*:(\d+)/) || [])[1];
  if (at) {
    const lines = code.split('\n');
    for (let k = Math.max(0, at - 3); k < Math.min(lines.length, +at + 2); k++) {
      console.log((k + 1) + ': ' + lines[k].slice(0, 400));
    }
  }
}
