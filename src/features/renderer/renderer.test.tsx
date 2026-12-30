import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {
  DEFAULT_RSVP,
  EMPTY_EVENT,
  type EventInfo,
  type RenderModel,
  type SectionInstance,
} from '@/features/invitations/model';
import {
  DEFAULT_THEME,
  normalizeTheme,
  stationerySchema,
  themeFromTemplate,
  type ThemeSettings,
} from '@/features/theme/model';
import { SYSTEM_TEMPLATES } from '@/lib/catalog/templates';
import { InvitationRenderer } from './InvitationRenderer';
import { sampleRenderModel } from './sample';
import { contrastRatio, ensureContrast } from './helpers';
import { normalizeMessengerUrl } from '@/lib/links';

let n = 0;
function sec(
  type: string,
  content: Record<string, unknown> = {},
  extra: Partial<SectionInstance> = {},
): SectionInstance {
  n += 1;
  return { id: `s${n}`, type, title: `${type} title`, is_visible: true, content, ...extra };
}

function model(
  sections: SectionInstance[],
  event: Partial<EventInfo> = {},
  theme: Partial<ThemeSettings> = {},
): RenderModel {
  return {
    invitation: {
      id: 'inv-1',
      slug: 'sofia-turns-one',
      title: "Sofia's Party",
      status: 'draft',
      categoryGroup: 'birthdays',
    },
    event: { ...EMPTY_EVENT, celebrant_name: 'Sofia', ...event },
    // classic layout by default here; the stationery layout has its own tests below
    theme: {
      ...DEFAULT_THEME,
      animation_level: 'none',
      ...theme,
      options: { ...DEFAULT_THEME.options, opening: 'fade', ...theme.options },
    },
    sections,
    program: [],
    rsvp: { ...DEFAULT_RSVP },
  };
}

const START = '2027-02-14T07:00:00.000Z'; // 3:00 PM Manila
const END = '2027-02-14T11:00:00.000Z';

function sectionOrder(container: HTMLElement): string[] {
  return [...container.querySelectorAll<HTMLElement>('[data-section]')].map((el) => el.dataset.section ?? '');
}

