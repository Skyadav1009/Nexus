import React, { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Html5Qrcode } from 'html5-qrcode';
import { Award, Camera, CameraOff, CheckCircle2, QrCode, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import type { EventItem } from '../../types';

interface CheckInResult {
  ticketCode: string;
  eventTitle: string;
  alreadyCheckedIn: boolean;
  checkInMethod?: 'dynamic_qr' | 'ticket_code' | 'manual';
  certificateCode?: string;
  studentName: string;
  rollNo?: string;
  department?: string;
  timestamp: string;
}

export const QrCheckInPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const [events, setEvents] = useState<EventItem[]>([]);
  const [selectedEventId, setSelectedEventId] = useState(searchParams.get('eventId') || '');
  const [ticketCode, setTicketCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [history, setHistory] = useState<CheckInResult[]>([]);
  const [lastSuccess, setLastSuccess] = useState<CheckInResult | null>(null);

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScannedRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });

  useEffect(() => {
    api
      .get('/events/admin/mine')
      .then((res) => setEvents(res.data?.data?.events || []))
      .catch(() => {});

    return () => {
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, []);

  const performCheckIn = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const payload = trimmed.startsWith('NXQR2.')
        ? { qrToken: trimmed, eventId: selectedEventId || undefined }
        : { ticketCode: trimmed, eventId: selectedEventId || undefined };

      const res = await api.post('/registrations/checkin', payload);
      const data = res.data?.data;
      const entry: CheckInResult = {
        ticketCode: data.registration.ticketCode,
        eventTitle: data.eventTitle,
        alreadyCheckedIn: Boolean(data.alreadyCheckedIn),
        checkInMethod: data.checkInMethod,
        certificateCode: data.certificateCode || data.registration.certificateCode,
        studentName: data.student?.name || 'Student',
        rollNo: data.student?.rollNo,
        department: data.student?.department,
        timestamp: new Date().toLocaleTimeString(),
      };
      setLastSuccess(entry);
      setHistory((prev) => [entry, ...prev].slice(0, 15));
      setTicketCode('');
      toast.success(res.data?.message || 'Checked in!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Ticket verification failed.'));
    } finally {
      setSubmitting(false);
    }
  };

  const startCamera = async () => {
    setCameraError('');
    try {
      const scanner = new Html5Qrcode('nexus-qr-reader');
      scannerRef.current = scanner;
      await scanner.start(
        { facingMode: 'environment' },
        { fps: 8, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          const now = Date.now();
          if (
            lastScannedRef.current.code === decodedText &&
            now - lastScannedRef.current.at < 3500
          ) {
            return;
          }
          lastScannedRef.current = { code: decodedText, at: now };
          performCheckIn(decodedText);
        },
        () => {}
      );
      setCameraActive(true);
    } catch {
      setCameraError(
        'Camera access unavailable on this device. Paste a signed NXQR2 token or ticket code below.'
      );
      setCameraActive(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current && scannerRef.current.isScanning) {
      await scannerRef.current.stop().catch(() => {});
    }
    setCameraActive(false);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
          Dynamic QR Check-In &amp; Auto-Certificates
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Scan HMAC-signed expiring QR tokens (<span className="font-mono text-xs">NXQR2.…</span>) or enter ticket codes. Expired, tampered, duplicate, and cross-college passes are automatically blocked.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Scanner & Manual Entry */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div>
              <label htmlFor="checkin-event" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Scope to Event (Optional)
              </label>
              <select
                id="checkin-event"
                value={selectedEventId}
                onChange={(e) => setSelectedEventId(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="">Any of my campus events</option>
                {events.map((evt) => (
                  <option key={evt._id} value={evt._id}>
                    {evt.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Camera Container */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 overflow-hidden">
              <div id="nexus-qr-reader" className={cameraActive ? 'min-h-[260px]' : 'hidden'} />
              {!cameraActive && (
                <div className="py-12 px-6 text-center">
                  <QrCode className="mx-auto h-10 w-10 text-indigo-400" aria-hidden="true" />
                  <p className="mt-3 text-sm font-medium text-white">Camera QR Scanner</p>
                  <p className="mt-1 text-xs text-slate-400">
                    Point your phone or webcam at a student&apos;s signed dynamic QR pass.
                  </p>
                  {cameraError && (
                    <p className="mt-2 text-xs text-amber-400">{cameraError}</p>
                  )}
                  <button
                    type="button"
                    onClick={startCamera}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Camera className="h-4 w-4" />
                    Start Camera Scanner
                  </button>
                </div>
              )}
              {cameraActive && (
                <div className="p-3 bg-slate-900 flex justify-end">
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    Stop Camera
                  </button>
                </div>
              )}
            </div>

            {/* Signed Token or Manual Ticket Code Entry */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                performCheckIn(ticketCode);
              }}
              className="pt-2 space-y-2"
            >
              <label htmlFor="manual-ticket" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Signed QR Token (<span className="font-mono text-xs">NXQR2.…</span>) or Ticket Code
              </label>
              <div className="flex gap-2">
                <input
                  id="manual-ticket"
                  type="text"
                  value={ticketCode}
                  onChange={(e) => setTicketCode(e.target.value)}
                  placeholder="Paste NXQR2.... token or NX-4K8M2P9Q"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm font-mono text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  disabled={submitting || !ticketCode.trim()}
                  className="rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
                >
                  {submitting ? 'Verifying…' : 'Check In'}
                </button>
              </div>
            </form>
          </div>

          {lastSuccess && (
            <div
              role="status"
              className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 p-5 flex items-start gap-3"
            >
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                  {lastSuccess.alreadyCheckedIn ? 'Already Checked In (Duplicate Prevented)' : 'Verified & Checked In'}:{' '}
                  {lastSuccess.studentName}
                </p>
                <p className="mt-0.5 text-xs text-emerald-800 dark:text-emerald-300">
                  {lastSuccess.eventTitle} · Ticket{' '}
                  <span className="font-mono font-semibold">{lastSuccess.ticketCode}</span>
                  {lastSuccess.rollNo ? ` · ${lastSuccess.rollNo}` : ''}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800 dark:text-emerald-300">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    {lastSuccess.checkInMethod === 'dynamic_qr'
                      ? 'Verified via HMAC Dynamic QR'
                      : 'Verified via Ticket Code'}
                  </span>
                  {lastSuccess.certificateCode && (
                    <Link
                      to={`/verify/${encodeURIComponent(lastSuccess.certificateCode)}`}
                      className="inline-flex items-center gap-1 font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                    >
                      <Award className="h-3.5 w-3.5" aria-hidden="true" />
                      Certificate Issued: {lastSuccess.certificateCode}
                    </Link>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Session Log */}
        <aside className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Recent Door Check-Ins ({history.length})
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
            {history.length === 0 ? (
              <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
                Verified check-ins and auto-issued certificates during this session will appear here.
              </p>
            ) : (
              history.map((item, idx) => (
                <div key={`${item.ticketCode}-${idx}`} className="px-5 py-3.5 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.studentName}
                    </span>
                    <span className="text-xs text-slate-500 tabular-nums">{item.timestamp}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {item.eventTitle} · <span className="font-mono">{item.ticketCode}</span>
                  </p>
                  {item.certificateCode && (
                    <Link
                      to={`/verify/${encodeURIComponent(item.certificateCode)}`}
                      className="mt-1 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                    >
                      <Award className="h-3 w-3" aria-hidden="true" />
                      {item.certificateCode}
                    </Link>
                  )}
                </div>
              ))
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
