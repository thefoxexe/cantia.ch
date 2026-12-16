-- « Gérer » on Chantiers creates, edits and deletes chantiers. Until now only
-- owners and admins could delete one. Members whose role has « Gérer » on
-- Chantiers may now delete the chantiers they have access to. The restrictive
-- policies (« level: manage to delete », aal2) still apply on top.
drop policy if exists "managers can delete accessible projects" on public.projects;
create policy "managers can delete accessible projects" on public.projects
  for delete to authenticated
  using (
    public.is_org_member(organization_id)
    and public.has_project_access(id)
    and public.org_module_level(organization_id, 'projects') = 'manage'
  );
