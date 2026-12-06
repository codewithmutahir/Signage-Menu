-- LOCAL DEV ONLY. Runs automatically after migrations on `supabase db reset`.
-- One test org: 5,000 items, 150 playlists, 100 screens, 3,000 media rows, 10,000 activity rows.
-- Ids are deterministic (md5 of a label), so the data is the same on every reset.
-- Login: test@menuloop.local / password123
-- Storage buckets are created in the base migration, not here.

-- Test user (auth.users + email identity) so the dashboard can sign in locally.
insert into auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change, email_change_token_new, email_change_token_current
)
values (
  '22222222-2222-4222-8222-222222222222',
  '00000000-0000-0000-0000-000000000000',
  'authenticated', 'authenticated',
  'test@menuloop.local',
  extensions.crypt('password123', extensions.gen_salt('bf')),
  now(),
  '{"provider":"email","providers":["email"]}'::jsonb,
  '{"full_name":"Seed Owner"}'::jsonb,
  now(), now(), '', '', '', '', ''
)
on conflict (id) do nothing;

insert into auth.identities (id, provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (
  gen_random_uuid(),
  '22222222-2222-4222-8222-222222222222',
  '22222222-2222-4222-8222-222222222222',
  '{"sub":"22222222-2222-4222-8222-222222222222","email":"test@menuloop.local"}'::jsonb,
  'email', now(), now(), now()
)
on conflict do nothing;

-- Org, owner membership, settings.
insert into public.organizations (id, name)
values ('11111111-1111-4111-8111-111111111111'::uuid, 'Seed Restaurant Group');

insert into public.memberships (user_id, org_id, role, display_name, email)
values ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111'::uuid, 'owner', 'Seed Owner', 'test@menuloop.local');

insert into public.org_settings (org_id) values ('11111111-1111-4111-8111-111111111111'::uuid);

-- 12 locations.
insert into public.locations (id, org_id, name, address, created_at)
select md5('loc:' || g)::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
       'Branch ' || lpad(g::text, 2, '0'),
       g || ' Market Street, Sample City',
       now() - (g || ' days')::interval
from generate_series(1, 12) g;

-- 150 playlists.
insert into public.playlists (id, org_id, name, created_at)
select md5('playlist:' || g)::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
       'Playlist ' || lpad(g::text, 3, '0'),
       now() - (g || ' hours')::interval
from generate_series(1, 150) g;

-- 100 screens across the 12 locations.
-- Never paired: last_seen null (1 in 5). Offline: last seen 3 days ago (1 in 4). Rest online.
insert into public.screens (id, org_id, location_id, name, orientation, layout, zones, last_seen, created_at, updated_at, default_playlist_id, place)
select md5('screen:' || g)::uuid,
       '11111111-1111-4111-8111-111111111111'::uuid,
       md5('loc:' || ((g % 12) + 1))::uuid,
       'Screen ' || lpad(g::text, 3, '0'),
       case when g % 4 = 0 then 'portrait' else 'landscape' end,
       'single',
       '[]'::jsonb,
       case
         when g % 5 = 0 then null
         when g % 4 = 0 then now() - interval '3 days'
         else now() - ((g % 10) || ' minutes')::interval
       end,
       now() - (g || ' days')::interval,
       now(),
       md5('playlist:' || ((g % 150) + 1))::uuid,
       'Spot ' || g
from generate_series(1, 100) g;

-- 5,000 items across 12 categories. About 10% unavailable. Names carry a SEED_ prefix.
insert into public.items (id, org_id, name, price, category, available, source, created_at, updated_at)
select md5('item:' || g)::uuid,
       '11111111-1111-4111-8111-111111111111'::uuid,
       'SEED_'
         || (array['Classic','Spicy','House','Crispy','Grilled','Fresh','Smoky','Signature'])[(g % 8) + 1]
         || ' ' || (array['Burger','Wrap','Bowl','Pasta','Shake','Tikka','Roll','Platter','Sandwich','Curry'])[(g % 10) + 1]
         || ' #' || g,
       round((2 + (g * 37 % 3800) / 100.0)::numeric, 2),
       (array['Starters','Mains','Desserts','Drinks','Sides','Breakfast','Pizza','Salads','Burgers','Seafood','Soups','Kids'])[(g % 12) + 1],
       g % 10 <> 0,
       'manual',
       now() - (g || ' minutes')::interval,
       now()
from generate_series(1, 5000) g;

-- 5 to 10 slides per playlist. Each slide points at one screen.
insert into public.playlist_items (id, org_id, playlist_id, position, design_screen_id, screen_id, duration_sec, transition, created_at)
select md5('pi:' || p || ':' || s)::uuid,
       '11111111-1111-4111-8111-111111111111'::uuid,
       md5('playlist:' || p)::uuid,
       s - 1,
       md5('screen:' || ((p + s) % 100 + 1))::uuid,
       md5('screen:' || ((p + s) % 100 + 1))::uuid,
       10 + (s % 4) * 5,
       (array['fade','slide','none'])[(s % 3) + 1],
       now()
from generate_series(1, 150) p
cross join generate_series(1, 10) s
where s <= 5 + (p % 6);

-- Two schedule rules per screen: weekday day-shift and weekend evening.
insert into public.schedule_rules (id, org_id, screen_id, playlist_id, days, time_from, time_to, position)
select md5('rule-a:' || g)::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
       md5('screen:' || g)::uuid, md5('playlist:' || g)::uuid,
       '{1,2,3,4,5}'::smallint[], '09:00'::time, '17:00'::time, 0
from generate_series(1, 100) g
union all
select md5('rule-b:' || g)::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
       md5('screen:' || g)::uuid, md5('playlist:' || ((g % 150) + 1))::uuid,
       '{6,7}'::smallint[], '18:00'::time, '23:00'::time, 1
from generate_series(1, 100) g;

-- Templates.
insert into public.templates (id, org_id, name, orientation, zones, created_at)
select md5('template:' || g)::uuid, '11111111-1111-4111-8111-111111111111'::uuid,
       'Template ' || lpad(g::text, 2, '0'),
       case when g % 2 = 0 then 'portrait' else 'landscape' end,
       '[]'::jsonb,
       now() - (g || ' days')::interval
from generate_series(1, 15) g;

-- 3,000 media rows (DB only, no files in Storage). Created spread over the last 90 days.
insert into public.media_assets (id, org_id, name, path, created_at, byte_size)
select md5('media:' || g)::uuid,
       '11111111-1111-4111-8111-111111111111'::uuid,
       'SEED_media_' || g || '.jpg',
       '11111111-1111-4111-8111-111111111111/media/row-' || g || '.jpg',
       now() - ((g * 7 % 90) || ' days')::interval - ((g * 13 % 24) || ' hours')::interval,
       20000 + (g * 53 % 180000)
from generate_series(1, 3000) g;

-- 10,000 activity rows spread over the last 90 days (deterministic, no random()).
insert into public.activity_log (org_id, user_id, what, created_at)
select '11111111-1111-4111-8111-111111111111'::uuid,
       '22222222-2222-4222-8222-222222222222'::uuid,
       (array['Added a screen','Created a playlist','Added location','Saved a template','Added a sample menu'])[(g % 5) + 1],
       now() - ((g * 37 % 129600) || ' minutes')::interval
from generate_series(1, 10000) g;
