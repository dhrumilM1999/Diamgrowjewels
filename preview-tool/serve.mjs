// npm run dev, then open http://localhost:9292. Theme files are read on every request: edit, save, refresh.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { Liquid } from 'liquidjs'; import { createStore, css } from './store.mjs';
const T = path.join(import.meta.dirname, '..'), read = p => fs.readFileSync(path.join(T, p), 'utf8');
const asset = f => '/assets/' + f, photo = i => '/images/' + i.file;
const store = createStore({ Liquid, read, asset, photo });
const TYPES = { '.webp': 'image/webp', '.woff2': 'font/woff2', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const port = Number(process.env.PORT) || 9292;
http.createServer(async (req, res) => {
  try {
    const m = new URL(req.url, 'http://local').pathname.match(/^\/(assets|images)\/([\w.-]+)$/);
    if (m) { const f = path.join(m[1] === 'assets' ? path.join(T, 'assets') : path.join(import.meta.dirname, 'images'), m[2]); if (!fs.existsSync(f)) return res.writeHead(404).end(); return res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }).end(fs.readFileSync(f)); }
    let body = ''; for await (const c of req) { body += c; if (body.length > 1e5) return res.writeHead(413).end(); }
    const r = await store.handle(req.method, req.url, new URLSearchParams(body));
    if (r.redirect) return res.writeHead(303, { location: r.redirect }).end();
    res.writeHead(r.status, { 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${r.title}</title><style>${css(read, asset)}</style></head><body>${r.body}</body></html>`);
  } catch (e) { console.error(e); res.writeHead(500, { 'content-type': 'text/plain' }).end(String(e.message)); }
}).listen(port, '127.0.0.1', () => console.log(`Local store: http://localhost:${port}`));
