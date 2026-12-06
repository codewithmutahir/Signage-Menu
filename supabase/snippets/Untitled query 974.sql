-- Total items for the Items screen header ("X of Y"). Same filter as items_page, without paging.
create or replace function public.items_count(
  p_org_id uuid,
  p_query text default ''
)
returns bigint
language sql
stable
security invoker
set search_path = public, extensions
as $$
  select count(*)
  from public.items i
  where i.org_id = p_org_id
    and (
      p_query = ''
      or i.name ilike '%' || p_query || '%'
      or i.category ilike '%' || p_query || '%'
    );
$$;

grant execute on function public.items_count(uuid, text) to authenticated;

-- Makes the API see the new function without waiting for the next schema refresh.
notify pgrst, 'reload schema';
