# Diamgrowjewels

Shopify theme for DiamGrow Jewels, based on Shopify's Dawn theme. Homepage sections, header and footer are the `dg-*` files in `sections/`; their styles are in `assets/dg.css`.

The jewelry pictures in `assets/dg-*.webp` are 3D placeholder renders. Replace them with real photos before publishing.

## Run a local test store

Needs Node.js 20.11 or newer. No Shopify account is needed.

```bash
cd preview-tool && npm ci && npm run dev
```

Open http://localhost:9292. Edit a theme file, save, and refresh the page.

`npm run demo` writes `store-demo.html`, the same store in a single file.

The local store renders the theme's own Liquid files, but Shopify itself is imitated: products come from `preview-tool/store-data.mjs`, and checkout, accounts and policies are stand-ins. Always check a change in a real Shopify theme preview before publishing.

## Product setup in Shopify

- Options: `Metal` and `Carat`. Ring size is saved on the order line, not as a variant.
- Set the product type to `Ring` to show the ring size field.
- Optional product metafields, namespace `diamond`: `color`, `clarity`, `report`.
