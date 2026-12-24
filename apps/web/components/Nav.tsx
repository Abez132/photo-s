'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from './AuthProvider';

const NAV = [
  { href: '/', label: 'Browse' },
  { href: '/dashboard', label: 'My albums' },
  { href: '/following', label: 'Following' },
  { href: '/reports', label: 'Reports' },
  { href: '/notifications', label: 'Notifications' },
];

function initials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('');
}

export function Nav() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) {
      setUnread(0);
      return;
    }
    let cancelled = false;
    const load = async () => {
      try {
        const result = await api<{ count: number }>('notification', '/notifications/unread-count');
        if (!cancelled) setUnread(result.count);
      } catch {
        /* the bell is decoration when the component is unreachable */
      }
    };
    void load();
    const timer = setInterval(load, 20_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [user, pathname]);

  const links = [...NAV];
  if (user?.role === 'ADMIN') links.push({ href: '/admin', label: 'Admin' });

  return (
    <header className="site-header">
      <div className="shell">
        <Link href="/" className="brand" aria-label="Aperture home">
          <span className="brand-mark" aria-hidden>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 3v6.5M20.2 8.2l-5.6 3.3M18.6 17.3l-5.6-3.3M12 21v-6.5M3.8 17.3l5.6-3.3M5.4 8.2l5.6 3.3" />
            </svg>
          </span>
          Aperture
        </Link>

        <nav className="main-nav" aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="nav-link"
              data-active={pathname === link.href}
            >
              {link.label}
              {link.href === '/notifications' && unread > 0 ? (
                <span className="bell-dot" aria-label={`${unread} unread notifications`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
            </Link>
          ))}
        </nav>

        <div className="spacer" />

        {loading ? null : user ? (
          <div className="row" style={{ gap: '0.45rem', flexWrap: 'nowrap' }}>
            <Link
              href="/account"
              className="account-chip"
              data-active={pathname === '/account'}
              title={`Account details for ${user.email}`}
              aria-label={`Account details for ${user.name}, ${user.tier === 'PREMIUM' ? 'Premium' : 'Free'} tier`}
            >
              <span className="avatar" aria-hidden>
                {initials(user.name)}
              </span>
              <span className="account-name">{user.name}</span>
              <span className={user.tier === 'PREMIUM' ? 'badge badge-ok' : 'badge'}>
                {user.tier === 'PREMIUM' ? 'Premium' : 'Free'}
              </span>
            </Link>
            <button
              type="button"
              className="btn btn-quiet btn-sm"
              onClick={() => {
                logout();
                router.push('/');
              }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <div className="row" style={{ gap: '0.35rem', flexWrap: 'nowrap' }}>
            <Link href="/login" className="btn btn-quiet btn-sm">
              Sign in
            </Link>
            <Link href="/register" className="btn btn-primary btn-sm">
              Create account
            </Link>
          </div>
        )}
      </div>
    </header>
  );
}
