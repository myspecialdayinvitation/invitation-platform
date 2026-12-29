-- =============================================================================
-- Row Level Security.
--   * admin (profiles.role in super_admin/admin, status active): full access
--   * anon / non-admin authenticated: SELECT only published, non-deleted
--     invitations and their public children
--   * guests, rsvp_responses, notifications, audit_logs, profiles: never
--     readable by anon. Guests submit RSVPs via an Edge Function (M6) that
--     uses the service role after validation + rate limiting.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper functions (SECURITY DEFINER so policies do not recurse through RLS)
-- ---------------------------------------------------------------------------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.role in ('super_admin', 'admin')
      and p.status = 'active'
  );
$$;

create or replace function public.is_invitation_public(p_invitation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invitations i
    where i.id = p_invitation_id
      and i.status = 'published'
      and i.deleted_at is null
  );
$$;

create or replace function public.is_media_public(p_media_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.media_usages mu
    join public.invitations i on i.id = mu.invitation_id
    where mu.media_id = p_media_id and i.status = 'published' and i.deleted_at is null
  ) or exists (
    select 1 from public.program_items p
    join public.invitations i on i.id = p.invitation_id
    where p.image_media_id = p_media_id and i.status = 'published' and i.deleted_at is null
  );
$$;

revoke all on function public.is_admin() from public;
revoke all on function public.is_invitation_public(uuid) from public;
revoke all on function public.is_media_public(uuid) from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;
grant execute on function public.is_invitation_public(uuid) to anon, authenticated, service_role;
grant execute on function public.is_media_public(uuid) to anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles            enable row level security;
alter table public.event_categories    enable row level security;
alter table public.templates           enable row level security;
alter table public.invitations         enable row level security;
alter table public.event_details       enable row level security;
alter table public.theme_settings      enable row level security;
alter table public.invitation_sections enable row level security;
alter table public.program_items       enable row level security;
alter table public.rsvp_settings       enable row level security;
alter table public.guests              enable row level security;
alter table public.rsvp_responses      enable row level security;
alter table public.media_files         enable row level security;
alter table public.media_usages        enable row level security;
alter table public.notifications       enable row level security;
alter table public.audit_logs          enable row level security;

-- Defense in depth: anon gets no table privileges at all on private tables.
revoke all on public.guests, public.rsvp_responses, public.notifications,
              public.audit_logs, public.profiles
  from anon;

-- Writes to audit_logs only happen through SECURITY DEFINER triggers.
revoke insert, update, delete, truncate on public.audit_logs from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Admin-only tables
-- ---------------------------------------------------------------------------
create policy "profiles: self or admin can read" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());
create policy "profiles: admin can update" on public.profiles
  for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy "event_categories: admin all" on public.event_categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "templates: admin all" on public.templates
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "guests: admin all" on public.guests
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "rsvp_responses: admin all" on public.rsvp_responses
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "notifications: admin all" on public.notifications
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "audit_logs: admin read" on public.audit_logs
  for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Invitation + public children
-- ---------------------------------------------------------------------------
create policy "invitations: admin all" on public.invitations
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "invitations: public read published" on public.invitations
  for select to anon, authenticated
  using (status = 'published' and deleted_at is null);

create policy "event_details: admin all" on public.event_details
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "event_details: public read" on public.event_details
  for select to anon, authenticated using (public.is_invitation_public(invitation_id));

create policy "theme_settings: admin all" on public.theme_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "theme_settings: public read" on public.theme_settings
  for select to anon, authenticated using (public.is_invitation_public(invitation_id));

create policy "invitation_sections: admin all" on public.invitation_sections
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "invitation_sections: public read visible" on public.invitation_sections
  for select to anon, authenticated
  using (is_visible and public.is_invitation_public(invitation_id));

create policy "program_items: admin all" on public.program_items
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "program_items: public read" on public.program_items
  for select to anon, authenticated using (public.is_invitation_public(invitation_id));

create policy "rsvp_settings: admin all" on public.rsvp_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "rsvp_settings: public read" on public.rsvp_settings
  for select to anon, authenticated using (public.is_invitation_public(invitation_id));

create policy "media_files: admin all" on public.media_files
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "media_files: public read when used by published invitation" on public.media_files
  for select to anon, authenticated using (public.is_media_public(id));

create policy "media_usages: admin all" on public.media_usages
  for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "media_usages: public read" on public.media_usages
  for select to anon, authenticated using (public.is_invitation_public(invitation_id));
