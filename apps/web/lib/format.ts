export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function timeAgo(iso: string | null | undefined): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days} d ago`;
  return formatDate(iso);
}

export function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}

export function formatMoney(cents: number, currency: string): string {
  return `${(cents / 100).toFixed(2)} ${currency}`;
}

export const PURPOSE_LABELS: Record<string, string> = {
  EXHIBITION: 'Exhibition',
  WEDDING: 'Wedding',
  FRIENDS: 'Friends',
  INDIVIDUAL: 'Individual',
  GROUP: 'Group',
  CUSTOM: 'Custom',
};

export function purposeLabel(purpose: string, customPurpose?: string | null): string {
  if (purpose === 'CUSTOM' && customPurpose?.trim()) return customPurpose.trim();
  return PURPOSE_LABELS[purpose] ?? purpose;
}

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function statusLabel(status: string): { text: string; tone: 'ok' | 'warn' | 'bad' | 'neutral' } {
  switch (status) {
    case 'READY':
      return { text: 'Ready', tone: 'ok' };
    case 'PENDING':
      return { text: 'Processing', tone: 'warn' };
    case 'FAILED':
      return { text: 'Failed', tone: 'bad' };
    case 'ACTIVE':
      return { text: 'Active', tone: 'ok' };
    case 'EXPIRED':
      return { text: 'Expired', tone: 'neutral' };
    case 'REVOKED':
      return { text: 'Revoked', tone: 'bad' };
    case 'SUCCEEDED':
      return { text: 'Paid', tone: 'ok' };
    default:
      return { text: status, tone: 'neutral' };
  }
}
