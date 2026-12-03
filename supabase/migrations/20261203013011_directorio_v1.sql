create table public.profiles (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(btrim(full_name)) between 1 and 120),
  phone text not null check (phone ~ '^\+[1-9][0-9]{7,14}$'),
  email text,
  facebook_url text,
  is_sw_member boolean not null,
  membership_verified boolean,
  consent_at timestamptz not null default now(),
  consent_version text not null check (char_length(btrim(consent_version)) between 1 and 120),
  created_at timestamptz not null default now(),
  check (not is_sw_member or facebook_url is not null)
);
create index profiles_phone_idx on public.profiles (phone, created_at);

create table public.brands (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.profiles(id),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  description text check (char_length(description) <= 400),
  story text check (char_length(story) <= 1000),
  price_range smallint check (price_range between 1 and 5),
  categories jsonb not null default '[]' check (jsonb_typeof(categories) = 'array'),
  category_proposals text[] not null default '{}',
  locations jsonb not null default '[]' check (jsonb_typeof(locations) = 'array'),
  location_proposals jsonb not null default '[]' check (jsonb_typeof(location_proposals) = 'array'),
  modality text check (modality in ('physical','virtual','both')),
  logo_path text,
  gallery jsonb not null default '[]' check (jsonb_typeof(gallery) = 'array'),
  cover_image_id text,
  offerings jsonb not null default '[]' check (jsonb_typeof(offerings) = 'array'),
  useful_info jsonb not null default '[]' check (jsonb_typeof(useful_info) = 'array'),
  contacts jsonb not null default '[]' check (jsonb_typeof(contacts) = 'array'),
  primary_contact_id text,
  video_url text,
  status text not null default 'pending' check (status in ('pending','approved','submitted','published','rejected','archived')),
  reference_url text not null check (char_length(reference_url) between 1 and 2048),
  initial_description text not null check (char_length(btrim(initial_description)) between 1 and 500),
  plan text not null check (plan in ('founder','founder_video')),
  amount_cop integer check (amount_cop >= 0),
  form_token_hash text unique check (form_token_hash ~ '^[a-f0-9]{64}$'),
  form_token_expires_at timestamptz,
  payment_receipt_path text,
  payment_verified_at timestamptz,
  approved_at timestamptz,
  submitted_at timestamptz,
  published_at timestamptz,
  request_key uuid not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((form_token_hash is null) = (form_token_expires_at is null)),
  check (status <> 'published' or (published_at is not null and payment_verified_at is not null and amount_cop is not null))
);
create index brands_status_idx on public.brands (status, created_at desc);
create index brands_profile_idx on public.brands (profile_id);

alter table public.profiles enable row level security;
alter table public.brands enable row level security;
revoke all on public.profiles, public.brands from public, anon, authenticated;
grant select, insert, update on public.profiles, public.brands to service_role;

create function public.directorio_touch_brand() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;
revoke execute on function public.directorio_touch_brand() from public, anon, authenticated;
create trigger directorio_touch_brand before update on public.brands
for each row execute function public.directorio_touch_brand();

create function public.directorio_apply(
  request_id uuid, slug_base text, person_name text, brand_name text, whatsapp text,
  facebook text, member boolean, consent text, chosen_plan text, reference text, initial text
) returns text
language plpgsql set search_path = ''
as $$
declare
  existing record;
  person_id uuid;
  brand_id uuid := gen_random_uuid();
begin
  perform pg_catalog.pg_advisory_xact_lock(17, pg_catalog.hashtext(request_id::text));
  select b.name, b.plan, b.reference_url, b.initial_description, p.full_name, p.phone, p.facebook_url, p.is_sw_member
    into existing from public.brands b join public.profiles p on p.id = b.profile_id where b.request_key = request_id;
  if found then
    return case when (existing.name, existing.plan, existing.reference_url, existing.initial_description, existing.full_name,
      existing.phone, existing.facebook_url, existing.is_sw_member)
      is not distinct from (brand_name, chosen_plan, reference, initial, person_name, whatsapp, facebook, member)
      then 'ok' else 'duplicate' end;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(18, pg_catalog.hashtext(whatsapp));
  if (select count(*) from public.profiles where phone = whatsapp and created_at > now() - interval '1 hour') >= 5 then
    return 'limited';
  end if;
  insert into public.profiles (full_name, phone, facebook_url, is_sw_member, consent_version)
    values (person_name, whatsapp, facebook, member, consent) returning id into person_id;
  insert into public.brands (id, profile_id, name, slug, request_key, plan, reference_url, initial_description)
    values (brand_id, person_id, brand_name, slug_base, request_id, chosen_plan, reference, initial)
    on conflict (slug) do nothing;
  if not found then
    insert into public.brands (id, profile_id, name, slug, request_key, plan, reference_url, initial_description)
      values (brand_id, person_id, brand_name, slug_base || '-' || brand_id::text, request_id, chosen_plan, reference, initial);
  end if;
  return 'ok';
end;
$$;

create function public.directorio_approve(
  brand_id uuid, expected_revision timestamptz, member boolean, token_hash text, expires_at timestamptz
) returns boolean
language plpgsql set search_path = ''
as $$
declare
  owner_id uuid;
  prior_member boolean;
begin
  select b.profile_id into owner_id from public.brands b
    where b.id = brand_id and b.status = 'pending' and b.updated_at = expected_revision for update;
  if not found then return false; end if;
  select p.membership_verified into prior_member from public.profiles p where p.id = owner_id for update;
  if prior_member is not null and prior_member <> member then return false; end if;
  update public.profiles set membership_verified = member where id = owner_id;
  update public.brands set status = 'approved', approved_at = now(), form_token_hash = token_hash,
    form_token_expires_at = expires_at where id = brand_id;
  return true;
end;
$$;

create function public.directorio_publish(brand_id uuid, expected_revision timestamptz)
returns text
language plpgsql set search_path = ''
as $$
declare
  candidate public.brands%rowtype;
begin
  perform pg_catalog.pg_advisory_xact_lock(19, 0);
  select * into candidate from public.brands b where b.id = brand_id and b.status = 'submitted' and b.updated_at = expected_revision for update;
  if not found or candidate.payment_verified_at is null then return 'conflict'; end if;
  if exists (
    select 1 from public.brands b
    cross join lateral jsonb_array_elements(b.categories) as existing(category)
    cross join lateral jsonb_array_elements(candidate.categories) as next(category)
    where b.status = 'published' and next.category->>'id' = existing.category->>'id'
      and next.category->>'label' <> existing.category->>'label'
  ) then return 'categories'; end if;

  update public.brands set status = 'published', published_at = coalesce(published_at, now()),
    form_token_hash = null, form_token_expires_at = null where id = brand_id;
  return 'ok';
end;
$$;

revoke all on function public.directorio_apply(uuid,text,text,text,text,text,boolean,text,text,text,text) from public, anon, authenticated;
revoke all on function public.directorio_approve(uuid,timestamptz,boolean,text,timestamptz) from public, anon, authenticated;
revoke all on function public.directorio_publish(uuid,timestamptz) from public, anon, authenticated;
grant execute on function public.directorio_apply(uuid,text,text,text,text,text,boolean,text,text,text,text) to service_role;
grant execute on function public.directorio_approve(uuid,timestamptz,boolean,text,timestamptz) to service_role;
grant execute on function public.directorio_publish(uuid,timestamptz) to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('brand-media','brand-media',false,10485760,array['image/jpeg','image/png']),
  ('private-documents','private-documents',false,10485760,array['image/jpeg','image/png','application/pdf']);
