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
