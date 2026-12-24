'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import type { PhotoDto } from '@gallery/contracts';
import { ApiError, api } from '@/lib/api';
import { formatBytes } from '@/lib/format';

interface QueuedFile {
  id: string;
  file: File;
  previewUrl: string;
}

const MAX_QUEUE = 20;

/**
 * Upload interface of the upload component.
 * Files are sent as multipart/form-data to POST /albums/:id/photos; the response
 * lists the photos as PENDING while the worker produces thumbnails. Selected
 * files are previewed locally with object URLs before the owner uploads them.
 */
export function UploadPanel({ albumId, onUploaded }: { albumId: string; onUploaded: () => void }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueuedFile[]>([]);
  const queueRef = useRef<QueuedFile[]>([]);
  const nextIdRef = useRef(1);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsUpgrade, setNeedsUpgrade] = useState(false);

  function setQueueItems(next: QueuedFile[]) {
    queueRef.current = next;
    setQueue(next);
  }

  useEffect(
    () => () => {
      for (const item of queueRef.current) URL.revokeObjectURL(item.previewUrl);
      queueRef.current = [];
    },
    [],
  );

  function addFiles(files: FileList | null) {
    if (!files) return;
    const images = [...files].filter((file) => file.type.startsWith('image/'));
    if (images.length === 0) return;
    const current = queueRef.current;
    const room = Math.max(0, MAX_QUEUE - current.length);
    const added = images.slice(0, room).map((file) => ({
      id: `queued-${nextIdRef.current++}`,
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setQueueItems([...current, ...added]);
    setMessage(null);
    if (images.length > room) {
      setError(`You can upload up to ${MAX_QUEUE} photos at a time.`);
    } else {
      setError(null);
    }
    setNeedsUpgrade(false);
  }

  function removeQueued(id: string) {
    const target = queueRef.current.find((item) => item.id === id);
    if (!target) return;
    URL.revokeObjectURL(target.previewUrl);
    setQueueItems(queueRef.current.filter((item) => item.id !== id));
  }

  function clearQueue() {
    for (const item of queueRef.current) URL.revokeObjectURL(item.previewUrl);
    setQueueItems([]);
  }

  function onDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);
    addFiles(event.dataTransfer.files);
  }

  function onChange(event: ChangeEvent<HTMLInputElement>) {
    addFiles(event.target.files);
    event.target.value = '';
  }

  async function upload() {
    if (queueRef.current.length === 0) return;
    setBusy(true);
    setError(null);
    setNeedsUpgrade(false);
    setMessage(null);

    const form = new FormData();
    for (const item of queueRef.current) form.append('files', item.file, item.file.name);

    try {
      const photos = await api<PhotoDto[]>('upload', `/albums/${albumId}/photos`, {
        method: 'POST',
        form,
      });
      clearQueue();
      setMessage(
        `${photos.length} photo${photos.length === 1 ? '' : 's'} uploaded. Thumbnails are being generated…`,
      );
      onUploaded();
    } catch (err) {
      if (err instanceof ApiError && err.status === 402) setNeedsUpgrade(true);
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  }

  const totalBytes = queue.reduce((sum, item) => sum + item.file.size, 0);

  return (
    <div className="panel stack-sm">
      <div className="panel-head" style={{ marginBottom: 0 }}>
        <h3>Add photos</h3>
        <span className="small muted">JPEG, PNG, WebP, GIF or AVIF · up to 15 MB each</span>
      </div>

      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        className="empty"
        style={{
          borderStyle: 'dashed',
          borderColor: dragging ? 'var(--accent)' : 'var(--line-strong)',
          background: dragging ? 'var(--accent-soft)' : 'transparent',
          padding: '1.6rem 1rem',
          cursor: 'pointer',
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click();
        }}
      >
        <div style={{ fontWeight: 600, color: 'var(--ink)' }}>Drop photos here</div>
        <div className="small">or click to choose files</div>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
          multiple
          className="visually-hidden"
          onChange={onChange}
        />
      </div>

      {queue.length > 0 ? (
        <div className="stack-sm">
          <div className="upload-preview-grid" aria-label="Selected photo previews">
            {queue.map((item) => (
              <figure key={item.id} className="upload-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.previewUrl} alt={item.file.name} />
                <button
                  type="button"
                  className="upload-preview-remove"
                  onClick={() => removeQueued(item.id)}
                  disabled={busy}
                  aria-label={`Remove ${item.file.name}`}
                  title="Remove from selection"
                >
                  ×
                </button>
                <figcaption title={item.file.name}>{item.file.name}</figcaption>
              </figure>
            ))}
          </div>
          <div className="small muted">
            {queue.length} file{queue.length === 1 ? '' : 's'} selected · {formatBytes(totalBytes)} · preview
            shown before upload
          </div>
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" onClick={upload} disabled={busy}>
              {busy ? 'Uploading…' : `Upload ${queue.length}`}
            </button>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={clearQueue}
              disabled={busy}
            >
              Clear
            </button>
          </div>
        </div>
      ) : null}

      {message ? <div className="alert alert-ok small">{message}</div> : null}
      {error ? (
        <div className="alert alert-error small">
          {error}
          {needsUpgrade ? (
            <div style={{ marginTop: '0.5rem' }}>
              <Link href="/account" className="btn btn-primary btn-sm">
                Upgrade to Premium
              </Link>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
