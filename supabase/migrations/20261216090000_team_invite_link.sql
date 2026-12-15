-- Team link: one invite link an administrator can post in the team's
-- WhatsApp group. Anyone who opens it and creates an account joins the
-- company directly, always as a member (never administrator), with the role
-- chosen for the link. It works for 30 days, any number of times (within the
-- plan's member limit), and can be switched off at any time (revoked).
-- Administrators get a notification for each person who joins through it.

alter table public.organization_invites
  add column if not exists multi_use boolean not null default false,
  add column if not exists uses_count integer not null default 0;

alter table public.organization_invites
  drop constraint if exists organization_invites_multi_use_member;
alter table public.organization_invites
  add constraint organization_invites_multi_use_member
  check (not multi_use or (role = 'member' and invited_email is null));

-- A team link is never marked used: used_at stays null, so invite_preview()
-- and invite_details() keep showing it as valid until it expires or is
-- switched off. Only accept_invite() changes.
create or replace function public.accept_invite(invite_token text, confirm_leave_current boolean default false)
returns public.organizations
language plpgsql security definer set search_path = public as $$
declare
  inv public.organization_invites%rowtype;
  member_count integer;
  plan_max_members integer;
  new_org public.organizations%rowtype;
  current_org_id uuid;
  current_org_member_count integer;
  invitee_full_name text;
  invitee_locale text;
begin
  if auth.uid() is null then
    raise exception 'Authentification requise';
  end if;

  select * into inv from public.organization_invites where token = invite_token for update;
  if inv.id is null then
    raise exception 'Invitation introuvable';
  end if;
  if inv.used_at is not null then
    raise exception 'Cette invitation a déjà été utilisée';
  end if;
  if inv.revoked then
    raise exception 'Cette invitation a été révoquée';
  end if;
  if inv.expires_at < now() then
    raise exception 'Cette invitation a expiré';
  end if;

  select organization_id into current_org_id from public.organization_members where user_id = auth.uid();

  if current_org_id is not null then
    if current_org_id = inv.organization_id then
      raise exception 'Vous êtes déjà membre de cette entreprise';
    end if;
    if not confirm_leave_current then
      raise exception 'Confirmation requise pour quitter votre entreprise actuelle';
    end if;
    select count(*) into current_org_member_count from public.organization_members where organization_id = current_org_id;
    if current_org_member_count > 1 then
      raise exception 'Votre entreprise actuelle a d''autres membres : elle ne peut pas être quittée automatiquement. Un administrateur doit vous retirer avant que vous puissiez en rejoindre une autre.';
    end if;
    delete from public.organizations where id = current_org_id;
  end if;

  select count(*) into member_count from public.organization_members where organization_id = inv.organization_id;
  select p.max_members into plan_max_members
    from public.organizations o join public.plans p on p.id = o.plan_id
    where o.id = inv.organization_id;

  if plan_max_members is null then
    raise exception 'Cette entreprise n''a pas d''abonnement actif';
  end if;
  if member_count >= plan_max_members then
    raise exception 'Cette entreprise a atteint le nombre maximum de membres de son plan';
  end if;

  select coalesce(nullif(u.raw_user_meta_data ->> 'full_name', ''), u.email, ''),
         coalesce(nullif(u.raw_user_meta_data ->> 'locale', ''), 'fr')
    into invitee_full_name, invitee_locale
    from auth.users u
    where u.id = auth.uid();

  insert into public.organization_members (organization_id, user_id, role, role_id, full_name, locale)
  values (inv.organization_id, auth.uid(), inv.role, case when inv.role::text = 'member' then inv.role_id end, invitee_full_name, invitee_locale);

  if inv.multi_use then
    update public.organization_invites set uses_count = uses_count + 1 where id = inv.id;
    -- One notification per person who joined (source_id: the new member's
    -- user id, so two people never collapse into one notification).
    insert into public.notifications (organization_id, user_id, type, title, body, link, source_table, source_id)
    select inv.organization_id, am.user_id, 'team_link_joined',
           coalesce(nullif(invitee_full_name, ''), 'Quelqu''un') || ' a rejoint l''équipe',
           'Arrivé par le lien d''équipe. Vous pouvez changer son rôle ou le retirer dans Équipe.',
           '/(app)/compte/equipe',
           'organization_members', auth.uid()
    from public.admin_member_user_ids(inv.organization_id) as am(user_id)
    where am.user_id <> auth.uid()
      and public.notif_in_app_enabled(am.user_id, 'team_link_joined')
    on conflict (user_id, type, source_id) do nothing;
  else
    update public.organization_invites set used_by = auth.uid(), used_at = now() where id = inv.id;
  end if;

  update auth.users set raw_user_meta_data = raw_user_meta_data - 'org_invite' where id = auth.uid();

  select * into new_org from public.organizations where id = inv.organization_id;
  return new_org;
end;
$$;
