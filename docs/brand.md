# My Special Day: brand guide

The brand is warm, personal and calm. It should feel like good stationery, not like software:
lots of white space, one deep colour, and small touches of blush and gold.

## Logo

The mark is an **invitation card rising out of an open gift box**: the lid is tipped open on the
left with a ribbon bow, and the card carries a small gold heart. It says "a celebration, delivered".

| Asset                | File                            | Use                                                                                  |
| -------------------- | ------------------------------- | ------------------------------------------------------------------------------------ |
| Logo component       | `src/components/brand/Logo.tsx` | Every in-app placement. One component, so the logo can be swapped in one file.       |
| Canonical mark (SVG) | `public/brand/mark.svg`         | Source for the PNG icons and the default link preview. Keep in sync with `Logo.tsx`. |
| Favicon              | `public/favicon.svg`            | Simplified mark on a plum tile, drawn for 16 px.                                     |
| App icons (PNG)      | `public/icons/*.png`            | `apple-touch-icon.png` (180), `icon-192/512.png`, `maskable-192/512.png`.            |
| Web manifest         | `public/manifest.webmanifest`   | Name, colours and icons for "Add to Home Screen".                                    |
| Default link preview | `public/og/default.jpg`         | 1200 × 630, used when an invitation has no photo, and for private invitations.       |

Regenerate the PNGs and the preview after changing the mark:

```bash
node scripts/generate-brand-icons.mjs
node scripts/generate-og-defaults.mjs --default-only
```

### `<Logo />` API

```tsx
<Logo />                         // mark + wordmark, 32 px mark
<Logo size={40} />               // larger (auth pages)
<Logo variant="mark" size={24} /> // symbol only (has an accessible name)
<Logo variant="wordmark" />      // "My Special Day" only
<Logo tone="mono" className="text-white" /> // one colour (currentColor), for dark or photo backgrounds
```

`size` is the height of the mark in px; the wordmark scales with it (60 % of the mark height, Google
Sans Medium, plum).

### Clear space and minimum sizes

- Keep clear space around the logo equal to **half the mark height** on every side. Nothing else
  (text, borders, other logos) goes inside it.
- Minimum sizes: full-colour mark **24 px**; mark + wordmark **28 px** mark height; below 24 px use
  `public/favicon.svg` (the simplified version on a plum tile).

### Do

- Use the full-colour logo on the warm white canvas (`#FBF8F5`) or white.
- Use `tone="mono"` in a single colour on plum, dark or photographic backgrounds.
- Use the plum-tile favicon wherever the icon is tiny (browser tabs, bookmarks).

### Don't

- Don't recolour parts of the mark, add gradients, shadows, outlines or glow.
- Don't stretch, rotate or re-arrange the box, lid or card.
- Don't place the full-colour mark on plum or busy photos (the plum outline disappears).
- Don't set the wordmark in another typeface or in all caps.

## Colour

| Token                                         | Hex       | Role                                                                            |
| --------------------------------------------- | --------- | ------------------------------------------------------------------------------- |
| Plum (`--color-brand-plum`, `--color-accent`) | `#5B2A4E` | Primary: buttons, active tab, links, logo outline. Text on plum is white.       |
| Plum hover (`--color-accent-hover`)           | `#4A2140` | Hover/pressed state of primary actions.                                         |
| Blush (`--color-brand-blush`)                 | `#F3C6D3` | Accent fills: box in the logo, response-rate bar, "no" segment. Never for text. |
| Gold (`--color-brand-gold`)                   | `#C9A24A` | Ribbon and heart in the logo, tiny highlights. Not for text on white.           |
| Gold text (`--color-gold`)                    | `#8A6A24` | When gold must be text ("9 waiting"): 4.9 : 1 on white.                         |
| Canvas (`--color-canvas`)                     | `#FBF8F5` | Page background (warm white).                                                   |
| Surface                                       | `#FFFFFF` | Cards, dialogs, menus.                                                          |
| Line (`--color-line`)                         | `#EBE4DD` | Hairline dividers and card borders.                                             |
| Ink (`--color-ink`)                           | `#2A2027` | Body text and headings.                                                         |
| Muted (`--color-muted`)                       | `#6C6068` | Secondary text (5.9 : 1 on canvas, AA).                                         |

Rules: plum is the only strong colour on a screen. Blush and gold appear in small amounts. No
gradients, no glassmorphism/backdrop blur, no emoji in the admin UI. Status colours (success,
warning, danger) are only used for status.

## Typography

**Google Sans** (Open Font License, served by Google Fonts) for everything in the admin and auth
pages: headings, UI and body. Loaded in `index.html`:

```html
<link
  href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400..700&display=swap"
  rel="stylesheet"
/>
```

Both `--font-sans` and `--font-display` point to Google Sans (with system fallbacks), so there is no
serif display face in the admin. Invitation designs keep their own font pairings (theme settings).

| Use             | Size / weight                   |
| --------------- | ------------------------------- |
| Home greeting   | 36 px, Medium, plum             |
| Page title (h1) | 32 px (28 px on phones), Medium |
| Section title   | 20 px, Medium                   |
| Card title      | 18 px, Medium                   |
| Body / controls | 15–16 px, Regular               |
| Secondary text  | 14 px, Regular, muted           |

Use sentence case everywhere ("Create invitation", not "Create Invitation"). No letter-spaced
uppercase labels.

## Voice

Plain, warm and short. Say what people do, not what the system does:

| Prefer              | Avoid                       |
| ------------------- | --------------------------- |
| Replies             | RSVP responses              |
| Live                | Published                   |
| My events           | Invitations (in navigation) |
| Waiting for a reply | Pending                     |
| Not yet sent        | No data                     |

## Layout

- 8 px spacing scale (8, 16, 24, 32, 48, 64). Generous white space between groups.
- Cards: white, 1 px hairline border, 12 px radius, no shadow. Overlays (menus, dialogs) get a soft
  shadow.
- Touch targets at least 44 × 44 px; visible focus ring (2 px plum outline).
- Desktop: slim top bar (logo, Home / My events / Guests / Designs, notifications, avatar menu,
  "Create invitation"). Phones: bottom tab bar (Home, Events, Create, Guests, More) that respects
  the safe area.
