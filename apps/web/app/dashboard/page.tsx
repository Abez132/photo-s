'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { AlbumDto, AlbumPurpose } from '@gallery/contracts';
import { AlbumCard } from '@/components/AlbumCard';
import { useAuth } from '@/components/AuthProvider';
import { InvitationEntry } from '@/components/InvitationEntry';
import { api } from '@/lib/api';
import { PURPOSE_LABELS } from '@/lib/format';

const PURPOSES: Array<AlbumPurpose | 'ALL'> = ['ALL', 'EXHIBITION', 'WEDDING', 'FRIENDS', 'INDIVIDUAL', 'GROUP', 'CUSTOM'];

export default function DashboardPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [albums, setAlbums] = useState<AlbumDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [purpose, setPurpose] = useState<(typeof PURPOSES)[number]>('ALL');

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    setAlbums(null);
    api<AlbumDto[]>('album', '/albums')
      .then((data) => {
        if (!cancelled) setAlbums(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const visible = useMemo(() => {
    if (!albums) return [];
    const needle = query.trim().toLowerCase();
    return albums.filter((album) => {
      if (purpose !== 'ALL' && album.purpose !== purpose) return false;
      if (needle && !album.title.toLowerCase().includes(needle)) return false;
      return true;
    });
  }, [albums, purpose, query]);

  const photoTotal = (albums ?? []).reduce((sum, album) => sum + album.photoCount, 0);

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 120 }} />
      </div>
    );
  }

  return (
    <div className="shell page">
      <div className="row-between">
        <div>
          <div className="eyebrow">Your workspace</div>
          <h1 style={{ marginBottom: 0 }}>My albums</h1>
          <p style={{ marginTop: '0.4rem' }}>
            {albums ? `${albums.length} album${albums.length === 1 ? '' : 's'} · ${photoTotal} photos` : 'Loading…'}
          </p>
        </div>
        <Link href="/albums/new" className="btn btn-primary">
          New album
        </Link>
      </div>

      <div style={{ maxWidth: 680, marginTop: '1.3rem' }}>
        <InvitationEntry compact />
      </div>

      <div className="panel" style={{ margin: '1.6rem 0' }}>
        <div className="row-between" style={{ gap: '0.75rem' }}>
          <input
            className="input"
            style={{ maxWidth: 280 }}
            placeholder="Search by title…"
            aria-label="Search albums by title"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <div className="row" style={{ gap: '0.3rem' }}>
            {PURPOSES.map((item) => (
              <button
                key={item}
                type="button"
                className={purpose === item ? 'btn btn-primary btn-sm' : 'btn btn-ghost btn-sm'}
                onClick={() => setPurpose(item)}
              >
                {item === 'ALL' ? 'All' : PURPOSE_LABELS[item]}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {albums === null ? (
        <div className="album-grid">
          {[0, 1, 2].map((key) => (
            <div key={key} className="skeleton" style={{ height: 260 }} />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="empty">
          <h3>{albums.length === 0 ? 'No albums yet' : 'Nothing matches those filters'}</h3>
          <p>
            {albums.length === 0
              ? 'Create your first album, pick its purpose, then upload photos. Thumbnails appear automatically.'
              : 'Clear the search or pick another purpose.'}
          </p>
          {albums.length === 0 ? (
            <Link href="/albums/new" className="btn btn-primary">
              Create an album
            </Link>
          ) : null}
        </div>
      ) : (
        <div className="album-grid">
          {visible.map((album) => (
            <AlbumCard key={album.id} album={album} href={`/albums/${album.id}`} />
          ))}
        </div>
      )}
    </div>
  );
}
