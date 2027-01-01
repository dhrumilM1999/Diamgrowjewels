// Runs the same store inside one HTML file: links and forms are answered in the page, with no server.
import { Liquid } from 'liquidjs/dist/liquid.browser.mjs'; import { createStore, css } from './store.mjs';
const D = window.__DG, read = p => { if (!(p in D.text)) throw Error('missing ' + p); return D.text[p]; };
const asset = f => D.bin['assets/' + f] || '', photo = i => D.bin['images/' + i.file];
const store = createStore({ Liquid, read, asset, photo });
document.head.append(Object.assign(document.createElement('style'), { textContent: css(read, asset) }));
let now, busy = Promise.resolve();
const show = (method, url, form) => (busy = busy.then(async () => {
  let r = await store.handle(method, url, form); while (r.redirect) { url = r.redirect; r = await store.handle('GET', url); }
  const same = now?.split('?')[0] === url.split('?')[0]; now = url;
  document.title = r.title; document.body.innerHTML = r.body; if (!same) scrollTo(0, 0);
  if (location.hash.slice(1) !== url) { try { location.hash = url; } catch {} }
}).catch(e => { console.error(e); }));
addEventListener('hashchange', () => { const u = location.hash.slice(1) || '/'; if (u.startsWith('/') && u !== now) show('GET', u); });
document.addEventListener('click', e => {
  const a = e.target.closest('a[href]'); if (!a) return; const h = a.getAttribute('href');
  if (h.startsWith('#')) { e.preventDefault(); document.getElementById(h.slice(1))?.scrollIntoView({ behavior: 'smooth' }); }
  else if (h.startsWith('/')) { e.preventDefault(); show('GET', h); }
});
document.addEventListener('submit', e => {
  e.preventDefault(); const f = e.target, data = new URLSearchParams(new FormData(f, e.submitter)), action = f.getAttribute('action');
  if (f.method === 'post') show('POST', action, data); else show('GET', `${action}?${data}`);
});
const first = location.hash.slice(1); show('GET', first.startsWith('/') ? first : '/');
