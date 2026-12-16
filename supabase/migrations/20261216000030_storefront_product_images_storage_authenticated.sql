-- Website customers are authenticated but have no staff profile /
-- current_organization_id(). Private bucket product-images only allowed
-- anon SELECT + staff org-folder SELECT, so createSignedUrl failed after login
-- and product cards rendered blank/placeholder.
--
-- Add a public storefront SELECT for authenticated customers (read-only),
-- matching product_images_select_anon. Staff write policies unchanged.

DROP POLICY IF EXISTS product_images_select_storefront_authenticated ON storage.objects;
CREATE POLICY product_images_select_storefront_authenticated
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'product-images');

COMMENT ON POLICY product_images_select_storefront_authenticated ON storage.objects IS
  'Logged-in website customers may read product-images for signed storefront URLs (same scope as anon).';
