import { requireSupabase } from '@/lib/supabase';
import { envResult } from '@/lib/env';
import type { Json } from '@/lib/database.types';

type JsonObject = NonNullable<Json>;
import { parseVideoUrl } from '@/lib/links';
import { processImage, readVideo, optimisedName } from '@/features/media/processing';
import { validateFile } from '@/features/media/validation';
import type { MediaMeta } from '@/features/media/meta';
import type { MediaRole } from '@/features/media/constants';

export const MEDIA_BUCKET = 'media';

export type MediaKind = 'image' | 'video' | 'audio' | 'embed';

export interface VariantRef {
  key?: string;
  url: string;
  width?: number;
  height?: number;
}

export interface MediaVariants {
  thumb?: VariantRef;
  poster?: VariantRef;
  provider?: 'youtube' | 'vimeo';
}

export interface MediaUsageRef {
  invitation_id: string;
  title: string;
  deleted: boolean;
}

export interface MediaItem {
  id: string;
  kind: MediaKind;
  storage_key: string | null;
  embed_url: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | null;
  variants: MediaVariants;
  caption: string | null;
  alt_text: string | null;
  original_name: string | null;
  created_at: string;
  updated_at: string;
  /** public URL of the main file (or the embed link) */
  url: string;
  /** small preview image (thumb / poster / provider thumbnail) */
  previewUrl: string | null;
  /** distinct invitations using this file (incl. trashed) */
  usedBy: MediaUsageRef[];
}

interface MediaRow {
  id: string;
  kind: MediaKind;
  storage_key: string | null;
  embed_url: string | null;
  mime_type: string | null;
  size_bytes: number | null;
  width: number | null;
  height: number | null;
  duration_seconds: number | string | null;
  variants: unknown;
  caption: string | null;
  alt_text: string | null;
  original_name: string | null;
  created_at: string;
  updated_at: string;
  media_usages?: { invitation: { id: string; title: string; deleted_at: string | null } | null }[];
  program_items?: { invitation: { id: string; title: string; deleted_at: string | null } | null }[];
}

const SELECT =
  'id, kind, storage_key, embed_url, mime_type, size_bytes, width, height, duration_seconds, variants, caption, ' +
  'alt_text, original_name, created_at, updated_at, ' +
  'media_usages(invitation:invitations(id, title, deleted_at)), ' +
  'program_items(invitation:invitations(id, title, deleted_at))';

export function publicUrl(key: string): string {
  return requireSupabase().storage.from(MEDIA_BUCKET).getPublicUrl(key).data.publicUrl;
}

function toItem(r: MediaRow): MediaItem {
  const variants = (r.variants && typeof r.variants === 'object' ? r.variants : {}) as MediaVariants;
  const url = r.kind === 'embed' ? (r.embed_url ?? '') : r.storage_key ? publicUrl(r.storage_key) : '';
  const used = new Map<string, MediaUsageRef>();
  for (const u of [...(r.media_usages ?? []), ...(r.program_items ?? [])]) {
    if (u.invitation)
      used.set(u.invitation.id, {
        invitation_id: u.invitation.id,
        title: u.invitation.title,
        deleted: !!u.invitation.deleted_at,
      });
  }
  return {
    ...r,
    duration_seconds: r.duration_seconds === null ? null : Number(r.duration_seconds),
    variants,
    url,
    previewUrl: variants.thumb?.url ?? variants.poster?.url ?? (r.kind === 'image' ? url : null),
    usedBy: [...used.values()],
  };
}

