import React, { useEffect, useState } from 'react';
import { Megaphone, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import type { AnnouncementItem, EventItem } from '../../types';
import { formatEventDateTime } from '../../utils/offlineTickets';

export const AnnouncementsPage: React.FC = () => {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [eventId, setEventId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const loadData = async () => {
    try {
      const [evtsRes, annRes] = await Promise.all([
        api.get('/events/admin/mine'),
        api.get('/announcements/mine'),
      ]);
      const evts = (evtsRes.data?.data?.events || []) as EventItem[];
      setEvents(evts);
      if (evts.length > 0 && !eventId) setEventId(evts[0]._id);
      setAnnouncements(annRes.data?.data?.announcements || []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!eventId) {
      toast.error('Please choose an event.');
      return;
    }
    setSending(true);
    try {
      const res = await api.post(`/events/${eventId}/announcements`, {
        title: title.trim(),
        message: message.trim(),
      });
      toast.success(res.data?.message || 'Announcement sent.');
      setTitle('');
      setMessage('');
      loadData();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not post announcement.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Event Announcements
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Broadcast schedule changes, venue instructions, or links directly to every registered
          student&apos;s inbox and PWA push notifications.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
            Compose Broadcast
          </h2>

          <div>
            <label htmlFor="ann-event" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Target Event
            </label>
            <select
              id="ann-event"
              value={eventId}
              onChange={(e) => setEventId(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100"
            >
              {events.map((evt) => (
                <option key={evt._id} value={evt._id}>
                  {evt.title} ({evt.registeredCount} registered)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="ann-title" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Headline
            </label>
            <input
              id="ann-title"
              type="text"
              required
              minLength={3}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Venue Room Shifted to Auditorium B"
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="ann-msg" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Message
            </label>
            <textarea
              id="ann-msg"
              rows={4}
              required
              minLength={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share clear details for registered students…"
              className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={sending || events.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 py-2.5 px-4 text-sm font-semibold text-white"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {sending ? 'Sending Broadcast…' : 'Send to All Registrants'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <Megaphone className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Sent Announcements ({announcements.length})
            </h2>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {announcements.length === 0 ? (
              <p className="p-8 text-center text-sm text-slate-500">
                No announcements posted yet.
              </p>
            ) : (
              announcements.map((a) => (
                <div key={a._id} className="p-5">
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {a.eventTitle}
                    </span>
                    <span className="tabular-nums">{formatEventDateTime(a.createdAt)}</span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                    {a.title}
                  </h3>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {a.message}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
