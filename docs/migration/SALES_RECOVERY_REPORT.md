# Sales recovery report

## Union calculation

- A (original export): **15,684**
- B (recovered from returns via `/order/{id}`): **7,223**
- C (overlap): **0**
- Expected unique: **22,907**
- Target `AMAR-S-*`: **22,907**

## HQ investigation

Additional HQ sales vs original HQ export (276) equal recovered parents (7,223). Recovery metadata assigns selling/processing business **942**. Not a default-HQ mis-assignment of other branches’ original exports (BNG/JAM/GP/MTJ still match export file counts exactly).

## Incomplete items

Conflict audit still flags ~2,328 original sales where target line count &lt; source `saleProducts` length, primarily unmatched barcodes (products not in catalog / barcode drift). Zero-item backfill inserted 586 lines / 513 sales. Remaining gaps documented in private conflict register.
