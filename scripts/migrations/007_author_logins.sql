-- Author logins: a user with role 'author' is linked to one author and sees only that author's royalty.
-- Only adds a column: no existing column or row is changed or removed. Safe to run more than once.
-- Run this BEFORE deploying the code that uses it, otherwise nobody can sign in.

alter table users add column if not exists author_id integer
  constraint users_author_id_authors_id_fk references authors(id) on delete set null;
