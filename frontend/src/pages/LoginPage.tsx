import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { HttpError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { TextField } from '../components/Field';
import { useToast } from '../components/Toaster';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const notify = useToast();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setPending(true);
    try {
      await login({ email, password });
      notify('Welcome back');
      navigate(from, { replace: true });
    } catch (caught) {
      setError(caught instanceof HttpError ? caught.message : 'Login failed. Try again.');
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="mx-auto max-w-md">
      <h1 className="font-display text-3xl text-cream">Sign in</h1>
      <p className="mt-1 text-sm text-mist">Use your box office account to book tickets.</p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={pending}>
          {pending ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <p className="mt-4 text-sm text-mist">
        New here?{' '}
        <Link className="text-amber-soft underline" to="/register">
          Create an account
        </Link>
      </p>
    </section>
  );
}
