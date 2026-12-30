-- PocketQuest "share with a friend" rewards and the sign-up memory list.
-- Adds one table, a few columns and functions. Nothing is deleted.

-- 1) A scrambled (hashed) memory of every email that has ever signed up.
--    It is NOT removed when an account is deleted, so deleting and signing up again cannot earn free tokens twice.
create table if not exists public.used_emails (
  email_hash text primary key,
  first_user_id uuid,
  first_seen timestamptz not null default now()
);
alter table public.used_emails enable row level security;
revoke all on public.used_emails from anon, authenticated;

-- Lower-cases and removes "+tag" (and dots for Gmail) so tricks like name+1@gmail.com count as the same address.
create or replace function public.normalize_email(p text)
returns text
language sql
immutable
as $$
  select case
    when p is null or position('@' in p) = 0 then null
    else (
      select case
        when d in ('gmail.com', 'googlemail.com') then replace(split_part(l, '+', 1), '.', '') || '@gmail.com'
        else split_part(l, '+', 1) || '@' || d
      end
      from (select lower(trim(split_part(p, '@', 1))) as l, lower(trim(split_part(p, '@', 2))) as d) x
    )
  end
$$;

create or replace function public.email_hash(p text)
returns text
language sql
immutable
as $$
  select case when public.normalize_email(p) is null then null
         else encode(sha256(convert_to(public.normalize_email(p), 'UTF8')), 'hex') end
$$;

-- Remember every new email automatically.
create or replace function public.record_used_email()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email is not null then
    insert into public.used_emails (email_hash, first_user_id)
    values (public.email_hash(new.email), new.id)
    on conflict (email_hash) do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists record_used_email_trg on auth.users;
create trigger record_used_email_trg
  after insert or update of email on auth.users
  for each row execute function public.record_used_email();

-- Existing players are remembered too (they can never claim a "new friend" reward).
insert into public.used_emails (email_hash, first_user_id, first_seen)
select public.email_hash(email), id, created_at from auth.users where email is not null
on conflict (email_hash) do nothing;

-- 2) Share codes and who invited whom.
alter table public.token_accounts add column if not exists referral_code text;
alter table public.token_accounts add column if not exists referred_by uuid references auth.users(id) on delete set null;
alter table public.token_accounts add column if not exists referral_rewarded boolean not null default false;
alter table public.token_accounts add column if not exists referral_count integer not null default 0;
create unique index if not exists token_accounts_referral_code_uniq on public.token_accounts (referral_code) where referral_code is not null;

-- 3) token_status now: no free tokens for an email that signed up before, and it makes the share code.
create or replace function public.token_status()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  acc public.token_accounts%rowtype;
  em text;
  h text;
  free integer := 100;
  tries integer := 0;
begin
  if uid is null then raise exception 'not signed in'; end if;
  select email into em from auth.users where id = uid;
  h := public.email_hash(em);
  if h is not null then
    insert into public.used_emails (email_hash, first_user_id) values (h, uid) on conflict (email_hash) do nothing;
    if exists (select 1 from public.used_emails where email_hash = h and first_user_id is distinct from uid) then
      free := 0;
    end if;
  end if;

  insert into public.token_accounts (user_id, balance) values (uid, free) on conflict (user_id) do nothing;
  if found and free > 0 then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (uid, free, free, 'signup_free', uid::text);
  end if;

  select * into acc from public.token_accounts where user_id = uid;
  while acc.referral_code is null and tries < 5 loop
    tries := tries + 1;
    begin
      update public.token_accounts set referral_code = upper(substr(md5(random()::text || uid::text || tries::text), 1, 8))
      where user_id = uid returning * into acc;
    exception when unique_violation then
      null;
    end;
  end loop;

  return json_build_object(
    'balance', acc.balance,
    'is_owner', acc.is_owner,
    'dragon_active', acc.dragon_active,
    'plan_tokens', acc.plan_tokens,
    'subscription_status', acc.subscription_status,
    'customer_id', acc.stripe_customer_id,
    'referral_code', acc.referral_code,
    'referral_count', acc.referral_count
  );
end;
$$;

-- 4) A new player who came through a friend's link claims the reward (20 tokens each).
--    Rules: real account with an email, new (under 7 days), email never used before, has played one turn,
--    cannot be yourself, and one friend can bring in at most 10 players.
create or replace function public.claim_referral(p_code text)
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  me auth.users%rowtype;
  acc public.token_accounts%rowtype;
  sponsor public.token_accounts%rowtype;
  h text;
  reward constant integer := 20;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.token_status();
  select * into me from auth.users where id = uid;
  if coalesce(me.is_anonymous, false) or me.email is null then
    return json_build_object('status', 'pending', 'why', 'needs_account');
  end if;

  select * into acc from public.token_accounts where user_id = uid for update;
  if acc.referral_rewarded or acc.referred_by is not null then
    return json_build_object('status', 'done');
  end if;

  select * into sponsor from public.token_accounts where referral_code = upper(trim(p_code)) for update;
  if not found then return json_build_object('status', 'rejected', 'why', 'bad_code'); end if;
  if sponsor.user_id = uid then return json_build_object('status', 'rejected', 'why', 'self'); end if;
  if me.created_at < now() - interval '7 days' then return json_build_object('status', 'rejected', 'why', 'not_new'); end if;

  h := public.email_hash(me.email);
  if exists (select 1 from public.used_emails where email_hash = h and first_user_id is distinct from uid) then
    return json_build_object('status', 'rejected', 'why', 'email_used');
  end if;
  if sponsor.referral_count >= 10 then return json_build_object('status', 'rejected', 'why', 'sponsor_full'); end if;

  if not exists (select 1 from public.token_ledger where user_id = uid and (delta < 0 or reason like 'owner_use:%')) then
    return json_build_object('status', 'pending', 'why', 'play_first');
  end if;

  update public.token_accounts set referred_by = sponsor.user_id, referral_rewarded = true, updated_at = now() where user_id = uid;
  update public.token_accounts set referral_count = referral_count + 1, updated_at = now() where user_id = sponsor.user_id;
  perform public.grant_tokens(uid, reward, 'referral_joined', uid::text);
  perform public.grant_tokens(sponsor.user_id, reward, 'referral_sponsor', uid::text);
  return json_build_object('status', 'rewarded', 'tokens', reward);
end;
$$;

revoke all on function public.claim_referral(text) from public, anon;
grant execute on function public.claim_referral(text) to authenticated;
