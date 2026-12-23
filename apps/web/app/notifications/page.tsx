'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { NotificationDto } from '@gallery/contracts';
import { useAuth } from '@/components/AuthProvider';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';

interface NotificationStats {
  total: number;
  unread: number;
}

const TYPE_LABELS: Record<string, string> = {
  'photo.ready': 'Photos ready',
  'photo.failed': 'Processing failed',
  'album.shared': 'Share link',
  'album.shared.owner': 'Share link',
  'album.shared.recipient': 'Shared with you',
  'comment.created': 'New comment',
  'payment.succeeded': 'Premium payment',
  'album.new_photo': 'Album you follow',
};

export default function NotificationsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [items, setItems] = useState<NotificationDto[] | null>(null);
  const [stats, setStats] = useState<NotificationStats | null>(null);
  const [tab, setTab] = useState<'all' | 'unread'>('all');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/notifications');
  }, [loading, user, router]);

  const load = useCallback(async () => {
    try {
      const [list, counts] = await Promise.all([
        api<NotificationDto[]>('notification', '/notifications', { query: { limit: 100 } }),
        api<NotificationStats>('notification', '/notifications/stats'),
      ]);
      setItems(list);
      setStats(counts);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load notifications');
    }
  }, []);

  useEffect(() => {
    if (user) void load();
  }, [user, load]);

  async function setRead(item: NotificationDto, read: boolean) {
    setBusy(true);
    try {
      const updated = await api<NotificationDto>('notification', `/notifications/${item.id}/read`, {
        method: 'PATCH',
        body: { read },
      });
      setItems((current) => (current ? current.map((entry) => (entry.id === updated.id ? updated : entry)) : current));
      setStats((current) =>
        current
          ? {
              total: current.total,
              unread: Math.max(0, current.unread + (read ? -1 : 1)),
            }
          : current,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the notification');
    } finally {
      setBusy(false);
    }
  }

  async function markAllRead() {
    setBusy(true);
    try {
      await api<{ updated: number }>('notification', '/notifications/read-all', { method: 'POST' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not mark everything as read');
    } finally {
      setBusy(false);
    }
  }

  const visible = useMemo(() => {
    if (!items) return [];
    return tab === 'unread' ? items.filter((item) => !item.readAt) : items;
  }, [items, tab]);

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  const unread = stats?.unread ?? (items ?? []).filter((item) => !item.readAt).length;

  return (
    <div className="shell page" style={{ maxWidth: 820 }}>
      <div className="row-between">
        <div>
          <div className="eyebrow">Notification centre</div>
          <h1 style={{ marginBottom: 0 }}>Notifications</h1>
          <p style={{ marginTop: '0.4rem' }}>
            {stats ? `${stats.total} total · ${unread} unread` : 'Loading…'} — delivered in-app and by e-mail where an
            address is known.
          </p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={markAllRead} disabled={busy || unread === 0}>
          Mark all as read
        </button>
      </div>

      {error ? (
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error}
        </div>
      ) : null}

      <div className="row-between" style={{ marginTop: '1.4rem' }}>
        <div className="tabs">
          <button type="button" className="tab" data-active={tab === 'all'} onClick={() => setTab('all')}>
            All
          </button>
          <button type="button" className="tab" data-active={tab === 'unread'} onClick={() => setTab('unread')}>
            Unread{unread > 0 ? ` (${unread})` : ''}
          </button>
        </div>
        <button type="button" className="btn btn-quiet btn-sm" onClick={() => void load()} disabled={busy}>
          Refresh
        </button>
      </div>

      <div className="card card-flush" style={{ marginTop: '0.8rem' }}>
        {items === null ? (
          [0, 1, 2].map((key) => (
            <div key={key} style={{ padding: '1rem 1.1rem' }}>
              <div className="skeleton" style={{ height: 44 }} />
            </div>
          ))
        ) : visible.length === 0 ? (
          <div style={{ padding: '2.2rem 1.4rem', textAlign: 'center' }}>
            <h3>{tab === 'unread' ? 'You are all caught up' : 'No notifications yet'}</h3>
            <p className="small" style={{ margin: 0 }}>
              Upload photos, share an album or leave a comment and updates will appear here.
            </p>
          </div>
        ) : (
          visible.map((item) => {
            const albumId = typeof item.meta?.albumId === 'string' ? item.meta.albumId : null;
            return (
              <article key={item.id} className="notif" data-unread={!item.readAt}>
                <span className="notif-dot" style={{ visibility: item.readAt ? 'hidden' : 'visible' }} aria-hidden />
                <div className="notif-body">
                  <div className="row" style={{ gap: '0.5rem', marginBottom: '0.2rem' }}>
                    <span className="notif-title">{item.title}</span>
                    <span className={item.readAt ? 'badge' : 'badge badge-warn'}>
                      {TYPE_LABELS[item.type] ?? item.type}
                    </span>
                  </div>
                  <div className="notif-text">{item.body}</div>
                  <div className="row small muted" style={{ marginTop: '0.35rem', gap: '0.8rem' }}>
                    <span title={item.createdAt}>{timeAgo(item.createdAt)}</span>
                    {albumId && item.type !== 'album.new_photo' ? (
                      <Link href={`/albums/${albumId}`}>Open album</Link>
                    ) : null}
                    {item.type === 'album.new_photo' ? <Link href="/following">Open following</Link> : null}
                    {item.type === 'payment.succeeded' ? <Link href="/account">View account</Link> : null}
                    <button
                      type="button"
                      className="link-btn small"
                      style={{ fontWeight: 500 }}
                      disabled={busy}
                      onClick={() => void setRead(item, !item.readAt)}
                    >
                      {item.readAt ? 'Mark as unread' : 'Mark as read'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </div>
  );
}
