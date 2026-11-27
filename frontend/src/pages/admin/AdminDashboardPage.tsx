import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Code2, Copy, Plus, QrCode, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { EventItem, RecommendationEvalMetrics, TenantItem } from '../../types';
import { formatEventDate } from '../../utils/offlineTickets';

interface AdminStatsData {
  tenant?: TenantItem | null;
  summary: {
    totalEvents: number;
    totalRegistrations: number;
    totalViews: number;
    conversionRate: number;
    upcomingEvents: number;
    attendanceRate: number;
    attendedCount: number;
    waitlistedCount: number;
    pendingApprovals: number;
  };
  registrationsPerEvent: Array<{
    eventId: string;
    title: string;
    registered: number;
    attended: number;
    views: number;
    capacity: number;
  }>;
  registrationsPerDay: Array<{ date: string; registrations: number }>;
  categoryBreakdown: Array<{ category: string; events: number; registrations: number }>;
  recommendationMetrics?: RecommendationEvalMetrics;
}

export const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [stats, setStats] = useState<AdminStatsData | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([api.get('/admin/stats'), api.get('/events/admin/mine')])
      .then(([statsRes, evtsRes]) => {
        if (!active) return;
        setStats(statsRes.data?.data || null);
        setEvents((evtsRes.data?.data?.events || []).slice(0, 6));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const copyShareUrl = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/events/${slug}`);
      toast.success('Event link copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  const tenant = stats?.tenant;
  const evalMetrics = stats?.recommendationMetrics;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-8">
      {/* Header Row with Verified Multi-Tenant Branding */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p
            className="text-xs font-semibold"
            style={tenant?.branding?.primaryColor ? { color: tenant.branding.primaryColor } : undefined}
          >
            <span className="font-mono">{tenant?.branding?.badgeText || 'CAMPUS'}</span>
            {' · '}
            {tenant?.name || user?.college}
            {' · '}
            Tenant-Isolated Workspace
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Event Analytics &amp; Intelligence
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            to="/developer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Code2 className="h-4 w-4" aria-hidden="true" />
            Developer API
          </Link>
          <Link
            to="/admin/checkin"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <QrCode className="h-4 w-4" aria-hidden="true" />
            QR Check-In
          </Link>
          <Link
            to="/admin/events/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Event
          </Link>
        </div>
      </div>

      {/* Pending Approval Warning */}
      {user?.role === 'admin' && !user.isApproved && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 text-sm text-amber-900 dark:text-amber-200"
        >
          Your organizer account is currently pending Super Admin approval. You can inspect the
          workspace, and publishing new events will unlock as soon as an administrator approves your
          account.
        </div>
      )}

      {/* 5-Metric KPI Grid (Events, Views, Registrations & Conversion, Attendance Rate) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Total Events',
            value: stats?.summary.totalEvents ?? 0,
            sub: `${stats?.summary.upcomingEvents ?? 0} upcoming published`,
          },
          {
            label: 'Event Page Views',
            value: stats?.summary.totalViews ?? 0,
            sub: `${stats?.summary.conversionRate ?? 0}% view-to-reg conversion`,
          },
          {
            label: 'Total Registrations',
            value: stats?.summary.totalRegistrations ?? 0,
            sub: `${stats?.summary.waitlistedCount ?? 0} on waitlist`,
          },
          {
            label: 'Attendance Rate',
            value: `${stats?.summary.attendanceRate ?? 0}%`,
            sub: `${stats?.summary.attendedCount ?? 0} verified check-ins`,
          },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              {loading ? '—' : kpi.value}
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {kpi.sub}
            </p>
          </div>
        ))}
      </section>

      {/* Recharts Analytics Row */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Registrations Over Time (Last 14 Days)
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily student sign-ups across your college workspace
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats?.registrationsPerDay || []}>
                <defs>
                  <linearGradient id="nexusRegGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={tenant?.branding?.primaryColor || '#4f46e5'} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={tenant?.branding?.primaryColor || '#4f46e5'} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #334155',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="registrations"
                  stroke={tenant?.branding?.primaryColor || '#4f46e5'}
                  strokeWidth={2}
                  fill="url(#nexusRegGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="mb-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Registrations by Category
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Active sign-ups grouped by event category
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats?.categoryBreakdown || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" opacity={0.4} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #334155',
                    backgroundColor: '#0f172a',
                    color: '#f8fafc',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="registrations"
                  fill={tenant?.branding?.primaryColor || '#6366f1'}
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Recommendation Engine Evaluation Panel */}
      {evalMetrics && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-5">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Recommendation Engine Evaluation
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {evalMetrics.modelLabel} · Evaluated on {evalMetrics.totalBehaviorEvents} consented behavior signals
              </p>
            </div>
            <Link
              to="/developer"
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Inspect Recommendations API →
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Precision@5', value: `${Math.round(evalMetrics.precisionAt5 * 100)}%` },
              { label: 'Recall@5', value: `${Math.round(evalMetrics.recallAt5 * 100)}%` },
              { label: 'NDCG@5', value: evalMetrics.ndcgAt5.toFixed(2) },
              { label: 'CTR', value: `${Math.round(evalMetrics.ctr * 100)}%` },
              { label: 'Reg Conversion', value: `${Math.round(evalMetrics.registrationConversion * 100)}%` },
              { label: 'Catalog Coverage', value: `${Math.round(evalMetrics.coverage * 100)}%` },
              { label: 'Category Diversity', value: `${Math.round(evalMetrics.diversity * 100)}%` },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5"
              >
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{m.label}</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {m.value}
                </p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Events Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Your Recent Events
          </h2>
          <Link
            to="/admin/events"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Manage all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-6 py-3">Event</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Seats</th>
                <th className="px-6 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {events.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-6 py-10 text-center text-slate-500">
                    No events created yet. Click &ldquo;Create Event&rdquo; to publish your first event.
                  </td>
                </tr>
              ) : (
                events.map((evt) => (
                  <tr
                    key={evt._id}
                    className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="px-6 py-3.5">
                      <Link
                        to={`/events/${evt.slug}`}
                        className="font-medium text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400"
                      >
                        {evt.title}
                      </Link>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {evt.category} · {evt.mode}
                        {evt.visibility === 'tenant_only' ? ' · Campus-Only' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatEventDate(evt.startDate)}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize">
                      <span
                        className={
                          evt.status === 'published'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : evt.status === 'cancelled'
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {evt.status}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {evt.registeredCount} / {evt.capacity}
                    </td>
                    <td className="px-6 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => copyShareUrl(evt.slug)}
                          className="text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Link
                        </button>
                        <Link
                          to={`/admin/events/${evt._id}/attendees`}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Attendees
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
