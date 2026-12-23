'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlbumDetailDto, AlbumDto, CommentDto, PhotoDto, PublicAlbumDto } from '@gallery/contracts';
import { AlbumView } from '@/components/AlbumView';
import { useAuth } from '@/components/AuthProvider';
import { ApiError, api, recordEvent } from '@/lib/api';

interface ViewModel {
  album: AlbumDto;
  photos: PhotoDto[];
  comments: CommentDto[];
  shareLinks?: AlbumDetailDto['shareLinks'];
  ownerMode: boolean;
}

export default function AlbumPage() {
  const params = useParams<{ id: string }>();
  const id = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user, loading: authLoading } = useAuth();

  const [model, setModel] = useState<ViewModel | null>(null);
  const [error, setError] = useState<{ message: string; status: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const counted = useRef(false);

  const load = useCallback(
    async (silent = false) => {
      if (!id) return;
      if (!silent) setLoading(true);
      try {
        // Owners and administrators use the authenticated interface; everyone
        // else falls back to the public album interface.
        if (user) {
          try {
            const detail = await api<AlbumDetailDto>('album', `/albums/${id}`);
            setModel({
              album: detail,
              photos: detail.photos,
              comments: detail.comments,
              shareLinks: detail.shareLinks,
              ownerMode: true,
            });
            setError(null);
            setLoading(false);
            return;
          } catch (err) {
            if (!(err instanceof ApiError) || ![401, 403, 404].includes(err.status)) throw err;
          }
        }
        const shared = await api<PublicAlbumDto>('album', `/public/albums/${id}`, { auth: false });
        setModel({
          album: shared.album,
          photos: shared.photos,
          comments: shared.comments,
          ownerMode: false,
        });
        setError(null);
      } catch (err) {
        const status = err instanceof ApiError ? err.status : 0;
        setError({ message: err instanceof Error ? err.message : 'Could not load the album', status });
      } finally {
        setLoading(false);
      }
    },
    [id, user],
  );

  useEffect(() => {
    if (authLoading) return;
    void load();
  }, [authLoading, load]);

  // Count one view per page visit, and never for the owner's own album.
  useEffect(() => {
    if (!model || counted.current) return;
    const isOwner = user?.id === model.album.ownerId;
    if (isOwner) return;
    counted.current = true;
    recordEvent(model.album.id, 'VIEW');
  }, [model, user]);

  // While the worker is still producing variants, refresh quietly.
  useEffect(() => {
    if (!model) return;
    const pending = model.photos.some((photo) => photo.status === 'PENDING');
    if (!pending) return;
    const timer = setInterval(() => void load(true), 2500);
    return () => clearInterval(timer);
  }, [model, load]);

  if (loading) {
    return (
      <div className="shell page stack">
        <div className="skeleton" style={{ height: 46, width: '40%' }} />
        <div className="skeleton" style={{ height: 240 }} />
      </div>
    );
  }

  if (error || !model) {
    return (
      <div className="shell page" style={{ maxWidth: 640 }}>
        <div className="empty">
          <h3>
            {error?.status === 403
              ? 'This album is private'
              : error?.status === 404
                ? 'Album not found'
                : 'Could not open this album'}
          </h3>
          <p>{error?.message ?? 'Unknown error'}</p>
          <div className="row" style={{ justifyContent: 'center' }}>
            <Link href="/" className="btn btn-ghost">
              Browse public albums
            </Link>
            {!user ? (
              <Link href="/login" className="btn btn-primary">
                Sign in
              </Link>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="shell page">
      <AlbumView
        album={model.album}
        photos={model.photos}
        comments={model.comments}
        shareLinks={model.shareLinks}
        ownerMode={model.ownerMode}
        isLoggedIn={Boolean(user)}
        onReload={() => load(true)}
        banner={
          !user ? (
            <div className="alert alert-info small">
              You are browsing a public album. <Link href="/login">Sign in</Link> to create your own.
            </div>
          ) : null
        }
      />
    </div>
  );
}
