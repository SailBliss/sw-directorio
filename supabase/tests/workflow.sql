begin;
do $$
declare
  app_key uuid := gen_random_uuid();
  second_key uuid := gen_random_uuid();
  slug_name text := 'marca-sintetica';
  brand_id uuid;
  revision timestamptz;
  owner_id uuid;
  code text;
  issued boolean;
begin
  if has_table_privilege('anon', 'public.brands', 'select')
    or has_table_privilege('authenticated', 'public.profiles', 'select')
    or has_table_privilege('authenticated', 'public.brands', 'update')
    or has_function_privilege('anon', 'public.directorio_approve(uuid,timestamptz,boolean,text,timestamptz)', 'execute')
    or has_function_privilege('authenticated', 'public.directorio_publish(uuid,timestamptz)', 'execute')
    or has_function_privilege('anon', 'public.directorio_apply(uuid,text,text,text,text,text,boolean,text,text,text,text)', 'execute') then
    raise exception 'Unexpected Data API privileges';
  end if;
  if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relname in ('brands','profiles') and c.relrowsecurity) <> 2 then
    raise exception 'RLS is not enabled on both tables';
  end if;
  if (select count(*) from storage.buckets where id in ('brand-media','private-documents') and not public) <> 2 then
    raise exception 'Two private buckets are required';
  end if;

  code := public.directorio_apply(app_key, slug_name, 'Persona sintética', 'Marca sintética', '+573000001234',
    null, false, 'consentimiento-prueba', 'founder', 'https://example.test', 'Descripción de prueba');
  if code <> 'ok' then raise exception 'F1 initial request failed'; end if;
  code := public.directorio_apply(app_key, slug_name, 'Persona sintética', 'Marca sintética', '+573000001234',
    null, false, 'consentimiento-prueba', 'founder', 'https://example.test', 'Descripción de prueba');
  if code <> 'ok' or (select count(*) from public.profiles where phone = '+573000001234') <> 1 then
    raise exception 'F1 retry created a second profile';
  end if;
  code := public.directorio_apply(app_key, slug_name, 'Persona sintética', 'Otra marca', '+573000001234',
    null, false, 'consentimiento-prueba', 'founder', 'https://example.test', 'Descripción de prueba');
  if code <> 'duplicate' then raise exception 'F1 reused request key with changed payload'; end if;
  code := public.directorio_apply(second_key, slug_name, 'Persona sintética', 'Marca sintética', '+573000001234',
    null, false, 'consentimiento-prueba', 'founder', 'https://example.test', 'Descripción de prueba');
  if code <> 'ok' or (select count(*) from public.brands where request_key in (app_key, second_key) and slug like slug_name || '%') <> 2 then
    raise exception 'Separate request or slug collision failed';
  end if;

  select id, updated_at, profile_id into brand_id, revision, owner_id from public.brands where request_key = app_key;
  issued := public.directorio_approve(brand_id, revision, true, repeat('a', 64), now() + interval '30 days');
  if not issued or not (select membership_verified from public.profiles where id = owner_id) then
    raise exception 'Approval or membership verification failed';
  end if;
  if public.directorio_approve(brand_id, revision, false, repeat('b', 64), now() + interval '30 days') then
    raise exception 'Stale approval unexpectedly succeeded';
  end if;
  if public.directorio_publish(brand_id, revision) <> 'conflict' then raise exception 'Non-submitted brand was published'; end if;

  update public.brands set status = 'submitted', amount_cop = 60000 where id = brand_id returning updated_at into revision;
  if public.directorio_publish(brand_id, revision) <> 'conflict' then raise exception 'Unverified payment was accepted'; end if;
  update public.brands set payment_verified_at = now() where id = brand_id returning updated_at into revision;
  if public.directorio_publish(brand_id, revision) <> 'ok' then raise exception 'Verified publication failed'; end if;
  if not exists (select 1 from public.brands where id = brand_id and status = 'published'
    and form_token_hash is null and form_token_expires_at is null and amount_cop = 60000) then
    raise exception 'Publication did not revoke token or retain amount';
  end if;
end;
$$;
rollback;
