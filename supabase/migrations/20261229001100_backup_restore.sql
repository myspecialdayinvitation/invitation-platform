-- =============================================================================
-- M8: backup & recovery.
--   * restore_backup(data, strategy, dry_run): restores a JSON backup produced
--     by the admin "Backup & recovery" page in ONE transaction.
--       skip      - rows whose primary key already exists are left untouched
--       overwrite - rows whose primary key already exists are replaced
--       copy      - invitations (+ all their children) are inserted as NEW
--                   draft copies: new ids, "-restored" slugs, new guest codes;
--                   categories / templates / snippets / media use skip
--     Rows that collide on another unique key (slug, guest code, one active
--     RSVP per guest ...) or whose parent row is missing are skipped and
--     reported as conflicts instead of aborting the whole restore.
--     dry_run = true runs everything and then rolls it back, returning the
--     same counts (used for the preview).
--   * Never restored: profiles, audit_logs, notifications, rsvp_rate_events.
--     User references (owner_id, created_by, uploader_id, moderated_by, ...)
--     that do not exist in this project are remapped to the restoring admin.
--   * Categories / templates / media files that already exist here under a
--     different id (same slug / name / storage key - e.g. the seeded system
--     templates of another project) are matched, and references follow.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- Helper: replace the uuid in column p_col of every row using p_map
-- ({old: new}). Unknown values are kept, or set to null if p_null_missing.
-- ---------------------------------------------------------------------------
create or replace function public.backup_remap_column(p_rows jsonb, p_col text, p_map jsonb, p_null_missing boolean)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select coalesce(jsonb_agg(
    case
      when jsonb_typeof(r -> p_col) = 'string' and (p_map ? (r ->> p_col) or p_null_missing)
        then jsonb_set(r, array[p_col], coalesce(p_map -> (r ->> p_col), 'null'::jsonb))
      else r
    end order by ord), '[]'::jsonb)
  from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) with ordinality as e(r, ord)
$$;

