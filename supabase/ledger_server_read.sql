-- Lets the server (not players) read the token history, so the first-purchase bonus is only given once.
grant select on table public.token_ledger to service_role;
