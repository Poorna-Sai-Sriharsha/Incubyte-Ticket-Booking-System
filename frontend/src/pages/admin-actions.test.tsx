import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { App } from '../App';
import { adminUser } from '../test/fixtures';
import { loginAs, renderWithProviders } from '../test/utils';

const openAdmin = () => {
  loginAs(adminUser);
  return renderWithProviders(<App />, { route: '/admin' });
};

describe('admin event actions', () => {
  it('adds an event through the form', async () => {
    const user = userEvent.setup();
    openAdmin();

    await user.click(await screen.findByRole('button', { name: '+ New event' }));
    await user.type(screen.getByLabelText('Event code'), 'new-1');
    await user.type(screen.getByLabelText('Name'), 'New Show');
    await user.type(screen.getByLabelText('Venue'), 'Grand Hall');
    fireEvent.change(screen.getByLabelText('Starts at'), {
      target: { value: '2030-05-01T19:00' },
    });
    await user.type(screen.getByLabelText('Ticket price (₹)'), '250');
    await user.type(screen.getByLabelText('Seats available'), '40');
    await user.click(screen.getByRole('button', { name: 'Add event' }));

    expect(await screen.findByText(/New Show added/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes an event only after the confirmation dialog', async () => {
    const user = userEvent.setup();
    openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Delete this event?');

    await user.click(screen.getByRole('button', { name: 'Delete event' }));

    expect(await screen.findByText(/Indie Night deleted/)).toBeInTheDocument();
  });

  it('adds seats to an event', async () => {
    const user = userEvent.setup();
    openAdmin();

    await user.click(await screen.findByRole('button', { name: 'Add seats' }));
    const input = screen.getByLabelText('Seats to add');
    await user.clear(input);
    await user.type(input, '5');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Add seats' }));

    expect(await screen.findByText(/now has 17 seats/)).toBeInTheDocument();
  });
});