-- ---------------------------------------------------------------------------
-- Helper: insert the rows of ONE table. Set-based fast path; if anything
-- fails, falls back to row-by-row so unique / foreign-key conflicts are
-- skipped and reported. Any other error (bad data) aborts the restore.
-- Returns {rows, inserted, updated, skipped, conflicts: [...], ids: [...]}
-- (ids = primary keys of rows actually inserted or updated).
-- ---------------------------------------------------------------------------
create or replace function public.restore_backup_table(p_table text, p_rows jsonb, p_strategy text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rel       regclass := to_regclass(format('public.%I', p_table));
  v_keys      text[];
  v_cols      text[];
  v_pk        text[];
  v_collist   text;
  v_set       text;
  v_sql       text;
  v_total     int;
  v_ins       int := 0;
  v_upd       int := 0;
  v_i         int;
  v_u         int;
  v_ids       jsonb := '[]'::jsonb;
  v_ids1      jsonb;
  v_conflicts jsonb := '[]'::jsonb;
  v_row       jsonb;
  v_cname     text;
begin
  if v_rel is null or p_rows is null or jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) = 0 then
    return jsonb_build_object('rows', 0, 'inserted', 0, 'updated', 0, 'skipped', 0,
                              'conflicts', '[]'::jsonb, 'ids', '[]'::jsonb);
  end if;
  v_total := jsonb_array_length(p_rows);

  select array_agg(distinct k) into v_keys
  from jsonb_array_elements(p_rows) r, jsonb_object_keys(r) k
  where jsonb_typeof(r) = 'object';

  -- insertable columns present in the backup (no generated / identity-always / dropped)
  select array_agg(a.attname::text order by a.attnum) into v_cols
  from pg_catalog.pg_attribute a
  where a.attrelid = v_rel and a.attnum > 0 and not a.attisdropped
    and a.attgenerated = '' and a.attidentity <> 'a'
    and a.attname::text = any (v_keys);

  select array_agg(a.attname::text order by k.ord) into v_pk
  from pg_catalog.pg_constraint c
  cross join lateral unnest(c.conkey) with ordinality as k(attnum, ord)
  join pg_catalog.pg_attribute a on a.attrelid = c.conrelid and a.attnum = k.attnum
  where c.conrelid = v_rel and c.contype = 'p';

  if v_pk is null or not (v_pk <@ coalesce(v_cols, '{}')) then
    raise exception 'Backup rows of "%" have no primary key column', p_table using errcode = '22023';
  end if;

  select string_agg(format('%I', c), ', ') into v_collist from unnest(v_cols) c;
  select string_agg(format('%1$I = excluded.%1$I', c), ', ') into v_set
  from unnest(v_cols) c where c <> all (v_pk);

  v_sql := format(
    'with w as (insert into public.%1$I as x (%2$s) select %2$s from pg_catalog.jsonb_populate_recordset(null::public.%1$I, $1) '
    'on conflict (%3$s) %4$s returning (x.xmax = 0) as ins, to_jsonb(x.%5$I) as pk) '
    'select count(*) filter (where ins)::int, count(*) filter (where not ins)::int, coalesce(jsonb_agg(pk), ''[]''::jsonb) from w',
    p_table, v_collist,
    (select string_agg(format('%I', c), ', ') from unnest(v_pk) c),
    case when p_strategy = 'overwrite' and v_set is not null then 'do update set ' || v_set else 'do nothing' end,
    v_pk[1]);

  begin
    execute v_sql using p_rows into v_ins, v_upd, v_ids;
  exception when others then
    -- slow path: row by row, conflicts are skipped and reported
    v_ins := 0; v_upd := 0; v_ids := '[]'::jsonb;
    for v_row in select value from jsonb_array_elements(p_rows) loop
      begin
        execute v_sql using jsonb_build_array(v_row) into v_i, v_u, v_ids1;
        v_ins := v_ins + v_i;
        v_upd := v_upd + v_u;
        v_ids := v_ids || v_ids1;
      exception when unique_violation or foreign_key_violation or raise_exception then
        get stacked diagnostics v_cname = constraint_name;
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
          'table', p_table,
          'id', v_row -> v_pk[1],
          'label', coalesce(v_row ->> 'slug', v_row ->> 'title', v_row ->> 'name', v_row ->> 'respondent_name',
                            v_row ->> 'code'),
          'kind', case sqlstate when '23505' then 'duplicate' when '23503' then 'missing_parent' else 'rejected' end,
          'constraint', nullif(v_cname, ''),
          'message', sqlerrm));
      end;
    end loop;
  end;

  return jsonb_build_object(
    'rows', v_total,
    'inserted', v_ins,
    'updated', v_upd,
    'skipped', v_total - v_ins - v_upd - jsonb_array_length(v_conflicts),
    'conflicts', v_conflicts,
    'ids', v_ids);
end;
$$;

