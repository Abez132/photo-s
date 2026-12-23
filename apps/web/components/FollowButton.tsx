'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import type { FollowStateDto } from '@gallery/contracts';
import { api } from '@/lib/api';
import { useAuth } from './AuthProvider';

/**
 * Follow/unfollow control for an album. Public albums use
 * `POST/DELETE /albums/:id/follow`; albums opened through an invitation use
 * `POST /public/share-links/:token/follow` so a private album stays reachable
 * from the follower's Following page.
 */
export function FollowButton({
  albumId,
  publicToken,
  isOwner,
}: {
  albumId: string;
  publicToken?: string;
  isOwner: boolean;
}) {
  const pathname = usePathname();
  const { user, loading } = useAuth();
  const [state, setState] = useState<FollowStateDto | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<FollowStateDto>('album', `/albums/${albumId}/follow`);
      setState(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not read follow status');
    }
  }, [albumId]);

  useEffect(() => {
    if (user) void load();
    else setState(null);
  }, [user, load]);

  async function toggle() {
    if (!state || busy) return;
    setBusy(true);
    setError(null);
    try {
      if (state.following) {
        await api('album', `/albums/${albumId}/follow`, { method: 'DELETE' });
        const next = await api<FollowStateDto>('album', `/albums/${albumId}/follow`);
        setState(next);
      } else {
        const path = publicToken
          ? `/public/share-links/${encodeURIComponent(publicToken)}/follow`
          : `/albums/${albumId}/follow`;
        const next = await api<FollowStateDto>('album', path, { method: 'POST' });
        setState(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update follow');
    } finally {
      setBusy(false);
    }
  }

  if (loading) return null;

  if (!user) {
    return (
      <Link
        href={`/login?next=${encodeURIComponent(pathname ?? '/')}`}
        className="btn btn-ghost btn-sm"
        title="Sign in to get notified when new photos are added"
      >
        Sign in to follow
      </Link>
    );
  }

  return (
    <div className="row" style={{ gap: '0.4rem' }}>
      {!isOwner ? (
        <button
          type="button"
          className={state?.following ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'}
          onClick={() => void toggle()}
          disabled={busy || !state}
          aria-pressed={Boolean(state?.following)}
          title={
            state?.following
              ? 'Following — click to stop getting new-photo notifications'
              : 'Follow to get a notification when new photos are added'
          }
        >
          {busy ? 'Saving…' : state?.following ? 'Following' : 'Follow'}
        </button>
      ) : null}
      {state ? (
        <span className="small muted nowrap">
          {state.followers} follower{state.followers === 1 ? '' : 's'}
        </span>
      ) : null}
      {error ? <span className="small" style={{ color: 'var(--danger)' }}>{error}</span> : null}
    </div>
  );
}
