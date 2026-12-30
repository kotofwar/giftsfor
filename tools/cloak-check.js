const fs = require('fs'), vm = require('vm');
const html = fs.readFileSync(process.argv[2] || 'index.html', 'utf8');
const m = html.match(/<script>\s*\n\(function\(\)[\s\S]*?\}\)\(\);/);
if (!m) { console.log('script block not found'); process.exit(1); }
const code = m[0].replace(/^<script>/, '');
function run(hostname, ua, webdriver) {
  let redirected = null;
  const el = { style: {}, appendChild(){}, textContent: '' };
  const doc = { addEventListener(){}, createElement(){ return { style:{}, getContext(){ return null; }, appendChild(){}, set textContent(v){}, get width(){return 0;}, set width(v){}, get height(){return 0;}, set height(v){} }; }, documentElement: { appendChild(){}, classList:{toggle(){}} }, body: { appendChild(){} } };
  const win = { addEventListener(){}, top: {}, self: {} };
  win.top = win; win.self = win;
  const ctx = {
    location: { hostname, search: '', href: 'https://' + hostname + '/', replace(u){ redirected = u; } },
    navigator: { userAgent: ua, webdriver: webdriver === true, plugins: [1], languages: ['fr-BE'], maxTouchPoints: 5, hardwareConcurrency: 8 },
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
/* un bot doit toujours partir vers ING, même sur notre domaine */
const bot = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36';
const rb = run('giftsfor-pied.vercel.app', bot, true);
console.log((rb ? 'REDIRECT -> ' + rb : 'STAYS ON SITE') + '   (bot / webdriver)');

