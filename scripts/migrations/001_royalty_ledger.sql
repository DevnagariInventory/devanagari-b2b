-- Royalty & stock ledger, online/retail sales, returns, and selling-invoice dispatch details.
-- Only adds things: no existing table, column or row is changed or removed. Safe to run more than once.

create table if not exists book_entries (
  id serial primary key,
  product_id integer not null
    constraint book_entries_product_id_products_id_fk references products(id) on delete restrict,
  invoice_id integer
    constraint book_entries_invoice_id_invoices_id_fk references invoices(id) on delete restrict,
  type text not null,
  quantity integer not null,
  date text not null,
  channel text not null default '',
  reference text not null default '',
  note text not null default '',
  created_by text not null default '',
  created_at text not null
);
-- The app connects as the table owner. This closes the table to Supabase's public API.
alter table book_entries enable row level security;

alter table royalty_payments add column if not exists reference text not null default '';
alter table invoices add column if not exists transport text not null default '';
alter table invoices add column if not exists bundles text not null default '';
alter table invoices add column if not exists order_no text not null default '';
