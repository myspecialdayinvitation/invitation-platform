-- =============================================================================
-- Explicit Data API privileges.
--
-- Newer Supabase projects no longer grant SELECT/INSERT/UPDATE/DELETE on new
-- public tables to the API roles by default, while the local stack still
-- does. To make every environment identical (and least-privilege), start from
-- nothing and grant exactly what the app needs. Row Level Security (see
-- ..._rls.sql) still decides WHICH rows each role can touch.
--
-- Every future migration that adds a table MUST add its grants here-style.
-- =============================================================================

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- anon: read-only, and only tables that hold published invitation content.
-- (RLS limits rows to published, non-deleted invitations.)
grant select on
  public.invitations,
  public.event_details,
  public.theme_settings,
  public.invitation_sections,
  public.program_items,
  public.rsvp_settings,
  public.media_files,
  public.media_usages
to anon;

-- authenticated: CRUD on app tables; RLS restricts everything to admins
-- (plus "read my own profile").
grant select, insert, update, delete on
  public.event_categories,
  public.templates,
  public.invitations,
  public.event_details,
  public.theme_settings,
  public.invitation_sections,
  public.program_items,
  public.rsvp_settings,
  public.guests,
  public.rsvp_responses,
  public.media_files,
  public.media_usages,
  public.notifications
to authenticated;

grant select, update on public.profiles to authenticated;

-- audit_logs is append-only and written by SECURITY DEFINER triggers.
grant select on public.audit_logs to authenticated;

-- service_role (server-side only: Edge Functions, admin scripts) bypasses RLS.
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
