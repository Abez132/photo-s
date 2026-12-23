'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { AlbumDto } from '@gallery/contracts';
import { AlbumCard } from '@/components/AlbumCard';
import { useAuth } from '@/components/AuthProvider';
import { InvitationEntry } from '@/components/InvitationEntry';
import { api } from '@/lib/api';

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

  const covers = (albums ?? []).filter((album) => album.coverThumbnailUrl).slice(0, 3);

  return (
    <div className="shell">
      <section className="hero">
        <div>
          <div className="eyebrow">Photo gallery system</div>
          <h1>Every album in its place.</h1>
          <p className="hero-lede">
            Upload photos by purpose — exhibition, wedding, friends, individual or group — and the
            system builds thumbnails and preview sizes for you. Share with a public, private or
            expiring link, or with a QR code.
          </p>
          <div className="row" style={{ marginTop: '1.4rem' }}>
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
          <div style={{ marginTop: '1.2rem', maxWidth: 540 }}>
            <InvitationEntry />
          </div>
          <p className="hero-note" style={{ marginTop: '1rem' }}>
            Free tier: 10 albums and 500 photos each · Premium lifts both limits · expiring links · QR codes ·
            PDF and Excel reports
          </p>
        </div>

        <div className="hero-figure" aria-hidden>
          {covers.length > 0 ? (
            covers.map((album) => (
              <div key={album.id}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={album.coverThumbnailUrl ?? ''} alt="" />
              </div>
            ))
          ) : (
            <>
              <div />
              <div />
              <div />
            </>
          )}
        </div>
      </section>

      <section>
        <div className="section-head">
          <div>
            <div className="eyebrow">Public galleries</div>
            <h2>Albums shared with everyone</h2>
          </div>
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

      <section>
        <div className="section-head">
          <div>
            <div className="eyebrow">How it works</div>
            <h2>Three moves, seven components</h2>
          </div>
        </div>
        <div className="grid-3">
          <article className="card">
            <h3>1 · Upload</h3>
            <p className="small">
              The upload component stores the original in object storage and publishes a
              <code> photo.uploaded </code>
              event. The image worker turns it into a 480 px thumbnail and a 1280 px medium WebP, then
              publishes <code>photo.processed</code>.
            </p>
          </article>
          <article className="card">
            <h3>2 · Share</h3>
            <p className="small">
              Each album can be public, private, or reachable through a share link that expires on a
              date you choose. Every link has a QR code and can be withdrawn at any time.
            </p>
          </article>
          <article className="card">
            <h3>3 · Report</h3>
            <p className="small">
              Views, downloads and storage are logged by the report component, filtered by album
              type and date, and exported to PDF or Excel.
            </p>
          </article>
        </div>
      </section>
    </div>
  );
}
