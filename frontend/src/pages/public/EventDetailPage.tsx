import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  CalendarPlus,
  Check,
  Clock,
  Copy,
  Mail,
  MapPin,
  Megaphone,
  Share2,
  Ticket,
  Users,
  Video,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type { AnnouncementItem, EventItem, RegistrationItem } from '../../types';
import { formatEventDateTime, getCountdownParts } from '../../utils/offlineTickets';

export const EventDetailPage: React.FC = () => {
  const { slug } = useParams<{ slug: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [waitlistCount, setWaitlistCount] = useState(0);
  const [myReg, setMyReg] = useState<RegistrationItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  // Registration modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [answers, setAnswers] = useState<Record<string, string | boolean | number>>({});
  const [submitting, setSubmitting] = useState(false);

  // Live countdown tick
  const [countdown, setCountdown] = useState({
    expired: false,
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
  });

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    api
      .get(`/events/slug/${slug}`)
      .then((res) => {
        if (!active) return;
        const evt = res.data?.data?.event as EventItem;
        setEvent(evt);
        setAnnouncements(res.data?.data?.announcements || []);
        setWaitlistCount(res.data?.data?.waitlistCount || 0);
        setCountdown(getCountdownParts(evt.startDate));
      })
      .catch(() => {
        if (active) setEvent(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

  useEffect(() => {
    if (!user || user.role !== 'student' || !event) {
      setMyReg(null);
      return;
    }
    api
      .get('/registrations/me')
      .then((res) => {
        const list = (res.data?.data?.registrations || []) as RegistrationItem[];
        const found = list.find((r) => r.event === event._id && r.status !== 'cancelled');
        setMyReg(found || null);
      })
      .catch(() => {});
  }, [user, event]);

  useEffect(() => {
    if (!event) return;
    const timer = window.setInterval(() => {
      setCountdown(getCountdownParts(event.startDate));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [event]);

  const shareUrl = event ? `${window.location.origin}/events/${event.slug}` : window.location.href;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      toast.success('Shareable event link copied.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Could not copy link.');
    }
  };

  const handleWhatsAppShare = () => {
    if (!event) return;
    const text = encodeURIComponent(
      `${event.title} — ${formatEventDateTime(event.startDate)} at ${event.venue}. Register on Nexus Events: ${shareUrl}`
    );
    window.location.href = `https://wa.me/?text=${text}`;
  };

  const handleEmailShare = () => {
    if (!event) return;
    const subject = encodeURIComponent(`Invitation: ${event.title}`);
    const body = encodeURIComponent(
      `Check out ${event.title} hosted by ${event.organizerName}.\nDate: ${formatEventDateTime(
        event.startDate
      )}\nVenue: ${event.venue}\n\nRegister directly here:\n${shareUrl}`
    );
    window.location.href = `mailto:?subject=${subject}&body=${body}`;
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!event) return;
    if (!user) {
      navigate('/login', { state: { from: `/events/${event.slug}` } });
      return;
    }

    // Validate required custom fields on client before sending
    for (const field of event.customFields || []) {
      if (field.required) {
        const val = answers[field.label];
        if (val === undefined || val === null || String(val).trim() === '') {
          toast.error(`Please fill in "${field.label}".`);
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await api.post(`/events/${event._id}/register`, { answers });
      const createdReg = res.data?.data?.registration as RegistrationItem;
      setMyReg(createdReg);
      setModalOpen(false);
      toast.success(res.data?.message || 'Registration confirmed!');
      // Refresh event counts
      const refreshed = await api.get(`/events/slug/${event.slug}`);
      if (refreshed.data?.data?.event) {
        setEvent(refreshed.data.data.event);
        setWaitlistCount(refreshed.data.data.waitlistCount || 0);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Registration failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 animate-pulse space-y-6">
        <div className="h-6 w-32 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="aspect-[16/9] max-h-[420px] w-full rounded-2xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-8 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (!event) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Event not found
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          This shareable event link may have expired or been removed by the organizer.
        </p>
        <Link
          to="/events"
          className="mt-6 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
        >
          Browse All Events
        </Link>
      </div>
    );
  }

  const seatsLeft = Math.max(0, event.capacity - event.registeredCount);
  const fillPercent = event.capacity > 0 ? Math.min(100, Math.round((event.registeredCount / event.capacity) * 100)) : 0;
  const deadlinePassed = Date.now() > new Date(event.registrationDeadline).getTime();
  const isClosed = event.status !== 'published' || deadlinePassed;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      <Link
        to="/events"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 mb-6"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Back to Events
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Main Content */}
        <div className="lg:col-span-8 space-y-8">
          <div className="overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900 aspect-[16/9]">
            {event.poster?.url ? (
              <img
                src={event.poster.url}
                alt={event.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full bg-gradient-to-br from-indigo-900 via-slate-900 to-violet-950 flex items-center justify-center p-8 text-center">
                <span className="font-display text-2xl font-bold text-white">{event.title}</span>
              </div>
            )}
          </div>

          <div>
            {/* Clean unboxed metadata kicker */}
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
              <span>{event.category}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-600 dark:text-slate-400">{event.mode}</span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-600 dark:text-slate-400">
                Hosted by {event.organizerName}
              </span>
              <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
              <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                {event.viewsCount} views
              </span>
            </div>

            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-slate-900 dark:text-white leading-tight [text-wrap:balance]">
              {event.title}
            </h1>

            <p className="mt-4 text-base text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {event.description}
            </p>

            {event.tags.length > 0 && (
              <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">
                Topics: {event.tags.map((t) => `#${t}`).join('  ·  ')}
              </p>
            )}
          </div>

          {/* Schedule & Venue Breakdown */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="flex items-start gap-3">
              <Calendar className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Event Schedule</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatEventDateTime(event.startDate)}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  Ends {formatEventDateTime(event.endDate)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <MapPin className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Location & Mode</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {event.venue}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{event.mode} session</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Registration Deadline
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                  {formatEventDateTime(event.registrationDeadline)}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Mail className="h-5 w-5 text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Organizer Contact
                </p>
                <p className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white">
                  {event.contactEmail}
                </p>
                {event.contactPhone && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {event.contactPhone}
                  </p>
                )}
              </div>
            </div>

            {event.meetingLink && (
              <div className="sm:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-sm">
                <Video className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="text-slate-600 dark:text-slate-400">Online Stream Link:</span>
                <a
                  href={event.meetingLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline truncate"
                >
                  {event.meetingLink}
                </a>
              </div>
            )}
          </div>

          {/* Organizer Announcements */}
          <section className="space-y-3">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Megaphone className="h-5 w-5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
              Event Announcements
            </h2>
            {announcements.length === 0 ? (
              <p className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-sm text-slate-500 dark:text-slate-400">
                No announcements posted yet. Registered students receive instant updates here and via push notifications.
              </p>
            ) : (
              <div className="space-y-3">
                {announcements.map((ann) => (
                  <div
                    key={ann._id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                        {ann.title}
                      </h3>
                      <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                        {formatEventDateTime(ann.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {ann.message}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sticky Registration & Share Rail */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            {/* Countdown */}
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {countdown.expired ? 'Event Status' : 'Starts In'}
              </p>
              {countdown.expired ? (
                <p className="mt-1 font-display text-lg font-semibold text-slate-900 dark:text-white">
                  Event in progress or concluded
                </p>
              ) : (
                <div className="mt-2 grid grid-cols-4 gap-2 text-center">
                  {[
                    { label: 'Days', val: countdown.days },
                    { label: 'Hrs', val: countdown.hours },
                    { label: 'Min', val: countdown.minutes },
                    { label: 'Sec', val: countdown.seconds },
                  ].map((unit) => (
                    <div
                      key={unit.label}
                      className="rounded-lg bg-slate-50 dark:bg-slate-800/70 py-2 px-1"
                    >
                      <p className="font-mono text-lg font-semibold text-slate-900 dark:text-white tabular-nums">
                        {String(unit.val).padStart(2, '0')}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{unit.label}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Fee & Seats Progress */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">Entry Fee</span>
                <span className="font-display text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {event.isPaid && event.fee > 0 ? `₹${event.fee}` : 'Free'}
                </span>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums mb-1.5">
                  <span className="flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {event.registeredCount} / {event.capacity} registered
                  </span>
                  <span>{seatsLeft === 0 ? 'Full' : `${seatsLeft} left`}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      seatsLeft === 0 ? 'bg-amber-500' : 'bg-indigo-600'
                    }`}
                    style={{ width: `${fillPercent}%` }}
                  />
                </div>
                {waitlistCount > 0 && (
                  <p className="mt-1.5 text-xs text-amber-700 dark:text-amber-400 tabular-nums">
                    {waitlistCount} student{waitlistCount === 1 ? '' : 's'} currently on waitlist
                  </p>
                )}
              </div>
            </div>

            {/* Primary Registration Action */}
            <div className="pt-2">
              {myReg ? (
                <div className="space-y-3">
                  <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3.5 text-sm">
                    <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                      Status: {myReg.status === 'waitlisted' ? 'On Waitlist' : myReg.status === 'attended' ? 'Checked In' : 'Registered'}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-emerald-700 dark:text-emerald-400 tabular-nums">
                      Ticket: {myReg.ticketCode}
                    </p>
                  </div>
                  <Link
                    to="/student/tickets"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2.5 px-4 text-sm font-semibold text-white transition-colors"
                  >
                    <Ticket className="h-4 w-4" aria-hidden="true" />
                    View QR Ticket
                  </Link>
                </div>
              ) : isClosed ? (
                <button
                  type="button"
                  disabled
                  className="w-full rounded-lg bg-slate-200 dark:bg-slate-800 py-2.5 px-4 text-sm font-semibold text-slate-500 dark:text-slate-400 cursor-not-allowed"
                >
                  {event.status === 'cancelled'
                    ? 'Event Cancelled'
                    : event.status === 'completed'
                    ? 'Event Completed'
                    : 'Registration Closed'}
                </button>
              ) : user && user.role !== 'student' ? (
                <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-2">
                  Signed in as {user.role}. Student accounts can register directly from this page.
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      navigate('/login', { state: { from: `/events/${event.slug}` } });
                    } else {
                      setModalOpen(true);
                    }
                  }}
                  className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-3 px-4 text-sm font-semibold text-white transition-colors"
                >
                  {seatsLeft === 0 ? 'Join Waitlist' : 'Register Now'}
                </button>
              )}
            </div>

            {/* Add to Calendar (.ics) & Share Buttons */}
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <a
                href={`/api/events/${event.slug}/ics`}
                download={`${event.slug}.ics`}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 py-2 px-3 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                Add to Calendar (.ics)
              </a>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 py-2 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={handleWhatsAppShare}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 py-2 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  WhatsApp
                </button>
                <button
                  type="button"
                  onClick={handleEmailShare}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 py-2 px-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <Mail className="h-3.5 w-3.5" />
                  Email
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Registration Modal with Custom Fields */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="reg-modal-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="reg-modal-title" className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  {seatsLeft === 0 ? 'Join Event Waitlist' : 'Confirm Event Registration'}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {event.title} · {formatEventDateTime(event.startDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Close registration modal"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleRegisterSubmit} className="mt-5 space-y-4">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p>
                  <span className="font-semibold text-slate-900 dark:text-white">Attendee:</span>{' '}
                  {user?.name} ({user?.email})
                </p>
                <p>
                  <span className="font-semibold text-slate-900 dark:text-white">College / Dept:</span>{' '}
                  {user?.college} · {user?.department} {user?.rollNo ? `· ${user.rollNo}` : ''}
                </p>
              </div>

              {(event.customFields || []).map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <label
                    htmlFor={`cf-${field.id}`}
                    className="block text-sm font-medium text-slate-700 dark:text-slate-200"
                  >
                    {field.label}
                    {field.required && <span className="text-rose-500 ml-1">*</span>}
                  </label>

                  {field.type === 'select' ? (
                    <select
                      id={`cf-${field.id}`}
                      required={field.required}
                      value={String(answers[field.label] || '')}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [field.label]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    >
                      <option value="">Select an option…</option>
                      {(field.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : field.type === 'textarea' ? (
                    <textarea
                      id={`cf-${field.id}`}
                      rows={3}
                      required={field.required}
                      value={String(answers[field.label] || '')}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [field.label]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  ) : field.type === 'checkbox' ? (
                    <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                      <input
                        id={`cf-${field.id}`}
                        type="checkbox"
                        checked={Boolean(answers[field.label])}
                        onChange={(e) =>
                          setAnswers((prev) => ({ ...prev, [field.label]: e.target.checked }))
                        }
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      Yes
                    </label>
                  ) : (
                    <input
                      id={`cf-${field.id}`}
                      type={field.type === 'number' ? 'number' : 'text'}
                      required={field.required}
                      value={String(answers[field.label] || '')}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [field.label]: e.target.value }))
                      }
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
                    />
                  )}
                </div>
              ))}

              <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2 text-sm font-semibold text-white transition-colors"
                >
                  {submitting
                    ? 'Submitting…'
                    : seatsLeft === 0
                    ? 'Confirm Waitlist'
                    : 'Complete Registration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
