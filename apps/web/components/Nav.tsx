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
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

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

  function handleLogout() {
    setOpen(false);
    logout();
    router.push('/');
  }

  const authControls = loading ? null : user ? (
    <>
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
      <button type="button" className="btn btn-quiet btn-sm" onClick={handleLogout}>
        Sign out
      </button>
    </>
  ) : (
    <>
      <Link href="/login" className="btn btn-quiet btn-sm">
        Sign in
      </Link>
      <Link href="/register" className="btn btn-primary btn-sm">
        Create account
      </Link>
    </>
  );

  return (
    <header className="site-header" data-home={pathname === '/'}>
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

        <nav id="site-nav" className="main-nav" data-open={open} aria-label="Main">
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="nav-link"
              data-active={pathname === link.href}
              onClick={() => setOpen(false)}
            >
              {link.label}
              {link.href === '/notifications' && unread > 0 ? (
                <span className="bell-dot" aria-label={`${unread} unread notifications`}>
                  {unread > 99 ? '99+' : unread}
                </span>
              ) : null}
            </Link>
          ))}
          <div className="nav-drawer-actions">{authControls}</div>
        </nav>

        <div className="spacer" />

        <div className="row nav-actions" style={{ gap: '0.45rem', flexWrap: 'nowrap' }}>
          {authControls}
        </div>

        <button
          type="button"
          className="nav-burger"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
          aria-controls="site-nav"
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          ) : (
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          )}
        </button>
      </div>
    </header>
  );
}
