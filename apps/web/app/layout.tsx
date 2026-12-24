import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { Nav } from '@/components/Nav';

export const metadata: Metadata = {
  title: 'Aperture - photo gallery system',
  description:
    'Upload albums, generate thumbnails automatically, share by public, private or expiring link and read a usage report.',
};

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 3v6.5M20.2 8.2l-5.6 3.3M18.6 17.3l-5.6-3.3M12 21v-6.5M3.8 17.3l5.6-3.3M5.4 8.2l5.6 3.3" />
      </svg>
    </span>
  );
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="promo-banner">
          <div className="shell promo-inner">
            <span>
              <span className="promo-dot" aria-hidden />
              Custom album purposes, QR sharing and PDF reports are here.
            </span>
            <Link href="/register" className="promo-link">
              Start free →
            </Link>
          </div>
        </div>
        <AuthProvider>
          <Nav />
          <main>{children}</main>
          <footer className="site-footer">
            <div className="shell">
              <div className="footer-grid">
                <div>
                  <div className="footer-brand">
                    <BrandMark />
                    Aperture
                  </div>
                  <p className="footer-about">
                    A component-based photo gallery system for SWEG5107 Software Component Design.
                    Upload, organise by purpose, share by link or QR and read the gallery report.
                  </p>
                </div>
                <div className="footer-col">
                  <h4>Galleries</h4>
                  <ul>
                    <li><Link href="/">Browse public</Link></li>
                    <li><Link href="/dashboard">My albums</Link></li>
                    <li><Link href="/following">Following</Link></li>
                    <li><Link href="/albums/new">Create an album</Link></li>
                  </ul>
                </div>
                <div className="footer-col">
                  <h4>Account</h4>
                  <ul>
                    <li><Link href="/account">Profile and plan</Link></li>
                    <li><Link href="/reports">Reports</Link></li>
                    <li><Link href="/notifications">Notifications</Link></li>
                    <li><Link href="/login">Sign in</Link></li>
                  </ul>
                </div>
                <div className="footer-col">
                  <h4>System</h4>
                  <ul>
                    <li><Link href="/admin">Admin</Link></li>
                    <li><span className="mono">OpenAPI + AsyncAPI</span></li>
                    <li><span className="mono">7 components</span></li>
                    <li><span className="mono">Docker Compose</span></li>
                  </ul>
                </div>
              </div>
              <div className="footer-bottom">
                <span>Photo Gallery System · SWEG5107 Software Component Design</span>
                <span>Free tier: 10 albums · 500 photos each · Premium lifts both</span>
              </div>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
