import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Calendar, EyeOff, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import type { EventItem } from '../types';
import { formatEventDateTime } from '../utils/offlineTickets';

interface EventCardProps {
  event: EventItem;
  reason?: string;
  onDismiss?: (eventId: string) => void;
  onBookmarkChange?: (eventId: string, bookmarked: boolean) => void;
}

export const EventCard: React.FC<EventCardProps> = ({
  event,
  reason,
  onDismiss,
  onBookmarkChange,
}) => {
  const { user, setUser } = useAuth();
  const [imgError, setImgError] = useState(false);
  const [bookmarkBusy, setBookmarkBusy] = useState(false);
  const [dismissBusy, setDismissBusy] = useState(false);

  const isBookmarked = Boolean(user?.bookmarks?.includes(event._id));
  const seatsLeft = Math.max(0, event.capacity - event.registeredCount);
  const fillPercent =
    event.capacity > 0 ? Math.min(100, Math.round((event.registeredCount / event.capacity) * 100)) : 0;

  const handleToggleBookmark = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user || bookmarkBusy) return;
    setBookmarkBusy(true);
    try {
      const res = await api.post(`/events/${event._id}/bookmark`);
      const nextBookmarked = Boolean(res.data?.data?.bookmarked);
      const nextList = (res.data?.data?.bookmarks || []) as string[];
      setUser({ ...user, bookmarks: nextList });
      onBookmarkChange?.(event._id, nextBookmarked);
      toast.success(nextBookmarked ? 'Saved to bookmarks.' : 'Removed from bookmarks.');
    } catch {
      toast.error('Could not update bookmark.');
    } finally {
      setBookmarkBusy(false);
    }
  };

  const handleDismiss = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user || !onDismiss || dismissBusy) return;
    setDismissBusy(true);
    try {
      await api.post(`/events/${event._id}/dismiss`);
      onDismiss(event._id);
      toast.success('Hidden from recommendations.');
    } catch {
      toast.error('Could not dismiss recommendation.');
    } finally {
      setDismissBusy(false);
    }
  };

  return (
    <article className="group flex flex-col overflow-hidden rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 transition-colors hover:border-indigo-300 dark:hover:border-indigo-700">
      <div className="relative">
        <Link
          to={`/events/${event.slug}`}
          className="block relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800"
        >
          {event.poster?.url && !imgError ? (
            <img
              src={event.poster.url}
              alt={event.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-indigo-900 via-slate-900 to-violet-950 flex flex-col items-center justify-center p-6 text-center">
              <Calendar className="h-8 w-8 text-indigo-300 mb-2" aria-hidden="true" />
              <span className="font-display text-sm font-semibold text-white line-clamp-2">
                {event.title}
              </span>
            </div>
          )}
        </Link>

        {/* Compact top-right icon controls for signed-in users */}
        {user && (
          <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
            {onDismiss && (
              <button
                type="button"
                disabled={dismissBusy}
                onClick={handleDismiss}
                title="Hide from recommendations"
                aria-label={`Hide ${event.title} from recommendations`}
                className="p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400 shadow-sm border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-sm transition-colors"
              >
                <EyeOff className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              disabled={bookmarkBusy}
              onClick={handleToggleBookmark}
              title={isBookmarked ? 'Remove bookmark' : 'Bookmark event'}
              aria-label={isBookmarked ? `Remove bookmark for ${event.title}` : `Bookmark ${event.title}`}
              aria-pressed={isBookmarked}
              className={`p-1.5 rounded-lg bg-white/90 dark:bg-slate-900/90 shadow-sm border border-slate-200/80 dark:border-slate-700/80 backdrop-blur-sm transition-colors ${
                isBookmarked
                  ? 'text-indigo-600 dark:text-indigo-400'
                  : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600 dark:hover:text-indigo-400'
              }`}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isBookmarked ? 'fill-current' : ''}`} />
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-5">
        {/* Clean unboxed metadata kicker (zero-pill discipline) */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-medium text-indigo-600 dark:text-indigo-400">
          {event.tenantBadge && (
            <>
              <span
                className="font-mono font-semibold"
                style={event.tenantColor ? { color: event.tenantColor } : undefined}
              >
                {event.tenantBadge}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
            </>
          )}
          <span>{event.category}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-slate-500 dark:text-slate-400">{event.mode}</span>
          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
          <span className="text-slate-500 dark:text-slate-400 tabular-nums">
            {event.isPaid && event.fee > 0 ? `₹${event.fee}` : 'Free'}
          </span>
        </div>

        <Link to={`/events/${event.slug}`} className="mt-2 block">
          <h3 className="font-display text-lg font-semibold leading-snug text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2">
            {event.title}
          </h3>
        </Link>

        {reason && (
          <p className="mt-1.5 text-xs font-medium text-violet-700 dark:text-violet-300 line-clamp-1">
            {reason}
          </p>
        )}

        <div className="mt-3 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
          <p className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="tabular-nums">{formatEventDateTime(event.startDate)}</span>
          </p>
          <p className="flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
            <span className="truncate">{event.venue}</span>
          </p>
        </div>

        <div className="mt-auto pt-4">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums mb-1.5">
            <span>
              {seatsLeft === 0 ? 'Waitlist open' : `${seatsLeft} of ${event.capacity} seats left`}
            </span>
            <span>{fillPercent}% filled</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className={`h-full rounded-full transition-all ${
                seatsLeft === 0 ? 'bg-amber-500' : 'bg-indigo-600 dark:bg-indigo-500'
              }`}
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        </div>
      </div>
    </article>
  );
};
