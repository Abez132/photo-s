'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { ApiError } from '@/lib/api';

export default function RegisterPage() {
  const router = useRouter();
  const { register } = useAuth();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('The two passwords do not match');
      return;
    }
    setBusy(true);
    try {
      await register({ name, email, password });
      router.push('/dashboard');
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'Registration failed';
      const issues = (err as ApiError)?.details as { issues?: Array<{ message: string }> } | undefined;
      setError(issues?.issues?.[0]?.message ? `${message}: ${issues.issues[0].message}` : message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <aside className="auth-art">
        <div className="eyebrow" style={{ color: '#d6b276' }}>
          Aperture
        </div>
        <div>
          <h2>Create an album in under a minute.</h2>
          <p>
            New accounts are created with the <strong>owner</strong> role: you can create albums,
            upload photos and share them. Administrators can promote accounts later.
          </p>
        </div>
        <p className="small" style={{ color: '#9fb0ad' }}>
          Passwords need at least 8 characters with one letter and one digit.
        </p>
      </aside>

      <section className="auth-form-side">
        <div className="auth-card">
          <h1 style={{ fontSize: '2rem' }}>Create your account</h1>
          <p>No card, no cost. This is a course project with synthetic data only.</p>

          {error ? <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div> : null}

          <form className="stack-sm" onSubmit={onSubmit}>
            <div className="field">
              <label className="label" htmlFor="name">
                Full name
              </label>
              <input
                id="name"
                className="input"
                required
                minLength={2}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Meron Tesfaye"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="email">
                E-mail
              </label>
              <input
                id="email"
                className="input"
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="password">
                Password
              </label>
              <input
                id="password"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="confirm">
                Repeat password
              </label>
              <input
                id="confirm"
                className="input"
                type="password"
                autoComplete="new-password"
                required
                value={confirm}
                onChange={(event) => setConfirm(event.target.value)}
                placeholder="Repeat the password"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="small" style={{ marginTop: '1.2rem' }}>
            Already registered? <Link href="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
