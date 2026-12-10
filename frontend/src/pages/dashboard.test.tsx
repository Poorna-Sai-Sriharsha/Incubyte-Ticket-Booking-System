import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { App } from '../App';
import { normalUser, soldOutEvent, startedEvent, upcomingEvent } from '../test/fixtures';
import { server } from '../test/server';
import { loginAs, renderWithProviders } from '../test/utils';

describe('event dashboard', () => {
  beforeEach(() => {
    loginAs(normalUser);
  });

  it('disables Book for a sold out event', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ data: [soldOutEvent], meta: { total: 1 } }),
      ),
    );
    renderWithProviders(<App />);

    const button = await screen.findByRole('button', { name: 'Sold out' });
    expect(button).toBeDisabled();
    expect(screen.getByText('No seats remain')).toBeInTheDocument();
  });

  it('disables Book for an event that already started', async () => {
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ data: [startedEvent], meta: { total: 1 } }),
      ),
    );
    renderWithProviders(<App />);

    const button = await screen.findByRole('button', { name: 'Started' });
    expect(button).toBeDisabled();
    expect(screen.getByText('Booking has closed')).toBeInTheDocument();
  });

  it('shows the running total while choosing tickets', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } }),
      ),
    );
    renderWithProviders(<App />);

    await user.click(await screen.findByRole('button', { name: 'Book tickets' }));
    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹500');

    await user.click(screen.getByRole('button', { name: 'Add one ticket' }));

    expect(screen.getByTestId('booking-total')).toHaveTextContent('₹1,000');
  });

  it('confirms a booking and announces it', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } }),
      ),
    );
    renderWithProviders(<App />);

    await user.click(await screen.findByRole('button', { name: 'Book tickets' }));
    await user.click(screen.getByRole('button', { name: 'Confirm booking' }));

    expect(await screen.findByText(/Booked 1 ticket/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('closes the dialog on Escape and returns focus to the Book control', async () => {
    const user = userEvent.setup();
    server.use(
      http.get('/api/events', () =>
        HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } }),
      ),
    );
    renderWithProviders(<App />);

    const book = await screen.findByRole('button', { name: 'Book tickets' });
    await user.click(book);
    expect(screen.getByRole('dialog')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(book).toHaveFocus();
  });
});
