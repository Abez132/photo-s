'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { FollowedAlbumDto } from '@gallery/contracts';
import { InvitationEntry } from '@/components/InvitationEntry';
import { useAuth } from '@/components/AuthProvider';
import { api } from '@/lib/api';
import { formatDate, purposeLabel } from '@/lib/format';

export default function FollowingPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [albums, setAlbums] = useState<FollowedAlbumDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/following');
  }, [loading, user, router]);

  const load = useCallback(async () => {
    try {
      const data = await api<FollowedAlbumDto[]>('album', '/albums/following');
      setAlbums(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load followed albums');
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  async function unfollow(album: FollowedAlbumDto) {
    setBusyId(album.id);
    setError(null);
    try {
      await api('album', `/albums/${album.id}/follow`, { method: 'DELETE' });
      setAlbums((current) => (current ? current.filter((entry) => entry.id !== album.id) : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unfollow this album');
    } finally {
      setBusyId(null);
    }
  }

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 140 }} />
      </div>
    );
  }

  return (
    <div className="shell page">
      <div className="row-between">
        <div>
          <div className="eyebrow">Following</div>
          <h1 style={{ marginBottom: 0 }}>Albums you follow</h1>
          <p style={{ marginTop: '0.4rem' }}>
            You receive an in-app notification whenever a new photo is added to one of these albums.
          </p>
        </div>
        <Link href="/" className="btn btn-ghost">
          Browse public albums
        </Link>
      </div>

      <div style={{ maxWidth: 620, marginTop: '1.2rem' }}>
        <InvitationEntry compact />
      </div>

      {error ? (
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error}
        </div>
      ) : null}

      <div style={{ marginTop: '1.6rem' }}>
        {albums === null ? (
          <div className="album-grid">
            {[0, 1, 2].map((key) => (
              <div key={key} className="skeleton" style={{ height: 260 }} />
            ))}
          </div>
        ) : albums.length === 0 ? (
          <div className="empty">
            <h3>You are not following any albums yet</h3>
            <p>
              Open a public album and press <strong>Follow</strong>, or paste an invitation link above and follow the
              private album from its page.
            </p>
            <Link href="/" className="btn btn-primary">
              Find an album
            </Link>
          </div>
        ) : (
          <div className="album-grid">
            {albums.map((album) => (
              <article key={album.id} className="album-card">
                <div className="album-cover">
                  {album.coverThumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={album.coverThumbnailUrl} alt="" loading="lazy" />
                  ) : (
                    <span aria-hidden>{purposeLabel(album.purpose, album.customPurpose).slice(0, 1)}</span>
                  )}
                  <span className="album-purpose">{purposeLabel(album.purpose, album.customPurpose)}</span>
                </div>
                <div className="album-body">
                  <h3 className="album-title">{album.title}</h3>
                  <div className="album-meta">
                    <span>
                      {album.photoCount} photo{album.photoCount === 1 ? '' : 's'}
                    </span>
                    {album.ownerName ? (
                      <>
                        <span className="dot" aria-hidden>·</span>
                        <span>{album.ownerName}</span>
                      </>
                    ) : null}
                  </div>
                  <div className="small muted">
                    Following since {formatDate(album.followingSince)} ·{' '}
                    {album.viewVia === 'PUBLIC'
                      ? 'Public album'
                      : album.viewVia === 'INVITE'
                        ? 'Private invitation link'
                        : 'Invitation link needed'}
                  </div>
                  <div className="row" style={{ marginTop: '0.65rem', gap: '0.5rem' }}>
                    {album.viewUrl ? (
                      <a href={album.viewUrl} className="btn btn-primary btn-sm">
                        Open album
                      </a>
                    ) : (
                      <span className="small muted">Ask the owner for a new invitation link.</span>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => void unfollow(album)}
                      disabled={busyId === album.id}
                    >
                      {busyId === album.id ? 'Unfollowing…' : 'Unfollow'}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
