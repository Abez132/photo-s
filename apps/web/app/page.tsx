'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { AlbumDto } from '@gallery/contracts';
import { AlbumCard } from '@/components/AlbumCard';
import { useAuth } from '@/components/AuthProvider';
import { InvitationEntry } from '@/components/InvitationEntry';
import { api } from '@/lib/api';
import { purposeLabel } from '@/lib/format';

const MOCKUP_NAV = ['Browse', 'My albums', 'Following', 'Reports', 'Notifications'];

export default function HomePage() {
  const { user } = useAuth();
  const [albums, setAlbums] = useState<AlbumDto[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api<AlbumDto[]>('album', '/public/albums', { auth: false })
      .then((data) => {
        if (!cancelled) setAlbums(data);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const previewTiles = (albums ?? []).slice(0, 3);

  return (
    <div>
      <section className="home-hero">
        <div className="shell hero">
          <h1>Every album in its place.</h1>
          <p className="hero-lede">
            Upload photos by purpose — exhibition, wedding, friends, individual, group or your own
            custom label — and the system builds thumbnails and preview sizes for you. Share with a
            public, private or expiring link, or with a QR code.
          </p>
          <div className="hero-actions">
            {user ? (
              <>
                <Link href="/albums/new" className="btn btn-primary">
                  Create an album
                </Link>
                <Link href="/dashboard" className="btn btn-ghost">
                  Go to my albums
                </Link>
              </>
            ) : (
              <>
                <Link href="/register" className="btn btn-primary">
                  Start an album
                </Link>
                <Link href="/login" className="btn btn-ghost">
                  Sign in
                </Link>
              </>
            )}
          </div>
        </div>
      </section>

      <div className="home-invite">
        <InvitationEntry />
      </div>

      <div className="shell">
        <section className="home-section-tight">
          <div className="section-head">
            <div>
              <div className="eyebrow">Public galleries</div>
              <h2>Albums shared with everyone</h2>
            </div>
            {user ? (
              <Link href="/dashboard" className="btn btn-ghost btn-sm">
                View my albums
              </Link>
            ) : null}
          </div>

          {error ? (
            <div className="alert alert-error">
              {error}
              <div className="small" style={{ marginTop: '0.3rem' }}>
                The album component answered with an error. Check that the services are running.
              </div>
            </div>
          ) : albums === null ? (
            <div className="album-grid">
              {[0, 1, 2].map((key) => (
                <div key={key} className="skeleton" style={{ height: 260 }} />
              ))}
            </div>
          ) : albums.length === 0 ? (
            <div className="empty">
              <h3>No public albums yet</h3>
              <p>Albums marked public appear here. Sign in to publish one.</p>
            </div>
          ) : (
            <div className="album-grid">
              {albums.map((album) => (
                <AlbumCard key={album.id} album={album} href={`/albums/${album.id}`} />
              ))}
            </div>
          )}
        </section>

        <section className="home-section">
          <div className="section-head">
            <div>
              <div className="eyebrow">How it works</div>
              <h2>Three moves, seven components</h2>
            </div>
          </div>
          <div className="grid-3">
            <article className="feature-card">
              <span className="feature-step">01 · Upload</span>
              <h3>Original, thumbnail and medium</h3>
              <p>
                The upload component stores the original in object storage and publishes a{' '}
                <code>photo.uploaded</code> event. The image worker turns it into a 480 px thumbnail
                and a 1280 px medium WebP, then publishes <code>photo.processed</code>.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-step">02 · Share</span>
              <h3>Public, private or expiring links</h3>
              <p>
                Each album can be public, private, or reachable through a share link that expires on a
                date you choose. Every link has a QR code and can be withdrawn at any time.
              </p>
            </article>
            <article className="feature-card">
              <span className="feature-step">03 · Report</span>
              <h3>Views, downloads and storage</h3>
              <p>
                Views, downloads and storage are logged by the report component, filtered by album
                type and date, and exported to PDF or Excel.
              </p>
            </article>
          </div>
        </section>
      </div>
    </div>
  );
}
