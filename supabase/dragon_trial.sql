-- One free 7-day Dragon Access trial per account, no card. Kept apart from dragon_active (paid) and dragon_free (owner-given).
alter table public.token_accounts add column if not exists dragon_trial_until timestamptz;

create or replace function public.dragon_trial_ok(p_user uuid) returns boolean
language sql stable security definer set search_path to 'public' as $$
  select exists (
    select 1 from auth.users u
    join public.token_accounts t on t.user_id = u.id
    join public.used_emails e on e.email_hash = public.email_hash(u.email) and e.first_user_id = u.id
    where u.id = p_user and not coalesce(u.is_anonymous, false) and u.email_confirmed_at is not null
      and t.dragon_trial_until is null and not t.dragon_active and not t.dragon_free and not t.is_owner)
$$;
revoke all on function public.dragon_trial_ok(uuid) from public, anon, authenticated;

create or replace function public.start_dragon_trial() returns json
language plpgsql security definer set search_path to 'public' as $$
declare
  uid uuid := auth.uid();
  ends timestamptz;
begin
  if uid is null then raise exception 'not signed in'; end if;
  perform public.token_status();
  perform 1 from public.token_accounts where user_id = uid for update;
  if not public.dragon_trial_ok(uid) then return json_build_object('ok', false); end if;
  update public.token_accounts set dragon_trial_until = now() + interval '7 days', updated_at = now()
    where user_id = uid and dragon_trial_until is null returning dragon_trial_until into ends;
  return json_build_object('ok', ends is not null, 'until', ends);
end;
$$;
revoke all on function public.start_dragon_trial() from public, anon;
grant execute on function public.start_dragon_trial() to authenticated;

do $mig$
declare
  def text := pg_get_functiondef('public.token_status()'::regprocedure);
  a text := '''plan_tokens'', acc.plan_tokens,';
begin
  if position('dragon_trial_until' in def) > 0 then return; end if;
  if position(a in def) = 0 then raise exception 'token_status has changed; not updated'; end if;
  execute replace(def, a, '''dragon_trial_until'', acc.dragon_trial_until,' || E'\n    ' || '''dragon_trial_available'', public.dragon_trial_ok(uid),' || E'\n    ' || a);
end
$mig$;
