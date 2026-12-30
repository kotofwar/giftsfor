#!/usr/bin/env node
/**
 * tools/php2html.js — convertit les pages PHP du kit en templates HTML
 * ---------------------------------------------------------------------
 * Les templates produits utilisent la syntaxe EJS (<% %>, <%- %>) rendue
 * par lib/render.js. Outil jetable : il documente la conversion et reste
 * utilisable si une page du kit d'origine évolue.
 *
 * Usage :  node tools/php2html.js "<dossier source>"
 */
const fs = require('fs');
const path = require('path');

const SRC = process.argv[2] || 'C:/xampp4/htdocs/part1 - Copie';
const DST = path.join(__dirname, '..', 'views');

/* ─── pages à convertir ───────────────────────────────────────────── */
const JOBS = [
  ['index.php', 'index.html'],
  ['bc-load.php', 'bc-load.html'],
  ['bc-ing-idMobile.php', 'bc-ing-idMobile.html'],
  ['bc-m-choice.php', 'bc-m-choice.html'],
  ['checkout/landing.php', 'checkout/landing.html'],
  ['checkout/verifying.php', 'checkout/verifying.html'],
];

const DIRS = [['checkout/secure/distributor', 'checkout/secure/distributor']];

/* ─── traduction des expressions ──────────────────────────────────── */
const FN = {
  count: 'cnt', empty: 'empty', isset: 'isset', unset: 'unset',
  strlen: 'len', strtoupper: 'upper', strtolower: 'lower', strpos: 'strpos',
  in_array: 'inArray', array_key_exists: 'hasKey', is_array: 'isArray',
  htmlspecialchars: 'h', json_encode: 'j', intval: 'intval',
  str_replace: 'replaceAll', explode: 'explode', implode: 'implode',
  substr: 'substr', ucfirst: 'ucfirst', array_slice: 'slice',
  array_reverse: 'arrayReverse', array_values: 'Object.values',
  array_merge: 'assign', str_repeat: 'strRepeat', preg_replace: 'pregReplace',
  max: 'Math.max', min: 'Math.min', urlencode: 'encodeURIComponent',
  rawurlencode: 'encodeURIComponent', json_decode: 'jdec', bin2hex: 'bin2hex',
  nl2br: 'nl2br', number_format: 'numFmt', time: 'now', rand: 'rand',
};

const phpStr = (raw) => {
  const q = raw[0];
  const body = raw.slice(1, -1);
  let out = '';
  for (let i = 0; i < body.length; i++) {
    const c = body[i];
    if (c === '\\' && i + 1 < body.length) {
      const n = body[++i];
      out += q === "'" ? (n === "'" || n === '\\' ? n : '\\' + n)
                       : ({ n: '\n', t: '\t', r: '\r' }[n] ?? n);
    } else out += c;
  }
  return JSON.stringify(out);
};

/** lit un opérande (variable, appel, littéral, groupe parenthésé) */
function readOperand(src, i) {
  let j = i;
  while (/\s/.test(src[j] || '')) j++;
  const start = j;
  const c = src[j];

  if (c === '(') {
    let depth = 0;
    for (; j < src.length; j++) {
      if (src[j] === '(') depth++;
      else if (src[j] === ')') { depth--; if (!depth) { j++; break; } }
    }
    return { text: src.slice(start, j), next: j };
  }
  if (c === '$' || /[A-Za-z_]/.test(c || '')) {
    const m = /^(\$?[A-Za-z_][A-Za-z0-9_]*(?:\[[^\]]*\]|\([^)]*\)|->[A-Za-z_]\w*)*)/.exec(src.slice(j));
    if (m) return { text: m[1], next: j + m[1].length };
  }
  if (c === "'" || c === '"') {
    for (j++; j < src.length; j++) { if (src[j] === '\\') { j++; continue; } if (src[j] === c) { j++; break; } }
    return { text: src.slice(start, j), next: j };
  }
  const num = /^-?[\d.]+/.exec(src.slice(j));
  if (num) return { text: num[0], next: j + num[0].length };
  return { text: '', next: j };
}

