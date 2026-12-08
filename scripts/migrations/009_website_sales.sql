-- Website sales for author royalty. The ERP keeps its own copy of what the website sold, per book per day.
-- Only adds tables: no existing table, column or row is changed or removed. Safe to run more than once.
-- Run this BEFORE deploying the code that uses it.

-- Which ERP author or book a website one is, so a rename on either side doesn't create a second copy.
create table if not exists web_links (
  kind text not null check (kind in ('author', 'book')),
  website_id text not null,
  erp_id integer not null,
  primary key (kind, website_id)
);

-- Replaced as a whole on every sync, so cancellations and refunds drop out by themselves.
create table if not exists web_sales (
  id serial primary key,
  date text not null,                       -- "yyyy-mm-dd", the day the order was placed
  product_id integer not null
    constraint web_sales_product_id_products_id_fk references products(id) on delete cascade,
  quantity integer not null check (quantity > 0),
  amount double precision not null
);
create unique index if not exists web_sales_day_book on web_sales (date, product_id);
create index if not exists web_sales_product_idx on web_sales (product_id);

-- One row: when the website was last read, and how that went.
create table if not exists web_sync (
  id integer primary key,
  at text not null,
  ok boolean not null,
  message text not null default ''
);

-- The app connects as the table owner. This closes the tables to Supabase's public API.
alter table web_links enable row level security;
alter table web_sales enable row level security;
alter table web_sync enable row level security;
