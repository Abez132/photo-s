'use client';

import { useCallback, useEffect, useState } from 'react';
import type { PhotoDto } from '@gallery/contracts';
import { api, recordEvent } from '@/lib/api';
import { formatBytes, formatDateTime } from '@/lib/format';

/**
 * Photo grid + lightbox. Purely presentational: the parent owns the data and
 * re-fetches when `onChanged` is called after a mutation.
 */
export function PhotoGallery({
  albumId,
  albumTitle,
  photos,
  canManage,
  canDownload,
  onChanged,
  coverPhotoId,
}: {
  albumId: string;
  albumTitle: string;
  photos: PhotoDto[];
  /** Owner or admin: may delete and pick the cover. */
  canManage: boolean;
  canDownload: boolean;
  onChanged: () => void;
  coverPhotoId: string | null;
}) {
  const [activeId, setActiveId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  const activeIndex = photos.findIndex((photo) => photo.id === activeId);
  const active = activeIndex >= 0 ? photos[activeIndex] : null;

  const close = useCallback(() => setActiveId(null), []);
  const step = useCallback(
    (delta: number) => {
      if (photos.length === 0) return;
      const current = photos.findIndex((photo) => photo.id === activeId);
      const next = (current + delta + photos.length) % photos.length;
      setActiveId(photos[next]?.id ?? null);
    },
    [activeId, photos],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
      if (event.key === 'ArrowRight') step(1);
      if (event.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, close, step]);

  function download(photo: PhotoDto) {
    const url = `${photo.fileUrl}?download=1&name=${encodeURIComponent(photo.originalName)}`;
    recordEvent(albumId, 'DOWNLOAD', photo.id);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = photo.originalName;
    anchor.rel = 'noopener';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }

  async function remove(photo: PhotoDto) {
    if (!window.confirm(`Delete "${photo.originalName}"? This cannot be undone.`)) return;
    setWorking(true);
    setError(null);
    try {
      await api('upload', `/photos/${photo.id}`, { method: 'DELETE' });
      close();
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setWorking(false);
    }
  }

  async function makeCover(photo: PhotoDto) {
    setWorking(true);
    setError(null);
    try {
      await api('album', `/albums/${albumId}/cover`, { method: 'PATCH', body: { photoId: photo.id } });
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not set the cover');
    } finally {
      setWorking(false);
    }
  }

  if (photos.length === 0) {
    return (
      <div className="empty">
        <h3>No photos in this album yet</h3>
        <p>{canManage ? 'Upload a few photos — thumbnails are generated automatically.' : 'Check back soon.'}</p>
      </div>
    );
  }

  return (
    <>
      {error ? <div className="alert alert-error small" style={{ marginBottom: '0.8rem' }}>{error}</div> : null}
      <div className="photo-grid">
        {photos.map((photo) => {
          const hasActions = canManage || (canDownload && photo.status === 'READY');
          return (
            <div
              key={photo.id}
              role="button"
              tabIndex={0}
              className="photo-tile"
              onClick={() => setActiveId(photo.id)}
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) return;
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  setActiveId(photo.id);
                }
              }}
              title={photo.originalName}
            >
              {photo.thumbnailUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photo.thumbnailUrl} alt={photo.originalName} loading="lazy" />
              ) : (
                <div className="tile-placeholder">
                  {photo.status === 'FAILED' ? 'Could not process' : 'Processing…'}
                </div>
              )}
              {photo.status !== 'READY' || coverPhotoId === photo.id ? (
                <span className="tile-state">
                  <span>{photo.status === 'PENDING' ? 'Processing…' : photo.status === 'FAILED' ? 'Failed' : ''}</span>
                  <span>{coverPhotoId === photo.id ? '★ Cover' : ''}</span>
                </span>
              ) : null}
              {hasActions ? (
                <div className="tile-actions">
                  {canManage ? (
                    <button
                      type="button"
                      className="tile-action tile-action-icon"
                      disabled={working || coverPhotoId === photo.id}
                      aria-label={coverPhotoId === photo.id ? 'Current cover' : 'Make cover'}
                      title={coverPhotoId === photo.id ? 'Current cover' : 'Make cover'}
                      onClick={(event) => {
                        event.stopPropagation();
                        void makeCover(photo);
                      }}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill={coverPhotoId === photo.id ? 'currentColor' : 'none'}
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="m12 3.6 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 17l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9Z" />
                      </svg>
                    </button>
                  ) : null}
                  {canDownload && photo.status === 'READY' ? (
                    <button
                      type="button"
                      className="tile-action tile-action-icon"
                      aria-label="Download photo"
                      title="Download"
                      onClick={(event) => {
                        event.stopPropagation();
                        download(photo);
                      }}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M12 4v11m0 0 4.2-4.2M12 15l-4.2-4.2M5 19.5h14" />
                      </svg>
                    </button>
                  ) : null}
                  {canManage ? (
                    <button
                      type="button"
                      className="tile-action tile-action-icon tile-action-danger"
                      disabled={working}
                      aria-label="Delete photo"
                      title="Delete"
                      onClick={(event) => {
                        event.stopPropagation();
                        void remove(photo);
                      }}
                    >
                      <svg
                        width="15"
                        height="15"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                      >
                        <path d="M4.5 7h15M9.5 7V5.2a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1V7m3 0-.7 11.1a1.8 1.8 0 0 1-1.8 1.7H8.9a1.8 1.8 0 0 1-1.8-1.7L6.5 7M10 11v5M14 11v5" />
                      </svg>
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {active ? (
        <div className="lightbox" onClick={close} role="dialog" aria-modal="true" aria-label={active.originalName}>
          <div className="lightbox-bar" onClick={(event) => event.stopPropagation()}>
            {canDownload && active.status === 'READY' ? (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => download(active)}>
                Download
              </button>
            ) : null}
            {canManage ? (
              <>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={working || coverPhotoId === active.id}
                  onClick={() => makeCover(active)}
                >
                  {coverPhotoId === active.id ? 'Cover' : 'Make cover'}
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={working}
                  onClick={() => remove(active)}
                >
                  Delete
                </button>
              </>
            ) : null}
            <button type="button" className="btn btn-ghost btn-sm" onClick={close}>
              Close
            </button>
          </div>

          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={active.mediumUrl ?? active.fileUrl}
            alt={active.originalName}
            onClick={(event) => event.stopPropagation()}
          />

          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)' }}
            onClick={(event) => {
              event.stopPropagation();
              step(-1);
            }}
            aria-label="Previous photo"
          >
            ‹
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ position: 'absolute', right: '1rem', top: '50%', transform: 'translateY(-50%)' }}
            onClick={(event) => {
              event.stopPropagation();
              step(1);
            }}
            aria-label="Next photo"
          >
            ›
          </button>

          <div className="lightbox-caption">
            <strong>{active.originalName}</strong> · {active.width} × {active.height} px ·{' '}
            {formatBytes(active.sizeBytes)} · {formatDateTime(active.createdAt)} · {activeIndex + 1} / {photos.length}
          </div>
        </div>
      ) : null}

      <span className="visually-hidden">{albumTitle}</span>
    </>
  );
}
