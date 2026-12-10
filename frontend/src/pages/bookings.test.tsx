import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { normalUser } from '../test/fixtures';
import { loginAs, renderWithProviders } from '../test/utils';

describe('my bookings', () => {
  beforeEach(() => {
    loginAs(normalUser);
  });

  it('offers Cancel only where canCancel is true', async () => {
    renderWithProviders(<App />, { route: '/my-bookings' });

    const rows = await screen.findAllByRole('listitem');
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByRole('button', { name: /Cancel booking/i })).toBeInTheDocument();
    expect(within(rows[1]!).queryByRole('button', { name: /Cancel booking/i })).toBeNull();
    expect(within(rows[1]!).getByText('cancelled')).toBeInTheDocument();
  });

  it('cancels a booking and reports the returned seats', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/my-bookings' });

    await user.click(await screen.findByRole('button', { name: /Cancel booking/i }));

    expect(await screen.findByText(/2 seat\(s\) returned/)).toBeInTheDocument();
  });
});