export async function listMedia(): Promise<MediaItem[]> {
  const { data, error } = await requireSupabase()
    .from('media_files')
    .select(SELECT)
    .order('created_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return ((data ?? []) as unknown as MediaRow[]).map(toItem);
}

export async function getMedia(id: string): Promise<MediaItem | null> {
  const { data, error } = await requireSupabase()
    .from('media_files')
    .select(SELECT)
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  return data ? toItem(data as unknown as MediaRow) : null;
}

export interface WhereUsed {
  invitation_id: string;
  title: string;
  slug: string;
  status: 'draft' | 'published' | 'archived';
  deleted: boolean;
  role: string;
  section_type: string | null;
}

export async function mediaWhereUsed(id: string): Promise<WhereUsed[]> {
  const { data, error } = await requireSupabase().rpc('media_where_used', { p_media_id: id });
  if (error) throw error;
  return (data ?? []) as WhereUsed[];
}

export async function updateMediaDetails(
  id: string,
  patch: { caption?: string | null; alt_text?: string | null },
): Promise<void> {
  const { error } = await requireSupabase().from('media_files').update(patch).eq('id', id);
  if (error) throw error;
}

/** Thrown when a file is still used by an active invitation. */
export class MediaInUseError extends Error {
  constructor(public readonly usage: WhereUsed[]) {
    const titles = [...new Set(usage.filter((u) => !u.deleted).map((u) => `“${u.title}”`))];
    super(
      `This file is used by ${titles.length === 1 ? 'the invitation' : `${titles.length} invitations`} ${titles.join(', ')}. ` +
        'Remove it from there first (or move those invitations to the trash).',
    );
    this.name = 'MediaInUseError';
  }
}

function storageKeys(item: Pick<MediaItem, 'storage_key' | 'variants'>): string[] {
  return [item.storage_key, item.variants.thumb?.key, item.variants.poster?.key].filter(
    (k): k is string => !!k,
  );
}

/** Deletes the DB row (blocked by the DB while in use) and then its files. */
export async function deleteMedia(item: MediaItem): Promise<void> {
  const usage = await mediaWhereUsed(item.id);
  if (usage.some((u) => !u.deleted)) throw new MediaInUseError(usage);
  const sb = requireSupabase();
  const { error } = await sb.from('media_files').delete().eq('id', item.id);
  if (error) throw error;
  const keys = storageKeys(item);
  if (keys.length) await sb.storage.from(MEDIA_BUCKET).remove(keys); // best effort: row is gone already
}

// ---------------------------------------------------------------------------
// Uploads (XHR so we get real progress events)
// ---------------------------------------------------------------------------
export type ProgressFn = (fraction: number) => void;

async function accessToken(): Promise<string> {
  const { data } = await requireSupabase().auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('Your session has expired. Please sign in again.');
  return token;
}

function xhrUpload(
  key: string,
  body: Blob,
  contentType: string,
  token: string,
  onProgress: ProgressFn,
): Promise<void> {
  if (!envResult.ok) return Promise.reject(new Error(envResult.error));
  const env = envResult.env;
  const base = env.VITE_SUPABASE_URL.replace(/\/$/, '');
  const path = key.split('/').map(encodeURIComponent).join('/');
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/storage/v1/object/${MEDIA_BUCKET}/${path}`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('apikey', env.VITE_SUPABASE_ANON_KEY);
    xhr.setRequestHeader('Content-Type', contentType);
    xhr.setRequestHeader('Cache-Control', 'max-age=31536000');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(e.loaded / e.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve();
      let msg = `Upload failed (${xhr.status}).`;
      try {
        const j = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        if (j.message) msg = `Upload failed: ${j.message}`;
      } catch {
        /* keep generic */
      }
      if (xhr.status === 413) msg = 'This file is larger than the storage limit allows.';
      if (xhr.status === 401 || xhr.status === 403)
        msg = 'You do not have permission to upload. Please sign in again.';
      reject(new Error(msg));
    };
    xhr.onerror = () => reject(new Error('Cannot reach the server. Check your connection and try again.'));
    xhr.send(body);
  });
}

interface PreparedFile {
  kind: 'image' | 'video';
  mime: string;
  name: string;
  main: Blob;
  mainExt: string;
  thumb: Blob | null;
  width: number | null;
  height: number | null;
  duration: number | null;
}

export type UploadPhase = 'checking' | 'optimising' | 'uploading' | 'saving';

async function prepare(file: File, onPhase: (p: UploadPhase) => void): Promise<PreparedFile> {
  onPhase('checking');
  const check = await validateFile(file);
  if (!check.ok) throw new Error(check.error);
  onPhase('optimising');
  if (check.family === 'image') {
    const p = await processImage(file, check.type.mime);
    const mime = p.keptOriginal ? check.type.mime : p.main.type || 'image/webp';
    return {
      kind: 'image',
      mime,
      name: p.keptOriginal ? file.name : optimisedName(file.name, mime),
      main: p.main,
      mainExt: mime === 'image/gif' ? 'gif' : mime === 'image/jpeg' ? 'jpg' : 'webp',
      thumb: p.thumb,
      width: p.width,
      height: p.height,
      duration: null,
    };
  }
  const v = await readVideo(file);
  return {
    kind: 'video',
    mime: check.type.mime,
    name: file.name,
    main: file,
    mainExt: check.type.extensions[0]!,
    thumb: v.poster,
    width: v.width,
    height: v.height,
    duration: v.duration,
  };
}

async function uploadPrepared(
  folder: string,
  prefix: string,
  p: PreparedFile,
  onProgress: ProgressFn,
): Promise<{ storage_key: string; variants: MediaVariants; size: number }> {
  const token = await accessToken();
  const mainKey = `${folder}/${prefix}main.${p.mainExt}`;
  const thumbKey = p.thumb
    ? `${folder}/${prefix}${p.kind === 'video' ? 'poster' : 'thumb'}.${p.thumb.type === 'image/jpeg' ? 'jpg' : 'webp'}`
    : null;
  const total = p.main.size + (p.thumb?.size ?? 0);
  let doneMain = 0;
  let doneThumb = 0;
  const report = () => onProgress(total ? (doneMain + doneThumb) / total : 1);
  await xhrUpload(mainKey, p.main, p.mime, token, (f) => {
    doneMain = f * p.main.size;
    report();
  });
  const variants: MediaVariants = {};
  if (p.thumb && thumbKey) {
    try {
      await xhrUpload(thumbKey, p.thumb, p.thumb.type || 'image/webp', token, (f) => {
        doneThumb = f * (p.thumb?.size ?? 0);
        report();
      });
      const ref: VariantRef = { key: thumbKey, url: publicUrl(thumbKey) };
      if (p.kind === 'video') variants.poster = ref;
      else variants.thumb = ref;
    } catch (err) {
      await requireSupabase().storage.from(MEDIA_BUCKET).remove([mainKey]);
      throw err;
    }
  }
  onProgress(1);
  return { storage_key: mainKey, variants, size: p.main.size };
}

/** Validate -> optimise -> upload -> create the media_files row. */
export async function uploadMedia(
  file: File,
  opts: { onProgress: ProgressFn; onPhase: (p: UploadPhase) => void; caption?: string },
): Promise<MediaItem> {
  const p = await prepare(file, opts.onPhase);
  const id = crypto.randomUUID();
  opts.onPhase('uploading');
  const up = await uploadPrepared(id, '', p, opts.onProgress);
  opts.onPhase('saving');
  const sb = requireSupabase();
  const { data: auth } = await sb.auth.getUser();
  const { error } = await sb.from('media_files').insert({
    id,
    kind: p.kind,
    storage_key: up.storage_key,
    mime_type: p.mime,
    size_bytes: up.size,
    width: p.width,
    height: p.height,
    duration_seconds: p.duration,
    variants: up.variants as unknown as JsonObject,
    original_name: file.name.slice(0, 255),
    caption: opts.caption ?? null,
    uploader_id: auth.user?.id ?? null,
  });
  if (error) {
    await sb.storage
      .from(MEDIA_BUCKET)
      .remove(storageKeys({ storage_key: up.storage_key, variants: up.variants }));
    throw error;
  }
  const item = await getMedia(id);
  if (!item) throw new Error('The file was uploaded but could not be loaded.');
  return item;
}

/**
 * Replace the file behind a media item. Every invitation using it keeps
 * working: the DB rewrites the stored URLs in the same transaction.
 */
export async function replaceMedia(
  item: MediaItem,
  file: File,
  opts: { onProgress: ProgressFn; onPhase: (p: UploadPhase) => void },
): Promise<MediaItem> {
  if (item.kind === 'embed') throw new Error('Embedded videos cannot be replaced with a file.');
  const p = await prepare(file, opts.onPhase);
  if (p.kind !== item.kind) {
    throw new Error(
      item.kind === 'image' ? 'Replace a photo with another photo.' : 'Replace a video with another video.',
    );
  }
  opts.onPhase('uploading');
  const up = await uploadPrepared(item.id, `r${Date.now().toString(36)}-`, p, opts.onProgress);
  opts.onPhase('saving');
  const urlMap: Record<string, string> = { [item.url]: publicUrl(up.storage_key) };
  const oldSmall = item.variants.thumb?.url ?? item.variants.poster?.url;
  const newSmall = up.variants.thumb?.url ?? up.variants.poster?.url;
  if (oldSmall && newSmall) urlMap[oldSmall] = newSmall;
  const sb = requireSupabase();
  const { error } = await sb.rpc('media_replace_file', {
    p_media_id: item.id,
    p_storage_key: up.storage_key,
    p_mime_type: p.mime,
    p_size_bytes: up.size,
    p_width: p.width as number,
    p_height: p.height as number,
    p_duration: p.duration as number,
    p_variants: up.variants as unknown as JsonObject,
    p_original_name: file.name.slice(0, 255),
    p_url_map: urlMap as unknown as JsonObject,
  });
  if (error) {
    await sb.storage
      .from(MEDIA_BUCKET)
      .remove(storageKeys({ storage_key: up.storage_key, variants: up.variants }));
    throw error;
  }
  const old = storageKeys(item);
  if (old.length) await sb.storage.from(MEDIA_BUCKET).remove(old); // now unreferenced
  const next = await getMedia(item.id);
  if (!next) throw new Error('The file was replaced but could not be reloaded.');
  return next;
}

/** Add a YouTube / Vimeo link to the library. */
export async function addEmbed(link: string, caption?: string): Promise<MediaItem> {
  const v = parseVideoUrl(link);
  if (!v) throw new Error('Enter a YouTube or Vimeo link.');
  const canonical = v.provider === 'youtube' ? `https://www.youtube.com/watch?v=${v.id}` : link.trim();
  let thumb = v.thumbnailUrl;
  let title: string | null = null;
  if (v.provider === 'vimeo') {
    try {
      const r = await fetch(`https://vimeo.com/api/oembed.json?url=${encodeURIComponent(canonical)}`);
      if (r.ok) {
        const j = (await r.json()) as { thumbnail_url?: string; title?: string };
        if (j.thumbnail_url?.startsWith('https://')) thumb = j.thumbnail_url;
        title = j.title ?? null;
      }
    } catch {
      /* thumbnail is optional */
    }
  }
  const variants: MediaVariants = { provider: v.provider, ...(thumb ? { thumb: { url: thumb } } : {}) };
  const id = crypto.randomUUID();
  const sb = requireSupabase();
  const { data: auth } = await sb.auth.getUser();
  const { error } = await sb.from('media_files').insert({
    id,
    kind: 'embed',
    embed_url: canonical.startsWith('https://') ? canonical : canonical.replace(/^http:/, 'https:'),
    mime_type: null,
    variants: variants as unknown as JsonObject,
    original_name: title
      ? title.slice(0, 255)
      : `${v.provider === 'youtube' ? 'YouTube' : 'Vimeo'} video ${v.id}`,
    caption: caption ?? null,
    uploader_id: auth.user?.id ?? null,
  });
  if (error) throw error;
  const item = await getMedia(id);
  if (!item) throw new Error('The video was added but could not be loaded.');
  return item;
}

/** Value + meta written into section content when a library item is picked. */
export function selectionFromItem(
  item: MediaItem,
  role: MediaRole,
  extra: Partial<MediaMeta> = {},
): { url: string; meta: MediaMeta } {
  const meta: MediaMeta = { mediaId: item.id, role, ...extra };
  if (item.width) meta.w = item.width;
  if (item.height) meta.h = item.height;
  if (item.variants.thumb?.url) meta.thumb = item.variants.thumb.url;
  if (item.variants.poster?.url) meta.poster = item.variants.poster.url;
  if (item.mime_type) meta.mime = item.mime_type;
  if (item.alt_text) meta.alt = item.alt_text;
  return { url: item.url, meta };
}
