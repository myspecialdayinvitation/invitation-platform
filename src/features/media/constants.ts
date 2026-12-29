/**
 * Media upload rules. Limits follow the Supabase free tier (50 MB per file)
 * and keep uploads fast on mobile data. Change them here only.
 */
export const MEDIA_LIMITS = {
  /** raw photo size accepted before client-side optimisation */
  imageMaxBytes: 15 * 1024 * 1024,
  /** videos are uploaded as-is (no transcoding in the browser) */
  videoMaxBytes: 50 * 1024 * 1024,
  /** longest edge of the optimised display image */
  imageLongEdge: 2400,
  /** longest edge of the thumbnail used in grids / pickers */
  thumbLongEdge: 800,
  imageQuality: 0.85,
  thumbQuality: 0.78,
  /** parallel uploads */
  concurrency: 2,
} as const;

export type MediaFamily = 'image' | 'video';

export interface SniffedType {
  mime: string;
  family: MediaFamily;
  /** accepted file name extensions for this type */
  extensions: readonly string[];
}

export const ACCEPTED_TYPES: Record<string, SniffedType> = {
  'image/jpeg': { mime: 'image/jpeg', family: 'image', extensions: ['jpg', 'jpeg', 'jfif'] },
  'image/png': { mime: 'image/png', family: 'image', extensions: ['png'] },
  'image/webp': { mime: 'image/webp', family: 'image', extensions: ['webp'] },
  'image/gif': { mime: 'image/gif', family: 'image', extensions: ['gif'] },
  'image/heic': { mime: 'image/heic', family: 'image', extensions: ['heic', 'heif'] },
  'video/mp4': { mime: 'video/mp4', family: 'video', extensions: ['mp4', 'm4v'] },
  'video/webm': { mime: 'video/webm', family: 'video', extensions: ['webm'] },
  'video/quicktime': { mime: 'video/quicktime', family: 'video', extensions: ['mov', 'qt'] },
};

/** For <input accept>. */
export const ACCEPT_ATTR = [
  ...Object.keys(ACCEPTED_TYPES),
  ...Object.values(ACCEPTED_TYPES).flatMap((t) => t.extensions.map((e) => `.${e}`)),
].join(',');

/** Usage roles (mirror media_usages.role) with the default crop aspect. */
export type MediaRole =
  'cover' | 'hero' | 'gallery' | 'video' | 'background' | 'program' | 'profile' | 'logo' | 'other';

export interface AspectPreset {
  key: string;
  label: string;
  /** width / height; null = free */
  value: number | null;
}

export const ASPECT_PRESETS: AspectPreset[] = [
  { key: 'free', label: 'Free', value: null },
  { key: 'cover', label: 'Cover 16:9', value: 16 / 9 },
  { key: 'profile', label: 'Square 1:1', value: 1 },
  { key: 'hero', label: 'Portrait 4:5', value: 4 / 5 },
  { key: 'tall', label: 'Phone 9:16', value: 9 / 16 },
  { key: 'classic', label: 'Landscape 3:2', value: 3 / 2 },
];

export const ROLE_DEFAULT_ASPECT: Record<MediaRole, string> = {
  cover: 'cover',
  hero: 'hero',
  gallery: 'free',
  video: 'cover',
  background: 'tall',
  program: 'classic',
  profile: 'profile',
  logo: 'free',
  other: 'free',
};

export function aspectValue(key: string | undefined): number | null {
  return ASPECT_PRESETS.find((p) => p.key === key)?.value ?? null;
}
