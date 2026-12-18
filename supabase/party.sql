-- Party play: online parties, table mode and the DM assistant.
-- All party tables are read and written only by the server (service role), so RLS is on with no policies.

create table if not exists public.parties (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references auth.users(id) on delete cascade,
  mode text not null check (mode in ('online', 'table', 'assistant')),
  name text not null,
  invite_code text not null unique,
  status text not null default 'lobby' check (status in ('lobby', 'active', 'ended')),
  settings jsonb not null default '{}'::jsonb,
  state jsonb not null default '{}'::jsonb,
  round integer not null default 0,
  round_started_at timestamptz,
  timer_seconds integer not null default 0,
  resolving_since timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.party_members (
  party_id uuid not null references public.parties(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  campaign_id uuid references public.campaigns(id) on delete set null,
  character_name text not null default '',
  is_host boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key (party_id, user_id)
);
create index if not exists party_members_user on public.party_members (user_id);
create index if not exists party_members_campaign on public.party_members (campaign_id) where left_at is null;

create table if not exists public.party_actions (
  party_id uuid not null references public.parties(id) on delete cascade,
  round integer not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  content text not null,
  dice text not null default '',
  created_at timestamptz not null default now(),
  primary key (party_id, round, user_id)
);

create table if not exists public.party_votes (
  party_id uuid not null references public.parties(id) on delete cascade,
  kind text not null check (kind in ('end', 'timer')),
  round integer not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  value integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (party_id, kind, round, user_id)
);

create table if not exists public.party_messages (
  id bigint generated always as identity primary key,
  party_id uuid not null references public.parties(id) on delete cascade,
  round integer not null default 0,
  kind text not null check (kind in ('dm', 'player', 'chat', 'system', 'assistant')),
  user_id uuid references auth.users(id) on delete set null,
  author text not null default '',
  content text not null,
  created_at timestamptz not null default now()
);
create index if not exists party_messages_party on public.party_messages (party_id, id);

alter table public.parties enable row level security;
alter table public.party_members enable row level security;
alter table public.party_actions enable row level security;
alter table public.party_votes enable row level security;
alter table public.party_messages enable row level security;

-- Takes tokens from a player for a party round. Server only. Safe to repeat (same ref charges once).
create or replace function public.spend_tokens_for(p_user uuid, p_amount integer, p_reason text, p_ref text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  acc public.token_accounts%rowtype;
  newbal integer;
begin
  if p_amount < 0 or p_amount > 500 then raise exception 'bad amount'; end if;
  if p_ref is not null and exists (select 1 from public.token_ledger where user_id = p_user and reason = p_reason and ref = p_ref) then
    select * into acc from public.token_accounts where user_id = p_user;
    return json_build_object('ok', true, 'duplicate', true, 'balance', acc.balance);
  end if;
  select * into acc from public.token_accounts where user_id = p_user for update;
  if not found then
    return json_build_object('ok', false, 'balance', 0);
  end if;
  if acc.is_owner then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, 0, acc.balance, 'owner_use:' || p_reason, p_ref);
    return json_build_object('ok', true, 'balance', acc.balance);
  end if;
  if acc.balance < p_amount then
    return json_build_object('ok', false, 'balance', acc.balance);
  end if;
  update public.token_accounts set balance = balance - p_amount, updated_at = now() where user_id = p_user returning balance into newbal;
  insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, -p_amount, newbal, p_reason, p_ref);
  return json_build_object('ok', true, 'balance', newbal);
exception when unique_violation then
  return json_build_object('ok', true, 'duplicate', true);
end;
$$;
revoke all on function public.spend_tokens_for(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.spend_tokens_for(uuid, integer, text, text) to service_role;

-- Ad views (watch an ad for tokens): our log to compare with the advertiser's own count.
create table if not exists public.ad_views (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  ad_source text not null,
  is_test boolean not null default false,
  status text not null default 'started' check (status in ('started', 'completed', 'abandoned')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  duration_seconds numeric,
  tokens_granted integer not null default 0
);
create index if not exists ad_views_user on public.ad_views (user_id, started_at desc);
create index if not exists ad_views_month on public.ad_views (started_at) where status = 'completed';
alter table public.ad_views enable row level security;