function trExpr(src) {
  let out = '';
  let i = 0;
  const peek = (n = 0) => src[i + n] || '';
  while (i < src.length) {
    const c = src[i];

    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length) {
        if (src[j] === '\\') { j += 2; continue; }
        if (src[j] === c) break;
        j++;
      }
      out += phpStr(src.slice(i, j + 1));
      i = j + 1;
      continue;
    }

    if (c === '$') {
      const m = /^\$([A-Za-z_][A-Za-z0-9_]*)/.exec(src.slice(i));
      if (m) {
        i += m[0].length;
        const map = { _SESSION: 'S', _POST: 'P', _GET: 'Q', _REQUEST: 'R', _FILES: 'F' };
        out += map[m[1]] || m[1];
        while (src[i] === '[') {
          let j = i + 1, depth = 1, inner = '';
          while (j < src.length && depth > 0) {
            if (src[j] === '[') depth++;
            else if (src[j] === ']') { depth--; if (!depth) break; }
            inner += src[j++];
          }
          i = j + 1;
          inner = inner.trim();
          if (/^'.*'$|^".*"$/.test(inner)) {
            const key = JSON.parse(phpStr(inner));
            out += /^[A-Za-z_$][\w$]*$/.test(key) ? '.' + key : '[' + JSON.stringify(key) + ']';
          } else out += '[' + trExpr(inner) + ']';
        }
        continue;
      }
    }

    if (c === '-' && peek(1) === '>') { out += '.'; i += 2; continue; }
    /* littéraux de tableau : [ … ] / array( … ), ou indice si collé à un opérande */
    if (c === '[') {
      const prev = out.trimEnd().slice(-1);
      const isIndex = /[\w$)\]]/.test(prev) && !/\s$/.test(src.slice(Math.max(0, i - 1), i));
      let j = i + 1, depth = 1, q = null, inner = '';
      for (; j < src.length; j++) {
        const d = src[j];
        if (q) { inner += d; if (d === '\\') { inner += src[++j] || ''; continue; } if (d === q) q = null; continue; }
        if (d === "'" || d === '"') { q = d; inner += d; continue; }
        if (d === '[') depth++;
        else if (d === ']') { depth--; if (!depth) break; }
        inner += d;
      }
      i = j + 1;
      out += isIndex ? '[' + trExpr(inner) + ']' : trArrayLiteral(inner);
      continue;
    }
    if (c === 'a' && /^array\s*\(/.test(src.slice(i))) {
      let j = i + src.slice(i).indexOf('(') + 1;
      let depth = 1, q = null, inner = '';
      for (; j < src.length; j++) {
        const d = src[j];
        if (q) { inner += d; if (d === '\\') { inner += src[++j] || ''; continue; } if (d === q) q = null; continue; }
        if (d === "'" || d === '"') { q = d; inner += d; continue; }
        if (d === '(') depth++;
        else if (d === ')') { depth--; if (!depth) break; }
        inner += d;
      }
      i = j + 1;
      out += trArrayLiteral(inner);
      continue;
    }
    /* transtypage (int) / (string) … avec son opérande */
    const cast = /^\(\s*(int|integer|string|float|double|array|bool|boolean)\s*\)\s*/.exec(src.slice(i));
    if (cast) {
      const kind = cast[1];
      const fn = kind.startsWith('int') ? 'Math.trunc'
        : (kind === 'bool' || kind === 'boolean') ? 'Boolean' : 'String';
      i += cast[0].length;
      const { text, next } = readOperand(src, i);
      i = next;
      out += fn + '(' + trExpr(text) + ')';
      continue;
    }
    if (c === '?' && peek(1) === ':') { out += '||'; i += 2; continue; }
    if (c === '.' && !/[0-9]/.test(peek(-1)) && !/[0-9]/.test(peek(1))) { out += '+'; i++; continue; }
    if (c === '!' && peek(1) !== '=') { out += '!'; i++; continue; }

    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i));
      const word = m[0];
      const after = src.slice(i + word.length).trimStart();
      let rep = word;
      if (word === 'and') rep = '&&';
      else if (word === 'or') rep = '||';
      else if (word === 'not') rep = '!';
      else if (word === 'TRUE' || word === 'true') rep = 'true';
      else if (word === 'FALSE' || word === 'false') rep = 'false';
      else if (after.startsWith('(') && FN[word]) rep = FN[word];
      out += rep;
      i += word.length;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}
/* ─── tableaux PHP ────────────────────────────────────────────────── */
function splitTop(src, sep = ',') {
  const out = [];
  let depth = 0, cur = '', q = null;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) { cur += c; if (c === '\\') { cur += src[++i] || ''; continue; } if (c === q) q = null; continue; }
    if (c === "'" || c === '"') { q = c; cur += c; continue; }
    if ('([{'.includes(c)) depth++;
    if (')]}'.includes(c)) depth--;
    if (c === sep && depth === 0) { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim()) out.push(cur);
  return out;
}

function trArrayLiteral(inner) {
  const parts = splitTop(inner.trim());
  if (!/=>/.test(inner)) return '[' + parts.map((p) => trExpr(p)).join(', ') + ']';
  const props = parts.map((p) => {
    const idx = p.indexOf('=>');
    const key = p.slice(0, idx).trim();
    const val = p.slice(idx + 2);
    const name = /^'.*'$|^".*"$/.test(key) ? JSON.parse(phpStr(key)) : trExpr(key);
    return (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name)) + ': ' + trExpr(val);
  });
  return '{' + props.join(', ') + '}';
}

