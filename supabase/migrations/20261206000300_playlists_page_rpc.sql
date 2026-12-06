-- Keyset page of playlists with item counts (no item rows loaded).
-- Sort key is (name, id); the caller passes the raw name and id from the last row.
-- Search text must already be LIKE-escaped by the caller (escapeLikePattern).
create or replace function public.playlists_page(
  p_org_id uuid,
  p_limit integer,
  p_query text default '',
  p_after_name text default null,
  p_after_id uuid default null
)
returns table (id uuid, name text, item_count bigint)
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select
    p.id,
    p.name,
    (select count(*) from public.playlist_items pi where pi.playlist_id = p.id) as item_count
  from public.playlists p
  where p.org_id = p_org_id
    and (p_query = '' or p.name ilike '%' || p_query || '%')
    and (
      p_after_id is null
      or (p.name, p.id) > (p_after_name, p_after_id)
    )
  order by p.name, p.id
  limit least(greatest(p_limit, 1), 100);
$$;

grant execute on function public.playlists_page(uuid, integer, text, text, uuid) to authenticated;

-- Count of playlists with zero slides, for the activity empty-playlist alert.
create or replace function public.playlists_without_items_count(p_org_id uuid)
returns integer
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select count(*)::integer
  from public.playlists p
  where p.org_id = p_org_id
    and not exists (
      select 1 from public.playlist_items pi where pi.playlist_id = p.id
    );
$$;

grant execute on function public.playlists_without_items_count(uuid) to authenticated;
