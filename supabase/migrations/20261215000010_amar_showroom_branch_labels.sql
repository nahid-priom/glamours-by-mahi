-- Sync Amar cutover branch display names/addresses with storefront showrooms.
-- UUIDs and codes stay fixed (product/stock/sales SSOT). Head Office first; then Showroom 01–04.

UPDATE public.branches
SET
  name = 'Head Office',
  address = COALESCE(NULLIF(BTRIM(address), ''), 'Dhaka'),
  updated_at = timezone('utc', now())
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb1'
  AND organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND deleted_at IS NULL;

UPDATE public.branches
SET
  name = 'Showroom 01',
  address = 'Bashundhara City Shopping Mall, Level 3, Block B, Shop No 38',
  phone = '01901384372, 01901384373',
  updated_at = timezone('utc', now())
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb2'
  AND organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND deleted_at IS NULL;

UPDATE public.branches
SET
  name = 'Showroom 02',
  address = 'Bashundhara City Shopping Mall, Level 5, Block D, Shop No 4, 5, 16',
  phone = '01901384374, 01901384375',
  updated_at = timezone('utc', now())
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb3'
  AND organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND deleted_at IS NULL;

UPDATE public.branches
SET
  name = 'Showroom 03',
  address = 'Jamuna Future Park, Level 1, Block B, Shop 035A (1B-035A)',
  phone = '01901384379',
  updated_at = timezone('utc', now())
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb4'
  AND organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND deleted_at IS NULL;

UPDATE public.branches
SET
  name = 'Showroom 04',
  address = 'Centre Point, Level: 2, Shop: A08 & B09 (Beside of Crown Plaza), Uttara, Dhaka (Near Airport)',
  phone = '01901384370',
  updated_at = timezone('utc', now())
WHERE id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbb5'
  AND organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
  AND deleted_at IS NULL;

-- Replace footer showroom cards with the four retail Amar branches (not Head Office).
UPDATE public.website_footer_settings
SET
  showrooms = $json$
[
  {
    "id": "showroom-bng",
    "name": "Showroom 01",
    "subtitle": "Skin Care + Makeup Items",
    "address": "Bashundhara City Shopping Mall, Level 3, Block B, Shop No 38",
    "phones": ["01901384372", "01901384373"],
    "directionsUrl": ""
  },
  {
    "id": "showroom-jam",
    "name": "Showroom 02",
    "subtitle": "Saree, Three-Piece, Two-Piece, Western, Shoes, Bag",
    "address": "Bashundhara City Shopping Mall, Level 5, Block D, Shop No 4, 5, 16",
    "phones": ["01901384374", "01901384375"],
    "directionsUrl": ""
  },
  {
    "id": "showroom-gp",
    "name": "Showroom 03",
    "subtitle": "Cosmetics, Skin Care, Shoes, Saree, Three-Piece, Western Dress",
    "address": "Jamuna Future Park, Level 1, Block B, Shop 035A (1B-035A)",
    "phones": ["01901384379"],
    "directionsUrl": ""
  },
  {
    "id": "showroom-mtj",
    "name": "Showroom 04",
    "subtitle": "Skin Care, Shoes, Bag, Saree, Three-Piece, Western, Gown, Jewellery",
    "address": "Centre Point, Level: 2, Shop: A08 & B09 (Beside of Crown Plaza), Uttara, Dhaka (Near Airport)",
    "phones": ["01901384370"],
    "directionsUrl": ""
  }
]
$json$::jsonb,
  updated_at = timezone('utc', now())
WHERE organization_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