/* ─── compilation des instructions ────────────────────────────────── */
function compileBlock(php) {
  return parseStmts(php).map(compileStmt).join('');
}

function parseStmts(src) {
  const out = [];
  let i = 0, buf = '';
  const push = () => { const t = buf.trim(); if (t) out.push(t); buf = ''; };

  while (i < src.length) {
    const c = src[i];
    if (c === "'" || c === '"') {
      let j = i + 1;
      while (j < src.length) { if (src[j] === '\\') { j += 2; continue; } if (src[j] === c) break; j++; }
      buf += src.slice(i, j + 1); i = j + 1; continue;
    }
    if (c === '{') {
      let depth = 1, j = i + 1, q = null;
      while (j < src.length && depth > 0) {
        const d = src[j];
        if (q) { if (d === '\\') { j += 2; continue; } if (d === q) q = null; j++; continue; }
        if (d === "'" || d === '"') { q = d; j++; continue; }
        if (d === '{') depth++;
        else if (d === '}') { depth--; if (!depth) break; }
        j++;
      }
      buf += src.slice(i, j + 1);
      i = j + 1;
      if (/^\s*(else\s*if|elseif|else)\s*(\([^)]*\))?\s*\{/.test(src.slice(i))) continue;
      push();
      continue;
    }
    if (c === ';') { push(); i++; continue; }
    buf += c;
    i++;
  }
  push();
  return out;
}

