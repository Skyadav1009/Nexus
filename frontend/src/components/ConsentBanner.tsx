import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, X } from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';

const CONSENT_STORAGE_KEY = 'nexus_consent_choice_v1';

export const ConsentBanner: React.FC = () => {
  const { user, setUser } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
      if (!saved) {
        setVisible(true);
      }
    } catch {
      setVisible(false);
    }
  }, []);

  const handleChoice = async (allowTracking: boolean) => {
    try {
      window.localStorage.setItem(
        CONSENT_STORAGE_KEY,
        JSON.stringify({ allowTracking, decidedAt: new Date().toISOString() })
      );
    } catch {
      // ignore storage failure
    }
    setVisible(false);

    if (user) {
      try {
        const res = await api.put('/privacy/settings', {
          trackingConsent: allowTracking,
          nonPersonalizedMode: !allowTracking,
        });
        if (res.data?.data?.user) {
          setUser(res.data.data.user);
        }
      } catch {
        // non-blocking
      }
    }
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Privacy and personalization consent"
      className="fixed bottom-16 md:bottom-5 left-4 right-4 md:left-6 md:right-auto md:max-w-md z-40 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" aria-hidden="true" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            Privacy &amp; Event Personalization
          </p>
        </div>
        <button
          type="button"
          onClick={() => handleChoice(false)}
          aria-label="Dismiss consent banner with essential mode only"
          className="p-1 rounded-md text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
        We use an opaque first-party analytics cookie (separate from login sessions) to personalize campus event recommendations. You can browse freely in non-personalized mode anytime.
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => handleChoice(true)}
          className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white transition-colors"
        >
          Allow Personalization
        </button>
        <button
          type="button"
          onClick={() => handleChoice(false)}
          className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          Essential Only
        </button>
        {user && (
          <Link
            to="/student/privacy"
            onClick={() => setVisible(false)}
            className="ml-auto text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
          >
            Manage Settings
          </Link>
        )}
      </div>
    </aside>
  );
};
