'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import type { AlbumDto, PublicUser, Role } from '@gallery/contracts';
import { useAuth } from '@/components/AuthProvider';
import { api } from '@/lib/api';
import { formatDate, initials } from '@/lib/format';

const ROLES: Role[] = ['ADMIN', 'OWNER', 'VIEWER'];

export default function AdminPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [users, setUsers] = useState<PublicUser[] | null>(null);
  const [albums, setAlbums] = useState<AlbumDto[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!loading && (!user || user.role !== 'ADMIN')) router.replace(user ? '/dashboard' : '/login?next=/admin');
  }, [loading, user, router]);

  useEffect(() => {
    if (user?.role !== 'ADMIN') return;
    let cancelled = false;
    Promise.all([api<PublicUser[]>('auth', '/users'), api<AlbumDto[]>('album', '/albums')])
      .then(([people, albumList]) => {
        if (cancelled) return;
        setUsers(people);
        setAlbums(albumList);
      })
      .catch((err: Error) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  async function changeRole(target: PublicUser, role: Role) {
    setBusyId(target.id);
    setError(null);
    try {
      const updated = await api<PublicUser>('auth', `/users/${target.id}`, {
        method: 'PATCH',
        body: { role },
      });
      setUsers((current) => (current ? current.map((entry) => (entry.id === updated.id ? updated : entry)) : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not change the role');
    } finally {
      setBusyId(null);
    }
  }

  const visible = useMemo(() => {
    if (!users) return [];
    const needle = query.trim().toLowerCase();
    if (!needle) return users;
    return users.filter(
      (entry) => entry.name.toLowerCase().includes(needle) || entry.email.toLowerCase().includes(needle),
    );
  }, [users, query]);

  const counts = useMemo(() => {
    const owners = (users ?? []).filter((entry) => entry.role === 'OWNER').length;
    const admins = (users ?? []).filter((entry) => entry.role === 'ADMIN').length;
    const photos = albums.reduce((sum, album) => sum + album.photoCount, 0);
    return { owners, admins, photos };
  }, [users, albums]);

  if (loading || !user || user.role !== 'ADMIN') {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  return (
    <div className="shell page">
      <div className="row-between">
        <div>
          <div className="eyebrow">Administration</div>
          <h1 style={{ marginBottom: 0 }}>People and albums</h1>
          <p style={{ marginTop: '0.4rem' }}>
            The auth component owns accounts and roles; the album component exposes every album to administrators.
          </p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          <Link href="/reports" className="btn btn-ghost">
            Open report
          </Link>
          <Link href="/dashboard" className="btn btn-primary">
            All albums
          </Link>
        </div>
      </div>

      {error ? (
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error}
        </div>
      ) : null}

      <div className="kpi-row" style={{ marginTop: '1.4rem' }}>
        <div className="kpi">
          <div className="kpi-label">Accounts</div>
          <div className="kpi-value">{users?.length ?? '—'}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Owners</div>
          <div className="kpi-value">{counts.owners}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Admins</div>
          <div className="kpi-value">{counts.admins}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Albums</div>
          <div className="kpi-value">{albums.length}</div>
        </div>
        <div className="kpi">
          <div className="kpi-label">Photos</div>
          <div className="kpi-value">{counts.photos}</div>
        </div>
      </div>

      <div className="row" style={{ margin: '1.6rem 0 0.8rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.35rem' }}>Accounts</h2>
        <div className="spacer" />
        <input
          className="input"
          style={{ maxWidth: 260 }}
          placeholder="Search name or e-mail…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>

      <section className="panel" style={{ padding: 0, overflow: 'hidden' }}>
        {users === null ? (
          <div style={{ padding: '1rem 1.1rem' }}>
            <div className="skeleton" style={{ height: 80 }} />
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Person</th>
                <th>Role</th>
                <th>Joined</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visible.map((entry) => (
                <tr key={entry.id}>
                  <td>
                    <div className="row" style={{ gap: '0.6rem' }}>
                      <span
                        className="brand-mark"
                        style={{ width: 32, height: 32, borderRadius: 999, fontSize: 12 }}
                        aria-hidden
                      >
                        {initials(entry.name)}
                      </span>
                      <span className="stack-sm" style={{ gap: 0 }}>
                        <span style={{ fontWeight: 600 }}>{entry.name}</span>
                        <span className="small muted">{entry.email}</span>
                      </span>
                    </div>
                  </td>
                  <td>
                    <select
                      className="select"
                      style={{ width: 130 }}
                      value={entry.role}
                      disabled={busyId === entry.id}
                      onChange={(event) => void changeRole(entry, event.target.value as Role)}
                    >
                      {ROLES.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="small muted">{formatDate(entry.createdAt)}</td>
                  <td className="small muted nowrap">{entry.id === user.id ? 'you' : ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <div className="row" style={{ margin: '1.6rem 0 0.8rem' }}>
        <h2 style={{ margin: 0, fontSize: '1.35rem' }}>All albums</h2>
        <span className="small muted">{albums.length} across every owner</span>
      </div>

      {albums.length === 0 ? (
        <div className="empty">
          <h3>No albums yet</h3>
          <p>Albums created by any owner will be listed here.</p>
        </div>
      ) : (
        <section className="panel" style={{ padding: 0, overflow: 'hidden' }}>
          <table className="table">
            <thead>
              <tr>
                <th>Album</th>
                <th>Owner</th>
                <th>Visibility</th>
                <th className="num">Photos</th>
              </tr>
            </thead>
            <tbody>
              {albums.map((album) => (
                <tr key={album.id}>
                  <td>
                    <Link href={`/albums/${album.id}`}>{album.title}</Link>
                  </td>
                  <td className="small muted">{album.ownerName ?? album.ownerId}</td>
                  <td>
                    <span className={album.visibility === 'PUBLIC' ? 'badge badge-ok' : 'badge'}>
                      {album.visibility.toLowerCase()}
                    </span>
                  </td>
                  <td className="num">{album.photoCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
