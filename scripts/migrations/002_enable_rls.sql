-- Closes every table to Supabase's public API (the anon and authenticated roles).
-- The app is not affected: it connects as the table owner, which row level security does not restrict.
-- No policies are added, so the public API can read and change nothing.
alter table audit_logs enable row level security;
alter table authors enable row level security;
alter table categories enable row level security;
alter table company enable row level security;
alter table customers enable row level security;
alter table expenses enable row level security;
alter table invoice_items enable row level security;
alter table invoices enable row level security;
alter table payments enable row level security;
alter table print_orders enable row level security;
alter table printing_presses enable row level security;
alter table product_images enable row level security;
alter table products enable row level security;
alter table quotation_items enable row level security;
alter table quotations enable row level security;
alter table royalty_payments enable row level security;
alter table stock_movements enable row level security;
alter table users enable row level security;
