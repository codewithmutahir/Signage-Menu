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