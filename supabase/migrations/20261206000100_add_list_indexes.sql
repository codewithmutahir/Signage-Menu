-- Indexes for org-scoped list queries (GET routes in lib/data/*.server.ts).
-- Each index starts with org_id because every list query filters by org first,
-- then sorts by the column(s) listed here. Additive only; safe to re-run.
-- Run manually in the MenuLoop SQL editor (no CLI deploy yet).

-- items: listItems — .eq(org_id) .order(category).order(name)
create index if not exists items_org_category_name_id_idx
  on public.items (org_id, category, name, id);

-- screens: listScreens — .eq(org_id) .order(created_at asc)
create index if not exists screens_org_created_id_idx
  on public.screens (org_id, created_at, id);

-- templates: listTemplates — .order(created_at asc)
create index if not exists templates_org_created_id_idx
  on public.templates (org_id, created_at, id);

-- media_assets: listMedia — .eq(org_id) .order(created_at desc)
create index if not exists media_assets_org_created_desc_id_desc_idx
  on public.media_assets (org_id, created_at desc, id desc);

-- playlists: listPlaylists — .eq(org_id) .order(name asc)
create index if not exists playlists_org_name_id_idx
  on public.playlists (org_id, name, id);

-- team_invites: listTeamInvites — .eq(org_id) .order(created_at desc)
create index if not exists team_invites_org_created_desc_idx
  on public.team_invites (org_id, created_at desc);

-- memberships: listTeamMembers — .eq(org_id)
create index if not exists memberships_org_id_idx
  on public.memberships (org_id);
