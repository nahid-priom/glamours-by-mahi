# Product / variant conflicts

| Metric | Source | Target |
| --- | ---: | ---: |
| Products | 3,303 | 3,578 |
| Variants | 3,301 | 3,578 |
| Products without source variants | 2 | — |

Resolution: preserve Mahi default variants for empty `variants[]`. Extra target products are non-Amar catalog coexistence (`LEGITIMATE_SOURCE_TARGET_DIFFERENCE`). No unsafe variant deletion.
