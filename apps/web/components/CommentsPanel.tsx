'use client';

import { useState, type FormEvent } from 'react';
import type { CommentDto } from '@gallery/contracts';
import { api } from '@/lib/api';
import { formatDateTime, initials, timeAgo } from '@/lib/format';

export function CommentsPanel({
  albumId,
  comments,
  onChanged,
  publicToken,
  canPost,
}: {
  albumId: string;
  comments: CommentDto[];
  onChanged: () => void;
  /** When set, the form posts as an anonymous guest through the share link. */
  publicToken?: string;
  /** False for visitors who are neither signed in nor holding a share link. */
  canPost: boolean;
}) {
  const [name, setName] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      if (publicToken) {
        await api('album', `/public/share-links/${publicToken}/comments`, {
          method: 'POST',
          auth: false,
          body: { body: body.trim(), authorName: name.trim() || undefined },
        });
      } else {
        await api('album', `/albums/${albumId}/comments`, {
          method: 'POST',
          body: { body: body.trim() },
        });
      }
      setBody('');
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not post the comment');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel stack-sm" aria-label="Comments">
      <div className="panel-head" style={{ marginBottom: 0 }}>
        <h3>Comments</h3>
        <span className="small muted">{comments.length}</span>
      </div>

      {canPost ? (
        <form className="stack-sm" onSubmit={submit}>
          {publicToken ? (
            <input
              className="input"
              placeholder="Your name (optional)"
              maxLength={60}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          ) : null}
          <textarea
            className="textarea"
            style={{ minHeight: 70 }}
            placeholder="Write a comment…"
            maxLength={1000}
            required
            value={body}
            onChange={(event) => setBody(event.target.value)}
          />
          {error ? <div className="alert alert-error small">{error}</div> : null}
          <div className="row">
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !body.trim()}>
              {busy ? 'Posting…' : 'Post comment'}
            </button>
            <span className="small muted">The album owner is notified by an event.</span>
          </div>
        </form>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>
          Sign in to join the conversation.
        </p>
      )}

      {comments.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>
          No comments yet.
        </p>
      ) : (
        <div className="stack-sm" style={{ gap: '0.9rem' }}>
          {comments.map((comment) => (
            <article key={comment.id} style={{ display: 'flex', gap: '0.7rem' }}>
              <div
                aria-hidden
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: 'var(--gold-soft)',
                  color: '#7d5717',
                  display: 'grid',
                  placeItems: 'center',
                  fontWeight: 700,
                  fontSize: '0.78rem',
                  flex: 'none',
                }}
              >
                {initials(comment.authorName)}
              </div>
              <div>
                <div className="small">
                  <strong>{comment.authorName}</strong>{' '}
                  <span className="muted" title={formatDateTime(comment.createdAt)}>
                    · {timeAgo(comment.createdAt)}
                  </span>
                </div>
                <div style={{ fontSize: '0.92rem', color: 'var(--ink)' }}>{comment.body}</div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
