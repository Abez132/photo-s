'use client';

import { useRouter } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import type {
  AlbumDto,
  AlbumPurpose,
  AlbumVisibility,
  CommentDto,
  PhotoDto,
  ShareLinkDto,
} from '@gallery/contracts';
import { api } from '@/lib/api';
import { formatBytes, formatDate, purposeLabel } from '@/lib/format';
import { useAuth } from './AuthProvider';
import { CommentsPanel } from './CommentsPanel';
import { FollowButton } from './FollowButton';
import { PhotoGallery } from './PhotoGallery';
import { SharePanel } from './SharePanel';
import { UploadPanel } from './UploadPanel';

const PURPOSES: AlbumPurpose[] = ['EXHIBITION', 'WEDDING', 'FRIENDS', 'INDIVIDUAL', 'GROUP', 'CUSTOM'];

/**
 * Shared album presentation used by the owner page (/albums/[id]) and the
 * anonymous share-link page (/s/[token]). The only difference is which actions
 * are offered, so the layout lives here once.
 */
export function AlbumView({
  album,
  photos,
  comments,
  shareLinks,
  ownerMode,
  publicToken,
  isLoggedIn,
  onReload,
  banner,
}: {
  album: AlbumDto;
  photos: PhotoDto[];
  comments: CommentDto[];
  shareLinks?: ShareLinkDto[];
  ownerMode: boolean;
  publicToken?: string;
  isLoggedIn: boolean;
  onReload: () => void | Promise<void>;
  banner?: ReactNode;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [showShare, setShowShare] = useState(false);
  const [showUpload, setShowUpload] = useState(false);
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const storageBytes = photos.reduce((sum, photo) => sum + photo.sizeBytes, 0);
  const isOwner = Boolean(user && user.id === album.ownerId);

  async function toggleVisibility() {
    setSaving(true);
    setError(null);
    try {
      const next: AlbumVisibility = album.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC';
      await api('album', `/albums/${album.id}`, { method: 'PATCH', body: { visibility: next } });
      await onReload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change visibility');
    } finally {
      setSaving(false);
    }
  }

  async function deleteAlbum() {
    if (!window.confirm(`Delete "${album.title}" and all of its photos? This cannot be undone.`)) return;
    setSaving(true);
    setError(null);
    try {
      await api('album', `/albums/${album.id}`, { method: 'DELETE' });
      router.push('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the album');
      setSaving(false);
    }
  }

  return (
    <div className="stack">
      {banner}

      <header className="stack-sm">
        <div className="eyebrow">{purposeLabel(album.purpose, album.customPurpose)} album</div>
        <div className="row-between" style={{ alignItems: 'flex-start' }}>
          <div style={{ minWidth: 0 }}>
            <h1 style={{ marginBottom: '0.25rem' }}>{album.title}</h1>
            {album.description ? <p style={{ maxWidth: '62ch', marginBottom: '0.4rem' }}>{album.description}</p> : null}
            <div className="row small muted" style={{ gap: '0.6rem' }}>
              <span className={`badge ${album.visibility === 'PUBLIC' ? 'badge-ok' : ''}`}>
                {album.visibility === 'PUBLIC' ? 'Public' : 'Private'}
              </span>
              <span>
                {photos.length} photo{photos.length === 1 ? '' : 's'}
              </span>
              {storageBytes > 0 ? <span>· {formatBytes(storageBytes)}</span> : null}
              {album.ownerName ? <span>· by {album.ownerName}</span> : null}
              <span>· updated {formatDate(album.updatedAt)}</span>
            </div>
          </div>

          <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
            <FollowButton albumId={album.id} publicToken={publicToken} isOwner={isOwner} />
            {ownerMode ? (
              <>
                <button type="button" className="btn btn-primary" onClick={() => setShowUpload((v) => !v)}>
                  {showUpload ? 'Hide upload' : 'Add photos'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setShowShare((v) => !v)}>
                  {showShare ? 'Hide sharing' : 'Share'}
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setEditing(true)} disabled={saving}>
                  Edit
                </button>
                <button type="button" className="btn btn-ghost" onClick={toggleVisibility} disabled={saving}>
                  Make {album.visibility === 'PUBLIC' ? 'private' : 'public'}
                </button>
                <button type="button" className="btn btn-danger" onClick={deleteAlbum} disabled={saving}>
                  Delete
                </button>
              </>
            ) : null}
          </div>
        </div>
      </header>

      {error ? <div className="alert alert-error">{error}</div> : null}

      {ownerMode && showUpload ? <UploadPanel albumId={album.id} onUploaded={() => void onReload()} /> : null}

      {ownerMode && showShare && shareLinks ? (
        <SharePanel albumId={album.id} links={shareLinks} onChange={() => void onReload()} />
      ) : null}

      <PhotoGallery
        albumId={album.id}
        albumTitle={album.title}
        photos={photos}
        canManage={ownerMode}
        canDownload
        coverPhotoId={album.coverPhotoId}
        onChanged={() => void onReload()}
      />

      <div className="grid-2" style={{ alignItems: 'start' }}>
        <CommentsPanel
          albumId={album.id}
          comments={comments}
          onChanged={() => void onReload()}
          publicToken={publicToken}
          canPost={ownerMode || isLoggedIn || Boolean(publicToken)}
        />

        <aside className="panel stack-sm">
          <h3 style={{ margin: 0 }}>Album facts</h3>
          <dl className="small" style={{ margin: 0, display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '0.45rem 0.9rem' }}>
            <dt className="muted">Purpose</dt>
            <dd style={{ margin: 0 }}>{purposeLabel(album.purpose, album.customPurpose)}</dd>
            <dt className="muted">Visibility</dt>
            <dd style={{ margin: 0 }}>{album.visibility === 'PUBLIC' ? 'Listed publicly' : 'Only you and share links'}</dd>
            <dt className="muted">Photos</dt>
            <dd style={{ margin: 0 }}>
              {photos.filter((photo) => photo.status === 'READY').length} ready
              {photos.some((photo) => photo.status === 'PENDING')
                ? `, ${photos.filter((photo) => photo.status === 'PENDING').length} processing`
                : ''}
              {photos.some((photo) => photo.status === 'FAILED')
                ? `, ${photos.filter((photo) => photo.status === 'FAILED').length} failed`
                : ''}
            </dd>
            <dt className="muted">Created</dt>
            <dd style={{ margin: 0 }}>{formatDate(album.createdAt)}</dd>
            {ownerMode ? (
              <>
                <dt className="muted">Share links</dt>
                <dd style={{ margin: 0 }}>
                  {(shareLinks ?? []).filter((link) => link.state === 'ACTIVE').length} active of{' '}
                  {(shareLinks ?? []).length}
                </dd>
              </>
            ) : null}
          </dl>
          {!ownerMode && publicToken ? (
            <p className="small muted" style={{ margin: 0 }}>
              You are viewing this album through a share link.
            </p>
          ) : null}
        </aside>
      </div>

      {editing ? (
        <EditAlbumDialog
          album={album}
          onClose={() => setEditing(false)}
          onSaved={async () => {
            setEditing(false);
            await onReload();
          }}
        />
      ) : null}
    </div>
  );
}

