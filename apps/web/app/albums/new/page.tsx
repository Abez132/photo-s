'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { AlbumDto, AlbumPurpose, AlbumVisibility } from '@gallery/contracts';
import { useAuth } from '@/components/AuthProvider';
import { ApiError, api } from '@/lib/api';
import { useEffect } from 'react';

const PURPOSE_OPTIONS: Array<{ value: AlbumPurpose; title: string; hint: string }> = [
  { value: 'EXHIBITION', title: 'Exhibition', hint: 'A curated set for a show or public display' },
  { value: 'WEDDING', title: 'Wedding', hint: 'Ceremony, reception and portraits' },
  { value: 'FRIENDS', title: 'Friends', hint: 'Shared memories between friends' },
  { value: 'INDIVIDUAL', title: 'Individual', hint: 'Portraits of one person' },
  { value: 'GROUP', title: 'Group', hint: 'Team, class or family group photos' },
  { value: 'CUSTOM', title: 'Custom', hint: 'Name your own purpose for this album' },
];

export default function NewAlbumPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [purpose, setPurpose] = useState<AlbumPurpose>('EXHIBITION');
  const [customPurpose, setCustomPurpose] = useState('');
  const [visibility, setVisibility] = useState<AlbumVisibility>('PRIVATE');
  const [error, setError] = useState<string | null>(null);
  const [needsUpgrade, setNeedsUpgrade] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setNeedsUpgrade(false);
    if (purpose === 'CUSTOM' && customPurpose.trim().length < 2) {
      setError('Enter a custom purpose of at least 2 characters.');
      return;
    }
    setBusy(true);
    try {
      const album = await api<AlbumDto>('album', '/albums', {
        method: 'POST',
        body: {
          title,
          description: description || undefined,
          purpose,
          ...(purpose === 'CUSTOM' ? { customPurpose: customPurpose.trim() } : {}),
          visibility,
        },
      });
      router.push(`/albums/${album.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) setNeedsUpgrade(true);
      setError(err instanceof ApiError ? err.message : 'Could not create the album');
      setBusy(false);
    }
  }

  return (
    <div className="shell page" style={{ maxWidth: 860 }}>
      <div className="eyebrow">New album</div>
      <h1>Set up the album</h1>
      <p className="muted">
        The purpose decides how the album is grouped in the gallery report. Visibility decides whether
        it appears on the public browse page.
      </p>

      {error ? (
        <div className="alert alert-error" style={{ margin: '1rem 0' }}>
          {error}
          {needsUpgrade ? (
            <div style={{ marginTop: '0.5rem' }}>
              <Link href="/account" className="btn btn-primary btn-sm">
                View Premium upgrade
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}

      <form className="stack" onSubmit={onSubmit}>
        <div className="card stack-sm">
          <div className="field">
            <label className="label" htmlFor="title">
              Title
            </label>
            <input
              id="title"
              className="input"
              required
              minLength={3}
              maxLength={120}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Addis Through the Lens"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="description">
              Description (optional)
            </label>
            <textarea
              id="description"
              className="textarea"
              maxLength={2000}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What is this collection about?"
            />
          </div>
        </div>

        <div className="card">
          <div className="label" style={{ marginBottom: '0.7rem' }}>
            Purpose
          </div>
          <div className="grid-2" style={{ gap: '0.7rem' }}>
            {PURPOSE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setPurpose(option.value)}
                className="panel"
                aria-pressed={purpose === option.value}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  borderColor: purpose === option.value ? 'var(--accent)' : 'var(--line)',
                  background: purpose === option.value ? 'var(--accent-soft)' : 'var(--paper-raised)',
                }}
              >
                <div style={{ fontWeight: 600 }}>{option.title}</div>
                <div className="small muted">{option.hint}</div>
              </button>
            ))}
          </div>
          {purpose === 'CUSTOM' ? (
            <div className="field" style={{ marginTop: '0.9rem' }}>
              <label className="label" htmlFor="custom-purpose">
                Custom purpose
              </label>
              <input
                id="custom-purpose"
                className="input"
                required
                minLength={2}
                maxLength={40}
                value={customPurpose}
                onChange={(event) => setCustomPurpose(event.target.value)}
                placeholder="e.g. Graduation Ceremony"
              />
              <div className="small muted">
                This becomes the album&apos;s purpose on cards and in reports (2-40 characters).
              </div>
            </div>
          ) : null}
        </div>

        <div className="card">
          <div className="label" style={{ marginBottom: '0.7rem' }}>
            Visibility
          </div>
          <div className="row" style={{ gap: '1.5rem' }}>
            <label className="row" style={{ gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="radio"
                name="visibility"
                checked={visibility === 'PRIVATE'}
                onChange={() => setVisibility('PRIVATE')}
              />
              <span>
                <strong>Private</strong>
                <span className="small muted"> — only you, and anyone with a share link</span>
              </span>
            </label>
            <label className="row" style={{ gap: '0.5rem', cursor: 'pointer' }}>
              <input
                type="radio"
                name="visibility"
                checked={visibility === 'PUBLIC'}
                onChange={() => setVisibility('PUBLIC')}
              />
              <span>
                <strong>Public</strong>
                <span className="small muted"> — listed on the browse page</span>
              </span>
            </label>
          </div>
        </div>

        <div className="row">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Creating…' : 'Create album'}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => router.back()} disabled={busy}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
