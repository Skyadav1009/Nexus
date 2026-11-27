import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, Edit, Plus, Search, Trash2, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { TableRowSkeleton } from '../../components/Skeletons';
import type { EventItem, EventStatus } from '../../types';
import { formatEventDateTime } from '../../utils/offlineTickets';

const STATUS_FILTERS: Array<'all' | EventStatus> = [
  'all',
  'published',
  'draft',
  'completed',
  'cancelled',
];

export const ManageEventsPage: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | EventStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadEvents = async () => {
    setLoading(true);
    try {
      const res = await api.get('/events/admin/mine');
      setEvents(res.data?.data?.events || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load events.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  const changeStatus = async (eventId: string, status: EventStatus) => {
    try {
      await api.patch(`/events/${eventId}/status`, { status });
      setEvents((prev) => prev.map((e) => (e._id === eventId ? { ...e, status } : e)));
      toast.success(`Event marked as ${status}.`);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Status update failed.'));
    }
  };

  const deleteEvent = async (eventId: string) => {
    try {
      await api.delete(`/events/${eventId}`);
      setEvents((prev) => prev.filter((e) => e._id !== eventId));
      setConfirmDeleteId(null);
      toast.success('Event deleted.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not delete event.'));
    }
  };

  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/events/${slug}`);
      toast.success('Shareable event link copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  const visible = events.filter((e) => {
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        e.title.toLowerCase().includes(q) ||
        e.category.toLowerCase().includes(q) ||
        e.venue.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            Manage Events
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Publish drafts, share links, inspect rosters, or edit upcoming events.
          </p>
        </div>

        <Link
          to="/admin/events/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white whitespace-nowrap self-start sm:self-auto"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Create Event
        </Link>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap transition-colors ${
                statusFilter === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter your events…"
            aria-label="Filter your events"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Event</th>
                <th className="px-4 py-3">Schedule</th>
                <th className="px-4 py-3 text-right">Registered</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => <TableRowSkeleton key={i} cols={5} />)
              ) : visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-12 text-center text-slate-500">
                    No events match this filter.
                  </td>
                </tr>
              ) : (
                visible.map((evt) => (
                  <tr
                    key={evt._id}
                    className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-5 py-3.5 max-w-xs">
                      <Link
                        to={`/events/${evt.slug}`}
                        className="font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-1"
                      >
                        {evt.title}
                      </Link>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {evt.category} · {evt.venue}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap">
                      {formatEventDateTime(evt.startDate)}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-slate-700 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {evt.registeredCount} / {evt.capacity}
                      {(evt.stats?.waitlistedCount || 0) > 0 && (
                        <span className="block text-[11px] text-amber-600 dark:text-amber-400">
                          +{evt.stats?.waitlistedCount} waitlisted
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <select
                        aria-label={`Change status for ${evt.title}`}
                        value={evt.status}
                        onChange={(e) => changeStatus(evt._id, e.target.value as EventStatus)}
                        className="rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="completed">Completed</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5 text-xs font-medium">
                        <button
                          type="button"
                          onClick={() => copyLink(evt.slug)}
                          title="Copy shareable link"
                          className="text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400 inline-flex items-center gap-1"
                        >
                          <Copy className="h-3.5 w-3.5" />
                          Share
                        </button>
                        <Link
                          to={`/admin/events/${evt._id}/attendees`}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-1"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Attendees
                        </Link>
                        <Link
                          to={`/admin/events/${evt._id}/edit`}
                          className="text-slate-700 dark:text-slate-200 hover:text-indigo-600 inline-flex items-center gap-1"
                        >
                          <Edit className="h-3.5 w-3.5" />
                          Edit
                        </Link>
                        {confirmDeleteId === evt._id ? (
                          <span className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => deleteEvent(evt._id)}
                              className="rounded bg-rose-600 px-2 py-1 text-white"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1"
                            >
                              No
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(evt._id)}
                            aria-label={`Delete ${evt.title}`}
                            className="text-rose-600 dark:text-rose-400 hover:text-rose-700"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
