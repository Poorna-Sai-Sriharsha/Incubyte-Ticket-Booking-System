import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { http, HttpResponse } from 'msw';
import { App } from '../App';
import { normalUser, upcomingEvent } from '../test/fixtures';
import { server } from '../test/server';
import { loginAs, renderWithProviders } from '../test/utils';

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
