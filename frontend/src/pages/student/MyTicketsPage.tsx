import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Award,
  Calendar,
  Copy,
  MapPin,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Ticket,
  WifiOff,
  X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import type { RegistrationItem, RegistrationStatus } from '../../types';
import {
  formatEventDateTime,
  loadOfflineTickets,
  saveTicketsForOffline,
} from '../../utils/offlineTickets';

const STATUS_TABS: Array<{ key: 'all' | RegistrationStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'registered', label: 'Registered' },
  { key: 'waitlisted', label: 'Waitlisted' },
  { key: 'attended', label: 'Attended' },
  { key: 'cancelled', label: 'Cancelled' },
];

interface DynamicQrState {
  signedToken: string;
  qrDataUrl: string;
  expiresAt: string;
}

function statusLabelAndStyle(status: RegistrationStatus) {
  switch (status) {
    case 'registered':
      return { text: 'Confirmed', cls: 'text-emerald-700 dark:text-emerald-400' };
    case 'attended':
      return { text: 'Checked In', cls: 'text-indigo-700 dark:text-indigo-400' };
    case 'waitlisted':
      return { text: 'Waitlisted', cls: 'text-amber-700 dark:text-amber-400' };
    case 'cancelled':
      return { text: 'Cancelled', cls: 'text-slate-500 dark:text-slate-400' };
  }
}

