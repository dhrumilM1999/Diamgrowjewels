// A small stand-in for the parts of Shopify this theme uses. It renders the theme's real Liquid files.
// Used by the local server (serve.mjs) and inside the single-file demo (demo-client.mjs).
import { products, collections, menu, policies } from './store-data.mjs';
const SORTS = [['manual', 'Featured'], ['price-ascending', 'Price, low to high'], ['price-descending', 'Price, high to low'], ['title-ascending', 'Name, A to Z']];
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

export function createStore({ Liquid, read, asset, photo }) {
  const snippets = { '/': '' };
  const L = new Liquid({ templates: new Proxy(snippets, { get: (_, k) => read(`snippets/${String(k).replace(/^.*\//, '').replace(/\.liquid$/, '')}.liquid`), has: () => true, getOwnPropertyDescriptor: () => ({ configurable: true, enumerable: true }) }), strictFilters: true });
  const block = (name, before = () => '', after = () => '', skip = false) => L.registerTag(name, {
    parse(t, rest) { this.args = t.args; this.tpl = []; let x; if (skip) { while ((x = rest.shift())) if (x.name === 'end' + name) return; throw Error('unclosed ' + name); }
      const s = L.parser.parseStream(rest); s.on('tag:end' + name, () => s.stop()).on('template', y => this.tpl.push(y)).on('end', () => { throw Error('unclosed ' + name); }); s.start(); },
    *render(ctx, em) { if (skip) return; em.write(before(this.args, ctx)); yield L.renderer.renderTemplates(this.tpl, ctx, em); em.write(after(ctx)); }
  });
  block('schema', undefined, undefined, true); block('doc', undefined, undefined, true);
  const ACTION = { product: '/cart/add', customer: '/contact' };
  block('form', args => { const type = args.match(/'(\w+)'/)[1], id = args.match(/id:\s*'([^']+)'/)?.[1] || ''; return `<form method="post" action="${ACTION[type]}" id="${id}">`; }, () => '</form>');
  // Sample catalog fits on one page, so paginate only has to expose its object.
  block('paginate', (a, ctx) => { ctx.push({ paginate: { pages: 1, current_page: 1 } }); return ''; }, ctx => { ctx.pop(); return ''; });
  const usd = c => '$' + (c / 100).toLocaleString('en-US', { minimumFractionDigits: 2 });
  L.registerFilter('asset_url', asset);
  L.registerFilter('image_url', i => i && photo(i));
  L.registerFilter('image_tag', (src, ...a) => { const o = Object.fromEntries(a.filter(Array.isArray)); const im = products.flatMap(p => p.images).find(i => photo(i) === src); return `<img src="${src}" alt="${esc(o.alt ?? im?.alt ?? '')}" width="900" height="900" loading="${o.loading || 'lazy'}">`; });
  L.registerFilter('money', usd); L.registerFilter('money_with_currency', c => usd(c) + ' USD');
  L.registerFilter('pluralize', (n, a, b) => n === 1 ? a : b);
  L.registerFilter('structured_data', p => JSON.stringify({ '@context': 'http://schema.org/', '@type': 'Product', name: p.title }));
  L.registerFilter('default_errors', () => '');

  let lines = [], order = 1001;
  const json = p => JSON.parse(read(p).replace(/^\s*\/\*[\s\S]*?\*\//, ''));
  const findV = id => { for (const p of products) { const v = p.variants.find(x => x.id === Number(id)); if (v) return [p, v]; } return []; };
  const cart = () => {
    const items = lines.map((l, i) => { const [product, variant] = findV(l.id); return { index: i + 1, product, variant, quantity: l.quantity, properties: Object.entries(l.properties), url: variant.url, image: variant.featured_image, final_line_price: variant.price * l.quantity, url_to_remove: `/cart/change?line=${i + 1}&quantity=0` }; });
    return { items, item_count: items.reduce((n, x) => n + x.quantity, 0), total_price: items.reduce((n, x) => n + x.final_line_price, 0) };
  };
  const scope = (extra = {}) => ({
    shop: { name: 'DiamGrow Jewels', customer_accounts_enabled: true, policies }, cart: cart(), collections, request: { origin: 'https://diamgrowjewels.com', design_mode: false },
    routes: { root_url: '/', search_url: '/search', account_url: '/account', cart_url: '/cart', all_products_collection_url: '/collections/all' }, ...extra
  });
  async function group(file, extra) {
    const g = json(file), globals = scope(extra); let out = '';
    for (const id of g.order) {
      const s = g.sections[id]; if (s.disabled) continue;
      const fix = o => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, typeof v === 'string' ? v.replace('shopify://', '/') : v]));
      const settings = fix(s.settings); if ('menu' in settings) settings.menu = menu;
      const blocks = (s.block_order || []).map(b => ({ id: b, type: s.blocks[b].type, settings: fix(s.blocks[b].settings) }));
      // Collections are picked in the Shopify editor; here they are matched by title.
      if (s.type === 'dg-categories') blocks.forEach(b => b.settings.collection ||= Object.values(collections).find(c => c.title === b.settings.title));
      out += `<div class="shopify-section">${await L.parseAndRender(read(`sections/${s.type}.liquid`), { section: { id, settings, blocks } }, { globals })}</div>`;
    }
    return out;
  }
  const page = async (title, main, extra, status = 200) => ({ status, title: `${title} – DiamGrow Jewels`, body: `${await group('sections/header-group.json', extra)}<main id="MainContent">${main}</main>${await group('sections/footer-group.json', extra)}<p class="dg dg-local">Local test store. Products, prices and pictures are samples, and no order is real.</p>` });
  const tpl = async (title, name, extra) => page(title, await group(`templates/${name}.json`, extra), extra);
  const note = (title, html, status) => page(title, `<div class="dg dg-band dg-note"><h1>${title}</h1>${html}</div>`, {}, status);
  const go = url => ({ redirect: url });

  function listing(c, q) {
    const defs = [['Metal', 0], ['Carat', 1]].map(([label, i]) => ({ label, param: `filter.v.option.${label.toLowerCase()}`, get: p => p.variants.map(v => v.options[i]) }));
    defs.push({ label: 'Shape', param: 'filter.p.tag', get: p => p.tags });
    const on = d => q.getAll(d.param);
    const match = (p, skip) => defs.every(d => d === skip || !on(d).length || d.get(p).some(x => on(d).includes(x)));
    const filters = defs.map(d => { const values = [...new Set(c.products.flatMap(d.get))].map(v => ({ label: v, value: v, param_name: d.param, active: on(d).includes(v), count: c.products.filter(p => match(p, d) && d.get(p).includes(v)).length })); return { type: 'list', label: d.label, param_name: d.param, values, active_values: values.filter(v => v.active) }; });
    const sort = q.get('sort_by') || 'manual', list = c.products.filter(p => match(p));
    if (sort.startsWith('price')) list.sort((a, b) => (a.price - b.price) * (sort.endsWith('ascending') && !sort.endsWith('descending') ? 1 : -1));
    if (sort === 'title-ascending') list.sort((a, b) => a.title.localeCompare(b.title));
    return { ...c, products: list, products_count: list.length, filters, sort_by: sort, default_sort_by: 'manual', sort_options: SORTS.map(([value, name]) => ({ value, name })) };
  }

  async function handle(method, url, form = new URLSearchParams()) {
    const u = new URL(url, 'http://local'), q = u.searchParams, p = u.pathname.replace(/(.)\/$/, '$1'), [, a, b] = p.split('/');
    if (method === 'POST') {
      if (p === '/cart/add') {
        const [, v] = findV(form.get('id')); if (!v?.available) return note('That piece is sold out', '<p>Choose another metal or carat weight.</p>', 422);
        const properties = {}; for (const [k, val] of form) { const m = k.match(/^properties\[(.+)\]$/); if (m && val) properties[m[1]] = val; }
        const same = lines.find(l => l.id === v.id && JSON.stringify(l.properties) === JSON.stringify(properties));
        if (same) same.quantity++; else lines.push({ id: v.id, quantity: 1, properties });
        return go('/cart');
      }
      if (p === '/cart') { const n = form.getAll('updates[]'); lines = lines.map((l, i) => ({ ...l, quantity: Math.max(0, parseInt(n[i], 10) || 0) })).filter(l => l.quantity); return go(form.has('checkout') && lines.length ? '/checkout' : '/cart'); }
      if (p === '/contact') return tpl('Home', 'index', { form: { 'posted_successfully?': true } });
      if (p === '/checkout') { if (!lines.length) return go('/cart'); const t = cart().total_price; lines = []; return note(`Test order #${order++} placed`, `<p>Total ${usd(t)}. Nothing was charged and nothing was sent. In the real store Shopify emails a confirmation here.</p><a class="dg-btn dg-btn-green" href="/">Back to the store</a>`); }
    }
    if (p === '/') return tpl('Home', 'index');
    if (a === 'collections' && collections[b || 'all']) { const c = collections[b || 'all']; return tpl(c.title, 'collection', { collection: listing(c, q) }); }
    if (a === 'products') {
      const d = products.find(x => x.handle === b);
      if (d) { const s = d.variants.find(v => v.id === Number(q.get('variant'))) || d.variants.find(v => v.available) || d.variants[0];
        const product = { ...d, selected_or_first_available_variant: s, options_with_values: d.option_names.map((name, i) => ({ name, values: [...new Set(d.variants.map(v => v.options[i]))], selected_value: s.options[i] })) };
        return tpl(d.title, 'product', { product }); }
    }
    if (p === '/search') { const terms = (q.get('q') || '').trim(), w = terms.toLowerCase().split(/\s+/); const results = terms ? products.filter(x => { const hay = `${x.title} ${x.type} ${x.tags.join(' ')}`.toLowerCase(); return w.every(t => hay.includes(t)); }) : []; return tpl('Search', 'search', { search: { performed: !!terms, terms, results, results_count: results.length } }); }
    if (p === '/cart/change') { lines.splice(Number(q.get('line')) - 1, 1); return go('/cart'); }
    if (p === '/cart') return tpl('Your bag', 'cart');
    if (p === '/checkout') { if (!lines.length) return go('/cart'); const f = (id, l, t = 'text') => `<label for="${id}">${l}</label><input id="${id}" name="${id}" type="${t}" required>`;
      return note('Test checkout', `<p>Shopify runs the real checkout on its own page, with its own design. This form only shows the step, and it is not saved.</p><form method="post" action="/checkout">${f('email', 'Email', 'email')}${f('name', 'Full name')}${f('address', 'US address')}${f('zip', 'ZIP code')}<p><strong>Total ${usd(cart().total_price)} USD</strong></p><button class="dg-btn dg-btn-green" type="submit">Place test order</button></form>`); }
    if (p === '/account') return note('Customer account', '<p>Shopify runs sign-in and order history on its own page.</p>');
    const pol = policies.find(x => x.url === p); if (pol) return note(pol.title, '<p>Write this text in Shopify admin, under Settings, Policies.</p>');
    return note('Page not found', '<a class="dg-btn dg-btn-green" href="/collections/all">Shop all jewelry</a>', 404);
  }
  return { handle };
}
export const css = (read, asset) => `:root{--font-body-scale:1;--font-heading-scale:1;--color-foreground:20,35,31;--color-background:255,255,255;--gradient-background:#fff;--color-link:20,35,31;--alpha-link:1}html{font-size:62.5%}body{margin:0}
@font-face{font-family:'DG Bodoni';src:url(${asset('dg-bodoni.woff2')});font-weight:400 900}@font-face{font-family:'DG Figtree';src:url(${asset('dg-figtree.woff2')});font-weight:300 900}
${read('assets/base.css')}
${read('assets/dg.css')}
p.dg.dg-local{margin:0;padding:12px 18px;text-align:center;font-size:14px;background:#fff}
.dg-note{max-width:640px}.dg-note h1{font-size:44px}.dg-note p{margin:18px 0!important}.dg-note label{display:block;font-weight:600;margin:14px 0 4px}.dg-note input{width:100%;height:46px;padding:0 12px;border:1px solid var(--green);font:16px var(--sans)}`;
