-- Base schema for the LOCAL Supabase stack, rebuilt from supabase.sql (table dump)
-- plus supabase/prod-export/ (functions, RLS, policies). Mirrors production as-is.
-- Written with "if not exists" / "create or replace" so table and function steps are re-runnable.
-- Known prod gaps are copied, not fixed (see policies: *_member_all ALL policies are permissive).
-- Do NOT re-run the policy section on prod: "create policy" fails if the policy already exists.

-- 1. Extensions (in the extensions schema, as Supabase expects).
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- 2. Tables.
create table if not exists public.organizations (
  id uuid not null default gen_random_uuid(),
  name text not null,
  created_at timestamp with time zone not null default now(),
  alert_settings jsonb not null default '{"sold": false, "empty": true, "offline": true}'::jsonb,
  constraint organizations_pkey primary key (id)
);

create table if not exists public.memberships (
  user_id uuid not null,
  org_id uuid not null,
  role text not null default 'owner'::text check (role = any (array['owner'::text, 'admin'::text, 'editor'::text, 'viewer'::text])),
  created_at timestamp with time zone not null default now(),
  display_name text,
  email text,
  location_scope text not null default 'all'::text,
  constraint memberships_pkey primary key (user_id, org_id),
  constraint memberships_user_id_fkey foreign key (user_id) references auth.users(id),
  constraint memberships_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.locations (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  address text,
  created_at timestamp with time zone not null default now(),
  constraint locations_pkey primary key (id),
  constraint locations_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.playlists (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  name text not null default 'New playlist'::text,
  created_at timestamp with time zone not null default now(),
  constraint playlists_pkey primary key (id),
  constraint playlists_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.screens (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  location_id uuid,
  name text not null default 'New screen'::text,
  orientation text not null default 'landscape'::text check (orientation = any (array['landscape'::text, 'portrait'::text])),
  layout text not null default 'single'::text,
  zones jsonb not null default '[]'::jsonb,
  last_seen timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  default_playlist_id uuid,
  place text not null default ''::text,
  constraint screens_pkey primary key (id),
  constraint screens_org_id_fkey foreign key (org_id) references public.organizations(id),
  constraint screens_location_id_fkey foreign key (location_id) references public.locations(id),
  constraint screens_default_playlist_id_fkey foreign key (default_playlist_id) references public.playlists(id)
);

create table if not exists public.items (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  price numeric not null default 0,
  category text not null default 'Mains'::text,
  available boolean not null default true,
  source text not null default 'manual'::text check (source = any (array['manual'::text, 'clover'::text])),
  clover_id text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint items_pkey primary key (id),
  constraint items_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.media (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  path text not null,
  name text,
  content_type text,
  size_bytes bigint,
  created_at timestamp with time zone not null default now(),
  constraint media_pkey primary key (id),
  constraint media_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.pairing_codes (
  code text not null check (code ~ '^[A-HJ-NP-Z2-9]{6}$'::text),
  expires_at timestamp with time zone not null,
  claimed_screen_id uuid,
  created_at timestamp with time zone not null default now(),
  secret_hash text not null default ''::text,
  constraint pairing_codes_pkey primary key (code),
  constraint pairing_codes_claimed_screen_id_fkey foreign key (claimed_screen_id) references public.screens(id)
);

create table if not exists public.devices (
  id uuid not null default gen_random_uuid(),
  screen_id uuid not null unique,
  token_hash text not null unique,
  created_at timestamp with time zone not null default now(),
  constraint devices_pkey primary key (id),
  constraint devices_screen_id_fkey foreign key (screen_id) references public.screens(id)
);

create table if not exists public.clover_connections (
  org_id uuid not null,
  merchant_id text not null,
  access_token text not null,
  refresh_token text,
  token_expires_at timestamp with time zone,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  constraint clover_connections_pkey primary key (org_id),
  constraint clover_connections_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.playlist_items (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  playlist_id uuid not null,
  position integer not null default 0,
  design_screen_id uuid not null,
  duration_sec integer not null default 10 check (duration_sec >= 2),
  transition text not null default 'fade'::text check (transition = any (array['fade'::text, 'slide'::text, 'none'::text])),
  created_at timestamp with time zone not null default now(),
  screen_id uuid not null,
  constraint playlist_items_pkey primary key (id),
  constraint playlist_items_org_id_fkey foreign key (org_id) references public.organizations(id),
  constraint playlist_items_playlist_id_fkey foreign key (playlist_id) references public.playlists(id),
  constraint playlist_items_design_screen_id_fkey foreign key (design_screen_id) references public.screens(id),
  constraint playlist_items_screen_id_fkey foreign key (screen_id) references public.screens(id)
);

create table if not exists public.schedule_rules (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  screen_id uuid not null,
  playlist_id uuid,
  days smallint[] not null default '{1,2,3,4,5}'::smallint[],
  time_from time without time zone not null default '09:00:00'::time without time zone,
  time_to time without time zone not null default '17:00:00'::time without time zone,
  created_at timestamp with time zone not null default now(),
  position integer not null default 0,
  constraint schedule_rules_pkey primary key (id),
  constraint schedule_rules_org_id_fkey foreign key (org_id) references public.organizations(id),
  constraint schedule_rules_screen_id_fkey foreign key (screen_id) references public.screens(id),
  constraint schedule_rules_playlist_id_fkey foreign key (playlist_id) references public.playlists(id)
);

create table if not exists public.activity_log (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  user_id uuid,
  what text not null,
  created_at timestamp with time zone not null default now(),
  constraint activity_log_pkey primary key (id),
  constraint activity_log_user_id_fkey foreign key (user_id) references auth.users(id),
  constraint activity_log_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.templates (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  name text not null check (char_length(name) >= 1 and char_length(name) <= 60),
  orientation text not null default 'landscape'::text check (orientation = any (array['landscape'::text, 'portrait'::text])),
  zones jsonb not null default '[]'::jsonb,
  created_at timestamp with time zone not null default now(),
  constraint templates_pkey primary key (id),
  constraint templates_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.media_assets (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  name text not null,
  path text not null,
  created_at timestamp with time zone not null default now(),
  byte_size bigint not null default 0,
  constraint media_assets_pkey primary key (id),
  constraint media_assets_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.org_settings (
  org_id uuid not null,
  alert_offline boolean not null default true,
  alert_empty boolean not null default true,
  alert_sold boolean not null default false,
  constraint org_settings_pkey primary key (org_id),
  constraint org_settings_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.team_invites (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  email text not null,
  role text not null default 'editor'::text,
  location_scope text not null default 'all'::text,
  token_hash text not null unique,
  expires_at timestamp with time zone not null,
  created_at timestamp with time zone not null default now(),
  constraint team_invites_pkey primary key (id),
  constraint team_invites_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.org_storage_objects (
  id uuid not null default gen_random_uuid(),
  org_id uuid not null,
  kind text not null check (kind = any (array['media'::text, 'item'::text, 'signage'::text])),
  object_path text not null,
  byte_size bigint not null default 0 check (byte_size >= 0),
  created_at timestamp with time zone not null default now(),
  constraint org_storage_objects_pkey primary key (id),
  constraint org_storage_objects_org_id_fkey foreign key (org_id) references public.organizations(id)
);

create table if not exists public.item_images (
  item_id uuid not null,
  org_id uuid not null,
  object_path text not null,
  byte_size bigint not null default 0 check (byte_size >= 0),
  revision bigint not null,
  updated_at timestamp with time zone not null default now(),
  radius integer not null default 18 check (radius >= 0 and radius <= 50),
  fit text not null default 'cover'::text check (fit = any (array['cover'::text, 'contain'::text])),
  border_width integer not null default 0 check (border_width >= 0 and border_width <= 8),
  border_color text not null default '#e3a008'::text,
  constraint item_images_pkey primary key (item_id),
  constraint item_images_item_id_fkey foreign key (item_id) references public.items(id),
  constraint item_images_org_id_fkey foreign key (org_id) references public.organizations(id)
);

-- 3. Functions (prod export).
CREATE OR REPLACE FUNCTION public.is_member(org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.memberships m
    where m.org_id = org and m.user_id = (select auth.uid())
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_member_text(org text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.memberships m
    where m.org_id::text = org and m.user_id = (select auth.uid())
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_edit(org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.memberships m
    where m.org_id = org and m.user_id = (select auth.uid()) and m.role in ('owner','admin','editor')
  );
$function$;

CREATE OR REPLACE FUNCTION public.can_edit_text(org text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.memberships m
    where m.org_id::text = org and m.user_id = (select auth.uid()) and m.role in ('owner','admin','editor')
  );
$function$;

CREATE OR REPLACE FUNCTION public.is_org_member(target_org uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (
    select 1 from public.memberships m
    where m.org_id = target_org and m.user_id = auth.uid()
  );
$function$;

CREATE OR REPLACE FUNCTION public.device_screen_id(p_token text)
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  select d.screen_id
  from public.devices d
  where d.token_hash = encode(extensions.digest(convert_to(p_token, 'UTF8'), 'sha256'::text), 'hex')
  limit 1;
$function$;

CREATE OR REPLACE FUNCTION public.touch_screen()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.name is distinct from old.name
     or new.orientation is distinct from old.orientation
     or new.layout is distinct from old.layout
     or new.zones is distinct from old.zones then
    new.updated_at := now();
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.touch_item()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.create_organization(org_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare new_id uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Not signed in';
  end if;
  insert into public.organizations (name) values (org_name) returning id into new_id;
  insert into public.memberships (user_id, org_id, role, email)
  values ((select auth.uid()), new_id, 'owner', (select auth.jwt() ->> 'email'));
  return new_id;
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_pairing_code(p_code text, p_screen uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s_org uuid;
begin
  select org_id into s_org from public.screens where id = p_screen;
  if s_org is null or not public.can_edit(s_org) then
    raise exception 'Not allowed';
  end if;
  update public.pairing_codes
     set claimed_screen_id = p_screen
   where code = upper(trim(p_code))
     and expires_at > now()
     and claimed_screen_id is null;
  return found;
end;
$function$;

CREATE OR REPLACE FUNCTION public.unpair_screen(p_screen uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s_org uuid;
begin
  select org_id into s_org from public.screens where id = p_screen;
  if s_org is null or not public.can_edit(s_org) then
    raise exception 'Not allowed';
  end if;
  delete from public.devices where screen_id = p_screen;
  update public.screens set last_seen = null where id = p_screen;
end;
$function$;

CREATE OR REPLACE FUNCTION public.request_pairing_code()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  alpha text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  c text;
  sec text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  tries int := 0;
begin
  delete from public.pairing_codes where expires_at < now();
  if (select count(*) from public.pairing_codes) > 5000 then
    raise exception 'Too many pending codes';
  end if;
  loop
    c := '';
    for k in 1..6 loop
      c := c || substr(alpha, 1 + floor(random() * 32)::int, 1);
    end loop;
    begin
      insert into public.pairing_codes (code, expires_at, secret_hash)
      values (c, now() + interval '10 minutes', encode(sha256(convert_to(sec, 'utf8')), 'hex'));
      exit;
    exception when unique_violation then
      tries := tries + 1;
      if tries > 20 then raise exception 'Could not make a code'; end if;
    end;
  end loop;
  return jsonb_build_object('code', c, 'secret', sec, 'expires_in_seconds', 600);
end;
$function$;

CREATE OR REPLACE FUNCTION public.poll_pairing(p_code text, p_secret text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.pairing_codes%rowtype;
  tok text;
begin
  select * into r from public.pairing_codes
   where code = upper(trim(p_code))
     and secret_hash = encode(sha256(convert_to(coalesce(p_secret, ''), 'utf8')), 'hex');
  if not found or r.expires_at < now() then
    return jsonb_build_object('status', 'expired');
  end if;
  if r.claimed_screen_id is null then
    return jsonb_build_object('status', 'waiting');
  end if;
  tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.devices (screen_id, token_hash)
  values (r.claimed_screen_id, encode(sha256(convert_to(tok, 'utf8')), 'hex'))
  on conflict (screen_id) do update set token_hash = excluded.token_hash, created_at = now();
  delete from public.pairing_codes where code = r.code;
  update public.screens set last_seen = now() where id = r.claimed_screen_id;
  return jsonb_build_object('status', 'paired', 'token', tok);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_screen_playback(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  sid uuid;
  s record;
  playlist uuid;
  rule record;
  hm text;
  dow int;
  frames jsonb := '[]'::jsonb;
  item record;
  frame_screen record;
  frame_screen_id uuid;
begin
  sid := public.device_screen_id(p_token);
  if sid is null then
    return null;
  end if;

  select id, name, orientation, zones, place, default_playlist_id, org_id
    into s
  from public.screens
  where id = sid;

  if not found then
    return null;
  end if;

  hm := to_char(now(), 'HH24:MI');
  dow := extract(dow from now())::int;
  playlist := null;

  for rule in
    select *
    from public.schedule_rules
    where screen_id = sid
    order by position asc, id asc
  loop
    if dow = any (rule.days) then
      if rule.time_from <= rule.time_to then
        if hm >= rule.time_from and hm < rule.time_to then
          playlist := rule.playlist_id;
          exit;
        end if;
      else
        if hm >= rule.time_from or hm < rule.time_to then
          playlist := rule.playlist_id;
          exit;
        end if;
      end if;
    end if;
  end loop;

  if playlist is null then
    playlist := s.default_playlist_id;
  end if;

  if playlist is null then
    return jsonb_build_object(
      'mode', 'design',
      'screenId', s.id,
      'place', coalesce(s.place, ''),
      'defaultPlaylistId', s.default_playlist_id
    );
  end if;

  for item in
    select
      pi.duration_sec,
      pi.transition,
      coalesce(pi.design_screen_id, pi.screen_id) as frame_id
    from public.playlist_items pi
    where pi.playlist_id = playlist
    order by pi.position asc, pi.id asc
  loop
    frame_screen_id := item.frame_id;
    if frame_screen_id is null then
      continue;
    end if;
    select name, orientation, zones into frame_screen from public.screens where id = frame_screen_id;
    if found then
      frames := frames || jsonb_build_array(jsonb_build_object(
        'screenId', frame_screen_id,
        'name', frame_screen.name,
        'orientation', frame_screen.orientation,
        'zones', coalesce(frame_screen.zones, '[]'::jsonb),
        'durationSec', item.duration_sec,
        'transition', item.transition
      ));
    end if;
  end loop;

  if jsonb_array_length(frames) = 0 then
    return jsonb_build_object(
      'mode', 'design',
      'screenId', s.id,
      'place', coalesce(s.place, ''),
      'defaultPlaylistId', s.default_playlist_id
    );
  end if;

  return jsonb_build_object(
    'mode', 'playlist',
    'screenId', s.id,
    'place', coalesce(s.place, ''),
    'playlistId', playlist,
    'frames', frames
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.claim_team_invite()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  user_email text := lower(trim(coalesce(auth.jwt() ->> 'email', '')));
  inv record;
begin
  if uid is null then
    raise exception 'Sign in required.';
  end if;

  if exists (select 1 from public.memberships m where m.user_id = uid) then
    return jsonb_build_object('claimed', false, 'reason', 'already_member');
  end if;

  if user_email = '' then
    return jsonb_build_object('claimed', false, 'reason', 'no_email');
  end if;

  select i.id, i.org_id, i.role, i.location_scope
    into inv
  from public.team_invites i
  where lower(i.email) = user_email
    and i.expires_at > now()
  order by i.created_at desc
  limit 1;

  if not found then
    return jsonb_build_object('claimed', false, 'reason', 'no_invite');
  end if;

  insert into public.memberships (org_id, user_id, role, location_scope)
  values (
    inv.org_id,
    uid,
    case
      when inv.role in ('admin', 'editor', 'viewer') then inv.role
      else 'viewer'
    end,
    coalesce(nullif(trim(inv.location_scope), ''), 'all')
  );

  delete from public.team_invites where id = inv.id;

  return jsonb_build_object(
    'claimed', true,
    'orgId', inv.org_id,
    'role', inv.role
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.accept_team_invite(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  uid uuid := auth.uid();
  token_text text := trim(coalesce(p_token, ''));
  inv record;
  token_digest text;
begin
  if uid is null then
    raise exception 'Sign in required.';
  end if;

  if token_text = '' then
    raise exception 'Invite token required.';
  end if;

  if exists (select 1 from public.memberships m where m.user_id = uid) then
    return jsonb_build_object('claimed', false, 'reason', 'already_member');
  end if;

  token_digest := encode(extensions.digest(convert_to(token_text, 'UTF8'), 'sha256'::text), 'hex');

  select i.id, i.org_id, i.role, i.location_scope
    into inv
  from public.team_invites i
  where i.token_hash = token_digest
    and i.expires_at > now()
  limit 1;

  if not found then
    raise exception 'That invite is invalid or expired.';
  end if;

  insert into public.memberships (org_id, user_id, role, location_scope)
  values (
    inv.org_id,
    uid,
    case
      when inv.role in ('admin', 'editor', 'viewer') then inv.role
      else 'viewer'
    end,
    coalesce(nullif(trim(inv.location_scope), ''), 'all')
  );

  delete from public.team_invites where id = inv.id;

  return jsonb_build_object(
    'claimed', true,
    'orgId', inv.org_id,
    'role', inv.role
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_screen_content(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  sid uuid;
  s public.screens%rowtype;
  res jsonb;
begin
  select d.screen_id into sid from public.devices d
   where d.token_hash = encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex');
  if sid is null then
    return null;
  end if;
  select * into s from public.screens where id = sid;
  update public.screens set last_seen = now() where id = sid;
  res := jsonb_build_object(
    'screen', jsonb_build_object('id', s.id, 'name', s.name, 'orientation', s.orientation, 'layout', s.layout, 'zones', s.zones),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'price', i.price, 'category', i.category, 'available', i.available) order by i.category, i.name)
        from public.items i where i.org_id = s.org_id), '[]'::jsonb),
    'default_playlist_id', s.default_playlist_id,
    'rules', coalesce((
      select jsonb_agg(jsonb_build_object('playlist_id', r.playlist_id, 'days', r.days, 'from', to_char(r.time_from, 'HH24:MI'), 'to', to_char(r.time_to, 'HH24:MI')) order by r.position)
        from public.schedule_rules r where r.screen_id = s.id), '[]'::jsonb),
    'playlists', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id,
        'name', p.name,
        'slides', coalesce((
          select jsonb_agg(jsonb_build_object(
            'seconds', pli.duration_sec,
            'transition', pli.transition,
            'design', jsonb_build_object('orientation', ds.orientation, 'layout', ds.layout, 'zones', ds.zones)
          ) order by pli.position)
          from public.playlist_items pli join public.screens ds on ds.id = pli.design_screen_id
          where pli.playlist_id = p.id), '[]'::jsonb)))
        from public.playlists p
       where p.id = s.default_playlist_id
          or p.id in (select sr.playlist_id from public.schedule_rules sr where sr.screen_id = s.id)), '[]'::jsonb)
  );
  return res || jsonb_build_object('version', md5(res::text));
end;
$function$;
-- 4. Triggers.
create trigger screens_touch before update on public.screens
  for each row execute function public.touch_screen();
create trigger items_touch before update on public.items
  for each row execute function public.touch_item();

-- 5. Row-level security (prod export).
alter table public.media_assets enable row level security;
alter table public.playlists enable row level security;
alter table public.locations enable row level security;
alter table public.org_settings enable row level security;
alter table public.team_invites enable row level security;
alter table public.playlist_items enable row level security;
alter table public.schedule_rules enable row level security;
alter table public.organizations enable row level security;
alter table public.devices enable row level security;
alter table public.items enable row level security;
alter table public.clover_connections enable row level security;
alter table public.media enable row level security;
alter table public.activity_log enable row level security;
alter table public.pairing_codes enable row level security;
alter table public.screens enable row level security;
alter table public.memberships enable row level security;
alter table public.templates enable row level security;
alter table public.item_images enable row level security;
alter table public.org_storage_objects enable row level security;
-- 6. Policies, including storage.objects policies (prod export).
create policy "members read org" on public.organizations for SELECT to authenticated using (is_member(id));
create policy "read own memberships" on public.memberships for SELECT to authenticated using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "menuloop media read" on storage.objects for SELECT to authenticated using (((bucket_id = 'media'::text) AND is_member_text((storage.foldername(name))[1])));
create policy "editors update org" on public.organizations for UPDATE to authenticated using (can_edit(id)) with check (can_edit(id));
create policy "members select" on public.locations for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.locations for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.locations for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.locations for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.screens for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.screens for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.screens for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.screens for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.items for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.items for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.items for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.items for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.media for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.media for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.media for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.media for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.playlists for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.playlists for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.playlists for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.playlists for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.playlist_items for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.playlist_items for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.playlist_items for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.playlist_items for DELETE to authenticated using (can_edit(org_id));
create policy "members select" on public.schedule_rules for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.schedule_rules for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.schedule_rules for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.schedule_rules for DELETE to authenticated using (can_edit(org_id));
create policy "members read log" on public.activity_log for SELECT to authenticated using (is_member(org_id));
create policy "members write log" on public.activity_log for INSERT to authenticated with check ((is_member(org_id) AND (user_id = ( SELECT auth.uid() AS uid))));
create policy "menuloop media upload" on storage.objects for INSERT to authenticated with check (((bucket_id = 'media'::text) AND can_edit_text((storage.foldername(name))[1])));
create policy "menuloop media update" on storage.objects for UPDATE to authenticated using (((bucket_id = 'media'::text) AND can_edit_text((storage.foldername(name))[1])));
create policy "menuloop media delete" on storage.objects for DELETE to authenticated using (((bucket_id = 'media'::text) AND can_edit_text((storage.foldername(name))[1])));
create policy "members select" on public.templates for SELECT to authenticated using (is_member(org_id));
create policy "editors insert" on public.templates for INSERT to authenticated with check (can_edit(org_id));
create policy "editors update" on public.templates for UPDATE to authenticated using (can_edit(org_id)) with check (can_edit(org_id));
create policy "editors delete" on public.templates for DELETE to authenticated using (can_edit(org_id));
create policy playlists_member_all on public.playlists for ALL to public using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy playlist_items_member_all on public.playlist_items for ALL to public using ((EXISTS ( SELECT 1
   FROM playlists p
  WHERE ((p.id = playlist_items.playlist_id) AND is_org_member(p.org_id))))) with check ((EXISTS ( SELECT 1
   FROM playlists p
  WHERE ((p.id = playlist_items.playlist_id) AND is_org_member(p.org_id)))));
create policy schedule_rules_member_all on public.schedule_rules for ALL to public using ((EXISTS ( SELECT 1
   FROM screens s
  WHERE ((s.id = schedule_rules.screen_id) AND is_org_member(s.org_id))))) with check ((EXISTS ( SELECT 1
   FROM screens s
  WHERE ((s.id = schedule_rules.screen_id) AND is_org_member(s.org_id)))));
create policy locations_member_all on public.locations for ALL to public using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy media_assets_member_all on public.media_assets for ALL to public using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy org_settings_member_all on public.org_settings for ALL to public using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy team_invites_member_all on public.team_invites for ALL to public using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy org_storage_objects_member_all on public.org_storage_objects for ALL to authenticated using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy item_images_public_read on public.item_images for SELECT to anon, authenticated using (true);
create policy item_images_member_write on public.item_images for ALL to authenticated using (is_org_member(org_id)) with check (is_org_member(org_id));
create policy menuloop_member_insert on storage.objects for INSERT to authenticated with check (((bucket_id = 'menuloop'::text) AND is_org_member(((storage.foldername(name))[1])::uuid)));
create policy menuloop_member_update on storage.objects for UPDATE to authenticated using (((bucket_id = 'menuloop'::text) AND is_org_member(((storage.foldername(name))[1])::uuid))) with check (((bucket_id = 'menuloop'::text) AND is_org_member(((storage.foldername(name))[1])::uuid)));
create policy menuloop_member_delete on storage.objects for DELETE to authenticated using (((bucket_id = 'menuloop'::text) AND is_org_member(((storage.foldername(name))[1])::uuid)));
create policy menuloop_member_select on storage.objects for SELECT to authenticated using (((bucket_id = 'menuloop'::text) AND is_org_member(((storage.foldername(name))[1])::uuid)));
-- 7. Storage buckets.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('menuloop', 'menuloop', true, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public)
values ('media', 'media', false)
on conflict (id) do nothing;
