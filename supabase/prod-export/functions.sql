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