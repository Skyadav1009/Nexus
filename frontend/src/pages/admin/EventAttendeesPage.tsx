import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Download, QrCode, Search, XCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import type { EventItem, RegistrationItem, RegistrationStatus } from '../../types';

export const EventAttendeesPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [event, setEvent] = useState<EventItem | null>(null);
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    registered: 0,
    attended: 0,
    waitlisted: 0,
    cancelled: 0,
  });
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | RegistrationStatus>('all');
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const loadAttendees = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await api.get(`/events/${id}/registrations`, {
        params: { search: search.trim(), status, limit: 100 },
      });
      setEvent(res.data?.data?.event || null);
      setRegistrations(res.data?.data?.registrations || []);
      setSummary(
        res.data?.data?.summary || {
          total: 0,
          registered: 0,
          attended: 0,
          waitlisted: 0,
          cancelled: 0,
        }
      );
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load attendees.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAttendees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, status]);

  const toggleAttendance = async (reg: RegistrationItem) => {
    const nextStatus: RegistrationStatus =
      reg.status === 'attended' ? 'registered' : 'attended';
    try {
      await api.patch(`/registrations/${reg._id}/attendance`, { status: nextStatus });
      toast.success(
        nextStatus === 'attended'
          ? `${reg.studentDetails?.name || 'Attendee'} marked attended.`
          : 'Attendance mark reverted.'
      );
      loadAttendees();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update attendance.'));
    }
  };

  const cancelAttendee = async (regId: string) => {
    try {
      const res = await api.delete(`/registrations/${regId}`);
      toast.success(
        res.data?.data?.promotedStudentId
          ? 'Registration cancelled and next waitlisted student promoted.'
          : 'Registration cancelled.'
      );
      loadAttendees();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not cancel registration.'));
    }
  };

  const handleExportCsv = async () => {
    if (!id || !event) return;
    setExporting(true);
    try {
      const res = await api.get(`/events/${id}/registrations/export`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${event.slug}-attendees.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      toast.success('CSV roster exported.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'CSV export failed.'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-6">
      <div>
        <Link
          to="/admin/events"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 mb-3"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Manage Events
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              {event?.title || 'Event Roster'}
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              Capacity {event?.registeredCount ?? 0} / {event?.capacity ?? 0} · Waitlisted:{' '}
              {summary.waitlisted} · Checked-In: {summary.attended}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to={`/admin/checkin?eventId=${id}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <QrCode className="h-4 w-4" />
              Open QR Scanner
            </Link>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-xs font-semibold text-white"
            >
              <Download className="h-4 w-4" />
              {exporting ? 'Exporting…' : 'Export CSV'}
            </button>
          </div>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          { label: 'Confirmed', val: summary.registered },
          { label: 'Checked In', val: summary.attended },
          { label: 'Waitlisted', val: summary.waitlisted },
          { label: 'Cancelled', val: summary.cancelled },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {item.val}
            </p>
          </div>
        ))}
      </div>

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['all', 'registered', 'attended', 'waitlisted', 'cancelled'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatus(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize whitespace-nowrap ${
                status === st
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadAttendees();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, roll no, ticket code…"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Search
          </button>
        </form>
      </div>

      {/* Attendee Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">Student</th>
                <th className="px-4 py-3">Roll / Dept</th>
                <th className="px-4 py-3">Ticket Code</th>
                <th className="px-4 py-3">Custom Answers</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Loading attendees…
                  </td>
                </tr>
              ) : registrations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No attendees found for this filter.
                  </td>
                </tr>
              ) : (
                registrations.map((reg) => (
                  <tr key={reg._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-white">
                        {reg.studentDetails?.name || 'Student'}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {reg.studentDetails?.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <span className="font-mono">{reg.studentDetails?.rollNo || '—'}</span>
                      <span className="block text-slate-500 dark:text-slate-400">
                        {reg.studentDetails?.department} {reg.studentDetails?.year ? `· ${reg.studentDetails.year}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs font-semibold text-slate-800 dark:text-slate-200 tabular-nums whitespace-nowrap">
                      {reg.ticketCode}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300 max-w-xs">
                      {Object.keys(reg.answers || {}).length === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        Object.entries(reg.answers).map(([k, v]) => (
                          <div key={k} className="truncate">
                            <span className="font-medium">{k}:</span> {String(v)}
                          </div>
                        ))
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize whitespace-nowrap">
                      <span
                        className={
                          reg.status === 'attended'
                            ? 'text-indigo-600 dark:text-indigo-400'
                            : reg.status === 'registered'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : reg.status === 'waitlisted'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-slate-400'
                        }
                      >
                        {reg.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2.5 text-xs font-medium">
                        {(reg.status === 'registered' || reg.status === 'attended') && (
                          <button
                            type="button"
                            onClick={() => toggleAttendance(reg)}
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {reg.status === 'attended' ? 'Undo Check-In' : 'Mark Attended'}
                          </button>
                        )}
                        {reg.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => cancelAttendee(reg._id)}
                            className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 hover:underline"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Cancel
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
