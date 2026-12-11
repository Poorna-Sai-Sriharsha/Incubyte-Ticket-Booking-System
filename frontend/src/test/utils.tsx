import type { ReactNode } from 'react';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { ToastProvider } from '../components/Toaster';
import type { User } from '../api/types';

/** Seeds the session so a test starts as a signed-in user. */
export const loginAs = (user: User): void => {
  sessionStorage.setItem('ticket.token', 'test-token');
  sessionStorage.setItem('ticket.user', JSON.stringify(user));
};

export function renderWithProviders(
  ui: ReactNode,
  { route = '/' }: { route?: string } = {},
): ReturnType<typeof render> {
  // Mirrors main.tsx, so a cached result stays fresh as long as it does in the app.
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, staleTime: 30_000, refetchOnWindowFocus: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[route]}>{ui}</MemoryRouter>
        </ToastProvider>
      </AuthProvider>
    </QueryClientProvider>,
  );
}
