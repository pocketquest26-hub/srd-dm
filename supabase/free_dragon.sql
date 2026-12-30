-- Free Dragon Access given by the owner. Kept apart from dragon_active (which follows subscriptions),
-- so no plan change or cancellation can turn it off.
-- To give it:  update public.token_accounts set dragon_free = true where user_id = (select id from auth.users where email = '...');
alter table public.token_accounts add column if not exists dragon_free boolean not null default false;
do $mig$
declare
  def text := pg_get_functiondef('public.token_status()'::regprocedure);
  old_line text := '''dragon_active'', acc.dragon_active,';
begin
  if position('acc.dragon_free' in def) > 0 then return; end if;
  if position(old_line in def) = 0 then raise exception 'token_status has changed; not updated'; end if;
  execute replace(def, old_line, '''dragon_active'', (acc.dragon_active or acc.dragon_free),');
end
$mig$;
