import type { AlbumDto } from '@gallery/contracts';
import Link from 'next/link';
import { purposeLabel, formatDate } from '@/lib/format';

export function AlbumCard({ album, href }: { album: AlbumDto; href: string }) {
  return (
    <Link href={href} className="album-card">
      <div className="album-cover">
        {album.coverThumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.coverThumbnailUrl} alt="" loading="lazy" />
        ) : (
          <span aria-hidden>{album.purpose.slice(0, 1)}</span>
        )}
      </div>
      <div className="album-body">
        <h3 className="album-title">{album.title}</h3>
        <div className="album-meta">
          <span className="badge">{purposeLabel(album.purpose)}</span>
          <span>{album.photoCount} photo{album.photoCount === 1 ? '' : 's'}</span>
          {album.ownerName ? <span>· {album.ownerName}</span> : null}
        </div>
        {album.tags.length > 0 ? (
          <div className="tag-list tag-list-compact" aria-label="Album tags">
            {album.tags.slice(0, 4).map((tag) => (
              <span key={tag} className="tag-chip tag-chip-display">
                {tag}
              </span>
            ))}
            {album.tags.length > 4 ? <span className="small muted">+{album.tags.length - 4}</span> : null}
          </div>
        ) : null}
        <span className="small muted">Updated {formatDate(album.updatedAt)}</span>
      </div>
    </Link>
  );
}
