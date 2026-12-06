create extension if not exists pg_trgm with schema extensions;

create index if not exists items_name_trgm_idx
  on public.items using gin (name extensions.gin_trgm_ops);
create index if not exists items_category_trgm_idx
  on public.items using gin (category extensions.gin_trgm_ops);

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
  order by i.category, i.name, i.id
  limit least(greatest(p_limit, 1), 100);
$$;

grant execute on function public.items_page(uuid, integer, text, text, text, uuid) to authenticated;