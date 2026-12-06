create or replace function public.items_page(
  p_org_id uuid,
  p_limit integer,
  p_query text default '',
  p_after_category text default null,
  p_after_name text default null,
  p_after_id uuid default null
)
returns setof public.items
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select i.*
  from public.items i
  where i.org_id = p_org_id
    and (
      p_query = ''
      or i.name ilike '%' || p_query || '%'
      or i.category ilike '%' || p_query || '%'
    )
    and (
      p_after_id is null
      or (i.category, i.name, i.id)
         > (p_after_category, p_after_name, p_after_id)
    )
  order by i.category, i.name, i.id
  limit least(greatest(p_limit, 1), 100);
$$;

grant execute on function public.items_page(uuid, integer, text, text, text, uuid) to authenticated;