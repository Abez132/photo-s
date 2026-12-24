import type { AlbumDto } from '@gallery/contracts';
import Link from 'next/link';
import { purposeLabel, formatDate } from '@/lib/format';

export function AlbumCard({ album, href }: { album: AlbumDto; href: string }) {
  const purpose = purposeLabel(album.purpose, album.customPurpose);
  return (
    <Link href={href} className="album-card">
      <div className="album-cover">
        {album.coverThumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.coverThumbnailUrl} alt="" loading="lazy" />
        ) : (
          <span aria-hidden>{purpose.slice(0, 1)}</span>
        )}
        <span className="album-purpose">{purpose}</span>
        <span className="album-arrow" aria-hidden>
          →
        </span>
      </div>
      <div className="album-body">
        <h3 className="album-title">{album.title}</h3>
        <div className="album-meta">
          <span>{album.photoCount} photo{album.photoCount === 1 ? '' : 's'}</span>
          {album.ownerName ? (
            <>
              <span className="dot" aria-hidden>·</span>
              <span>{album.ownerName}</span>
            </>
          ) : null}
        </div>
        <span className="small muted">Updated {formatDate(album.updatedAt)}</span>
      </div>
    </Link>
  );
}
