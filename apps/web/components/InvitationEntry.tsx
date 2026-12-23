'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';

/**
 * Extracts the share token from a pasted invitation. Accepts a full URL
 * (`https://host/s/<token>`), a path (`/s/<token>`), or the bare token.
 */
export function extractShareToken(input: string): string | null {
  const value = input.trim();
  if (!value) return null;

  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      const match = url.pathname.match(/^\/s\/([^/]+)\/?$/);
      return match?.[1] ? decodeURIComponent(match[1]) : null;
    } catch {
      return null;
    }
  }

  if (value.startsWith('/s/')) {
    const token = value.slice('/s/'.length).split(/[/?#]/)[0];
    return token ? decodeURIComponent(token) : null;
  }

  // Be forgiving when someone pastes "localhost:3000/s/<token>" without a scheme.
  const embedded = value.match(/\/s\/([^/?#\s]+)/);
  if (embedded?.[1]) return decodeURIComponent(embedded[1]);

  return /^[A-Za-z0-9_-]+$/.test(value) ? value : null;
}

/**
 * Entry point for an invitation link. Private albums are reachable only
 * through the `/s/<token>` capability, so the recipient can paste the whole
 * link sent to them (or just the token) and jump straight to the album.
 */
export function InvitationEntry({ compact = false }: { compact?: boolean }) {
  const router = useRouter();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const token = extractShareToken(value);
    if (!token) {
      setError('Paste the full invitation link (ending in /s/<token>) or just the token.');
      return;
    }
    setError(null);
    router.push(`/s/${encodeURIComponent(token)}`);
  }

  return (
    <form className={`panel stack-sm invite-entry${compact ? ' invite-entry-compact' : ''}`} onSubmit={onSubmit}>
      <div>
        <h3 style={{ margin: 0 }}>Have an invitation link?</h3>
        <p className="small muted" style={{ margin: '0.25rem 0 0' }}>
          Paste the link the owner sent you to open a private album. You can also enter just the token.
        </p>
      </div>
      <div className="row" style={{ gap: '0.5rem', flexWrap: 'nowrap', alignItems: 'stretch' }}>
        <label className="visually-hidden" htmlFor="invitation-link">
          Invitation link or token
        </label>
        <input
          id="invitation-link"
          className="input"
          style={{ flex: '1 1 auto', minWidth: 0 }}
          value={value}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder="http://localhost:3000/s/… or token"
          autoComplete="off"
          spellCheck={false}
        />
        <button type="submit" className="btn btn-primary btn-sm" style={{ flex: '0 0 auto' }}>
          Open album
        </button>
      </div>
      {error ? <div className="alert alert-error small">{error}</div> : null}
    </form>
  );
}
