import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { InvitationRenderer } from './InvitationRenderer';
import { sampleRenderModel } from './sample';
import { makeSection, DEFAULT_RSVP, type RenderModel } from '@/features/invitations/model';
import type { RsvpClient, RsvpLookup } from '@/features/rsvp/model';

function model(
  p: Partial<RenderModel['rsvp']> = {},
  visibility: 'public' | 'private' = 'public',
): RenderModel {
  const m = sampleRenderModel('sweet-pastel-first-birthday');
  return {
    ...m,
    invitation: { ...m.invitation, status: 'published', visibility },
    sections: [makeSection('hero'), makeSection('rsvp')],
    rsvp: { ...DEFAULT_RSVP, max_per_guest: 2, ...p },
  };
}

function client(
  lookup: RsvpLookup,
  code: string | null = null,
): RsvpClient & { submit: ReturnType<typeof vi.fn> } {
  return {
    mode: 'live',
    code,
    lookup: vi.fn().mockResolvedValue(lookup),
    submit: vi.fn().mockResolvedValue({ updated: false }),
  };
}

describe('RSVP section', () => {
  it('prefills and locks the guest from a private link, then confirms', async () => {
    const c = client(
      {
        guest: { name: 'Lola Nena', allowed_seats: 2, plus_one_allowed: true, max_attendees: 3 },
        response: null,
      },
      'ABCD2345',
    );
    render(<InvitationRenderer model={model()} mode="public" skipOpening rsvp={c} />);
    const name = await screen.findByLabelText('Full name');
    expect(name).toHaveValue('Lola Nena');
    expect(name).toHaveAttribute('readonly');
    expect(screen.getByTestId('rsvp-guest')).toHaveTextContent('up to 3 guests');
    fireEvent.click(screen.getByLabelText('Joyfully accept'));
    fireEvent.change(screen.getByLabelText(/number of guests/i), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /send rsvp/i }));
    expect(
      await screen.findByText(/agree to the privacy notice/i, { selector: '[role=alert]' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/I agree to the privacy notice/));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /send rsvp/i }));
    });
    expect(c.submit).toHaveBeenCalledTimes(1);
    expect(c.submit.mock.calls[0]![0]).toMatchObject({
      attendance: 'accept',
      attendee_count: 3,
      consent: true,
    });
    const done = await screen.findByTestId('rsvp-confirmation');
    expect(done).toHaveTextContent('Attending');
    fireEvent.click(screen.getByRole('button', { name: /edit my response/i }));
    expect(screen.getByRole('button', { name: /update my rsvp/i })).toBeInTheDocument();
  });

  it('shows the previous answer for a returning guest', async () => {
    const c = client({
      guest: null,
      response: {
        respondent_name: 'Ana',
        respondent_email: null,
        respondent_phone: null,
        attendance: 'decline',
        attendee_count: 0,
        companions: [],
        meal: null,
        dietary: null,
        requests: null,
        message: null,
        answers: {},
        submitted_at: '2027-01-01T00:00:00Z',
      },
    });
    render(<InvitationRenderer model={model()} mode="public" skipOpening rsvp={c} />);
    expect(await screen.findByTestId('rsvp-confirmation')).toHaveTextContent('You have already replied');
  });

  it('closes after the deadline', async () => {
    const c = client({ guest: null, response: null });
    render(
      <InvitationRenderer
        model={model({ deadline: '2020-01-01T00:00:00Z' })}
        mode="public"
        skipOpening
        rsvp={c}
      />,
    );
    expect(await screen.findByTestId('rsvp-blocked')).toHaveTextContent('RSVP is closed');
    expect(c.lookup).not.toHaveBeenCalled();
  });

  it('asks for the personal link when a code is required', async () => {
    const c = client({ guest: null, response: null });
    render(<InvitationRenderer model={model({}, 'private')} mode="public" skipOpening rsvp={c} />);
    await waitFor(() => expect(screen.getByTestId('rsvp-code-required')).toBeInTheDocument());
  });

  it('is hidden on the public page when RSVPs are off', () => {
    render(<InvitationRenderer model={model({ enabled: false })} mode="public" skipOpening />);
    expect(screen.queryByTestId('rsvp-form')).toBeNull();
  });

  it('escapes guest-provided text', async () => {
    const c = client(
      {
        guest: {
          name: '<img src=x onerror=alert(1)>',
          allowed_seats: 1,
          plus_one_allowed: false,
          max_attendees: 1,
        },
        response: null,
      },
      'ABCD2345',
    );
    const { container } = render(<InvitationRenderer model={model()} mode="public" skipOpening rsvp={c} />);
    await screen.findByTestId('rsvp-guest');
    expect(container.querySelector('img[src="x"]')).toBeNull();
  });
});
