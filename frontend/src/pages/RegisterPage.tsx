import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { HttpError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { Button } from '../components/Button';
import { TextField } from '../components/Field';
import { useToast } from '../components/Toaster';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setFieldErrors({});
    setPending(true);
    try {
      await register({ name, email, password });
      notify('Account created');
      navigate('/', { replace: true });
    } catch (caught) {
      if (caught instanceof HttpError) {
        setError(caught.message);
        setFieldErrors(caught.fieldErrors);
      } else {
        setError('Registration failed. Try again.');
      }
    } finally {
      setPending(false);
    }
  };

  return (
    <section className="mx-auto max-w-md">
      <h1 className="font-display text-3xl text-cream">Create an account</h1>
      <p className="mt-1 text-sm text-mist">Register to reserve seats and manage bookings.</p>

      <form onSubmit={submit} className="mt-6 flex flex-col gap-4" noValidate>
        <TextField
          label="Full name"
          autoComplete="name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          error={fieldErrors.name}
          required
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          error={fieldErrors.email}
          required
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          error={fieldErrors.password}
          hint="At least 8 characters"
          required
        />

        {error ? (
          <p role="alert" className="text-sm font-medium text-danger">
            {error}
          </p>
        ) : null}

        <Button type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create account'}
        </Button>
      </form>

      <p className="mt-4 text-sm text-mist">
        Already registered?{' '}
        <Link className="text-amber-soft underline" to="/login">
          Sign in
        </Link>
      </p>
    </section>
  );
}
