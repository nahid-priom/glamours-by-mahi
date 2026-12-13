# Remaining Blockers (Performance UAT V3)

| Blocker | Evidence | Business impact | Performance impact | Action | Blocks release? |
| --- | --- | --- | --- | --- | --- |
| No staging clone for concurrent load | Load docs NOT RUN | Cannot prove 25–100 VU scalability | Unknown under peak concurrency | Provide staging project; run `load/mahi-read-only.js` | Soft — ops can go-live with monitoring |
| Full mutation UAT window | Checklist pending | Need cashier concurrency proof | N/A | Schedule isolated UAT | Soft |
| FT / cashbook history = 0 | Live count | Historical cash reports incomplete | None | Client Amar export if available | Historical accounting readiness only |
| 154 purchase lines 404 | Migration tags | Header-only purchases | None | Client Excel/PDF | Historical purchase detail only |
