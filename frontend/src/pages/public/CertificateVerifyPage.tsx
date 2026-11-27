import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Award, Building2, Calendar, CheckCircle2, Search, ShieldAlert } from 'lucide-react';
import { api, extractErrorMessage } from '../../api/client';
import type { CertificateItem } from '../../types';

export const CertificateVerifyPage: React.FC = () => {
  const { code: routeCode } = useParams<{ code?: string }>();
  const [inputCode, setInputCode] = useState(routeCode || '');
  const [certificate, setCertificate] = useState<CertificateItem | null>(null);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const runVerify = async (codeToCheck: string) => {
    const clean = codeToCheck.trim();
    if (!clean) return;
    setLoading(true);
    setErrorMsg('');
    setCertificate(null);
    setVerified(null);

    try {
      const res = await api.get(`/v1/certificates/${encodeURIComponent(clean)}/verify`);
      setCertificate(res.data?.data?.certificate || null);
      setVerified(Boolean(res.data?.data?.verified));
    } catch (err) {
      setErrorMsg(extractErrorMessage(err, 'Certificate could not be verified.'));
      setVerified(false);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (routeCode) {
      setInputCode(routeCode);
      runVerify(routeCode);
    }
  }, [routeCode]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runVerify(inputCode);
  };

  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:px-8 py-12 pb-24">
      <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
        Public Verification Registry · GET /api/v1/certificates/:code/verify
      </p>
      <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
        Verify Event Attendance Certificate
      </h1>
      <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
        Enter a Nexus Events certificate verification code to confirm authentic attendance and issuing college records.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={inputCode}
            onChange={(e) => setInputCode(e.target.value)}
            placeholder="e.g. CERT-NIT-LLM2026"
            aria-label="Certificate verification code"
            className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
        <button
          type="submit"
          disabled={loading || !inputCode.trim()}
          className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-sm font-semibold text-white transition-colors whitespace-nowrap"
        >
          {loading ? 'Verifying…' : 'Verify Certificate'}
        </button>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
        <span>Sample certificate code:</span>
        <button
          type="button"
          onClick={() => {
            setInputCode('CERT-NIT-LLM2026');
            runVerify('CERT-NIT-LLM2026');
          }}
          className="font-mono font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
        >
          CERT-NIT-LLM2026
        </button>
      </div>

      {errorMsg && (
        <div className="mt-8 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-6 flex items-start gap-3">
          <ShieldAlert className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-sm font-semibold text-rose-900 dark:text-rose-200">
              Verification Failed
            </h2>
            <p className="mt-1 text-sm text-rose-700 dark:text-rose-300">{errorMsg}</p>
          </div>
        </div>
      )}

      {certificate && verified && (
        <article className="mt-8 rounded-2xl border border-emerald-200 dark:border-emerald-900/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden">
          <div className="px-6 py-4 bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-900/60 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <span className="text-sm font-semibold">Authentic &amp; Valid Attendance Certificate</span>
            </div>
            <span className="font-mono text-xs font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              {certificate.verificationCode}
            </span>
          </div>

          <div className="p-6 sm:p-8 space-y-6">
            <div className="flex items-start gap-4">
              <div className="h-12 w-12 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  Awarded to
                </p>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {certificate.studentName}
                </h2>
                {certificate.studentRollNo && (
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                    Enrollment / Roll No: {certificate.studentRollNo}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800 text-sm">
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Event Completed</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white">
                  {certificate.eventTitle}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Issuing Institution</p>
                <p className="mt-1 font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Building2 className="h-4 w-4 text-slate-400" />
                  {certificate.tenantName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Hosting Club / Organizer</p>
                <p className="mt-1 font-medium text-slate-700 dark:text-slate-300">
                  {certificate.organizerName}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">Issued On</p>
                <p className="mt-1 font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5 tabular-nums">
                  <Calendar className="h-4 w-4 text-slate-400" />
                  {new Date(certificate.issuedAt).toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </article>
      )}

      <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 text-sm text-slate-500 dark:text-slate-400">
        Looking for upcoming campus events?{' '}
        <Link to="/events" className="font-semibold text-indigo-600 dark:text-indigo-400 hover:underline">
          Browse Event Catalog
        </Link>
      </div>
    </div>
  );
};
