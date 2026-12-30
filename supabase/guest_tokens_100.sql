-- Already applied. Guests start with 100 tokens. The other 400 are added once, when the guest saves the account
-- with an email that was never used before (see "verified_free" in public.token_status).
do $mig$
declare
  def text := pg_get_functiondef('public.token_status()'::regprocedure);
  a text := E'      free := 0;\n    end if;\n  end if;\n';
  b text := E'  select * into acc from public.token_accounts where user_id = uid;\n  while';
begin
  if position('verified_free' in def) > 0 then return; end if;
  if position(a in def) = 0 or position(b in def) = 0 then raise exception 'token_status has changed; not updated'; end if;
  def := replace(def, a, E'      free := 0;\n    end if;\n  else\n    free := 100;\n  end if;\n');
  def := replace(def, b, E'  if h is not null and free = 500 and exists (select 1 from public.token_ledger where user_id = uid and reason = ''signup_free'' and delta = 100) then\n    perform public.grant_tokens(uid, 400, ''verified_free'', uid::text);\n  end if;\n\n' || b);
  execute def;
end
$mig$;
