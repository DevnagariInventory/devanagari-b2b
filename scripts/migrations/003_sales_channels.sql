-- Sales channels: B2B customer type and the payment gateway fee used to estimate website bank deposits.
-- Only adds columns: no existing table, column or row is changed or removed. Safe to run more than once.

-- '' = not set yet. Otherwise retailer, distributor or coaching.
alter table customers add column if not exists type text not null default '';

alter table company add column if not exists gateway_fee_percent double precision not null default 2;
