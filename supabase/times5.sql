-- x5 token change: free tokens 100 -> 500, share reward 20 -> 100, turn cap raised, existing balances and plans x5.

CREATE OR REPLACE FUNCTION public.grant_tokens(p_user uuid, p_amount integer, p_reason text, p_ref text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  newbal integer;
begin
  if p_amount <= 0 or p_amount > 100000 then raise exception 'bad amount'; end if;
  insert into public.token_accounts (user_id, balance) values (p_user, 500) on conflict (user_id) do nothing;
  if found then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, 500, 500, 'signup_free', p_user::text);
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
$function$;

CREATE OR REPLACE FUNCTION public.set_subscription(p_user uuid, p_active boolean, p_dragon boolean, p_plan_tokens integer, p_customer text, p_subscription text, p_status text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.token_accounts (user_id, balance) values (p_user, 500) on conflict (user_id) do nothing;
  if found then
    insert into public.token_ledger (user_id, delta, balance_after, reason, ref) values (p_user, 500, 500, 'signup_free', p_user::text);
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
$function$;

CREATE OR REPLACE FUNCTION public.claim_referral(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  me auth.users%rowtype;
  acc public.token_accounts%rowtype;
  sponsor public.token_accounts%rowtype;
  h text;
  reward constant integer := 100;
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
$function$;

CREATE OR REPLACE FUNCTION public.token_status()
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  acc public.token_accounts%rowtype;
  em text;
  h text;
  free integer := 500;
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
$function$;

CREATE OR REPLACE FUNCTION public.spend_tokens(p_amount integer, p_reason text DEFAULT 'turn'::text, p_ref text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  acc public.token_accounts%rowtype;
  newbal integer;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if p_amount < 0 or p_amount > 500 then raise exception 'bad amount'; end if;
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
$function$;


-- Existing players: every balance and plan size times 5, logged in the ledger (runs once).
do $$
begin
  if exists (select 1 from public.token_ledger where reason = 'x5_conversion') then return; end if;
  insert into public.token_ledger (user_id, delta, balance_after, reason, ref)
    select user_id, balance * 4, balance * 5, 'x5_conversion', user_id::text from public.token_accounts where balance > 0;
  update public.token_accounts set balance = balance * 5, plan_tokens = plan_tokens * 5, updated_at = now();
end $$;
