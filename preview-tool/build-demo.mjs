// npm run demo writes ../store-demo.html: the whole local store in one file that opens without a server.
import fs from 'node:fs'; import path from 'node:path'; import { build } from 'esbuild';
const here = import.meta.dirname, T = path.join(here, '..'), text = {}, bin = {};
const mime = { webp: 'image/webp', woff2: 'font/woff2' };
const b64 = f => `data:${mime[f.split('.').pop()]};base64,${fs.readFileSync(f).toString('base64')}`;
const keep = p => text[p] = fs.readFileSync(path.join(T, p), 'utf8');
for (const d of ['sections', 'snippets']) for (const f of fs.readdirSync(path.join(T, d))) if (f.startsWith('dg-') || f.endsWith('-group.json')) keep(`${d}/${f}`);
for (const n of ['index', 'product', 'collection', 'cart', 'search']) keep(`templates/${n}.json`);
keep('assets/base.css'); keep('assets/dg.css');
for (const f of fs.readdirSync(path.join(T, 'assets'))) if (/^dg-.*\.(webp|woff2)$/.test(f)) bin['assets/' + f] = b64(path.join(T, 'assets', f));
for (const f of fs.readdirSync(path.join(here, 'images'))) bin['images/' + f] = b64(path.join(here, 'images', f));
const js = (await build({ entryPoints: [path.join(here, 'demo-client.mjs')], bundle: true, minify: true, write: false, format: 'iife', target: 'es2021' })).outputFiles[0].text;
const safe = s => s.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--');
const parts = ['dg-carat.js', 'dg-shop.js'].map(f => fs.readFileSync(path.join(T, 'assets', f), 'utf8'));
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DiamGrow test store</title></head><body><p>Loading the store…</p><script>window.__DG=${JSON.stringify({ text, bin }).replaceAll('<', '\\u003c')}</script><script>${parts.map(safe).join('\n')}</script><script>${safe(js)}</script></body></html>`;
fs.writeFileSync(path.join(T, 'store-demo.html'), html); console.log('store-demo.html', (html.length / 1e6).toFixed(1) + ' MB');
