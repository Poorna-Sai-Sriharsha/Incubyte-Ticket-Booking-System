import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { useNavigate } from 'react-router-dom';
import { App } from '../App';
import { cancellableBooking, normalUser, upcomingEvent } from '../test/fixtures';
import { server } from '../test/server';
import { loginAs, renderWithProviders } from '../test/utils';

const secondUser = {
  id: '64b7f0f0f0f0f0f0f0f0f0f3',
  name: 'Ravi Menon',
  email: 'ravi@example.com',
  role: 'user' as const,
};

/** Adds a way to reach /login while already signed in, as a typed URL would. */
function AppWithLoginLink() {
  const navigate = useNavigate();
  return (
    <>
      <button type="button" onClick={() => navigate('/login')}>
        Open sign in page
      </button>
      <App />
    </>
  );
}

describe('stored session', () => {
  it('sends the stored token on the first request after a reload', async () => {
    loginAs(normalUser);
    server.use(
      http.get('/api/events', ({ request }) => {
        if (request.headers.get('authorization') !== 'Bearer test-token') {
          return HttpResponse.json(
            {
              error: {
                code: 'UNAUTHENTICATED',
                message: 'Authentication is required',
                details: [],
              },
            },
            { status: 401 },
          );
        }
        return HttpResponse.json({ data: [upcomingEvent], meta: { total: 1 } });
      }),
    );

    renderWithProviders(<App />);

    expect(await screen.findByText('Indie Night')).toBeInTheDocument();
  });
});

describe('sign in', () => {
  it('signs in and shows the dashboard', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/login' });

    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-pass-1');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Tonight at the box office' })).toBeVisible();
    expect(screen.getByText(/Asha Rao/)).toBeVisible();
  });

  it('shows the server message for wrong credentials', async () => {
    const user = userEvent.setup();
    renderWithProviders(<App />, { route: '/login' });

    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
  });
});

describe('account switching', () => {
  it('does not show the previous user bookings after a direct sign-in as someone else', async () => {
    const user = userEvent.setup();
    loginAs(normalUser);
    server.use(
      http.get('/api/bookings/me', ({ request }) => {
        if (request.headers.get('authorization') === 'Bearer b-token') {
          return HttpResponse.json({ data: [], meta: { total: 0 } });
        }
        return HttpResponse.json({ data: [cancellableBooking], meta: { total: 1 } });
      }),
      http.post('/api/auth/login', () =>
        HttpResponse.json({ data: { token: 'b-token', user: secondUser } }),
      ),
    );

    renderWithProviders(<AppWithLoginLink />, { route: '/my-bookings' });

    expect(await screen.findByText('Indie Night')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Open sign in page' }));
    await user.type(screen.getByLabelText('Email'), 'ravi@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-pass-2');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));
    await user.click(await screen.findByRole('link', { name: 'My bookings' }));

    expect(await screen.findByText('No bookings yet')).toBeVisible();
    expect(screen.queryByText('Indie Night')).toBeNull();
  });
});

describe('register', () => {
  it('links a field error from the server to the form', async () => {
    const user = userEvent.setup();
    const { server } = await import('../test/server');
    const { http, HttpResponse } = await import('msw');
    server.use(
      http.post('/api/auth/register', () =>
        HttpResponse.json(
          {
            error: {
              code: 'EMAIL_TAKEN',
              message: 'An account with this email already exists',
              details: [{ field: 'email', message: 'An account with this email already exists' }],
            },
          },
          { status: 409 },
        ),
      ),
    );

    renderWithProviders(<App />, { route: '/register' });

    await user.type(screen.getByLabelText('Full name'), 'Asha Rao');
    await user.type(screen.getByLabelText('Email'), 'asha@example.com');
    await user.type(screen.getByLabelText('Password'), 'secret-pass-1');
    await user.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('already exists');
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
  });
});
