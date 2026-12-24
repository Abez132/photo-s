'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AlbumPurpose, GalleryReportDto } from '@gallery/contracts';
import { useAuth } from '@/components/AuthProvider';
import { api, downloadFile } from '@/lib/api';
import { formatBytes, formatDateTime, purposeLabel } from '@/lib/format';

interface ReportOptions {
  albums: Array<{ id: string; title: string; purpose: AlbumPurpose; customPurpose: string | null }>;
}

const PURPOSES: Array<AlbumPurpose | 'ALL'> = ['ALL', 'EXHIBITION', 'WEDDING', 'FRIENDS', 'INDIVIDUAL', 'GROUP', 'CUSTOM'];

interface Filters {
  from: string;
  to: string;
  purpose: AlbumPurpose | 'ALL';
  albumId: string;
}

const EMPTY_FILTERS: Filters = { from: '', to: '', purpose: 'ALL', albumId: '' };

export default function ReportsPage() {
  const router = useRouter();
  const { user, loading } = useAuth();
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [report, setReport] = useState<GalleryReportDto | null>(null);
  const [options, setOptions] = useState<ReportOptions | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'xlsx' | null>(null);

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/reports');
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    api<ReportOptions>('report', '/reports/gallery/options')
      .then(setOptions)
      .catch(() => setOptions({ albums: [] }));
  }, [user]);

  const load = useCallback(async (next: Filters) => {
    setBusy(true);
    setError(null);
    try {
      const data = await api<GalleryReportDto>('report', '/reports/gallery', {
        query: {
          from: next.from || undefined,
          to: next.to || undefined,
          purpose: next.purpose === 'ALL' ? undefined : next.purpose,
          albumId: next.albumId || undefined,
        },
      });
      setReport(data);
      setApplied(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the report');
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    if (user) void load(EMPTY_FILTERS);
  }, [user, load]);

  async function exportReport(format: 'pdf' | 'xlsx') {
    setExporting(format);
    setError(null);
    try {
      await downloadFile(
        'report',
        '/reports/gallery/export',
        `gallery-report-${new Date().toISOString().slice(0, 10)}.${format}`,
        {
          format,
          from: applied.from || undefined,
          to: applied.to || undefined,
          purpose: applied.purpose === 'ALL' ? undefined : applied.purpose,
          albumId: applied.albumId || undefined,
        },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(null);
    }
  }

  const maxViews = useMemo(
    () => Math.max(1, ...(report?.byPurpose ?? []).map((row) => row.views)),
    [report],
  );
  const maxDay = useMemo(() => Math.max(1, ...(report?.byDay ?? []).map((row) => row.views + row.downloads)), [report]);

  if (loading || !user) {
    return (
      <div className="shell page">
        <div className="skeleton" style={{ height: 220 }} />
      </div>
    );
  }

  const activeAlbum = options?.albums.find((album) => album.id === applied.albumId);

  return (
    <div className="shell page">
      <div className="row-between">
        <div>
          <div className="eyebrow">Report management</div>
          <h1 style={{ marginBottom: 0 }}>Gallery report</h1>
          <p style={{ marginTop: '0.4rem' }}>
            Views, downloads and storage for the albums you own.
            {report ? ` Generated ${formatDateTime(report.generatedAt)}.` : ''}
          </p>
        </div>
        <div className="row" style={{ gap: '0.5rem' }}>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => exportReport('pdf')}
            disabled={exporting !== null || !report}
          >
            {exporting === 'pdf' ? 'Rendering…' : 'Export PDF'}
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => exportReport('xlsx')}
            disabled={exporting !== null || !report}
          >
            {exporting === 'xlsx' ? 'Rendering…' : 'Export Excel'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="alert alert-error" style={{ marginTop: '1rem' }}>
          {error}
        </div>
      ) : null}

      <form
        className="panel"
        style={{ marginTop: '1.4rem' }}
        onSubmit={(event) => {
          event.preventDefault();
          void load(filters);
        }}
      >
        <div className="form-grid">
          <div className="field">
            <label className="label" htmlFor="from">
              From
            </label>
            <input
              id="from"
              className="input"
              type="date"
              value={filters.from}
              onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="to">
              To
            </label>
            <input
              id="to"
              className="input"
              type="date"
              value={filters.to}
              onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="purpose">
              Purpose
            </label>
            <select
              id="purpose"
              className="select"
              value={filters.purpose}
              onChange={(event) => setFilters({ ...filters, purpose: event.target.value as Filters['purpose'] })}
            >
              {PURPOSES.map((purpose) => (
                <option key={purpose} value={purpose}>
                  {purpose === 'ALL' ? 'All purposes' : purposeLabel(purpose)}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="album">
              Album
            </label>
            <select
              id="album"
              className="select"
              value={filters.albumId}
              onChange={(event) => setFilters({ ...filters, albumId: event.target.value })}
            >
              <option value="">All my albums</option>
              {(options?.albums ?? []).map((album) => (
                <option key={album.id} value={album.id}>
                  {album.title}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="row" style={{ marginTop: '1rem' }}>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Building…' : 'Apply filters'}
          </button>
          <button
            type="button"
            className="btn btn-quiet"
            onClick={() => {
              setFilters(EMPTY_FILTERS);
              void load(EMPTY_FILTERS);
            }}
            disabled={busy}
          >
            Reset
          </button>
          <span className="small muted">
            Scope: {activeAlbum ? activeAlbum.title : 'all albums'}
            {applied.purpose !== 'ALL' ? ` · ${purposeLabel(applied.purpose)}` : ''}
            {applied.from || applied.to ? ` · ${applied.from || 'start'} → ${applied.to || 'today'}` : ''}
          </span>
        </div>
      </form>

      {report === null ? (
        <div className="skeleton" style={{ height: 360, marginTop: '1.4rem' }} />
      ) : (
        <>
          <div className="kpi-row" style={{ marginTop: '1.4rem' }}>
            <div className="kpi">
              <div className="kpi-label">Albums</div>
              <div className="kpi-value">{report.totals.albums}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Photos</div>
              <div className="kpi-value">{report.totals.photos}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Views</div>
              <div className="kpi-value">{report.totals.views}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Downloads</div>
              <div className="kpi-value">{report.totals.downloads}</div>
            </div>
            <div className="kpi">
              <div className="kpi-label">Storage</div>
              <div className="kpi-value">{formatBytes(report.totals.storageBytes)}</div>
            </div>
          </div>

          <div className="grid-2" style={{ marginTop: '1.4rem' }}>
            <section className="panel">
              <div className="panel-head">
                <h3>Views by purpose</h3>
                <span className="small muted">views (ink) · downloads (mint)</span>
              </div>
              {report.byPurpose.length === 0 ? (
                <p className="small muted" style={{ margin: 0 }}>
                  No activity in this range yet.
                </p>
              ) : (
                <div className="bars">
                  {report.byPurpose.map((row) => {
                    const views = Math.round((row.views / maxViews) * 100);
                    const downloads = Math.round((row.downloads / maxViews) * 100);
                    return (
                      <div key={`${row.purpose}:${row.customPurpose ?? ''}`} className="bar-row">
                        <span className="bar-label">{purposeLabel(row.purpose, row.customPurpose)}</span>
                        <span className="stack-sm" style={{ gap: 3 }}>
                          <span className="bar-track">
                            <span className="bar-fill" style={{ width: `${views}%` }} />
                          </span>
                          <span className="bar-track" style={{ height: 5 }}>
                            <span className="bar-fill alt" style={{ width: `${downloads}%` }} />
                          </span>
                        </span>
                        <span className="bar-value">
                          {row.views} / {row.downloads}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-head">
                <h3>Activity by day</h3>
                <span className="small muted">{report.byDay.length} day(s)</span>
              </div>
              {report.byDay.length === 0 ? (
                <p className="small muted" style={{ margin: 0 }}>
                  No events recorded in this range.
                </p>
              ) : (
                <div className="bars">
                  {report.byDay.slice(-10).map((row) => {
                    const total = row.views + row.downloads;
                    return (
                      <div key={row.day} className="bar-row">
                        <span className="bar-label">{row.day}</span>
                        <span className="bar-track">
                          <span className="bar-fill" style={{ width: `${Math.round((total / maxDay) * 100)}%` }} />
                        </span>
                        <span className="bar-value">
                          {row.views} / {row.downloads}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          <section className="panel" style={{ marginTop: '1.4rem', padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '1rem 1.25rem 0.4rem' }}>
              <div className="panel-head" style={{ marginBottom: 0 }}>
                <h3>Per album</h3>
                <span className="small muted">sorted by activity</span>
              </div>
            </div>
            {report.byAlbum.length === 0 ? (
              <p className="small muted" style={{ padding: '0.5rem 1.25rem 1.2rem' }}>
                Nothing matches these filters. <Link href="/dashboard">Back to albums</Link>
              </p>
            ) : (
              <table className="table">
                <thead>
                  <tr>
                    <th>Album</th>
                    <th>Purpose</th>
                    <th className="num">Photos</th>
                    <th className="num">Views</th>
                    <th className="num">Downloads</th>
                    <th className="num">Storage</th>
                  </tr>
                </thead>
                <tbody>
                  {report.byAlbum.map((row) => (
                    <tr key={row.albumId}>
                      <td>
                        <Link href={`/albums/${row.albumId}`}>{row.title}</Link>
                      </td>
                      <td className="small muted">{purposeLabel(row.purpose, row.customPurpose)}</td>
                      <td className="num">{row.photos}</td>
                      <td className="num">{row.views}</td>
                      <td className="num">{row.downloads}</td>
                      <td className="num">{formatBytes(row.storageBytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </>
      )}
    </div>
  );
}
