// Build: đóng gói server Hono (src/worker.js) bằng esbuild thành dist/server/index.js,
// nhúng tài nguyên frontend qua module ảo "virtual:assets".
import fs from 'node:fs/promises';
import {build} from 'esbuild';

const assets = {};
const text = type => type + '; charset=utf-8';
for (const file of await fs.readdir('src/assets')) if (file.endsWith('.jpg')) assets['/assets/' + file] = {body: (await fs.readFile('src/assets/' + file)).toString('base64'), type: 'image/jpeg', base64: true};
for (const file of await fs.readdir('src/fonts')) if (file.endsWith('.woff2')) assets['/fonts/' + file] = {body: (await fs.readFile('src/fonts/' + file)).toString('base64'), type: 'font/woff2', base64: true};
assets['/index.html'] = {body: await fs.readFile('src/index.html', 'utf8'), type: text('text/html')};
assets['/styles.css'] = {body: await fs.readFile('src/styles.css', 'utf8'), type: text('text/css')};
// Module chạy trên trình duyệt (phục vụ nguyên bản, import lẫn nhau bằng đường dẫn tương đối).
for (const file of ['app.js', 'content.js', 'characters.js', 'production-client.js', 'library-client.js', 'speech-client.js', 'classroom-client.js', 'auth-client.js', 'quiz-client.js', 'quiz-view.js', 'quiz-editor.js', 'review-client.js'])
  assets['/' + file] = {body: await fs.readFile('src/' + file, 'utf8'), type: text('text/javascript')};

const virtualAssets = {
  name: 'virtual-assets',
  setup(b) {
    b.onResolve({filter: /^virtual:assets$/}, () => ({path: 'assets', namespace: 'virtual'}));
    b.onLoad({filter: /.*/, namespace: 'virtual'}, () => ({contents: 'export default ' + JSON.stringify(assets) + ';', loader: 'js'}));
  }
};

await fs.mkdir('dist/server', {recursive: true});
await build({
  entryPoints: ['src/worker.js'],
  outfile: 'dist/server/index.js',
  bundle: true,
  format: 'esm',
  platform: 'neutral',
  target: 'es2022',
  plugins: [virtualAssets],
  logLevel: 'warning'
});
await fs.mkdir('dist/.openai', {recursive: true});
await fs.copyFile('.openai/hosting.json', 'dist/.openai/hosting.json');
console.log('Built HistoMind (Hono) with ' + Object.keys(assets).length + ' embedded assets.');
