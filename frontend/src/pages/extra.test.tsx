import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { App } from '../App';
import { cancellableBooking, normalUser, upcomingEvent } from '../test/fixtures';
import { server } from '../test/server';
import { loginAs, renderWithProviders } from '../test/utils';

const manyEvents = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    ...upcomingEvent,
    id: `${upcomingEvent.id}${index}`,
    code: `GIG-${index}`,
    name: `Show ${index}`,
  }));

describe('large event lists', () => {
  it('shows more than 100 upcoming events', async () => {
    const events = manyEvents(120);
    server.use(
      http.get('/api/events', ({ request }) => {
        const url = new URL(request.url);
        const limit = Number(url.searchParams.get('limit') ?? 0);
        return HttpResponse.json({
          data: limit > 0 ? events.slice(0, limit) : events,
          meta: { total: events.length },
        });
      }),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    expect(await screen.findByText('Show 119')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(120);
  });
});

describe('error states', () => {
  it('shows the server message for an oversized request', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json(
          {
            error: {
              code: 'PAYLOAD_TOO_LARGE',
              message: 'The request body is too large',
              details: [],
            },
          },
          { status: 413 },
        ),
      ),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    expect(await screen.findByText('The request body is too large')).toBeInTheDocument();
  });

  it('shows a recoverable message for a server error', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json(
          { error: { code: 'INTERNAL_ERROR', message: 'Something went wrong', details: [] } },
          { status: 500 },
        ),
      ),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    expect(await screen.findByText('Something went wrong')).toBeInTheDocument();
    expect(screen.getByText('Events could not load')).toBeInTheDocument();
  });
});

describe('booking dialog', () => {
  it('sends only one request when Confirm is clicked twice', async () => {
    const user = userEvent.setup();
    let posts = 0;
    server.use(
      http.post('/api/events/:id/book', async ({ params, request }) => {
        posts += 1;
        const body = (await request.json()) as { tickets: number };
        return HttpResponse.json(
          {
            data: {
              ...cancellableBooking,
              id: '64b7f0f0f0f0f0f0f0f0f0f30',
              event: { ...cancellableBooking.event, id: String(params.id) },
              tickets: body.tickets,
            },
          },
          { status: 201 },
        );
      }),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    await user.click(await screen.findByRole('button', { name: 'Book tickets' }));
    const confirm = screen.getByRole('button', { name: 'Confirm booking' });
    await user.click(confirm);
    await user.click(confirm);
    await screen.findByText(/Booked 1 ticket/);

    expect(posts).toBe(1);
  });

  it('opens from the keyboard and keeps focus inside the dialog', async () => {
    const user = userEvent.setup();
    loginAs(normalUser);
    renderWithProviders(<App />);

    const book = await screen.findByRole('button', { name: 'Book tickets' });
    book.focus();
    await user.keyboard('{Enter}');

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog.contains(document.activeElement)).toBe(true);

    await user.keyboard('{Tab}');
    expect(dialog.contains(document.activeElement)).toBe(true);
  });
});

describe('session isolation', () => {
  it('does not show the previous user bookings after signing in as someone else', async () => {
    const user = userEvent.setup();
    server.use(
      http.post('/api/auth/login', async ({ request }) => {
        const body = (await request.json()) as { email: string };
        const second = body.email.startsWith('second');
        return HttpResponse.json({
          data: {
            token: second ? 'token-b' : 'token-a',
            user: second
              ? { ...normalUser, id: '64b7f0f0f0f0f0f0f0f0f0f3', email: 'second@example.com' }
              : normalUser,
          },
        });
      }),
      http.get('/api/bookings/me', ({ request }) => {
        const auth = request.headers.get('authorization');
        if (auth === 'Bearer token-b') {
          return HttpResponse.json({ data: [], meta: { total: 0 } });
        }
        return HttpResponse.json({ data: [cancellableBooking], meta: { total: 1 } });
      }),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    await user.click(await screen.findByRole('link', { name: 'My bookings' }));
    expect(await screen.findByText('Indie Night')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Sign out' }));
    await user.type(await screen.findByLabelText('Email'), 'second@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-pass-1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    await user.click(await screen.findByRole('link', { name: 'My bookings' }));
    await waitFor(() => expect(screen.queryByText('Indie Night')).not.toBeInTheDocument());
    expect(await screen.findByText('No bookings yet')).toBeInTheDocument();
  });
});
