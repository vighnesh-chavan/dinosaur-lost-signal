// Two editions of the game.
// node build.mjs                    lost-signal.html (one file that runs by double-click, offline) and dist/ (the web edition:
//                                   a small page, plus code and models as separate files that a browser can keep for good)
// node build.mjs <outfile> [entry]  just the one file
import { build } from 'esbuild';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { basename } from 'node:path';

const args = process.argv.slice(2), [out = 'lost-signal.html', entry = 'src/main.js'] = args;
const options = { entryPoints: [entry], bundle: true, minify: true, format: 'esm', target: 'es2022', legalComments: 'eof' };
const css = readFileSync('src/style.css', 'utf8'), template = readFileSync('src/index.html', 'utf8');
const fill = (html, mark, text) => {                              // a mark that went missing would ship a blank page
  if (!html.includes(mark)) throw new Error(`src/index.html has no ${mark}`);
  return html.replace(mark, () => text);
};
const styled = fill(template, '/*CSS*/', css);

// ---- offline: everything inside one page
const r = await build({ ...options, loader: { '.glb': 'binary' }, write: false });
const html = fill(styled, '/*JS*/', r.outputFiles[0].text.replaceAll('</script', '<\\/script'));
writeFileSync(out, html);
console.log(out, Math.round(html.length / 1024) + ' KB');

// ---- web: the same code, but a model import is the model's address; hashed names change when the content does
if (!args.length) {
  rmSync('dist', { recursive: true, force: true });
  const web = await build({ ...options, loader: { '.glb': 'file' }, outdir: 'dist', entryNames: 'assets/[name]-[hash]',
    assetNames: 'assets/[name]-[hash]', publicPath: '/', metafile: true });
  const files = Object.entries(web.metafile.outputs), script = files.find(([, o]) => o.entryPoint)[0];
  writeFileSync('dist/index.html', fill(styled, '<script type="module">/*JS*/</script>', `<script type="module" src="/assets/${basename(script)}"></script>`));
  // read by Cloudflare only. It does not compress .glb files, but does compress this type; the game never looks at the type
  writeFileSync('dist/_headers', `/*
  X-Content-Type-Options: nosniff
/assets/*
  ! Cache-Control
  Cache-Control: public, max-age=31536000, immutable
/assets/*.glb
  ! Content-Type
  Content-Type: application/wasm
`);
  const size = names => {
    const raw = names.map(n => readFileSync(n)), kb = list => Math.round(list.reduce((sum, b) => sum + b.length, 0) / 1024) + ' KB';
    return `${kb(raw)}, ${kb(raw.map(b => gzipSync(b)))} gzipped`;
  };
  const models = files.map(([n]) => n).filter(n => n.endsWith('.glb'));
  console.log('dist/index.html', size(['dist/index.html']));
  console.log(script, size([script]));
  console.log(`dist/assets/*.glb (${models.length} models)`, size(models));
}