describe('InvitationRenderer', () => {
  it('renders visible sections in order and skips hidden ones', () => {
    const m = model(
      [
        sec('hero', { headline: '' }),
        sec('welcome', { body: 'Hidden message' }, { is_visible: false }),
        sec('custom_text', { body: 'Hello there' }),
        sec('footer', { signature: 'Mommy & Daddy' }),
      ],
      { start_at: START, end_at: END },
    );
    const { container } = render(
      <InvitationRenderer model={m} mode="public" now={new Date('2027-01-01T00:00:00Z')} />,
    );
    expect(sectionOrder(container)).toEqual(['hero', 'custom_text', 'footer']);
    expect(screen.queryByText('Hidden message')).toBeNull();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sofia');
    expect(screen.getByTestId('invitation')).toHaveAttribute('data-mode', 'public');
  });

  it('never renders a blank page: a fallback card from the event details', () => {
    const m = model([sec('cover'), sec('hero', {}, { is_visible: false })], {
      start_at: START,
      end_at: END,
      venue_name: 'Garden Pavilion',
    });
    const { unmount } = render(<InvitationRenderer model={m} mode="public" skipOpening />);
    const card = screen.getByTestId('invitation-fallback');
    expect(card).toHaveTextContent('Sofia');
    expect(card).toHaveTextContent('Garden Pavilion');
    expect(screen.queryByTestId('fallback-hint')).toBeNull();
    unmount();
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    expect(screen.getByTestId('fallback-hint')).toHaveTextContent('Add sections in step 4');
  });

  it('does not show the fallback card when sections are visible', () => {
    render(<InvitationRenderer model={model([sec('welcome')])} mode="public" />);
    expect(screen.queryByTestId('invitation-fallback')).toBeNull();
  });

  it('shows couple names for weddings', () => {
    const m = model([sec('hero')], {
      celebrant_name: null,
      couple_name_1: 'Isabel',
      couple_name_2: 'Rafael',
    });
    render(<InvitationRenderer model={m} mode="public" />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/Isabel.*and.*Rafael/);
  });

  it('renders the wishes wall and QR code sections (no placeholders left)', () => {
    const sections = [sec('hero'), sec('rsvp'), sec('wishes'), sec('qr_code')];
    const { container, unmount } = render(<InvitationRenderer model={model(sections)} mode="public" />);
    expect(sectionOrder(container)).toEqual(['hero', 'rsvp', 'wishes', 'qr_code']);
    expect(screen.queryByTestId('placeholder-wishes')).toBeNull();
    // without a live backend there is no form, only the (empty) wall
    expect(screen.queryByTestId('wish-form')).toBeNull();
    expect(screen.getByText(/be the first to leave a wish/i)).toBeInTheDocument();
    unmount();
    render(<InvitationRenderer model={model(sections)} mode="preview" />);
    // RSVP is a real form now (read-only without a backend)
    expect(screen.getByTestId('rsvp-form')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /send rsvp/i })).toBeDisabled();
    expect(screen.getByText(/wishes appear here after you approve them/i)).toBeInTheDocument();
    expect(screen.getByText(/scan with your phone camera/i)).toBeInTheDocument();
  });

  it('wishes wall: lists approved wishes and submits a new one through the client', async () => {
    const submit = vi.fn().mockResolvedValue(undefined);
    const m = {
      ...model([sec('wishes')]),
      invitation: { ...model([]).invitation, status: 'published' as const },
    };
    render(
      <InvitationRenderer
        model={m}
        mode="public"
        skipOpening
        wishes={{
          wishes: [
            { id: 'w1', name: 'Lola Ana', message: 'Happy birthday!', created_at: '2027-01-01T00:00:00Z' },
          ],
          guestName: 'Ben',
          submit,
        }}
      />,
    );
    expect(screen.getByTestId('wishes-list')).toHaveTextContent('Happy birthday!');
    expect(screen.getByLabelText('Your name')).toHaveValue('Ben');
    fireEvent.change(screen.getByLabelText('Your wish'), { target: { value: '  Congrats!  ' } });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /send wish/i }));
    });
    expect(submit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Ben', message: 'Congrats!' }));
    expect(await screen.findByTestId('wish-sent')).toHaveTextContent(/once the hosts approve it/);
  });

  it('renders empty sections as hints only in preview', () => {
    const sections = [sec('gallery', { images: [] })];
    const { container, unmount } = render(<InvitationRenderer model={model(sections)} mode="public" />);
    expect(sectionOrder(container)).toEqual([]);
    unmount();
    render(<InvitationRenderer model={model(sections)} mode="preview" />);
    expect(screen.getByText(/Add photos or videos in the Content step/)).toBeInTheDocument();
  });

  describe('countdown phases', () => {
    const sections = [sec('countdown', { liveMessage: 'Party time!', endedMessage: 'Thanks for coming!' })];
    const ev = { start_at: START, end_at: END };

    it('upcoming shows days/hours/minutes/seconds', () => {
      render(
        <InvitationRenderer
          model={model(sections, ev)}
          mode="public"
          now={new Date('2027-02-12T06:58:30Z')}
        />,
      );
      const cd = screen.getByTestId('countdown');
      expect(cd).toHaveAttribute('data-phase', 'upcoming');
      expect(cd.querySelector('[data-unit="days"]')).toHaveTextContent('2');
      expect(cd.querySelector('[data-unit="hours"]')).toHaveTextContent('00');
      expect(cd.querySelector('[data-unit="minutes"]')).toHaveTextContent('01');
      expect(cd.querySelector('[data-unit="seconds"]')).toHaveTextContent('30');
    });

    it('hides seconds when showSeconds is off', () => {
      const s = [sec('countdown', { showSeconds: false })];
      render(
        <InvitationRenderer model={model(s, ev)} mode="public" now={new Date('2027-02-01T00:00:00Z')} />,
      );
      expect(screen.getByTestId('countdown').querySelector('[data-unit="seconds"]')).toBeNull();
    });

    it('live and ended show the configured messages', () => {
      const { unmount } = render(
        <InvitationRenderer
          model={model(sections, ev)}
          mode="public"
          now={new Date('2027-02-14T08:00:00Z')}
        />,
      );
      expect(screen.getByTestId('countdown')).toHaveAttribute('data-phase', 'live');
      expect(screen.getByText('Party time!')).toBeInTheDocument();
      unmount();
      render(
        <InvitationRenderer
          model={model(sections, ev)}
          mode="public"
          now={new Date('2027-02-15T00:00:00Z')}
        />,
      );
      expect(screen.getByTestId('countdown')).toHaveAttribute('data-phase', 'ended');
      expect(screen.getByText('Thanks for coming!')).toBeInTheDocument();
    });

    it('unscheduled is hidden publicly and hinted in preview', () => {
      const { unmount } = render(<InvitationRenderer model={model(sections)} mode="public" />);
      expect(screen.queryByTestId('countdown')).toBeNull();
      unmount();
      render(<InvitationRenderer model={model(sections)} mode="preview" />);
      expect(screen.getByTestId('countdown')).toHaveAttribute('data-phase', 'unscheduled');
    });
  });

  describe('venue directions', () => {
    const links = () => ({
      google: screen.getByRole('link', { name: /Google Maps/ }).getAttribute('href') ?? '',
      apple: screen.getByRole('link', { name: /Apple Maps/ }).getAttribute('href') ?? '',
      waze: screen.getByRole('link', { name: /Waze/ }).getAttribute('href') ?? '',
    });

    it('uses event latitude/longitude when set', () => {
      render(
        <InvitationRenderer
          model={model([sec('venue')], {
            venue_name: 'The Garden Pavilion',
            address: 'Makati',
            latitude: 14.5547,
            longitude: 121.0244,
          })}
          mode="public"
        />,
      );
      const l = links();
      expect(l.google).toBe('https://www.google.com/maps/dir/?api=1&destination=14.5547%2C121.0244');
      expect(l.apple).toBe('https://maps.apple.com/?daddr=14.5547%2C121.0244');
      expect(l.waze).toBe('https://waze.com/ul?ll=14.5547%2C121.0244&navigate=yes');
      expect(screen.getByTitle(/Map of The Garden Pavilion/)).toHaveAttribute('loading', 'lazy');
    });

    it('parses coordinates from the maps link', () => {
      render(
        <InvitationRenderer
          model={model([sec('venue')], {
            venue_name: 'Hall',
            maps_url: 'https://www.google.com/maps/place/X/@14.6,121.05,17z',
          })}
          mode="public"
        />,
      );
      expect(links().waze).toBe('https://waze.com/ul?ll=14.6%2C121.05&navigate=yes');
    });

    it('falls back to venue + address query', () => {
      render(
        <InvitationRenderer
          model={model([sec('venue')], { venue_name: 'Blue Hall', address: 'Pasay City' })}
          mode="public"
        />,
      );
      const l = links();
      expect(l.google).toContain('destination=Blue%20Hall%2C%20Pasay%20City');
      expect(l.waze).toBe('https://waze.com/ul?q=Blue%20Hall%2C%20Pasay%20City&navigate=yes');
    });
  });

  it('event details shows time in the event time zone and calendar buttons', () => {
    render(
      <InvitationRenderer
        model={model([sec('event_details')], { start_at: START, end_at: END, time_zone: 'Asia/Manila' })}
        mode="public"
      />,
    );
    expect(screen.getByText('Sunday, February 14, 2027')).toBeInTheDocument();
    expect(screen.getByText(/3:00\s?PM – 7:00\s?PM/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Google Calendar/ }).getAttribute('href')).toContain(
      'calendar.google.com',
    );
    expect(screen.getByRole('button', { name: /Apple \/ Outlook/ })).toBeInTheDocument();
  });

  it('video never autoplays before a click', () => {
    const { container } = render(
      <InvitationRenderer
        model={model([
          sec('custom_video', { url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', caption: 'Our film' }),
          sec('video', { videos: [{ url: 'https://vimeo.com/123456789', title: 'Vimeo clip' }] }),
        ])}
        mode="public"
      />,
    );
    expect(container.innerHTML).not.toMatch(/autoplay=1/);
    expect(container.querySelector('iframe[src*="youtube"]')).toBeNull();
    const vimeo = container.querySelector<HTMLIFrameElement>('iframe[src*="vimeo"]');
    expect(vimeo?.getAttribute('src')).not.toMatch(/autoplay/);
    expect(vimeo).toHaveAttribute('loading', 'lazy');
    fireEvent.click(screen.getByRole('button', { name: /Play video: Our film/ }));
    const yt = container.querySelector<HTMLIFrameElement>('iframe[src*="youtube-nocookie.com"]');
    expect(yt).not.toBeNull();
  });

  it('lightbox supports keyboard navigation, counter and Escape', async () => {
    const images = ['a', 'b', 'c'].map((x) => ({
      url: `https://example.com/${x}.jpg`,
      alt: `Photo ${x}`,
      caption: '',
    }));
    render(<InvitationRenderer model={model([sec('gallery', { images })])} mode="public" />);
    fireEvent.click(screen.getByRole('button', { name: 'Open photo: Photo a' }));
    const dialog = await screen.findByRole('dialog', { name: 'Photo viewer' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByText('1 / 3')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: /Close/ })).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(within(dialog).getByText('2 / 3')).toBeInTheDocument();
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(within(dialog).getByText('3 / 3')).toBeInTheDocument();
    expect(within(dialog).getByRole('img')).toHaveAttribute('alt', 'Photo c');
    // focus trap: Tab from the last button wraps to the first
    const buttons = within(dialog).getAllByRole('button');
    buttons[buttons.length - 1]!.focus();
    fireEvent.keyDown(dialog, { key: 'Tab' });
    expect(buttons[0]).toHaveFocus();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Photo viewer' })).toBeNull();
  });

  it('opening screen opens on click and can be skipped', async () => {
    const sections = [sec('cover', { eyebrow: 'You are invited', seal: 'S' }), sec('hero')];
    const m = model(sections, {}, { options: { ...DEFAULT_THEME.options, opening: 'envelope' } });
    const { unmount } = render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    expect(screen.queryByTestId('open-invitation')).toBeNull();
    unmount();
    render(<InvitationRenderer model={m} mode="public" />);
    const btn = screen.getByTestId('open-invitation');
    expect(btn).toHaveAccessibleName(/Open the invitation/);
    expect(document.body.style.overflow).toBe('hidden');
    await act(async () => {
      fireEvent.click(btn);
    });
    await waitFor(() => expect(screen.queryByTestId('open-invitation')).toBeNull());
    expect(document.body.style.overflow).toBe('');
  });

  it('renders every system template sample without errors', () => {
    for (const t of SYSTEM_TEMPLATES) {
      const m = sampleRenderModel(t.slug);
      const { container, unmount } = render(<InvitationRenderer model={m} mode="public" skipOpening />);
      const order = sectionOrder(container);
      // card & envelope layout: the card front replaces the hero banner
      expect(container.querySelector('[data-testid="card-front"] h1')?.textContent?.length).toBeGreaterThan(
        0,
      );
      expect(order).not.toContain('hero');
      expect(order.length).toBeGreaterThan(3);
      unmount();
    }
  });
});

