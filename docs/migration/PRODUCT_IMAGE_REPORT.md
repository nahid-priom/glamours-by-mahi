# Product image report

| Metric | Value |
| --- | ---: |
| Target products | 3,578 |
| `product_images` rows | 1,540 |
| Distinct products with cover | 1,540 |
| Last import attempted (eligible remaining) | 0 |

Pipeline: download Amar URL → Supabase `product-images` bucket → `product_images` cover + variant `image_path`. Nopic / missing source images not invented. Org id now reads `MIGRATION_ORG_ID`.