-- ---------------------------------------------------------------------------
-- restore_backup
-- ---------------------------------------------------------------------------
create or replace function public.restore_backup(p_data jsonb, p_strategy text, p_dry_run boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  -- foreign-key order
  c_order constant text[] := array[
    'event_categories', 'templates', 'section_snippets', 'media_files', 'invitations', 'event_details',
    'theme_settings', 'rsvp_settings', 'invitation_sections', 'program_items', 'media_usages', 'guests',
    'rsvp_responses', 'wishes'];
  c_children constant text[] := array[
    'event_details', 'theme_settings', 'rsvp_settings', 'invitation_sections', 'program_items', 'media_usages',
    'guests', 'rsvp_responses', 'wishes'];
  c_user_cols constant text[] := array['owner_id', 'created_by', 'uploaded_by', 'uploader_id', 'moderated_by'];
  v_uid        uuid := auth.uid();
  v_uid_json   jsonb := coalesce(to_jsonb(auth.uid()), 'null'::jsonb);
  v_in         jsonb;
  v_work       jsonb := '{}'::jsonb;
  v_ignored    text[] := '{}';
  v_t          text;
  v_col        text;
  v_rows       jsonb;
  v_row        jsonb;
  v_res        jsonb;
  v_tables     jsonb := '{}'::jsonb;
  v_conflicts  jsonb := '[]'::jsonb;
  v_remapped   int := 0;
  v_n          int;
  v_catmap     jsonb := '{}'::jsonb;
  v_tplmap     jsonb := '{}'::jsonb;
  v_mediamap   jsonb := '{}'::jsonb;
  v_matched    jsonb := '{}'::jsonb;
  v_invmap     jsonb := '{}'::jsonb;
  v_idmap      jsonb := '{}'::jsonb;
  v_used       jsonb := '{}'::jsonb;
  v_created    jsonb := '[]'::jsonb;
  v_base       text;
  v_slug       text;
  v_code       text;
  v_pair       record;
  v_eff        text := case when p_strategy = 'copy' then 'skip' else p_strategy end;
  v_notif_keep uuid[];
  v_result     jsonb;
  v_total_ins  int := 0;
  v_total_upd  int := 0;
begin
  if not public.is_admin() then
    raise exception 'Only administrators can restore backups' using errcode = '42501';
  end if;
  if p_strategy is null or p_strategy not in ('skip', 'overwrite', 'copy') then
    raise exception 'Unknown restore strategy "%"', p_strategy using errcode = '22023';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object'
     or p_data ->> 'format' is distinct from 'invitation-platform-backup' then
    raise exception 'This file is not an invitation-platform backup' using errcode = '22023';
  end if;
  if p_data ->> 'version' is distinct from '1' then
    raise exception 'Unsupported backup version %', coalesce(p_data ->> 'version', '?') using errcode = '22023';
  end if;
  v_in := p_data -> 'tables';
  if v_in is null or jsonb_typeof(v_in) <> 'object' then
    raise exception 'The backup has no tables' using errcode = '22023';
  end if;

  -- known, existing tables only (profiles / audit_logs / notifications ... are never restored)
  for v_t in select k from jsonb_object_keys(v_in) k loop
    if v_t = any (c_order) and to_regclass(format('public.%I', v_t)) is not null
       and jsonb_typeof(v_in -> v_t) = 'array' then
      v_work := v_work || jsonb_build_object(v_t,
        (select coalesce(jsonb_agg(r), '[]'::jsonb) from jsonb_array_elements(v_in -> v_t) r
         where jsonb_typeof(r) = 'object'));
    else
      v_ignored := v_ignored || v_t;
    end if;
  end loop;

  begin
    -- ---- 1. users that do not exist here -> the restoring admin ----------
    foreach v_t in array c_order loop
      continue when not v_work ? v_t;
      for v_col in
        select a.attname::text
        from pg_catalog.pg_attribute a
        where a.attrelid = to_regclass(format('public.%I', v_t)) and a.attnum > 0 and not a.attisdropped
          and (a.attname::text = any (c_user_cols)
               or exists (select 1 from pg_catalog.pg_constraint c
                          where c.conrelid = a.attrelid and c.contype = 'f'
                            and c.confrelid = 'public.profiles'::regclass and a.attnum = any (c.conkey)))
      loop
        select count(*) into v_n
        from jsonb_array_elements(v_work -> v_t) r
        where jsonb_typeof(r -> v_col) = 'string'
          and not exists (select 1 from public.profiles p where p.id::text = r ->> v_col);
        continue when v_n = 0;
        v_remapped := v_remapped + v_n;
        v_work := jsonb_set(v_work, array[v_t], (
          select coalesce(jsonb_agg(
            case when jsonb_typeof(r -> v_col) = 'string'
                      and not exists (select 1 from public.profiles p where p.id::text = r ->> v_col)
                 then jsonb_set(r, array[v_col], v_uid_json) else r end order by ord), '[]'::jsonb)
          from jsonb_array_elements(v_work -> v_t) with ordinality as e(r, ord)));
      end loop;
    end loop;

    -- ---- 2. match catalog rows that exist here under another id ---------
    if v_work ? 'event_categories' then
      select coalesce(jsonb_object_agg(r ->> 'id', m.id), '{}'::jsonb) into v_catmap
      from jsonb_array_elements(v_work -> 'event_categories') r
      cross join lateral (
        select ec.id from public.event_categories ec
        where (ec.slug = r ->> 'slug' or (ec.group_key = r ->> 'group_key' and lower(ec.name) = lower(r ->> 'name')))
          and ec.id::text <> r ->> 'id'
        limit 1) m
      where not exists (select 1 from public.event_categories x where x.id::text = r ->> 'id');
    end if;
    if v_work ? 'templates' then
      select coalesce(jsonb_object_agg(r ->> 'id', m.id), '{}'::jsonb) into v_tplmap
      from jsonb_array_elements(v_work -> 'templates') r
      cross join lateral (
        select t.id from public.templates t
        where (t.slug = r ->> 'slug' or t.name = r ->> 'name') and t.id::text <> r ->> 'id'
        limit 1) m
      where not exists (select 1 from public.templates x where x.id::text = r ->> 'id');
    end if;
    if v_work ? 'media_files' then
      select coalesce(jsonb_object_agg(r ->> 'id', m.id), '{}'::jsonb) into v_mediamap
      from jsonb_array_elements(v_work -> 'media_files') r
      cross join lateral (
        select mf.id from public.media_files mf
        where mf.storage_key is not null and mf.storage_key = r ->> 'storage_key'
          and mf.storage_bucket = coalesce(r ->> 'storage_bucket', 'media') and mf.id::text <> r ->> 'id'
        limit 1) m
      where not exists (select 1 from public.media_files x where x.id::text = r ->> 'id');
    end if;

    for v_t, v_rows in
      select * from (values ('event_categories', v_catmap), ('templates', v_tplmap), ('media_files', v_mediamap)) x
    loop
      continue when not v_work ? v_t or v_rows = '{}'::jsonb;
      v_matched := v_matched || jsonb_build_object(v_t, (select count(*) from jsonb_object_keys(v_rows)));
      v_work := jsonb_set(v_work, array[v_t], (
        select coalesce(jsonb_agg(r order by ord), '[]'::jsonb)
        from jsonb_array_elements(v_work -> v_t) with ordinality as e(r, ord)
        where not v_rows ? (r ->> 'id')));
    end loop;

    if v_catmap <> '{}'::jsonb then
      if v_work ? 'templates' then
        v_work := jsonb_set(v_work, '{templates}', public.backup_remap_column(v_work -> 'templates', 'category_id', v_catmap, false));
      end if;
      if v_work ? 'invitations' then
        v_work := jsonb_set(v_work, '{invitations}', public.backup_remap_column(v_work -> 'invitations', 'category_id', v_catmap, false));
      end if;
    end if;
    if v_tplmap <> '{}'::jsonb and v_work ? 'invitations' then
      v_work := jsonb_set(v_work, '{invitations}', public.backup_remap_column(v_work -> 'invitations', 'template_id', v_tplmap, false));
    end if;
    if v_mediamap <> '{}'::jsonb then
      if v_work ? 'media_usages' then
        v_work := jsonb_set(v_work, '{media_usages}', public.backup_remap_column(v_work -> 'media_usages', 'media_id', v_mediamap, false));
      end if;
      if v_work ? 'program_items' then
        v_work := jsonb_set(v_work, '{program_items}', public.backup_remap_column(v_work -> 'program_items', 'image_media_id', v_mediamap, false));
      end if;
      if v_work ? 'invitation_sections' then
        -- section content references library media by id ("mediaId")
        v_rows := v_work -> 'invitation_sections';
        for v_pair in select key, value #>> '{}' as val from jsonb_each(v_mediamap) loop
          v_rows := replace(v_rows::text, v_pair.key, v_pair.val)::jsonb;
        end loop;
        v_work := jsonb_set(v_work, '{invitation_sections}', v_rows);
      end if;
    end if;

    -- ---- 3. copy: new ids, slugs, codes ----------------------------------
    if p_strategy = 'copy' then
      select coalesce(jsonb_object_agg(r ->> 'id', gen_random_uuid()), '{}'::jsonb) into v_invmap
      from jsonb_array_elements(coalesce(v_work -> 'invitations', '[]'::jsonb)) r
      where jsonb_typeof(r -> 'id') = 'string';
      v_idmap := v_invmap;

      foreach v_t in array c_children loop
        continue when not v_work ? v_t;
        -- children of invitations that are not in the backup are not copied
        v_rows := (select coalesce(jsonb_agg(r order by ord), '[]'::jsonb)
                   from jsonb_array_elements(v_work -> v_t) with ordinality as e(r, ord)
                   where v_invmap ? (r ->> 'invitation_id'));
        v_work := jsonb_set(v_work, array[v_t], v_rows);
        v_idmap := v_idmap || (select coalesce(jsonb_object_agg(r ->> 'id', gen_random_uuid()), '{}'::jsonb)
                               from jsonb_array_elements(v_rows) r where jsonb_typeof(r -> 'id') = 'string');
      end loop;

      if v_work ? 'invitations' then
        v_rows := public.backup_remap_column(v_work -> 'invitations', 'id', v_idmap, false);
        v_work := jsonb_set(v_work, '{invitations}', '[]'::jsonb);
        for v_row in select r from jsonb_array_elements(v_rows) r loop
          v_base := rtrim(left(coalesce(nullif(v_row ->> 'slug', ''), 'invitation'), 60), '-') || '-restored';
          v_slug := v_base;
          v_n := 1;
          while exists (select 1 from public.invitations i where i.slug = v_slug) or v_used ? v_slug loop
            v_n := v_n + 1;
            v_slug := v_base || '-' || v_n;
          end loop;
          v_used := v_used || jsonb_build_object(v_slug, true);
          v_row := v_row || jsonb_build_object(
            'slug', v_slug,
            'title', left(coalesce(nullif(btrim(v_row ->> 'title'), ''), 'Invitation'), 149) || ' (restored)',
            'status', 'draft',
            'published_at', null,
            'archived_at', null);
          v_work := jsonb_set(v_work, '{invitations}', (v_work -> 'invitations') || jsonb_build_array(v_row));
          v_created := v_created || jsonb_build_array(jsonb_build_object(
            'id', v_row ->> 'id', 'slug', v_slug, 'title', v_row ->> 'title'));
        end loop;
      end if;

      foreach v_t in array c_children loop
        continue when not v_work ? v_t;
        v_rows := v_work -> v_t;
        v_rows := public.backup_remap_column(v_rows, 'invitation_id', v_invmap, false);
        v_rows := public.backup_remap_column(v_rows, 'id', v_idmap, false);
        v_rows := public.backup_remap_column(v_rows, 'guest_id', v_idmap, true);
        v_rows := public.backup_remap_column(v_rows, 'section_id', v_idmap, true);
        v_work := jsonb_set(v_work, array[v_t], v_rows);
      end loop;

      if v_work ? 'guests' then
        v_used := '{}'::jsonb;
        v_rows := '[]'::jsonb;
        for v_row in select r from jsonb_array_elements(v_work -> 'guests') r loop
          loop
            v_code := public.generate_guest_code(8);
            exit when not v_used ? v_code and not exists (select 1 from public.guests g where g.code = v_code);
          end loop;
          v_used := v_used || jsonb_build_object(v_code, true);
          v_rows := v_rows || jsonb_build_array(v_row || jsonb_build_object('code', v_code));
        end loop;
        v_work := jsonb_set(v_work, '{guests}', v_rows);
      end if;
    end if;

    -- ---- 4. insert in foreign-key order ----------------------------------
    select coalesce(array_agg(n.id), '{}') into v_notif_keep from public.notifications n where n.created_at = now();

    foreach v_t in array c_order loop
      continue when not v_work ? v_t;
      begin
        v_res := public.restore_backup_table(v_t, v_work -> v_t, v_eff);
      exception when others then
        raise exception 'Could not restore %: %', v_t, sqlerrm using errcode = sqlstate;
      end;

      -- inserting / updating a section re-derives its media_usages from the
      -- content (trigger); the backup's usage rows are authoritative
      if v_t = 'invitation_sections' and v_work ? 'media_usages' and jsonb_array_length(v_res -> 'ids') > 0 then
        delete from public.media_usages mu
        where mu.section_id in (select (x #>> '{}')::uuid from jsonb_array_elements(v_res -> 'ids') x)
          and not exists (select 1 from jsonb_array_elements(v_work -> 'media_usages') u where u ->> 'id' = mu.id::text);
      end if;

      v_conflicts := v_conflicts || (v_res -> 'conflicts');
      v_total_ins := v_total_ins + (v_res ->> 'inserted')::int;
      v_total_upd := v_total_upd + (v_res ->> 'updated')::int;
      v_tables := v_tables || jsonb_build_object(v_t, jsonb_build_object(
        'rows', (v_res ->> 'rows')::int + coalesce((v_matched ->> v_t)::int, 0),
        'inserted', (v_res -> 'inserted'),
        'updated', (v_res -> 'updated'),
        'skipped', (v_res ->> 'skipped')::int + coalesce((v_matched ->> v_t)::int, 0),
        'matched', coalesce((v_matched ->> v_t)::int, 0),
        'conflicts', jsonb_array_length(v_res -> 'conflicts')));
    end loop;
    -- tables whose rows were all matched to existing rows
    for v_t in select k from jsonb_object_keys(v_matched) k loop
      if not v_tables ? v_t then
        v_tables := v_tables || jsonb_build_object(v_t, jsonb_build_object(
          'rows', (v_matched ->> v_t)::int, 'inserted', 0, 'updated', 0,
          'skipped', (v_matched ->> v_t)::int, 'matched', (v_matched ->> v_t)::int, 'conflicts', 0));
      end if;
    end loop;

    -- restored data must not raise "new RSVP / wish" alerts
    delete from public.notifications n where n.created_at = now() and n.id <> all (v_notif_keep);

    insert into public.audit_logs (actor_id, actor_email, action, entity, summary, diff)
    values (
      v_uid, (select u.email from auth.users u where u.id = v_uid), 'restore_backup', 'backup',
      format('Backup restored (%s): %s row(s) added, %s updated, %s conflict(s)',
             p_strategy, v_total_ins, v_total_upd, jsonb_array_length(v_conflicts)),
      jsonb_build_object('created_at', p_data -> 'created_at', 'source_url', p_data -> 'source_url',
                         'strategy', p_strategy));

    v_result := jsonb_build_object(
      'strategy', p_strategy,
      'dry_run', p_dry_run,
      'tables', v_tables,
      'conflicts', (select coalesce(jsonb_agg(c), '[]'::jsonb)
                    from (select c from jsonb_array_elements(v_conflicts) c limit 200) s),
      'conflict_count', jsonb_array_length(v_conflicts),
      'inserted', v_total_ins,
      'updated', v_total_upd,
      'remapped_user_refs', v_remapped,
      'ignored_tables', to_jsonb(v_ignored),
      'created_invitations', v_created);

    if p_dry_run then
      -- undo everything done above; v_result survives (plpgsql variables are not transactional)
      raise exception 'dry run' using errcode = 'BKDRY';
    end if;
  exception when sqlstate 'BKDRY' then
    null;
  end;

  return v_result;
end;
$$;

revoke all on function public.backup_remap_column(jsonb, text, jsonb, boolean) from public, anon, authenticated;
revoke all on function public.restore_backup_table(text, jsonb, text) from public, anon, authenticated;
revoke all on function public.restore_backup(jsonb, text, boolean) from public, anon;
grant execute on function public.restore_backup(jsonb, text, boolean) to authenticated;
