import { statusLabel } from '@/lib/format';

export function StatusBadge({ status }: { status: string }) {
  const { text, tone } = statusLabel(status);
  const className =
    tone === 'ok' ? 'badge badge-ok' : tone === 'warn' ? 'badge badge-warn' : tone === 'bad' ? 'badge badge-bad' : 'badge';
  return <span className={className}>{text}</span>;
}
