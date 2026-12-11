import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { App } from '../App';
import { normalUser, upcomingEvent } from '../test/fixtures';
import { server } from '../test/server';
import { loginAs, renderWithProviders } from '../test/utils';

describe('event filters', () => {
  it('debounces typing and asks the search endpoint with the URL filters', async () => {
    const user = userEvent.setup();
    const requested: string[] = [];
    server.use(
      http.get('/api/events/search', ({ request }) => {
        requested.push(request.url);
        return HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } });
      }),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    await user.type(await screen.findByLabelText('Name'), 'indie');

    await waitFor(() => expect(requested.some((url) => url.includes('name=indie'))).toBe(true));
    expect(requested.length).toBeLessThan(5);
    expect(await screen.findByText('Indie Night')).toBeInTheDocument();
  });

  it('sends a date filter as the user\'s local day', async () => {
    const requested: string[] = [];
    const localMidnight = new Date(2026, 11, 17, 0, 0, 0, 0).toISOString();
    server.use(
      http.get('/api/events/search', ({ request }) => {
        requested.push(request.url);
        return HttpResponse.json({ data: [], meta: { total: 0 } });
      }),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    fireEvent.change(await screen.findByLabelText('From'), { target: { value: '2026-12-17' } });

    await waitFor(() =>
      expect(
        requested.some((url) => url.includes(`dateFrom=${encodeURIComponent(localMidnight)}`)),
      ).toBe(true),
    );
  });

  it('clears the filters when the Events link is clicked', async () => {
    const user = userEvent.setup();
    loginAs(normalUser);
    renderWithProviders(<App />, { route: '/?name=indie' });

    expect(await screen.findByLabelText('Name')).toHaveValue('indie');

    await user.click(screen.getByRole('link', { name: 'Events' }));

    await waitFor(() => expect(screen.getByLabelText('Name')).toHaveValue(''));
  });

  it('shows the empty state when no event matches', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/events/search', () =>
        HttpResponse.json({ data: [], meta: { total: 0 } }),
      ),
    );
    loginAs(normalUser);
    renderWithProviders(<App />);

    await user.type(await screen.findByLabelText('Name'), 'nothing');

    expect(await screen.findByText('No events match those filters')).toBeInTheDocument();
  });
});
