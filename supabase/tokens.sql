-- PocketQuest token system. Only ADDS new tables and functions; nothing existing is changed.
-- Players read their own rows. All changes go through the functions below.

create table if not exists public.token_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  is_owner boolean not null default false,          -- free play for the game's owner (usage is still logged)
  dragon_active boolean not null default false,     -- Dragon Access subscription is active
  plan_tokens integer,                              -- tokens per month of the active plan
  stripe_customer_id text,
  stripe_subscription_id text,
  subscription_status text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.token_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null,
  balance_after integer not null,
  reason text not null,
  ref text,
  created_at timestamptz not null default now()
);

-- The same payment can never be credited twice.
create unique index if not exists token_ledger_reason_ref_uniq on public.token_ledger (reason, ref) where ref is not null;
create index if not exists token_ledger_user_idx on public.token_ledger (user_id, created_at desc);

alter table public.token_accounts enable row level security;
alter table public.token_ledger enable row level security;

drop policy if exists "read own token account" on public.token_accounts;
create policy "read own token account" on public.token_accounts for select using (auth.uid() = user_id);
drop policy if exists "read own token ledger" on public.token_ledger;
create policy "read own token ledger" on public.token_ledger for select using (auth.uid() = user_id);

-- Makes the signed-in player's account (100 free tokens, once) and returns their status.
create or replace function public.token_status()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  acc public.token_accounts%rowtype;
begin
  if uid is null then raise exception 'not signed in'; end if;
  insert into public.token_accounts (user_id, balance) values (uid, 100) on conflict (user_id) do nothing;
  if found then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (uid, 100, 100, 'signup_free', uid::text);
  end if;
  select * into acc from public.token_accounts where user_id = uid;
  return json_build_object(
    'balance', acc.balance,
    'is_owner', acc.is_owner,
    'dragon_active', acc.dragon_active,
    'plan_tokens', acc.plan_tokens,
    'subscription_status', acc.subscription_status,
    'customer_id', acc.stripe_customer_id
  );
end;
$$;

-- Takes tokens from the signed-in player. The game owner is never charged, but use is logged.
create or replace function public.spend_tokens(p_amount integer, p_reason text default 'turn', p_ref text default null)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  acc public.token_accounts%rowtype;
  newbal integer;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_amount < 0 or p_amount > 100 then raise exception 'bad amount'; end if;
  perform public.token_status();
  select * into acc from public.token_accounts where user_id = uid for update;
  if acc.is_owner then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (uid, 0, acc.balance, 'owner_use:' || p_reason, p_ref);
    return json_build_object('ok', true, 'balance', acc.balance);
  end if;
  if acc.balance < p_amount then
    return json_build_object('ok', false, 'balance', acc.balance);
  end if;
  update public.token_accounts set balance = balance - p_amount, updated_at = now() where user_id = uid returning balance into newbal;
  insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (uid, -p_amount, newbal, p_reason, p_ref);
  return json_build_object('ok', true, 'balance', newbal);
end;
$$;

-- Adds tokens (a purchase, a subscription period). Server only. Safe to call twice with the same reason + ref.
create or replace function public.grant_tokens(p_user uuid, p_amount integer, p_reason text, p_ref text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  newbal integer;
begin
  if p_amount <= 0 or p_amount > 100000 then raise exception 'bad amount'; end if;
  insert into public.token_accounts (user_id, balance) values (p_user, 100) on conflict (user_id) do nothing;
  if found then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, 100, 100, 'signup_free', p_user::text);
  end if;
  if p_ref is not null and exists (select 1 from public.token_ledger where reason = p_reason and ref = p_ref) then
    return json_build_object('ok', true, 'duplicate', true);
  end if;
  update public.token_accounts set balance = balance + p_amount, updated_at = now() where user_id = p_user returning balance into newbal;
  insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, p_amount, newbal, p_reason, p_ref);
  return json_build_object('ok', true, 'duplicate', false, 'balance', newbal);
exception when unique_violation then
  return json_build_object('ok', true, 'duplicate', true);
end;
$$;

-- Records the player's Stripe customer and subscription state. Server only.
create or replace function public.set_subscription(
  p_user uuid, p_active boolean, p_dragon boolean, p_plan_tokens integer,
  p_customer text, p_subscription text, p_status text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.token_accounts (user_id, balance) values (p_user, 100) on conflict (user_id) do nothing;
  if found then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, 100, 100, 'signup_free', p_user::text);
  end if;
  update public.token_accounts set
    dragon_active = case when p_active then coalesce(p_dragon, false) else false end,
    plan_tokens = case when p_active then p_plan_tokens else null end,
    stripe_customer_id = coalesce(p_customer, stripe_customer_id),
    stripe_subscription_id = case when p_active then p_subscription else null end,
    subscription_status = p_status,
    updated_at = now()
  where user_id = p_user;
end;
$$;

-- Who may call what.
revoke all on function public.token_status() from public, anon;
revoke all on function public.spend_tokens(integer, text, text) from public, anon;
revoke all on function public.grant_tokens(uuid, integer, text, text) from public, anon, authenticated;
revoke all on function public.set_subscription(uuid, boolean, boolean, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.token_status() to authenticated;
grant execute on function public.spend_tokens(integer, text, text) to authenticated;
grant execute on function public.grant_tokens(uuid, integer, text, text) to service_role;
grant execute on function public.set_subscription(uuid, boolean, boolean, integer, text, text, text) to service_role;
