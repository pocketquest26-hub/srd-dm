-- Free starting tokens are now 100. Re-creates the two server functions that can make a new account.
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
