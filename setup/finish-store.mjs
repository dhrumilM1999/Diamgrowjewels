// Finishes the store from your own computer. Safe to run again: it only does what is still missing.
//   node setup/finish-store.mjs          shows what it found, then asks before changing anything
// It uses the Shopify CLI, so log in first:
//   shopify store auth --store diamgrow-jewels.myshopify.com --scopes write_products,write_publications,write_online_store_pages,write_online_store_navigation
import { execSync } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import readline from 'node:readline/promises';

const STORE = 'diamgrow-jewels.myshopify.com', VERSION = '2026-10', HERE = import.meta.dirname;
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'diamgrow-'));
process.on('exit', () => fs.rmSync(tmp, { recursive: true, force: true }));

// Queries and answers go through files, so quotes never reach the Windows command line.
function shopify(query, variables = {}, change = false) {
  const q = path.join(tmp, 'q.graphql'), v = path.join(tmp, 'v.json'), out = path.join(tmp, 'out.json');
  fs.writeFileSync(q, query); fs.writeFileSync(v, JSON.stringify(variables)); fs.rmSync(out, { force: true });
  try { execSync(`shopify store execute --store ${STORE} --version ${VERSION} --json --query-file "${q}" --variable-file "${v}" --output-file "${out}"${change ? ' --allow-mutations' : ''}`, { stdio: ['inherit', 'pipe', 'pipe'], encoding: 'utf8' }); }
  catch (e) { throw Error(`Shopify refused this step:\n${(e.stdout || '') + (e.stderr || e.message)}`); }
  const r = JSON.parse(fs.readFileSync(out, 'utf8')), data = 'data' in r ? r.data : r;
  const bad = [...(r.errors || []), ...Object.values(data || {}).flatMap((x) => x?.userErrors || [])];
  if (!data || bad.length) throw Error(bad.map((e) => e.message).join('\n') || 'Shopify sent an empty answer.');
  return data;
}

export const FIND = `query Find {
  pages(first: 1, query: "handle:design-ring") { nodes { handle } }
  menus(first: 50) { nodes { handle } }
  publications(first: 20, catalogType: APP) { nodes { id catalog { title } } }
}`;
export const COLLECTIONS = `query Collections($channel: ID!, $after: String) {
  collections(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes { id title handle publishedOnPublication(publicationId: $channel) } }
}`;
export const PRODUCTS = `query Products($after: String) {
  products(first: 100, after: $after) { pageInfo { hasNextPage endCursor } nodes { id title vendor status } }
}`;
export const PUBLISH = `mutation Publish($id: ID!, $channel: ID!) {
  publishablePublish(id: $id, input: [{ publicationId: $channel }]) { userErrors { message } }
}`;
export const ARCHIVE = `mutation Archive($id: ID!) {
  productUpdate(product: { id: $id, status: ARCHIVED }) { userErrors { message } }
}`;

function all(query, key, variables = {}) {
  const list = []; let after = null;
  do { const page = shopify(query, { ...variables, after })[key]; list.push(...page.nodes); after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null; } while (after);
  return list;
}

// Shopify's sample products. Your own products have the vendor DiamGrow and are never touched.
export const isSample = (p) => p.vendor !== 'DiamGrow' && p.status !== 'ARCHIVED' && (/snowboard|^selling plans ski wax$/i.test(p.title) || p.title === 'Gift Card');
const NEEDED = ['lab-grown-diamonds', 'moissanite', 'gold', 'silver', 'platinum', 'engagement-rings', 'wedding-bands', 'earrings', 'necklaces'];

async function main() {
  console.log(`Reading ${STORE} ...`);
  const found = shopify(FIND), channel = found.publications.nodes.find((p) => p.catalog?.title === 'Online Store');
  if (!channel) throw Error(`No sales channel called "Online Store". Found: ${found.publications.nodes.map((p) => p.catalog?.title).join(', ') || 'none'}`);
  const collections = all(COLLECTIONS, 'collections', { channel: channel.id }), products = all(PRODUCTS, 'products');
  const hidden = collections.filter((c) => !c.publishedOnPublication), samples = products.filter(isSample);
  const file = (name) => fs.readFileSync(path.join(HERE, name), 'utf8');
  const jobs = [];
  if (!found.pages.nodes.length) jobs.push(['Create the page "Design your ring"', () => shopify(file('3-ring-builder.graphql'), {}, true)]);
  if (!found.menus.nodes.some((m) => m.handle === 'dg-main')) jobs.push(['Create the large menu', () => shopify(file('4-mega-menu.graphql'), {}, true)]);
  for (const c of hidden) jobs.push([`Show the collection "${c.title}" in the online store`, () => shopify(PUBLISH, { id: c.id, channel: channel.id }, true)]);
  for (const p of samples) jobs.push([`Archive the sample product "${p.title}"`, () => shopify(ARCHIVE, { id: p.id }, true)]);

  if (jobs.length) {
    console.log('\nTo do:'); jobs.forEach(([name]) => console.log('  -', name));
    console.log('\nArchived products are hidden, not deleted. You can bring them back in Shopify admin.');
    const ask = readline.createInterface({ input: process.stdin, output: process.stdout }), answer = await ask.question('Do all of this? Type yes: '); ask.close();
    if (answer.trim().toLowerCase() !== 'yes') return console.log('Nothing was changed.');
    let failed = 0;
    for (const [name, run] of jobs) { try { run(); console.log('done   ', name); } catch (e) { failed++; console.log('FAILED ', name, '\n        ', e.message); } }
    if (failed) { console.log(`\n${failed} step(s) failed. The others are done. Fix the message above and run this again.`); process.exitCode = 1; }
  } else console.log('Page, menu, collections and sample products are all in order.');

  const own = products.filter((p) => p.vendor === 'DiamGrow'), count = (s) => own.filter((p) => p.status === s).length;
  const missing = NEEDED.filter((h) => !collections.some((c) => c.handle === h));
  console.log(`\nYour products: ${own.length} (${count('ACTIVE')} active, ${count('DRAFT')} draft). Customers see only active ones.`);
  if (!own.length) console.log('None are imported yet. Import both CSV files in Shopify admin, under Products, then run this again.');
  if (missing.length) console.log(`The menu links to collections that do not exist yet: ${missing.join(', ')}.${own.length ? '' : ' The CSV import creates most of them.'}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === path.join(HERE, 'finish-store.mjs')) main().catch((e) => { console.error('\n' + e.message); process.exitCode = 1; });
