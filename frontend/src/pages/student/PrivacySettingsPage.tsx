import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Download, ShieldCheck, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';

const SKILL_SUGGESTIONS = [
  'Python',
  'TypeScript',
  'Machine Learning',
  'Kubernetes',
  'Robotics',
  'Figma',
  'Cybersecurity',
  'Bioinformatics',
  'Product Strategy',
  'Photography',
];

const INTEREST_OPTIONS = [
  'Hackathon',
  'Technical',
  'Workshop',
  'Seminar',
  'Cultural',
  'Sports',
  'AI',
  'Cloud',
  'Robotics',
  'Design',
  'Startup',
  'Research',
];

interface PrivacySummary {
  trackingConsent: boolean;
  consentVersion: string;
  consentUpdatedAt: string;
  nonPersonalizedMode: boolean;
  retentionDays: number;
  recordedSignalsCount: number;
  bookmarksCount: number;
  dismissedCount: number;
  skills: string[];
  interests: string[];
}

export const PrivacySettingsPage: React.FC = () => {
  const { setUser } = useAuth();
  const [settings, setSettings] = useState<PrivacySummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadSettings = async () => {
    try {
      const res = await api.get('/privacy/settings');
      setSettings(res.data?.data || null);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load privacy preferences.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleSave = async (patch: Partial<PrivacySummary>) => {
    if (!settings) return;
    setSaving(true);
    try {
      const next = { ...settings, ...patch };
      const res = await api.put('/privacy/settings', {
        trackingConsent: next.trackingConsent,
        nonPersonalizedMode: next.nonPersonalizedMode,
        skills: next.skills,
        interests: next.interests,
      });
      if (res.data?.data?.user) {
        setUser(res.data.data.user);
      }
      setSettings(next);
      toast.success('Privacy & personalization preferences saved.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update preferences.'));
    } finally {
      setSaving(false);
    }
  };

  const toggleListItem = (field: 'skills' | 'interests', item: string) => {
    if (!settings) return;
    const current = new Set(settings[field]);
    if (current.has(item)) current.delete(item);
    else current.add(item);
    handleSave({ [field]: Array.from(current) });
  };

  const handleExportData = async () => {
    try {
      const res = await api.get('/privacy/export', { responseType: 'blob' });
      const blob = new Blob([res.data], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'nexus-privacy-data-export.json';
      a.click();
      URL.revokeObjectURL(url);
      toast.success('Your personal data archive was downloaded.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to export personal data.'));
    }
  };

  const handleDeleteBehavior = async () => {
    setDeleting(true);
    try {
      const res = await api.delete('/privacy/behavior-data');
      if (res.data?.data?.user) setUser(res.data.data.user);
      await loadSettings();
      toast.success(res.data?.message || 'Interaction tracking history deleted.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete interaction history.'));
    } finally {
      setDeleting(false);
    }
  };

  if (loading || !settings) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <div className="h-48 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            Consent Policy {settings.consentVersion} · {settings.retentionDays}-Day Signal Retention
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Privacy, Consent &amp; Personalization
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Control interaction tracking, switch to non-personalized discovery, or export and erase your activity signals at any time.
          </p>
        </div>
        <Link
          to="/student/home"
          className="text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
        >
          Back to Recommendations
        </Link>
      </div>

      {/* Consent Switches */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-200 dark:divide-slate-800">
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Interaction Signal Tracking Consent
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-xl">
              Permits recording event views, searches, category clicks, bookmarks, and dismissals under a first-party opaque identifier (kept separate from login cookies; zero raw personal data in analytics cookies).
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.trackingConsent}
            disabled={saving}
            onClick={() => handleSave({ trackingConsent: !settings.trackingConsent })}
            className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              settings.trackingConsent
                ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {settings.trackingConsent ? 'Consent Granted' : 'Tracking Opted Out'}
          </button>
        </div>

        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Non-Personalized Discovery Mode
            </h2>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-xl">
              When enabled, your campus feed ranks events purely by upcoming schedule and popularity without using profile interests, skills, or interaction history.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.nonPersonalizedMode}
            disabled={saving}
            onClick={() => handleSave({ nonPersonalizedMode: !settings.nonPersonalizedMode })}
            className={`px-4 py-2 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
              settings.nonPersonalizedMode
                ? 'bg-indigo-600 hover:bg-indigo-700 text-white'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {settings.nonPersonalizedMode ? 'Non-Personalized Active' : 'Personalized Active'}
          </button>
        </div>
      </section>

      {/* Voluntary Profile Signals: Interests & Skills */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Voluntary Profile Signals
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Select interests and technical/creative skills to improve recommendation relevance and transparent explanations.
          </p>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
            Preferred Event Categories &amp; Interests
          </p>
          <div className="flex flex-wrap gap-2">
            {INTEREST_OPTIONS.map((item) => {
              const selected = settings.interests.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  disabled={saving}
                  onClick={() => toggleListItem('interests', item)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2.5">
            Selected Skills
          </p>
          <div className="flex flex-wrap gap-2">
            {SKILL_SUGGESTIONS.map((skill) => {
              const selected = settings.skills.includes(skill);
              return (
                <button
                  key={skill}
                  type="button"
                  disabled={saving}
                  onClick={() => toggleListItem('skills', skill)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    selected
                      ? 'bg-teal-600 border-teal-600 text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {skill}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Data Rights: Inspection, Export & Deletion */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Your Data Rights &amp; Retention Summary
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-4 border-y border-slate-200 dark:border-slate-800 py-4 text-center sm:text-left">
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Recorded Signals</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {settings.recordedSignalsCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Saved Bookmarks</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {settings.bookmarksCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500 dark:text-slate-400">Dismissed Events</p>
            <p className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
              {settings.dismissedCount}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleExportData}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Download className="h-4 w-4" />
            Export My Data (JSON)
          </button>

          <button
            type="button"
            disabled={deleting}
            onClick={handleDeleteBehavior}
            className="inline-flex items-center gap-2 rounded-lg border border-rose-300 dark:border-rose-800 px-4 py-2 text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
          >
            <Trash2 className="h-4 w-4" />
            {deleting ? 'Deleting…' : 'Delete Tracking History & Reset Dismissals'}
          </button>
        </div>
      </section>
    </div>
  );
};
