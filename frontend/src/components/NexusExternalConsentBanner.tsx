import React, { useEffect, useState } from 'react';

export interface NexusConsentCategories {
  strictly_necessary: boolean;
  functional?: boolean;
  analytics?: boolean;
  marketing?: boolean;
}

export interface NexusConsentPolicy {
  enabled: boolean;
  bannerTitle: string;
  bannerMessage: string;
  privacyPolicyUrl: string;
  cookieExpirationDays: number;
  policyVersion: string;
  requireExplicitOptIn: boolean;
  position: 'bottom' | 'bottom-left' | 'bottom-right' | 'top';
  theme: 'dark' | 'light' | 'system';
  categories: Array<{
    id: string;
    name: string;
    description: string;
    required: boolean;
    enabledByDefault: boolean;
  }>;
}

interface NexusCookieBannerProps {
  apiBaseUrl?: string; // Default: 'http://localhost:3000'
  apiKey?: string;     // Optional tenant API key
  domain?: string;     // Optional domain override
  onConsentChange?: (consent: { accepted: boolean; categories: Record<string, boolean> }) => void;
}

/**
 * Drop-in reusable Cookie Consent Banner for external MERN websites.
 * Fetches centralized privacy policy from Nexus Consent API Service,
 * manages visitor preferences, and logs compliance audit trail.
 */
export const NexusCookieBanner: React.FC<NexusCookieBannerProps> = ({
  apiBaseUrl = 'http://localhost:3000',
  apiKey,
  domain = typeof window !== 'undefined' ? window.location.hostname : 'external-site',
  onConsentChange,
}) => {
  const [policy, setPolicy] = useState<NexusConsentPolicy | null>(null);
  const [visible, setVisible] = useState(false);
  const [selectedCats, setSelectedCats] = useState<Record<string, boolean>>({
    strictly_necessary: true,
  });
  const [showPreferences, setShowPreferences] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const storageKey = `nexus_consent_${domain}`;
  const visitorKey = `nexus_vid_${domain}`;

  // Get or create persistent anonymous visitor ID
  const getVisitorId = () => {
    let vid = localStorage.getItem(visitorKey);
    if (!vid) {
      vid = 'vis_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem(visitorKey, vid);
    }
    return vid;
  };

  useEffect(() => {
    // Check if visitor has already decided
    const saved = localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (parsed.expiresAt && new Date(parsed.expiresAt) > new Date()) {
          if (onConsentChange) {
            onConsentChange({ accepted: parsed.accepted, categories: parsed.categories });
          }
          return;
        }
      } catch {
        // re-ask on parse failure
      }
    }

    // Fetch live policy from Nexus API Service
    fetch(`${apiBaseUrl}/api/v1/consent/policy`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.data?.policy) {
          const pol: NexusConsentPolicy = data.data.policy;
          setPolicy(pol);
          if (pol.enabled) {
            const defaults: Record<string, boolean> = { strictly_necessary: true };
            pol.categories?.forEach((c) => {
              defaults[c.id] = c.required || c.enabledByDefault;
            });
            setSelectedCats(defaults);
            setVisible(true);
          }
        }
      })
      .catch((err) => {
        console.warn('[NexusConsent] Policy fetch failed:', err);
      });
  }, [apiBaseUrl, storageKey]);

  const saveDecision = async (accepted: boolean, customCategories?: Record<string, boolean>) => {
    if (!policy) return;
    setSubmitting(true);
    const visitorId = getVisitorId();
    const categories = customCategories || selectedCats;

    const expirationDays = policy.cookieExpirationDays || 365;
    const expires = new Date();
    expires.setDate(expires.getDate() + expirationDays);

    const localPayload = {
      accepted,
      categories,
      version: policy.policyVersion,
      expiresAt: expires.toISOString(),
      decidedAt: new Date().toISOString(),
    };
    localStorage.setItem(storageKey, JSON.stringify(localPayload));

    // Send record to Nexus Consent API Service
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers['X-API-Key'] = apiKey;

      await fetch(`${apiBaseUrl}/api/v1/consent/record`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          visitorId,
          domain,
          accepted,
          categories,
          consentVersion: policy.policyVersion,
        }),
      });
    } catch (e) {
      console.warn('[NexusConsent] Remote record logging warning:', e);
    } finally {
      setSubmitting(false);
      setVisible(false);
      if (onConsentChange) {
        onConsentChange({ accepted, categories });
      }
    }
  };

  if (!visible || !policy || !policy.enabled) return null;

  // Positioning classes
  const positionClasses = {
    bottom: 'bottom-4 left-4 right-4 md:left-8 md:right-8',
    'bottom-left': 'bottom-4 left-4 right-4 md:right-auto md:max-w-md',
    'bottom-right': 'bottom-4 right-4 left-4 md:left-auto md:max-w-md',
    top: 'top-4 left-4 right-4 md:left-8 md:right-8',
  }[policy.position || 'bottom'];

  return (
    <aside
      role="region"
      aria-label="Cookie consent banner"
      className={`fixed ${positionClasses} z-50 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl p-5 md:p-6 transition-all animate-in fade-in slide-in-from-bottom-4`}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-100 dark:bg-indigo-900/60 text-indigo-600 dark:text-indigo-400 font-bold text-sm">
              🍪
            </span>
            <h3 className="font-semibold text-slate-900 dark:text-white text-base">
              {policy.bannerTitle || 'Privacy & Cookie Preferences'}
            </h3>
          </div>
          <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-0.5 text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {policy.policyVersion || 'v1.0'}
          </span>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          {policy.bannerMessage}
          {policy.privacyPolicyUrl && (
            <a
              href={policy.privacyPolicyUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-1.5 font-medium text-indigo-600 dark:text-indigo-400 hover:underline inline-flex items-center gap-0.5"
            >
              Learn more →
            </a>
          )}
        </p>

        {showPreferences && (
          <div className="mt-2 space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 p-3.5 border border-slate-200 dark:border-slate-700/60 text-xs">
            {policy.categories?.map((cat) => (
              <label
                key={cat.id}
                className="flex items-start justify-between gap-3 p-2 rounded-lg hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5 font-medium text-slate-900 dark:text-white">
                    <span>{cat.name}</span>
                    {cat.required && (
                      <span className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
                        (Required)
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {cat.description}
                  </p>
                </div>
                <input
                  type="checkbox"
                  disabled={cat.required}
                  checked={cat.required || Boolean(selectedCats[cat.id])}
                  onChange={(e) =>
                    setSelectedCats((prev) => ({
                      ...prev,
                      [cat.id]: e.target.checked,
                    }))
                  }
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-700"
                />
              </label>
            ))}
          </div>
        )}

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => setShowPreferences(!showPreferences)}
            className="text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 underline transition-colors"
          >
            {showPreferences ? 'Hide Preferences' : 'Customize Preferences'}
          </button>

          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                const min: Record<string, boolean> = { strictly_necessary: true };
                policy.categories?.forEach((c) => {
                  min[c.id] = c.required;
                });
                saveDecision(false, min);
              }}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              Essential Only
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                const all: Record<string, boolean> = { strictly_necessary: true };
                policy.categories?.forEach((c) => {
                  all[c.id] = true;
                });
                saveDecision(true, all);
              }}
              className="px-4 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-sm transition-colors disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Accept All'}
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