function EditAlbumDialog({
  album,
  onClose,
  onSaved,
}: {
  album: AlbumDto;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [title, setTitle] = useState(album.title);
  const [description, setDescription] = useState(album.description ?? '');
  const [purpose, setPurpose] = useState<AlbumPurpose>(album.purpose);
  const [customPurpose, setCustomPurpose] = useState(album.customPurpose ?? '');
  const [visibility, setVisibility] = useState<AlbumVisibility>(album.visibility);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const customPurposeInvalid = purpose === 'CUSTOM' && customPurpose.trim().length < 2;

  async function save() {
    if (customPurposeInvalid) {
      setError('Enter a custom purpose of at least 2 characters.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await api('album', `/albums/${album.id}`, {
        method: 'PATCH',
        body: {
          title,
          description: description || null,
          purpose,
          ...(purpose === 'CUSTOM' ? { customPurpose: customPurpose.trim() } : { customPurpose: null }),
          visibility,
        },
      });
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the album');
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <div className="row-between" style={{ marginBottom: '0.8rem' }}>
          <h3 style={{ margin: 0 }}>Edit album</h3>
          <button type="button" className="btn btn-quiet btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="stack-sm">
          <div className="field">
            <label className="label" htmlFor="edit-title">
              Title
            </label>
            <input id="edit-title" className="input" value={title} onChange={(event) => setTitle(event.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="edit-description">
              Description
            </label>
            <textarea
              id="edit-description"
              className="textarea"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label className="label" htmlFor="edit-purpose">
                Purpose
              </label>
              <select
                id="edit-purpose"
                className="select"
                value={purpose}
                onChange={(event) => setPurpose(event.target.value as AlbumPurpose)}
              >
                {PURPOSES.map((item) => (
                  <option key={item} value={item}>
                    {purposeLabel(item)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="edit-visibility">
                Visibility
              </label>
              <select
                id="edit-visibility"
                className="select"
                value={visibility}
                onChange={(event) => setVisibility(event.target.value as AlbumVisibility)}
              >
                <option value="PRIVATE">Private</option>
                <option value="PUBLIC">Public</option>
              </select>
            </div>
          </div>
          {purpose === 'CUSTOM' ? (
            <div className="field">
              <label className="label" htmlFor="edit-custom-purpose">
                Custom purpose
              </label>
              <input
                id="edit-custom-purpose"
                className="input"
                required
                minLength={2}
                maxLength={40}
                value={customPurpose}
                onChange={(event) => setCustomPurpose(event.target.value)}
                placeholder="e.g. Graduation Ceremony"
              />
              <div className="small muted">Shown as the album&apos;s purpose on cards and in reports (2-40 characters).</div>
            </div>
          ) : null}
          {error ? <div className="alert alert-error small">{error}</div> : null}
          <div className="row">
            <button
              type="button"
              className="btn btn-primary"
              onClick={save}
              disabled={busy || title.trim().length < 3 || customPurposeInvalid}
            >
              {busy ? 'Saving…' : 'Save changes'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