export const MyTicketsPage: React.FC = () => {
  const { user } = useAuth();
  const isOnline = useOnlineStatus();
  const [registrations, setRegistrations] = useState<RegistrationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [fromCache, setFromCache] = useState(false);
  const [filter, setFilter] = useState<'all' | RegistrationStatus>('all');
  const [activeQrTicket, setActiveQrTicket] = useState<RegistrationItem | null>(null);
  const [dynamicQr, setDynamicQr] = useState<DynamicQrState | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    api
      .get('/registrations/me')
      .then((res) => {
        if (!active) return;
        const list = (res.data?.data?.registrations || []) as RegistrationItem[];
        setRegistrations(list);
        saveTicketsForOffline(user._id, list);
        setFromCache(false);
      })
      .catch(() => {
        if (!active) return;
        const cached = loadOfflineTickets(user._id);
        setRegistrations(cached);
        setFromCache(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user]);

  const fetchDynamicQr = useCallback(async (regId: string) => {
    setQrLoading(true);
    try {
      const res = await api.get(`/registrations/${regId}/dynamic-qr`);
      const data = res.data?.data;
      if (data?.signedToken && data?.qrDataUrl && data?.expiresAt) {
        setDynamicQr({
          signedToken: data.signedToken,
          qrDataUrl: data.qrDataUrl,
          expiresAt: data.expiresAt,
        });
      }
    } catch {
      setDynamicQr(null);
    } finally {
      setQrLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!activeQrTicket) {
      setDynamicQr(null);
      setSecondsLeft(0);
      return;
    }
    if (isOnline) {
      fetchDynamicQr(activeQrTicket._id);
    } else {
      setDynamicQr(null);
    }
  }, [activeQrTicket, isOnline, fetchDynamicQr]);

  useEffect(() => {
    if (!dynamicQr?.expiresAt) {
      setSecondsLeft(0);
      return;
    }
    const updateRemaining = () => {
      const diff = Math.max(0, Math.floor((new Date(dynamicQr.expiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateRemaining();
    const timer = window.setInterval(updateRemaining, 1000);
    return () => window.clearInterval(timer);
  }, [dynamicQr]);

  const handleCopyToken = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      toast.success('Signed dynamic QR token copied.');
    } catch {
      toast.error('Copy failed.');
    }
  };

  const handleCancel = async (regId: string) => {
    setCancellingId(regId);
    try {
      await api.delete(`/registrations/${regId}`);
      setRegistrations((prev) => {
        const next = prev.map((r) => (r._id === regId ? { ...r, status: 'cancelled' as const } : r));
        if (user) saveTicketsForOffline(user._id, next);
        return next;
      });
      setConfirmCancelId(null);
      toast.success('Registration cancelled.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to cancel registration.'));
    } finally {
      setCancellingId(null);
    }
  };

  const visible =
    filter === 'all' ? registrations : registrations.filter((r) => r.status === filter);

  const formatCountdown = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const rem = secs % 60;
    return `${mins}:${rem.toString().padStart(2, '0')}`;
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            My Registrations &amp; Tickets
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Signed expiring QR passes refresh live when online and fall back to cached passes offline.
          </p>
        </div>

        {(fromCache || !isOnline) && (
          <div className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
            <WifiOff className="h-4 w-4" aria-hidden="true" />
            Viewing offline cached tickets
          </div>
        )}
      </div>

      {/* Filter Tabs */}
      <div role="tablist" aria-label="Filter tickets by status" className="mt-6 flex flex-wrap items-center gap-2">
        {STATUS_TABS.map((tab) => {
          const active = filter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(tab.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-52 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <Ticket className="mx-auto h-9 w-9 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
            No tickets in this view
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Explore upcoming campus events to reserve your seat and generate a QR ticket.
          </p>
          <Link
            to="/events"
            className="mt-5 inline-flex rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
          >
            Browse Events
          </Link>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {visible.map((reg) => {
            const evt = reg.eventDetails;
            const statusMeta = statusLabelAndStyle(reg.status);
            const canCancel = reg.status === 'registered' || reg.status === 'waitlisted';

            return (
              <article
                key={reg._id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row gap-5"
              >
                {/* QR Box */}
                <div className="sm:w-32 shrink-0 flex flex-col items-center justify-center rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200/80 dark:border-slate-800 p-3">
                  {reg.qrDataUrl ? (
                    <button
                      type="button"
                      onClick={() => setActiveQrTicket(reg)}
                      aria-label={`Expand QR code for ${evt?.title || 'event'}`}
                      className="focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded"
                    >
                      <img
                        src={reg.qrDataUrl}
                        alt={`QR pass ${reg.ticketCode}`}
                        className="h-24 w-24 rounded bg-white p-1"
                      />
                    </button>
                  ) : (
                    <QrCode className="h-16 w-16 text-slate-400" />
                  )}
                  <span className="mt-2 font-mono text-[11px] font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
                    {reg.ticketCode}
                  </span>
                </div>

                {/* Ticket Details */}
                <div className="flex-1 min-w-0 flex flex-col">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">
                      {evt?.category || 'Event'} · {evt?.mode || 'Campus'}
                    </span>
                    <span className={`font-semibold ${statusMeta.cls}`}>{statusMeta.text}</span>
                  </div>

                  {evt ? (
                    <Link
                      to={`/events/${evt.slug}`}
                      className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 line-clamp-2"
                    >
                      {evt.title}
                    </Link>
                  ) : (
                    <h3 className="mt-1.5 font-display text-lg font-semibold text-slate-900 dark:text-white">
                      Campus Event
                    </h3>
                  )}

                  {evt && (
                    <div className="mt-2 space-y-1 text-xs text-slate-600 dark:text-slate-400">
                      <p className="flex items-center gap-1.5 tabular-nums">
                        <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {formatEventDateTime(evt.startDate)}
                      </p>
                      <p className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{evt.venue}</span>
                      </p>
                    </div>
                  )}

                  <div className="mt-auto pt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveQrTicket(reg)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                    >
                      Show Full QR
                    </button>

                    {reg.status === 'attended' && reg.certificateCode && (
                      <Link
                        to={`/verify/${encodeURIComponent(reg.certificateCode)}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white transition-colors"
                      >
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        Verify Certificate
                      </Link>
                    )}

                    {canCancel && (
                      confirmCancelId === reg._id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={cancellingId === reg._id}
                            onClick={() => handleCancel(reg._id)}
                            className="rounded-lg bg-rose-600 hover:bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            {cancellingId === reg._id ? 'Cancelling…' : 'Confirm Cancel'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmCancelId(null)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                          >
                            Keep
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmCancelId(reg._id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                        >
                          Cancel Seat
                        </button>
                      )
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Fullscreen Signed Dynamic QR Lightbox for Fast Door Scanning */}
      {activeQrTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="qr-dialog-title"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 text-center shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {dynamicQr ? 'HMAC-Signed Dynamic QR Pass' : 'Nexus Event Entry Pass'}
              </span>
              <button
                type="button"
                onClick={() => setActiveQrTicket(null)}
                aria-label="Close QR ticket"
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <h2 id="qr-dialog-title" className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {activeQrTicket.eventDetails?.title}
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {user?.name} · {user?.rollNo || user?.department}
            </p>
            <div className="my-4 inline-block rounded-xl bg-white p-4 border border-slate-200">
              {qrLoading ? (
                <div className="h-52 w-52 flex items-center justify-center text-xs text-slate-500">
                  Signing dynamic pass…
                </div>
              ) : (
                <img
                  src={dynamicQr?.qrDataUrl || activeQrTicket.qrDataUrl}
                  alt={`Full QR code ${activeQrTicket.ticketCode}`}
                  className="h-52 w-52"
                />
              )}
            </div>
            <p className="font-mono text-base font-bold tracking-wider text-slate-900 dark:text-white tabular-nums">
              {activeQrTicket.ticketCode}
            </p>

            {dynamicQr && (
              <div className="mt-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-left space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {secondsLeft > 0 ? 'Signed token expires in' : 'Token expired'}
                  </span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      secondsLeft > 30
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {formatCountdown(secondsLeft)}
                  </span>
                </div>
                <p className="font-mono text-[11px] text-slate-600 dark:text-slate-400 truncate">
                  {dynamicQr.signedToken}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleCopyToken(dynamicQr.signedToken)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Signed Token
                  </button>
                  <button
                    type="button"
                    disabled={qrLoading}
                    onClick={() => fetchDynamicQr(activeQrTicket._id)}
                    className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${qrLoading ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>
              </div>
            )}

            <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
              Present this code to the organizer at {activeQrTicket.eventDetails?.venue}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
