# Diamgrowjewels

Shopify theme for DiamGrow Jewels, based on Shopify's Dawn theme. Homepage sections, header and footer are the `dg-*` files in `sections/`; their styles are in `assets/dg.css`.

The jewelry pictures in `assets/dg-*.webp` are 3D placeholder renders. Replace them with real photos before publishing.

## Run it locally against a Shopify store

Needs Node.js 22.12 or newer and Shopify CLI.

```bash
shopify theme dev --store YOUR-STORE.myshopify.com
```

Open http://127.0.0.1:9292. This uses a temporary development theme, so the live theme does not change.

## Product setup in Shopify

- Options: `Metal` and `Carat`. Ring size is saved on the order line, not as a variant.
- Set the product type to `Ring` to show the ring size field.
- Optional product metafields, namespace `diamond`: `color`, `clarity`, `report`.

## 3D ring builder

`assets/dg-ring3d.js` draws the ring with plain WebGL2, no library. It is used by the builder page (`sections/dg-builder.liquid`, template `page.design-ring`) and by the homepage hero when "Show a 3D ring" is on. Run `setup/3-ring-builder.graphql` once to create the page.

To add a choice, add the radio button in `dg-builder.liquid` and handle its value in `build()` (shape: `CUTS`, metal: `TINT`).

## Look, logo and menu
- Colors are the variables at the top of `assets/dg.css`: `--navy`, `--night`, `--ice`, `--soft`. `config/settings_data.json` holds the same colors for Shopify's own pages.
- The logo is `snippets/dg-logo.liquid`, drawn in code, so it takes the color around it. A logo picked in the theme editor replaces it.
- The header uses the menu `dg-main` (run `setup/4-mega-menu.graphql` once). Until it exists, the header falls back to `dg-shop`. Three menu levels make columns. An item named after a stone shape gets that shape's icon.
- `sections/dg-versus.liquid` shows one stone as diamond and as moissanite. Both are live `RingView`s with `loose: true`.
- `assets/dg-cut-*`, `dg-style-*` and `dg-feature-*` are pictures taken from our own 3D ring code, not photos of products.

## Finish the store
`node setup/finish-store.mjs` creates the ring page and the large menu if they are missing, shows every collection in the online store, and archives Shopify's sample products. It lists the changes and asks first. Products with the vendor `DiamGrow` are never changed.
