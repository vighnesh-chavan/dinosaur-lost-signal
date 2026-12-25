// Packs code, three.js, styles and models into one file that runs by double-click, offline.
// node build.mjs [outfile] [entry]
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
const [out = 'lost-signal.html', entry = 'src/main.js'] = process.argv.slice(2);
const r = await build({ entryPoints: [entry], bundle: true, minify: true, format: 'esm', target: 'es2022',
  loader: { '.glb': 'binary' }, write: false, legalComments: 'eof' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const css = readFileSync('src/style.css', 'utf8');
const html = readFileSync('src/index.html', 'utf8').replace('/*CSS*/', () => css).replace('/*JS*/', () => js);
writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024) + ' KB');
