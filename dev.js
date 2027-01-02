// 本機開發伺服器：npm run dev
// 1. 先建置一次  2. 監看 src/、template.html、tailwind.config.js，存檔就重新建置  3. 瀏覽器自動重新整理
const fs = require('fs'), path = require('path'), http = require('http'), os = require('os'), { execSync } = require('child_process');
const PORT = Number(process.env.PORT) || 5173;
const ROOT = path.join(__dirname, 'dist', 'site');
const clients = new Set();

function build() {
  const t = Date.now();
  try {
    execSync('node build.js', { stdio: 'inherit', env: { ...process.env, FITLOG_DEV: '1' } });
    console.log(`\x1b[32m✓ 建置完成（${Date.now() - t} ms）\x1b[0m`);
    for (const res of clients) res.write('data: reload\n\n');
  } catch { console.log('\x1b[31m✗ 建置失敗，請看上面的錯誤訊息\x1b[0m'); }
}

let timer = null;
const rebuild = () => { clearTimeout(timer); timer = setTimeout(build, 150); };
['src', 'template.html', 'tailwind.config.js', 'public', 'meds'].forEach((p) => fs.watch(path.join(__dirname, p), { recursive: true }, rebuild));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const RELOAD = '<script>new EventSource("/__reload").onmessage=()=>location.reload()</script>';
http.createServer((req, res) => {
  if (req.url === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('\n'); clients.add(res); req.on('close', () => clients.delete(res)); return;
  }
  const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '').replace(/(^|\/)$/, '$1index.html');
  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('Not found'); }
  let body = fs.readFileSync(file);
  if (path.basename(rel) === 'index.html') body = body.toString().replace('</body>', `${RELOAD}</body>`);
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  res.end(body);
}).listen(PORT, '0.0.0.0', () => {
  const lan = Object.values(os.networkInterfaces()).flat().find((i) => i && i.family === 'IPv4' && !i.internal);
  console.log(`\n  FitLog 開發伺服器\n  電腦：   http://localhost:${PORT}\n${lan ? `  同 Wi-Fi 的手機：http://${lan.address}:${PORT}\n` : ''}  改完 src/ 裡的檔案存檔，畫面會自動更新。按 Ctrl + C 結束。\n`);
});
build();
