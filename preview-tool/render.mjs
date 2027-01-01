// Renders the homepage sections with sample shop data into one offline file: ../homepage-preview.html
// Sample products exist only here, never in the theme.
import { Liquid } from 'liquidjs';
import fs from 'node:fs';
import path from 'node:path';
const here = import.meta.dirname, T = path.join(here, '..');
const read = p => fs.readFileSync(path.join(T, p), 'utf8');
const json = p => JSON.parse(read(p).replace(/^\s*\/\*[\s\S]*?\*\//, ''));
const mime = { webp: 'image/webp', woff2: 'font/woff2', js: 'text/javascript' };
const uri = f => `data:${mime[f.split('.').pop()]};base64,${fs.readFileSync(path.join(T, 'assets', f)).toString('base64')}`;
const L = new Liquid({ root: [path.join(T, 'snippets')], extname: '.liquid', strictFilters: true });
const raw = (name, out) => L.registerTag(name, {
  parse(t, rest) { this.b = []; let x; while ((x = rest.shift())) { if (x.name === 'end' + name) return; this.b.push(x); } throw Error('unclosed ' + name); },
  render() { return out; }
});
raw('schema', ''); raw('doc', '');
L.registerTag('form', {
  parse(t, rest) { this.tpl = []; const s = L.parser.parseStream(rest); s.on('tag:endform', () => s.stop()).on('template', x => this.tpl.push(x)).on('end', () => { throw Error('unclosed form'); }); s.start(); },
  *render(ctx, em) { em.write('<form onsubmit="return false">'); yield L.renderer.renderTemplates(this.tpl, ctx, em); em.write('</form>'); }
});
L.registerFilter('asset_url', uri);
L.registerFilter('image_url', x => x);
L.registerFilter('image_tag', x => `<img src="${uri(x.file)}" alt="${x.alt}" loading="lazy">`);
L.registerFilter('money', c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 }));
const P = (title, file, price, price_varies) => ({ title, price_min: price * 100, price_varies, available: true, url: '#', featured_image: { file, alt: title } });
const all = { url: '#', products_count: 4, products: [P('Oval solitaire ring, 14K gold', 'dg-oval.webp', 1450, true), P('Round stud earrings, 14K white gold', 'dg-studs.webp', 890, true), P('Tennis bracelet, 14K white gold', 'dg-tennis.webp', 2380), P('Pear pendant, 14K gold', 'dg-pear.webp', 760)] };
const menu = { links: ['Engagement rings', 'Wedding bands', 'Earrings', 'Bracelets', 'Pendants'].map(title => ({ title, url: '#' })) };
const base = {
  shop: { name: 'DiamGrow Jewels', customer_accounts_enabled: true, policies: ['Refund policy', 'Shipping policy', 'Privacy policy', 'Terms of service'].map(title => ({ title, url: '#' })) },
  routes: { root_url: '#', search_url: '#', account_url: '#', cart_url: '#', all_products_collection_url: '#' }, cart: { item_count: 0 }, request: { origin: 'https://diamgrowjewels.com', design_mode: false }, collections: { all }
};
const group = async file => {
  const g = json(file); let out = '';
  for (const id of g.order) {
    const s = g.sections[id], settings = { ...s.settings };
    if (settings.menu) settings.menu = menu;
    const blocks = (s.block_order || []).map(b => ({ id: b, ...s.blocks[b] }));
    out += `<div class="shopify-section">${await L.parseAndRender(read(`sections/${s.type}.liquid`), { ...base, section: { id, settings, blocks } }, { globals: base })}</div>`;
  }
  return out;
};
const body = `${await group('sections/header-group.json')}<main>${await group('templates/index.json')}</main>${await group('sections/footer-group.json')}`
  .replace(/href="(?!#|mailto)[^"]*"/g, 'href="#"');
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>DiamGrow homepage preview</title><style>
:root{--font-body-scale:1;--font-heading-scale:1;--color-foreground:20,35,31;--color-background:255,255,255;--gradient-background:#fff;--color-link:20,35,31;--alpha-link:1}html{font-size:62.5%}body{margin:0}
@font-face{font-family:'DG Bodoni';src:url(${uri('dg-bodoni.woff2')});font-weight:400 900}@font-face{font-family:'DG Figtree';src:url(${uri('dg-figtree.woff2')});font-weight:300 900}
${read('assets/base.css')}
${read('assets/dg.css')}</style></head><body>${body}<p class="dg" style="margin:0;padding:12px 18px;text-align:center;font-size:14px;background:#fff">Preview only: products, prices and pictures are samples.</p></body></html>`;
fs.writeFileSync(path.join(here, '../homepage-preview.html'), html);
console.log('homepage-preview.html', (html.length / 1e6).toFixed(1) + ' MB');
