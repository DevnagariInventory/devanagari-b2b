-- Author transparency: which edition each print order was for, and a history of changes that an author may read.
-- Only adds things: no existing table, column or row is changed or removed. Safe to run more than once.
-- Run this BEFORE deploying the code that uses it.

alter table print_orders add column if not exists edition text not null default '';

-- Written in words that are safe to show the author (no costs, no other people's data).
create table if not exists author_history (
  id serial primary key,
  author_id integer not null
    constraint author_history_author_id_authors_id_fk references authors(id) on delete cascade,
  at text not null,                        -- "yyyy-mm-dd hh:mm:ss"
  summary text not null,
  created_by text not null default ''      -- who made the change; shown to the publisher only
);
create index if not exists author_history_author_idx on author_history (author_id, at);
-- The app connects as the table owner. This closes the table to Supabase's public API.
alter table author_history enable row level security;
