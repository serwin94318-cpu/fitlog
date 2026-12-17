const fs = require('fs'), { execSync } = require('child_process');
require('esbuild').buildSync({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, outfile: 'dist/app.js', define: { 'process.env.NODE_ENV': '"production"' }, target: 'es2019', jsx: 'automatic', legalComments: 'none' });
execSync('npx tailwindcss -i src/app.css -o dist/app.css --minify', { stdio: 'inherit' });
const js = fs.readFileSync('dist/app.js', 'utf8').replace(/<\/script/gi, '<\\/script');
const css = fs.readFileSync('dist/app.css', 'utf8');
const html = fs.readFileSync('template.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
fs.mkdirSync('dist/site', { recursive: true });
fs.writeFileSync('index.html', html);
// GitHub Pages 用的整站：index.html + manifest + icons + sw.js（每次 build 換快取版本）
fs.writeFileSync('dist/site/index.html', html);
for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, 'dist/site/' + f);
fs.writeFileSync('dist/site/sw.js', fs.readFileSync('sw.template.js', 'utf8').replace('__BUILD__', Date.now().toString(36)));
fs.writeFileSync('dist/site/.nojekyll', '');
// GitHub Pages 從 main 分支的 /docs 資料夾發佈
fs.rmSync('docs', { recursive: true, force: true });
fs.cpSync('dist/site', 'docs', { recursive: true });
console.log('index.html', (html.length / 1024).toFixed(1) + ' KB');
