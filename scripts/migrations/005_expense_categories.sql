-- Expense categories that an admin adds from the Expenses page (the standard 13 stay in the code).
-- Only adds things: no existing table, column or row is changed or removed. Safe to run more than once.

create table if not exists expense_categories (
  id serial primary key,
  name text not null,
  hindi text not null default '',
  created_by text not null default '',
  created_at text not null
);
-- "Travel" and "travel" are the same category.
create unique index if not exists expense_categories_name_unique on expense_categories (lower(name));
-- The app connects as the table owner. This closes the table to Supabase's public API.
alter table expense_categories enable row level security;
