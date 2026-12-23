import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { AuthProvider } from '@/components/AuthProvider';
import { Nav } from '@/components/Nav';

export const metadata: Metadata = {
  title: 'Aperture — photo gallery system',
  description:
    'Upload albums, generate thumbnails automatically, share by public, private or expiring link and read a usage report.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>
          <Nav />
          <main>{children}</main>
          <footer className="site-footer">
            <div className="shell">
              <span>Photo Gallery System · SWEG5107 Software Component Design</span>
              <span>Seven components · OpenAPI + AsyncAPI contracts · Docker</span>
            </div>
          </footer>
        </AuthProvider>
      </body>
    </html>
  );
}
