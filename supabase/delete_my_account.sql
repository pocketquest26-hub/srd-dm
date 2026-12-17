-- Lets a signed-in player delete their own account and everything in it.
-- Run once in the Supabase SQL editor (or as a migration).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  delete from public.campaign_messages where user_id = uid;
  delete from public.campaigns where user_id = uid;
  delete from public.characters where user_id = uid;
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
