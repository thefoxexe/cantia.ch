-- A member with only « Voir » on Chantiers could edit a chantier by calling
-- the API directly (name, client, status, mandate billing, modules). Editing
-- now needs « Gérer », like creating and deleting already did.
drop policy if exists "level: manage to update" on public.projects;
create policy "level: manage to update" on public.projects
  as restrictive for update to authenticated
  using (public.org_module_write_ok(organization_id, 'projects'))
  with check (public.org_module_write_ok(organization_id, 'projects'));
