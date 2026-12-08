-- Three royalty methods per book (MRP %, profit %, fixed amount), each from a chosen date.
-- Only adds things: no existing table, column or row is changed or removed. Safe to run more than once.

create table if not exists royalty_terms (
  id serial primary key,
  product_id integer not null
    constraint royalty_terms_product_id_products_id_fk references products(id) on delete cascade,
  method text not null,               -- mrp, profit or fixed
  value double precision not null,    -- percent for mrp/profit, rupees per copy for fixed
  cost double precision not null default 0, -- cost per copy, used by the profit method
  effective_from text not null,       -- yyyy-mm-dd
  created_by text not null default '',
  created_at text not null
);
create unique index if not exists royalty_terms_product_from_unique on royalty_terms (product_id, effective_from);
-- The app connects as the table owner. This closes the table to Supabase's public API.
alter table royalty_terms enable row level security;

-- What an online / retail copy was sold for (needed to work out profit). Empty = the book's selling price.
alter table book_entries add column if not exists unit_price double precision;
