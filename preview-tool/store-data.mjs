// Sample catalog for the local store. None of this is part of the theme or sent to Shopify.
const METALS = [['14K yellow gold', 'y', 0], ['14K white gold', 'w', 0], ['14K rose gold', 'r', 0], ['Platinum', 'w', 320]];
const solitaire = (shape, file, base) => ({
  handle: `${shape.toLowerCase()}-solitaire-ring`, title: `${shape} solitaire ring`, type: 'Ring', file, close: true, tags: [shape],
  collections: ['engagement-rings'], carats: [['1 ct', base], ['1.5 ct', base + 380], ['2 ct', base + 820]],
  description: `<p>One ${shape.toLowerCase()} lab-grown diamond, held by slim prongs on a plain polished band.</p>`
});
const defs = [
  solitaire('Oval', 'oval', 1450), solitaire('Round', 'round', 1490), solitaire('Emerald', 'emerald', 1420),
  solitaire('Pear', 'pear-ring', 1390), solitaire('Cushion', 'cushion', 1380), solitaire('Marquise', 'marquise', 1360),
  { handle: 'round-eternity-band', title: 'Round eternity band', type: 'Ring', file: 'band', tags: ['Round'], collections: ['wedding-bands'], carats: [['2 ct total', 1180], ['3 ct total', 1640]], description: '<p>Round lab-grown diamonds all the way around. A full eternity band cannot be resized, so check your size first.</p>' },
  { handle: 'round-stud-earrings', title: 'Round stud earrings', type: 'Earrings', file: 'studs', tags: ['Round'], collections: ['earrings'], carats: [['1 ct total', 590], ['2 ct total', 890], ['3 ct total', 1290]], description: '<p>A matched pair of round lab-grown diamonds in four-prong settings.</p>' },
  { handle: 'tennis-bracelet', title: 'Tennis bracelet', type: 'Bracelet', file: 'tennis', tags: ['Round'], collections: ['bracelets'], carats: [['5 ct total', 2380], ['8 ct total', 3260]], description: '<p>A flexible line of round lab-grown diamonds. Seven inches long.</p>' },
  { handle: 'pear-pendant', title: 'Pear pendant', type: 'Pendant', file: 'pendant', tags: ['Pear'], collections: ['pendants'], carats: [['1 ct', 760], ['2 ct', 1240]], description: '<p>A single pear-shaped lab-grown diamond on an 18-inch chain.</p>' }
];
let vid = 1000, iid = 1;
export const products = defs.map((d, n) => {
  const img = {}, images = [];
  const addImg = (m, suffix, label) => { const i = { id: iid++, file: `${d.file}${suffix}-${m}.webp`, alt: `${d.title}, ${label}` }; images.push(i); return i; };
  for (const [name, m] of METALS.slice(0, 3)) { img[m] = addImg(m, '', name.slice(4)); if (d.close) addImg(m, '-close', `${name.slice(4)}, close up`); }
  const url = `/products/${d.handle}`;
  const variants = METALS.flatMap(([metal, m, extra]) => d.carats.map(([ct, usd], ci) => {
    const id = vid++;
    return { id, title: `${metal} / ${ct}`, options: [metal, ct], price: (usd + extra) * 100, url: `${url}?variant=${id}`, featured_image: img[m],
      available: !(d.file === 'marquise' && m === 'r' && ci === 2) }; // one sold-out variant, so that state can be seen
  }));
  const prices = variants.map(v => v.price);
  return { id: n + 1, object_type: 'product', handle: d.handle, title: d.title, type: d.type, tags: d.tags, url, description: d.description, collections: d.collections, images, featured_image: images[0], variants,
    has_only_default_variant: false, available: variants.some(v => v.available), price: Math.min(...prices), price_min: Math.min(...prices), price_varies: Math.min(...prices) !== Math.max(...prices),
    option_names: ['Metal', 'Carat'], metafields: { diamond: { color: 'F or better', clarity: 'VS2 or better', report: d.close ? 'IGI, included' : null } } };
});
const C = [['all', 'All jewelry', ''], ['engagement-rings', 'Engagement rings', ''], ['wedding-bands', 'Wedding bands', ''], ['earrings', 'Earrings', ''], ['bracelets', 'Bracelets', ''], ['pendants', 'Pendants', '']];
export const collections = Object.fromEntries(C.map(([handle, title, description]) => {
  const list = products.filter(p => handle === 'all' || p.collections.includes(handle));
  return [handle, { handle, title, description, url: `/collections/${handle}`, products: list, products_count: list.length }];
}));
export const menu = { links: C.slice(1).map(([h, title]) => ({ title, url: `/collections/${h}` })) };
export const policies = ['Refund policy', 'Shipping policy', 'Privacy policy', 'Terms of service'].map(title => ({ title, url: '/policies/' + title.toLowerCase().replaceAll(' ', '-') }));
