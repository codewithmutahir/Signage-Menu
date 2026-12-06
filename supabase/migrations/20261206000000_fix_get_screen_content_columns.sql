-- Fix get_screen_content: it referenced columns that the live schema does not have.
-- schedule_rules uses time_from / time_to / position (see lib/data/schedule.server.ts),
-- and playlist_items uses duration_sec (see lib/data/playlists.server.ts).
-- Only those column references changed; the output shape is unchanged.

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
