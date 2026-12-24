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
          <div className="hero-pill">
            <span className="promo-dot" aria-hidden />
            Photo Gallery System · 7 components · OpenAPI + AsyncAPI
          </div>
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
          <p className="hero-note">
            Free tier: 10 albums and 500 photos each · Premium lifts both limits · expiring links ·
            QR codes · PDF and Excel reports
          </p>
        </div>

        <div className="hero-mockup-wrap" aria-hidden>
          <div className="hero-mockup">
            <div className="mockup-bar">
              <span className="mockup-dots">
                <i />
                <i />
                <i />
              </span>
              <span className="mockup-url">localhost:3000/dashboard</span>
              <span className="mockup-live">Live preview</span>
            </div>
            <div className="mockup-body">
              <div className="mockup-side">
                <span className="mockup-side-label">Workspace</span>
                {MOCKUP_NAV.map((item, index) => (
                  <span key={item} className="mockup-nav-item" data-active={index === 0}>
                    {item}
                  </span>
                ))}
              </div>
              <div className="mockup-main">
                <div className="mockup-main-head">
                  <strong>Public galleries</strong>
                  <span>{albums ? `${albums.length} album${albums.length === 1 ? '' : 's'}` : 'Loading…'}</span>
                </div>
                <div className="mockup-grid">
                  {previewTiles.length > 0
                    ? previewTiles.map((album) => (
                        <div key={album.id} className="mockup-tile">
                          <div className="mockup-tile-media">
                            {album.coverThumbnailUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img src={album.coverThumbnailUrl} alt="" />
                            ) : (
                              <span className="mockup-tile-placeholder">
                                {purposeLabel(album.purpose, album.customPurpose).slice(0, 1)}
                              </span>
                            )}
                          </div>
                          <div className="mockup-tile-meta">
                            <strong>{album.title}</strong>
                            <span>{album.photoCount} photo{album.photoCount === 1 ? '' : 's'}</span>
                            <span className="badge">
                              {purposeLabel(album.purpose, album.customPurpose)}
                            </span>
                          </div>
                        </div>
                      ))
                    : ['Exhibition', 'Wedding', 'Friends'].map((label) => (
                        <div key={label} className="mockup-tile">
                          <div className="mockup-tile-media">
                            <span className="mockup-tile-placeholder">{label.slice(0, 1)}</span>
                          </div>
                          <div className="mockup-tile-meta">
                            <strong>{label} album</strong>
                            <span>0 photos</span>
                            <span className="badge">{label}</span>
                          </div>
                        </div>
                      ))}
                </div>
              </div>
            </div>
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

        <section className="home-section">
          <div className="note-card">
            <strong>Built for the presentation.</strong> Every album, photo and payment is synthetic
            course data. Premium checkout runs against the mock or Chapa sandbox provider — no real
            money moves.
          </div>
        </section>
      </div>
    </div>
  );
}
