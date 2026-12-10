import { Link, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { AdminPage } from './pages/AdminPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { RegisterPage } from './pages/RegisterPage';

const linkClass = ({ isActive }: { isActive: boolean }): string =>
  `rounded-full px-3 py-1.5 text-sm transition-colors ${
    isActive ? 'bg-amber-brand text-ink-950 font-semibold' : 'text-mist hover:text-cream'
  }`;

function Layout() {
  const { user, logout } = useAuth();

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:rounded-full focus:bg-amber-brand focus:px-4 focus:py-2 focus:text-ink-950"
      >
        Skip to content
      </a>

      <header className="border-b border-cream/10 bg-ink-950/70 backdrop-blur">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-3 px-4 py-4">
          <Link to="/" className="mr-auto flex items-baseline gap-2">
            <span className="font-display text-2xl text-cream">The Box Office</span>
            <span className="hidden text-[11px] uppercase tracking-[0.2em] text-amber-brand sm:inline">
              tickets
            </span>
          </Link>

          {user ? (
            <>
              <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
                <NavLink to="/" end className={linkClass}>
                  Events
                </NavLink>
                <NavLink to="/my-bookings" className={linkClass}>
                  My bookings
                </NavLink>
                {user.role === 'admin' ? (
                  <NavLink to="/admin" className={linkClass}>
                    Admin
                  </NavLink>
                ) : null}
              </nav>
              <span className="text-xs text-mist">
                {user.name}
                {user.role === 'admin' ? ' · admin' : ''}
              </span>
              <button
                type="button"
                onClick={logout}
                className="rounded-full border border-cream/20 px-3 py-1.5 text-sm text-cream hover:border-amber-brand"
              >
                Sign out
              </button>
            </>
          ) : (
            <nav aria-label="Main" className="flex items-center gap-2">
              <NavLink to="/login" className={linkClass}>
                Sign in
              </NavLink>
              <NavLink to="/register" className={linkClass}>
                Register
              </NavLink>
            </nav>
          )}
        </div>
      </header>

      <main id="main" className="mx-auto max-w-5xl px-4 py-8">
        <Outlet />
      </main>

      <footer className="mx-auto max-w-5xl px-4 py-8 text-xs text-mist">
        Event Ticket Booking System · Built with test-driven development.
      </footer>
    </div>
  );
}

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route
          index
          element={
            <ProtectedRoute>
              <DashboardPage />
            </ProtectedRoute>
          }
        />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route
          path="my-bookings"
          element={
            <ProtectedRoute>
              <MyBookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="admin"
          element={
            <ProtectedRoute adminOnly>
              <AdminPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="*"
          element={
            <div className="text-center">
              <h1 className="font-display text-3xl text-cream">Page not found</h1>
              <Link to="/" className="mt-2 inline-block text-amber-soft underline">
                Back to events
              </Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
