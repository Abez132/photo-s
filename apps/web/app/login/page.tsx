'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { ApiError } from '@/lib/api';

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(email, password);
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sign in failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <aside className="auth-art">
        <div>
          <div className="auth-eyebrow">Aperture</div>
          <h2>Your albums, thumbnails and share links in one place.</h2>
          <p>
            Sign in to upload photos, create expiring share links and read the gallery report for your
            albums.
          </p>
          <ul className="auth-points">
            <li>Automatic thumbnails and medium previews</li>
            <li>Expiring share links with QR codes</li>
            <li>PDF and Excel reports by purpose and date</li>
          </ul>
        </div>
          {/* <p className="auth-note">
            Demo account <code>meron@gallery.local</code> / <code>Password123!</code>
          </p> */}
      </aside>

      <section className="auth-form-side">
        <div className="auth-card">
          <div className="eyebrow">Welcome back</div>
          <h1>Sign in</h1>
          <p>Use the e-mail you registered with.</p>

          {error ? <div className="alert alert-error" style={{ marginBottom: '1rem' }}>{error}</div> : null}

          <form className="stack-sm" onSubmit={onSubmit}>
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
                autoComplete="current-password"
                required
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="••••••••"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="small" style={{ marginTop: '1.2rem' }}>
            No account yet? <Link href="/register">Create one</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
