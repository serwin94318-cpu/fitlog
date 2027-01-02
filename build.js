const fs = require('fs'), { execSync } = require('child_process');
// 開發模式（npm run dev）只輸出 dist/site，不動 docs/ 與根目錄的 index.html，也不啟用離線快取
const DEV = process.env.FITLOG_DEV === '1';
const BUILD = new Date().toLocaleString('sv-SE', { timeZone: 'Asia/Taipei' }).slice(0, 16).replace(/-/g, '/'); // 版本 = 建置時間（台灣）
require('esbuild').buildSync({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, outfile: 'dist/app.js', define: { __BUILD__: JSON.stringify(BUILD), 'process.env.NODE_ENV': '"production"' }, target: 'es2019', jsx: 'automatic', legalComments: 'none' });
execSync('npx tailwindcss -i src/app.css -o dist/app.css --minify', { stdio: 'inherit' });
const js = fs.readFileSync('dist/app.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync('dist/app.css', 'utf8');
const html = fs.readFileSync('template.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync('dist/site', { recursive: true });
if (!DEV) fs.writeFileSync('index.html', html);
// GitHub Pages 用的整站：index.html + manifest + icons + sw.js（每次 build 換快取版本）
fs.writeFileSync('dist/site/index.html', html);
for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, 'dist/site/' + f);
fs.writeFileSync('dist/site/sw.js', DEV
  ? "self.addEventListener('install', () => self.skipWaiting()); self.addEventListener('activate', () => self.registration.unregister());"
  : fs.readFileSync('sw.template.js', 'utf8').replace('__BUILD__', Date.now().toString(36)));
// 「吃了沒」吃藥／保健食品紀錄：獨立的小工具，放在 /fitlog/meds/
fs.cpSync('meds', 'dist/site/meds', { recursive: true });
fs.writeFileSync('dist/site/meds/sw.js', fs.readFileSync('meds/sw.js', 'utf8').replace('__BUILD__', Date.now().toString(36)));
fs.writeFileSync('dist/site/version.json', JSON.stringify({ build: BUILD })); // App 用來檢查有沒有新版
fs.writeFileSync('dist/site/.nojekyll', '');
// GitHub Pages 從 main 分支的 /docs 資料夾發佈
if (!DEV) {
  fs.rmSync('docs', { recursive: true, force: true });
  fs.cpSync('dist/site', 'docs', { recursive: true });
}
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
