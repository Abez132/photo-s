'use client';

import { useState } from 'react';
import type { ShareLinkDto } from '@gallery/contracts';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

const EXPIRY_OPTIONS = [
  { value: 'never', label: 'Never expires' },
  { value: '1d', label: 'In 1 day' },
  { value: '7d', label: 'In 7 days' },
  { value: '30d', label: 'In 30 days' },
] as const;

function expiryIso(option: (typeof EXPIRY_OPTIONS)[number]['value']): string | null {
  const days = option === '1d' ? 1 : option === '7d' ? 7 : option === '30d' ? 30 : 0;
  if (days === 0) return null;
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

/**
 * Sharing interface of the album component: POST /albums/:id/share-links,
 * GET (embedded in album detail) and DELETE /share-links/:id.
 */
export function SharePanel({
  albumId,
  links,
  onChange,
}: {
  albumId: string;
  links: ShareLinkDto[];
  onChange: () => void;
}) {
  const [expiry, setExpiry] = useState<(typeof EXPIRY_OPTIONS)[number]['value']>('7d');
  const [recipient, setRecipient] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showQr, setShowQr] = useState<string | null>(null);

  async function createLink() {
    setBusy(true);
    setError(null);
    try {
      await api<ShareLinkDto>('album', `/albums/${albumId}/share-links`, {
        method: 'POST',
        body: {
          expiresAt: expiryIso(expiry),
          recipientEmail: recipient.trim() ? recipient.trim() : null,
        },
      });
      setRecipient('');
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create the link');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(link: ShareLinkDto) {
    setError(null);
    try {
      await api('album', `/share-links/${link.id}`, { method: 'DELETE' });
      onChange();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not revoke the link');
    }
  }

  async function copy(link: ShareLinkDto) {
    try {
      await navigator.clipboard.writeText(link.url);
      setCopiedId(link.id);
      setTimeout(() => setCopiedId((current) => (current === link.id ? null : current)), 1600);
    } catch {
      setError('Clipboard is unavailable in this browser — select and copy the link manually.');
    }
  }

  return (
    <div className="panel stack-sm">
      <div className="panel-head" style={{ marginBottom: 0 }}>
        <h3>Share this album</h3>
        <span className="small muted">Link · QR code · expiry</span>
      </div>

      <div className="row" style={{ alignItems: 'flex-end' }}>
        <div className="field" style={{ flex: '1 1 160px' }}>
          <label className="label" htmlFor="share-expiry">
            Link expires
          </label>
          <select
            id="share-expiry"
            className="select"
            value={expiry}
            onChange={(event) => setExpiry(event.target.value as typeof expiry)}
          >
            {EXPIRY_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field" style={{ flex: '2 1 220px' }}>
          <label className="label" htmlFor="share-recipient">
            E-mail a recipient (optional)
          </label>
          <input
            id="share-recipient"
            className="input"
            type="email"
            placeholder="friend@example.com"
            value={recipient}
            onChange={(event) => setRecipient(event.target.value)}
          />
        </div>
        <button type="button" className="btn btn-primary" onClick={createLink} disabled={busy}>
          {busy ? 'Creating…' : 'Create link'}
        </button>
      </div>

      {error ? <div className="alert alert-error small">{error}</div> : null}

      {links.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          No share links yet. A link lets anyone view this album without signing in.
        </p>
      ) : (
        <div>
          {links.map((link) => (
            <div key={link.id} className="link-item">
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="share-line">
                  <input readOnly value={link.url} onFocus={(event) => event.target.select()} aria-label="Share link" />
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => copy(link)}>
                    {copiedId === link.id ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <div className="row small muted" style={{ marginTop: '0.4rem', gap: '0.5rem' }}>
                  <StatusBadge status={link.state} />
                  <span>
                    {link.expiresAt ? `Expires ${formatDateTime(link.expiresAt)}` : 'No expiry'}
                  </span>
                  <span>· Created {formatDate(link.createdAt)}</span>
                  <button
                    type="button"
                    className="link-btn small"
                    onClick={() => setShowQr((current) => (current === link.id ? null : link.id))}
                  >
                    {showQr === link.id ? 'Hide QR' : 'Show QR'}
                  </button>
                  {link.state !== 'REVOKED' ? (
                    <button type="button" className="link-btn small" onClick={() => revoke(link)}>
                      Revoke
                    </button>
                  ) : null}
                </div>
              </div>
              {showQr === link.id ? (
                <a
                  className="qr-box"
                  href={link.qrUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open QR code"
                  style={{ flex: 'none' }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={link.qrUrl} alt={`QR code for ${link.url}`} />
                </a>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
