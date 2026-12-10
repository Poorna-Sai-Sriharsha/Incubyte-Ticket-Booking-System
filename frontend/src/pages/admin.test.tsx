import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';
import { adminUser, normalUser } from '../test/fixtures';
import { loginAs, renderWithProviders } from '../test/utils';

describe('admin access', () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  it('hides the admin area from a normal user', async () => {
    loginAs(normalUser);
    renderWithProviders(<App />);

    await screen.findByRole('heading', { name: 'Tonight at the box office' });

    expect(screen.queryByRole('link', { name: 'Admin' })).toBeNull();
  });

  it('shows the admin area to an admin', async () => {
    loginAs(adminUser);
    renderWithProviders(<App />, { route: '/admin' });

    expect(await screen.findByRole('heading', { name: 'Manage events' })).toBeVisible();
    expect(screen.getByRole('button', { name: '+ New event' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Admin' })).toBeVisible();
  });

  it('sends a signed-out visitor to the sign-in page', async () => {
    renderWithProviders(<App />);

    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Tonight at the box office' })).toBeNull();
  });
});