describe('stationery (card & envelope) layout', () => {
  const st = (sections: SectionInstance[], event: Partial<EventInfo> = {}) =>
    model(
      sections,
      { start_at: START, end_at: END, venue_name: 'Garden Pavilion', address: 'Makati City', ...event },
      {
        options: { ...DEFAULT_THEME.options, opening: 'stationery' },
      },
    );

  it('starts sealed on the public page and opens to the card + event page', async () => {
    const m = st([
      sec('cover'),
      sec('hero', { subline: 'is turning one' }),
      sec('welcome', { body: 'Join us' }),
      sec('rsvp'),
    ]);
    render(<InvitationRenderer model={m} mode="public" />);
    expect(screen.getByTestId('invitation')).toHaveAttribute('data-layout', 'stationery');
    expect(screen.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'sealed');
    expect(screen.queryByText('Join us')).toBeNull();
    fireEvent.click(screen.getByTestId('open-invitation'));
    // reduced motion in tests (animation_level none): opens instantly
    expect(screen.getByTestId('stationery-stage')).toHaveAttribute('data-state', 'open');
    const card = screen.getByTestId('card-front');
    expect(card).toHaveTextContent('Sofia');
    expect(card).toHaveTextContent('is turning one');
    expect(card).toHaveTextContent('Garden Pavilion');
    expect(screen.getByText('Join us')).toBeInTheDocument();
    // the card replaces the hero; the event page has a sticky RSVP / calendar bar
    expect(screen.queryByTestId('invitation')?.querySelector('[data-section="hero"]')).toBeNull();
    const bar = screen.getByTestId('sticky-bar');
    expect(within(bar).getByRole('button', { name: 'RSVP' })).toBeInTheDocument();
    fireEvent.click(within(bar).getByRole('button', { name: /Add to calendar/ }));
    expect(screen.getByRole('link', { name: /Google Calendar/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/calendar\.google\.com/),
    );
  });

  it('merges event details, venue and map into one Details block with directions', () => {
    const m = st([sec('event_details', {}, { title: 'When' }), sec('venue'), sec('map')]);
    const { container } = render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    expect(sectionOrder(container)).toEqual(['event_details']);
    expect(screen.getByRole('heading', { name: 'Details' })).toBeInTheDocument();
    expect(screen.getAllByText('Garden Pavilion').length).toBe(2); // card + Details
    expect(screen.getByRole('link', { name: /Google Maps/ })).toHaveAttribute(
      'href',
      expect.stringMatching(/google\.com\/maps\/dir/),
    );
  });

  it('opens the RSVP form in a bottom sheet on phones', () => {
    const m = st([sec('welcome'), sec('rsvp')]);
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    const holder = screen.getByTestId('rsvp-holder');
    expect(holder.querySelector('.sc-sheet')).toHaveAttribute('data-open', 'false');
    fireEvent.click(within(screen.getByTestId('sticky-bar')).getByRole('button', { name: 'RSVP' }));
    expect(holder.querySelector('.sc-sheet')).toHaveAttribute('data-open', 'true');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(holder.querySelector('.sc-sheet')).toHaveAttribute('data-open', 'false');
  });

  it('every system template defaults to the card & envelope with complete stationery', () => {
    for (const t of SYSTEM_TEMPLATES) {
      expect(t.theme.options.opening).toBe('stationery');
      const th = themeFromTemplate(t.theme);
      expect(stationerySchema.safeParse(th.options.stationery).success).toBe(true);
    }
  });

  it('invitations saved before stationery get colors derived from their palette', () => {
    const th = normalizeTheme({
      palette: { ...DEFAULT_THEME.palette, primary: '#B84A77' },
      options: { opening: 'fade' },
    });
    expect(th.options.opening).toBe('fade');
    expect(th.options.stationery?.envelopeColor).toMatch(/^#[0-9A-F]{6}$/);
    expect(th.options.stationery?.linerInk).toBe(DEFAULT_THEME.palette.accent);
  });

  it('normalizes 1st-birthday elements and alignment leniently', () => {
    const th = normalizeTheme({
      options: {
        opening: 'stationery',
        textAlign: 'left',
        milestoneBadge: 'one-crown',
        cardAccents: ['bunting', 'floral-garland', 'invalid-accent', 'bunting', 'balloons', 'hearts'],
      },
    });
    expect(th.options.textAlign).toBe('left');
    expect(th.options.milestoneBadge).toBe('one-crown');
    expect(th.options.cardAccents).toEqual(['bunting', 'floral-garland', 'balloons']);
  });

  it('renders milestone badge, accents, alignment, and font-size CSS vars on the stationery card', () => {
    const m = model([sec('welcome')], { start_at: START, end_at: END, venue_name: 'Garden Pavilion' }, {
      options: {
        ...DEFAULT_THEME.options,
        opening: 'stationery',
        textAlign: 'left',
        milestoneBadge: 'one-crown',
        cardAccents: ['bunting', 'balloons'],
      },
      advanced_typography: { headingScale: 1.25, baseSize: 20 },
    });
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    const card = screen.getByTestId('card-front');
    expect(card).toHaveAttribute('data-align', 'left');
    expect(card).toHaveAttribute('data-badge', 'one-crown');
    expect(card.querySelector('[data-badge="one-crown"]')).toBeInTheDocument();
    expect(card.querySelector('.sc-accent--bunting')).toBeInTheDocument();
    expect(card.querySelector('.sc-accent--balloons')).toBeInTheDocument();
    const root = screen.getByTestId('invitation');
    expect(root.style.getPropertyValue('--inv-card-h-scale')).toBe('1.25');
    expect(root.style.getPropertyValue('--inv-body-scale')).toBe('1.25');
    expect(root.style.getPropertyValue('--inv-text-align')).toBe('left');
  });

  it('1st-birthday templates ship with milestone badges and festive accents', () => {
    for (const slug of ['little-princess', 'little-gentleman', 'whimsical-birthday']) {
      const tpl = SYSTEM_TEMPLATES.find((t) => t.slug === slug);
      expect(tpl?.theme.options.milestoneBadge).toBeTruthy();
      expect(tpl?.theme.options.milestoneBadge).not.toBe('none');
      expect(tpl?.theme.options.cardAccents?.length).toBeGreaterThan(0);
    }
  });

  it('renders Page 2 scattered margin decor matching the card or explicit choice', () => {
    const m = model(
      [sec('welcome'), sec('countdown')],
      { start_at: START, end_at: END, venue_name: 'Garden Pavilion' },
      { options: { ...DEFAULT_THEME.options, opening: 'stationery', ornament: 'crown', pageDecor: 'auto' } },
    );
    const { unmount } = render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    expect(screen.getByTestId('page-margin-decor')).toHaveAttribute('data-decor', 'clouds');
    expect(screen.getByTestId('countdown-frame')).toHaveAttribute('data-frame', m.theme.options.frame);
    unmount();
    const mNone = model(
      [sec('welcome')],
      {},
      { options: { ...DEFAULT_THEME.options, opening: 'stationery', ornament: 'crown', pageDecor: 'none' } },
    );
    render(<InvitationRenderer model={mNone} mode="preview" skipOpening />);
    expect(screen.queryByTestId('page-margin-decor')).toBeNull();
  });

  it('renders enriched Meet the Celebrant fields (nickname, milestone, favorites, fun fact)', () => {
    const m = st([
      sec('celebrant', {
        people: [
          {
            name: 'Amara',
            role: 'Birthday Girl',
            nickname: 'Little Princess',
            milestone: 'Turning 1!',
            favorites: 'Strawberries, Music, Peek-a-boo',
            funFact: 'She loves clapping to Happy Birthday.',
          },
        ],
      }),
    ]);
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    const card = screen.getByTestId('celebrant-card');
    expect(card).toHaveTextContent('Turning 1!');
    expect(card).toHaveTextContent('Little Princess');
    expect(card).toHaveTextContent('Strawberries');
    expect(card).toHaveTextContent('Peek-a-boo');
    expect(card).toHaveTextContent('She loves clapping to Happy Birthday.');
  });

  it('renders framed collage gallery with photos and embedded video (no autoplay with sound)', () => {
    const m = st([
      sec('gallery', {
        layout: 'collage',
        images: [
          { url: 'https://example.com/a.jpg', alt: 'First smile' },
          { url: 'https://example.com/b.jpg', alt: 'Cake smash' },
        ],
        videos: [{ url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', title: 'First year montage' }],
      }),
    ]);
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    const collage = screen.getByTestId('gallery-collage');
    expect(collage).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open photo: First smile' })).toBeInTheDocument();
    // YouTube uses a click-to-play facade before creating an iframe (never autoplays with sound).
    expect(screen.getByRole('button', { name: 'Play video: First year montage' })).toBeInTheDocument();
    expect(collage.querySelector('iframe')).toBeNull();
  });

  it('renders Messenger RSVP confirmation option and normalizes handles cleanly', () => {
    expect(normalizeMessengerUrl('anna.santos')).toBe('https://m.me/anna.santos');
    expect(normalizeMessengerUrl('@anna.santos')).toBe('https://m.me/anna.santos');
    expect(normalizeMessengerUrl('https://www.messenger.com/t/anna.santos')).toBe('https://m.me/anna.santos');
    expect(normalizeMessengerUrl('https://facebook.com/anna.santos')).toBe('https://m.me/anna.santos');
    expect(normalizeMessengerUrl('not valid!!')).toBeNull();

    const m = st([
      sec('rsvp', {
        messengerEnabled: true,
        messengerHandle: 'anna.santos',
        messengerNote: 'Message Mommy Anna instead!',
      }),
    ]);
    render(<InvitationRenderer model={m} mode="preview" skipOpening />);
    const link = screen.getByTestId('rsvp-messenger-btn');
    expect(link).toBeInTheDocument();
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', 'https://m.me/anna.santos');
    expect(link).toHaveAttribute('target', '_blank');
    expect(screen.getByText('Message Mommy Anna instead!')).toBeInTheDocument();
  });

  it('shows the Made with My Special Day footer credit by default and allows hiding it', () => {
    const shown = st([sec('footer', { text: 'With love,', signature: 'The Santos Family' })]);
    const { unmount } = render(<InvitationRenderer model={shown} mode="preview" skipOpening />);
    expect(screen.getByTestId('footer-brand-credit')).toHaveTextContent('Made with My Special Day');
    unmount();

    const hidden = st([
      sec('footer', { text: 'With love,', signature: 'The Santos Family', showBrandCredit: false }),
    ]);
    render(<InvitationRenderer model={hidden} mode="preview" skipOpening />);
    expect(screen.queryByTestId('footer-brand-credit')).not.toBeInTheDocument();
  });
});

describe('contrast helper', () => {
  it('nudges colors until they meet the ratio', () => {
    const c = ensureContrast('#C9A24A', '#FFFFFF', 4.5);
    expect(contrastRatio(c, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(ensureContrast('#2B2A28', '#FFFFFF', 4.5)).toBe('#2B2A28');
  });
});
