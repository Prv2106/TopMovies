-- Accounts are username + password only: no email means sign-up can't reveal who is registered,
-- and there's less personal data to protect.
drop index if exists users_email_key;
alter table users drop column if exists email;

-- Rate-limit counters live in the database so they hold across processes and serverless instances.
create table rate_limits (
  key      text primary key,
  count    integer not null,
  reset_at timestamptz not null
);
alter table rate_limits enable row level security;