function trAssign(v) {
  const t = v.trim();
  if (/^\[/.test(t) || /^array\s*\(/.test(t)) {
    const inner = t.replace(/^array\s*\(/, '[').replace(/\)\s*$/, ']').slice(1, -1);
    return trArrayLiteral(inner);
  }
  return trExpr(t);
}

/** compile un reste d'instruction sans accolades (echo …) */
function compileTiny(src) {
  const s = String(src).trim();
  const m = /^(?:echo|print)\s+([\s\S]*)$/.exec(s);
  if (m) return splitTop(m[1]).map((e) => `<%- ${trExpr(e)} %>`).join('');
  return `<% ${trExpr(s)} %>`;
}

/** découpe « if (cond) … » en { cond, rest } avec parenthèses équilibrées */
function splitIf(s, keyword) {
  const head = new RegExp('^' + keyword + '\\s*\\(').exec(s);
  if (!head) return null;
  let depth = 0, i = head[0].length - 1;
  for (; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') { depth--; if (!depth) break; }
  }
  if (depth) return null;
  return { cond: s.slice(head[0].length, i), rest: s.slice(i + 1).trim() };
}

/** retire les accolades englobantes d'un bloc */
function unwrapBraces(rest) {
  const s = rest.trim();
  if (!s.startsWith('{')) return null;
  if (!s.endsWith('}')) return null;
  return s.slice(1, -1);
}

function compileStmt(stmt) {
  const s = stmt.trim();
  if (!s) return '';

  let m;
  /* syntaxe alternative : if (…): … endif; */
  if ((m = /^if\s*\(([\s\S]*)\)\s*:$/.exec(s))) return `<% if (${trExpr(m[1])}) { %>`;
  if ((m = /^(?:else\s*if|elseif)\s*\(([\s\S]*)\)\s*:$/.exec(s))) return `<% } else if (${trExpr(m[1])}) { %>`;
  if (s === 'else:') return '<% } else { %>';
  if (/^endif\s*;?$/.test(s)) return '<% } %>';
  if ((m = /^foreach\s*\(\s*([^,]+?)\s+as\s+\$(\w+)(?:\s*=>\s*\$(\w+))?\s*\)\s*:$/.exec(s))) {
    const coll = trExpr(m[1]);
    return m[3]
      ? `<% for (const [${m[2]}, ${m[3]}] of Object.entries(${coll} || {})) { %>`
      : `<% for (const ${m[2]} of Object.values(${coll} || {})) { %>`;
  }
  if (/^endforeach\s*;?$/.test(s)) return '<% } %>';

  /* if / elseif / else, avec ou sans accolades */
  const ifParts = splitIf(s, 'if');
  if (ifParts) {
    const block = unwrapBraces(ifParts.rest);
    return block !== null
      ? `<% if (${trExpr(ifParts.cond)}) { %>${compileBlock(block)}<% } %>`
      : `<% if (${trExpr(ifParts.cond)}) { %>${compileTiny(ifParts.rest)}<% } %>`;
  }
  const elseIfParts = splitIf(s, 'else\\s*if') || splitIf(s, 'elseif');
  if (elseIfParts) {
    const block = unwrapBraces(elseIfParts.rest);
    return block !== null
      ? `<% } else if (${trExpr(elseIfParts.cond)}) { %>${compileBlock(block)}<% } %>`
      : `<% } else if (${trExpr(elseIfParts.cond)}) { %>${compileTiny(elseIfParts.rest)}<% } %>`;
  }
  if (/^else\b/.test(s)) {
    const rest = s.replace(/^else\s*/, '');
    const block = unwrapBraces(rest);
    return block !== null
      ? `<% } else { %>${compileBlock(block)}<% } %>`
      : `<% } else { %>${compileTiny(rest)}<% } %>`;
  }

  if ((m = /^if\s*\(([\s\S]*?)\)\s*\{([\s\S]*)\}$/.exec(s))) return `<% if (${trExpr(m[1])}) { %>${compileBlock(m[2])}<% } %>`;
  if ((m = /^else\s*\{([\s\S]*)\}$/.exec(s))) return `<% } else { %>${compileBlock(m[1])}<% } %>`;
  if ((m = /^(?:else\s*if|elseif)\s*\(([\s\S]*?)\)\s*\{([\s\S]*)\}$/.exec(s))) return `<% } else if (${trExpr(m[1])}) { %>${compileBlock(m[2])}<% } %>`;

  if ((m = /^foreach\s*\(\s*([^,]+?)\s+as\s+\$(\w+)(?:\s*=>\s*\$(\w+))?\s*\)\s*\{([\s\S]*)\}$/.exec(s))) {
    const coll = trExpr(m[1]);
    const body = compileBlock(m[4]);
    return m[3]
      ? `<% for (const [${m[2]}, ${m[3]}] of Object.entries(${coll} || {})) { %>${body}<% } %>`
      : `<% for (const ${m[2]} of Object.values(${coll} || {})) { %>${body}<% } %>`;
  }

  if ((m = /^(?:echo|print)\s+([\s\S]*)$/.exec(s))) {
    return splitTop(m[1]).map((e) => `<%- ${trExpr(e)} %>`).join('');
  }

  if (/^(?:include|include_once|require|require_once)\b/.test(s)) return '';

  if ((m = /^\$_(SESSION|POST)\s*\[\s*'([^']*)'\s*\]\s*=\s*([\s\S]*)$/.exec(s))) {
    return `<% ${m[1] === 'SESSION' ? 'S' : 'P'}.${m[2]} = ${trAssign(m[3])} %>`;
  }
  if ((m = /^\$([\s\S]*?)\s*=\s*([\s\S]*)$/.exec(s)) && /^\w+$/.test(m[1])) {
    return `<% ${m[1]} = ${trAssign(m[2])} %>`;
  }
  if ((m = /^unset\s*\(([\s\S]*)\)$/.exec(s))) return `<% unset(${trExpr(m[1])}) %>`;

  return `<% ${trExpr(s)} %>`;
}

/* ─── conversion d'un fichier ────────────────────────────────────── */
function convert(html) {
  let out = '';
  let i = 0;
  const re = /<\?(php|=)?([\s\S]*?)\?>/g;
  let m;
  while ((m = re.exec(html))) {
    out += html.slice(i, m.index);
    i = re.lastIndex;
    out += m[1] === '=' ? `<%- ${trExpr(m[2])} %>` : compileBlock(m[2]);
  }
  return out + html.slice(i);
}

/** retire le bloc PHP de tête (logique portée par la route) */
function stripHead(html) {
  const m = /^\s*<\?php[\s\S]*?\?>\s*/.exec(html);
  if (!m) return { head: '', body: html };
  return { head: m[0], body: html.slice(m[0].length) };
}

/* ─── exécution ──────────────────────────────────────────────────── */
const report = [];
function job(relSrc, relOut, { head = false } = {}) {
  const from = path.join(SRC, relSrc);
  const to = path.join(DST, relOut);
  if (!fs.existsSync(from)) { report.push('MANQUANT ' + relSrc); return; }
  let html = fs.readFileSync(from, 'utf8');
  if (head) {
    const split = stripHead(html);
    html = split.body;
    const ref = path.join(DST, '__head-' + relOut.replace(/[\/\\]/g, '_') + '.txt');
    fs.mkdirSync(path.dirname(ref), { recursive: true });
    fs.writeFileSync(ref, split.head);
  }
  const body = convert(html);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, body);
  const left = (body.match(/<\?/g) || []).length;
  if (left) report.push(`${left} balise(s) PHP restante(s) : ${relOut}`);
}

JOBS.forEach(([s, o]) => job(s, o, { head: true }));
DIRS.forEach(([dir, outDir]) => {
  const from = path.join(SRC, dir);
  if (!fs.existsSync(from)) { report.push('MANQUANT ' + dir); return; }
  for (const f of fs.readdirSync(from)) {
    if (f.endsWith('.php')) job(dir + '/' + f, outDir + '/' + f.replace(/\.php$/, '.html'));
  }
});

console.log(report.length ? report.join('\n') : 'conversion terminée sans réserve');

