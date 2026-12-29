-- ---------------------------------------------------------------------------
-- Publish guard: an invitation can only go live when guests will see
-- something. Moving status to 'published' requires a title, an event start
-- date/time and at least one visible section that renders on the page
-- (cover = opening screen and music = floating player do not count).
-- Existing published invitations are not touched; the app also renders a
-- fallback card from the event details if all sections are hidden later.
--
-- A DEFERRED constraint trigger: checked at commit, so one transaction may
-- publish and add sections in any order (backup restore, save + publish).
-- ---------------------------------------------------------------------------
create or replace function public.invitations_publish_guard()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- re-read: the row may have changed again later in the same transaction
  if new.status = 'published' and old.status is distinct from 'published'
     and exists (select 1 from public.invitations i where i.id = new.id and i.status = 'published') then
    if coalesce(btrim(new.title), '') = '' then
      raise exception 'Add a title before publishing.' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.event_details e where e.invitation_id = new.id and e.start_at is not null
    ) then
      raise exception 'Set the event date and start time before publishing.' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.invitation_sections s
      where s.invitation_id = new.id and s.is_visible and s.type not in ('cover', 'music')
    ) then
      raise exception 'Add at least one visible section before publishing - guests would see an empty page.'
        using errcode = 'P0001';
    end if;
  end if;
  return null;
end;
$$;

drop trigger if exists invitations_publish_guard on public.invitations;
create constraint trigger invitations_publish_guard
  after update of status on public.invitations
  deferrable initially deferred
  for each row execute function public.invitations_publish_guard();
