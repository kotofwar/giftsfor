const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync('index.html', 'utf8');
const m = html.match(/<script>\s*\n\(function\(\)[\s\S]*?\}\)\(\);/);
if (!m) { console.log('script block not found'); process.exit(1); }
const code = m[0].replace(/^<script>/, '');
function run(hostname, ua) {
  let redirected = null;
  const el = { style: {}, appendChild(){}, textContent: '' };
  const doc = { addEventListener(){}, createElement(){ return { style:{}, getContext(){ return null; }, appendChild(){}, set textContent(v){}, get width(){return 0;}, set width(v){}, get height(){return 0;}, set height(v){} }; }, documentElement: { appendChild(){}, classList:{toggle(){}} }, body: { appendChild(){} } };
  const win = { addEventListener(){}, top: {}, self: {} };
  win.top = win; win.self = win;
  const ctx = {
    location: { hostname, search: '', href: 'https://' + hostname + '/', replace(u){ redirected = u; } },
    navigator: { userAgent: ua, webdriver: false, plugins: [1], languages: ['fr-BE'], maxTouchPoints: 5, hardwareConcurrency: 8 },
    screen: { width: 390, height: 844 },
    document: doc, window: win, sessionStorage: { getItem(){ return null; }, setItem(){} },
    setTimeout(){}, setInterval(){}, clearTimeout(){}, console
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return redirected;
}
const chrome = 'Mozilla/5.0 (Linux; Android 13; SM-G991B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';
for (const h of ['giftsfor-pied.vercel.app', 'giftsfor-rawdash.vercel.app', 'localhost', '127.0.0.1', 'ing.be']) {
  const r = run(h, chrome);
  console.log((r ? 'REDIRECT -> ' + r : 'STAYS ON SITE') + '   (' + h + ')');
}
