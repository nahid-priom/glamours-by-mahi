-- Customer directory smoke checks (run in QA harness / local supabase)
-- Expects authenticated org context with customers.read.

-- Directory summary shape
SELECT
  (public.get_customer_directory_summary(NULL) ? 'total_customers') AS has_total_customers,
  (public.get_customer_directory_summary(NULL) ? 'current_due') AS has_current_due,
  (public.get_customer_directory_summary(NULL) ? 'completed_orders') AS has_completed_orders;

-- Cards page shape
SELECT
  (public.get_customer_directory_cards(NULL, NULL, false, NULL, NULL, NULL, 'name', 'asc', 1, 5) ? 'items') AS has_items;
