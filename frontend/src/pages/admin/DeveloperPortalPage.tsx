import React, { useEffect, useState } from 'react';
import {
  Activity,
  Check,
  CloudRain,
  Code2,
  Cookie,
  Copy,
  Globe,
  KeyRound,
  Play,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Snowflake,
  Sparkles,
  Sun,
  Ticket,
  Trash2,
  Webhook,
  Wind,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import type {
  ApiClientItem,
  ApiRequestLogItem,
  ApiScope,
  AuditLogItem,
  ConsentPolicyConfig,
  ConsentStats,
  EventItem,
  ExternalConsentRecord,
  SeasonalThemeConfig,
  SeasonType,
  WebhookDeliveryItem,
  WebhookItem,
} from '../../types';

const AVAILABLE_SCOPES: Array<{ scope: ApiScope; desc: string }> = [
  { scope: 'events:read', desc: 'List & inspect tenant/public events' },
  { scope: 'events:write', desc: 'Create or modify events' },
  { scope: 'registrations:write', desc: 'Register attendees via API' },
  { scope: 'recommendations:read', desc: 'Fetch ranked recommendations' },
  { scope: 'behavior:write', desc: 'Ingest consented interaction signals' },
  { scope: 'attendance:write', desc: 'Validate signed QR tokens & check in' },
  { scope: 'analytics:read', desc: 'Read event views, conversion & attendance' },
  { scope: 'webhooks:write', desc: 'Register HMAC-signed webhooks' },
];

const WEBHOOK_EVENT_OPTIONS = [
  'event.published',
  'event.updated',
  'registration.created',
  'registration.cancelled',
  'attendance.checked_in',
  'certificate.issued',
];

type DevTab = 'keys' | 'client' | 'webhooks' | 'features' | 'consent' | 'tickets' | 'logs';

export const DeveloperPortalPage: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState<DevTab>('keys');
  const [clients, setClients] = useState<ApiClientItem[]>([]);
  const [webhooks, setWebhooks] = useState<WebhookItem[]>([]);
  const [deliveries, setDeliveries] = useState<WebhookDeliveryItem[]>([]);
  const [requestLogs, setRequestLogs] = useState<ApiRequestLogItem[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogItem[]>([]);
  const [openApiSpec, setOpenApiSpec] = useState<Record<string, any> | null>(null);
  const [seasonalTheme, setSeasonalTheme] = useState<SeasonalThemeConfig | null>(null);
  const [savingTheme, setSavingTheme] = useState(false);
  const [loading, setLoading] = useState(true);

  // Cookie & Consent Service State
  const [consentPolicy, setConsentPolicy] = useState<ConsentPolicyConfig | null>(null);
  const [consentStats, setConsentStats] = useState<ConsentStats | null>(null);
  const [consentRecords, setConsentRecords] = useState<ExternalConsentRecord[]>([]);
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentCodeTab, setConsentCodeTab] = useState<'react' | 'vanilla' | 'powershell' | 'curl'>('react');
  const [copiedCode, setCopiedCode] = useState(false);

  // Dynamic QR Ticketing as a Service (TaaS) State
  const [eventsList, setEventsList] = useState<EventItem[]>([]);
  const [ticketEventId, setTicketEventId] = useState('');
  const [ticketAttendeeName, setTicketAttendeeName] = useState('Aniket Sharma');
  const [ticketAttendeeEmail, setTicketAttendeeEmail] = useState('aniket.sharma@external-college.edu');
  const [ticketRollNo, setTicketRollNo] = useState('2K24CS042');
  const [issuingTicket, setIssuingTicket] = useState(false);
  const [issuedPass, setIssuedPass] = useState<{
    ticketCode: string;
    qrToken: string;
    qrCodeDataUrl: string;
    expiresAt: string;
    ttlSeconds: number;
    event: { id: string; title: string; venue: string; startDate: string; mode: string };
    attendee: { id: string; name: string; email: string; department: string };
  } | null>(null);
  const [checkingIn, setCheckingIn] = useState(false);
  const [checkInResult, setCheckInResult] = useState<any | null>(null);
  const [ticketCodeTab, setTicketCodeTab] = useState<'react' | 'powershell' | 'curl'>('react');

  // Create API Client Form
  const [clientName, setClientName] = useState('');
  const [environment, setEnvironment] = useState<'production' | 'sandbox'>('production');
  const [selectedScopes, setSelectedScopes] = useState<ApiScope[]>([
    'events:read',
    'analytics:read',
  ]);
  const [revealedSecret, setRevealedSecret] = useState<string | null>(null);
  const [copiedSecret, setCopiedSecret] = useState(false);

  // Sample Client Playground State
  const [playgroundKey, setPlaygroundKey] = useState('');
  const [playgroundEndpoint, setPlaygroundEndpoint] = useState('/api/v1/events');
  const [playgroundOutput, setPlaygroundOutput] = useState<{
    status: number;
    requestId?: string;
    body: unknown;
  } | null>(null);
  const [runningPlayground, setRunningPlayground] = useState(false);

  // Webhook Creation Form
  const [webhookUrl, setWebhookUrl] = useState('https://hooks.college-portal.example/nexus');
  const [webhookEvents, setWebhookEvents] = useState<string[]>([
    'event.published',
    'registration.created',
    'attendance.checked_in',
  ]);
  const [revealedWebhookSecret, setRevealedWebhookSecret] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [clientsRes, whRes, logsRes, specRes, themeRes, consentRes, eventsRes] = await Promise.all([
        api.get('/developer/api-clients'),
        api.get('/developer/webhooks'),
        api.get('/developer/logs'),
        api.get('/v1/openapi.json'),
        api.get('/v1/theme'),
        api.get('/developer/consent/policy').catch(() => ({ data: { data: {} } })),
        api.get('/v1/events').catch(() => ({ data: { data: { events: [] } } })),
      ]);
      setClients(clientsRes.data?.data?.clients || []);
      setWebhooks(whRes.data?.data?.webhooks || []);
      setDeliveries(whRes.data?.data?.deliveries || []);
      setRequestLogs(logsRes.data?.data?.apiRequestLogs || []);
      setAuditLogs(logsRes.data?.data?.auditLogs || []);
      setOpenApiSpec(specRes.data || null);
      setSeasonalTheme(themeRes.data?.data?.theme || null);
      setConsentPolicy(consentRes.data?.data?.policy || null);
      setConsentStats(consentRes.data?.data?.stats || null);
      setConsentRecords(consentRes.data?.data?.records || []);
      const evts = eventsRes.data?.data?.events || [];
      setEventsList(evts);
      if (evts.length > 0) {
        setTicketEventId((prev) => prev || evts[0]._id);
      }
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load Developer Portal data.'));
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTheme = async (patch: Partial<SeasonalThemeConfig>) => {
    setSavingTheme(true);
    try {
      const res = await api.put('/v1/theme', patch);
      setSeasonalTheme(res.data?.data?.theme || null);
      toast.success('Seasonal theme updated! Reloading campus weather.');
      window.dispatchEvent(new Event('storage'));
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update seasonal theme.'));
    } finally {
      setSavingTheme(false);
    }
  };

  const handleUpdateConsent = async (patch: Partial<ConsentPolicyConfig>) => {
    setSavingConsent(true);
    try {
      const res = await api.put('/developer/consent/policy', patch);
      setConsentPolicy(res.data?.data?.policy || null);
      toast.success('Cookie & Consent policy updated across API network!');
      const updated = await api.get('/developer/consent/policy');
      setConsentStats(updated.data?.data?.stats || null);
      setConsentRecords(updated.data?.data?.records || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to update consent policy.'));
    } finally {
      setSavingConsent(false);
    }
  };

  const handleIssueTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketEventId || !ticketAttendeeEmail.trim()) {
      toast.error('Select an event and enter attendee email.');
      return;
    }
    setIssuingTicket(true);
    setCheckInResult(null);
    try {
      const res = await api.post('/v1/tickets/issue', {
        eventId: ticketEventId,
        attendeeName: ticketAttendeeName.trim() || 'Attendee',
        attendeeEmail: ticketAttendeeEmail.trim(),
        rollNo: ticketRollNo.trim() || undefined,
      });
      setIssuedPass(res.data?.data || null);
      toast.success('HMAC Dynamic QR Pass generated!');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to issue ticket pass.'));
    } finally {
      setIssuingTicket(false);
    }
  };

  const handleSimulateCheckIn = async (qrToken: string) => {
    setCheckingIn(true);
    try {
      const res = await api.post('/v1/attendance/check-in', { qrToken });
      setCheckInResult(res.data?.data || res.data);
      toast.success('Verified! Attendance marked and certificate issued.');
      api.get('/developer/logs').then((r) => {
        setRequestLogs(r.data?.data?.apiRequestLogs || []);
      }).catch(() => {});
    } catch (err) {
      setCheckInResult({ error: extractErrorMessage(err, 'Check-in failed.') });
      toast.error(extractErrorMessage(err, 'Check-in verification failed.'));
    } finally {
      setCheckingIn(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleScope = (scope: ApiScope) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? prev.filter((s) => s !== scope) : [...prev, scope]
    );
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || selectedScopes.length === 0) {
      toast.error('Provide a client name and at least one API scope.');
      return;
    }
    try {
      const res = await api.post('/developer/api-clients', {
        clientName: clientName.trim(),
        scopes: selectedScopes,
        environment,
      });
      const rawKey = res.data?.data?.rawKey as string;
      setRevealedSecret(rawKey);
      setPlaygroundKey(rawKey);
      setClientName('');
      toast.success('API credential created! Copy your secret now.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to create API credential.'));
    }
  };

  const handleRotateClient = async (id: string) => {
    try {
      const res = await api.post(`/developer/api-clients/${id}/rotate`);
      const rawKey = res.data?.data?.rawKey as string;
      setRevealedSecret(rawKey);
      setPlaygroundKey(rawKey);
      toast.success('API key rotated. Previous secret invalidated immediately.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to rotate API key.'));
    }
  };

  const handleRevokeClient = async (id: string) => {
    try {
      await api.delete(`/developer/api-clients/${id}`);
      toast.success('API key revoked.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to revoke API key.'));
    }
  };

  const runSampleClientRequest = async (endpointOverride?: string) => {
    const target = endpointOverride || playgroundEndpoint;
    setRunningPlayground(true);
    try {
      const headers: Record<string, string> = {};
      if (playgroundKey.trim()) {
        headers['X-API-Key'] = playgroundKey.trim();
      }
      const res = await fetch(target, { headers });
      const body = await res.json().catch(() => ({}));
      setPlaygroundOutput({
        status: res.status,
        requestId: res.headers.get('X-Request-Id') || undefined,
        body,
      });
      // Refresh request logs asynchronously so caller sees the new entry
      api.get('/developer/logs').then((r) => {
        setRequestLogs(r.data?.data?.apiRequestLogs || []);
      }).catch(() => {});
    } catch (err) {
      setPlaygroundOutput({
        status: 0,
        body: { error: (err as Error).message },
      });
    } finally {
      setRunningPlayground(false);
    }
  };

  const handleCreateWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.post('/developer/webhooks', {
        url: webhookUrl.trim(),
        eventTypes: webhookEvents,
      });
      setRevealedWebhookSecret(res.data?.data?.signingSecret || null);
      toast.success('Webhook registered with HMAC-SHA256 signing.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Webhook registration rejected.'));
    }
  };

  const handleTestWebhook = async (id: string) => {
    try {
      const res = await api.post(`/developer/webhooks/${id}/test`);
      toast.success(res.data?.message || 'Signed test webhook delivered.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to dispatch test webhook.'));
    }
  };

  const handleDeleteWebhook = async (id: string) => {
    try {
      await api.delete(`/developer/webhooks/${id}`);
      toast.success('Webhook endpoint deleted.');
      await loadAll();
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to delete webhook.'));
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedSecret(true);
      setTimeout(() => setCopiedSecret(false), 2000);
      toast.success('Copied to clipboard.');
    });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            Multi-Tenant API-as-a-Service · Tenant: {user?.college} ({user?.tenantId})
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
            Developer Portal &amp; API Platform
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Manage scoped tenant API credentials, test cross-tenant isolation in the live Sample College Client, configure HMAC webhooks, and inspect OpenAPI docs and audit trails.
          </p>
        </div>

        <a
          href="/api/v1/openapi.json"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
        >
          <Code2 className="h-4 w-4" />
          OpenAPI 3.0 JSON
        </a>
      </div>

      {/* Section Tabs */}
      <div role="tablist" aria-label="Developer portal sections" className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
        {[
          { id: 'keys' as const, label: 'API Credentials', icon: KeyRound },
          { id: 'client' as const, label: 'Sample College Client & Isolation', icon: Play },
          { id: 'webhooks' as const, label: 'HMAC Webhooks', icon: Webhook },
          { id: 'features' as const, label: 'Feature Flags & Weather Theme', icon: Sparkles },
          { id: 'consent' as const, label: 'Cookie & Consent Service', icon: ShieldCheck },
          { id: 'tickets' as const, label: 'Dynamic QR Ticketing (TaaS)', icon: QrCode },
          { id: 'logs' as const, label: 'OpenAPI, Request & Audit Logs', icon: Activity },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
      ) : tab === 'keys' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Create Key Form */}
          <form
            onSubmit={handleCreateClient}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 h-fit"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Create Scoped API Key
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Secrets are hashed with SHA-256 on the server and revealed only once.
              </p>
            </div>

            <div>
              <label htmlFor="api-client-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Integration / Client Name
              </label>
              <input
                id="api-client-name"
                type="text"
                required
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="e.g. College Portal Event Feed"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                Target Environment
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(['production', 'sandbox'] as const).map((envOpt) => (
                  <button
                    key={envOpt}
                    type="button"
                    onClick={() => setEnvironment(envOpt)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      environment === envOpt
                        ? 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-500 text-indigo-700 dark:text-indigo-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {envOpt === 'production' ? 'Production Tenant' : 'Sandbox Tenant'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Allowlisted Scopes
              </span>
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {AVAILABLE_SCOPES.map((item) => (
                  <label
                    key={item.scope}
                    className="flex items-start gap-2.5 text-xs cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedScopes.includes(item.scope)}
                      onChange={() => toggleScope(item.scope)}
                      className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                    />
                    <span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {item.scope}
                      </span>
                      <span className="block text-slate-500 dark:text-slate-400">{item.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white transition-colors"
            >
              Generate API Credential
            </button>
          </form>

          {/* Active Credentials List */}
          <div className="lg:col-span-7 space-y-5">
            {revealedSecret && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                    One-Time API Secret — Copy Now (Never Shown Again)
                  </p>
                  <button
                    type="button"
                    onClick={() => setTab('client')}
                    className="text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:underline"
                  >
                    Test in Sample Client →
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 rounded-lg bg-white dark:bg-slate-950 border border-amber-200 dark:border-amber-900 px-3 py-2 font-mono text-xs text-slate-900 dark:text-amber-100 break-all">
                    {revealedSecret}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(revealedSecret)}
                    className="px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-xs font-semibold text-white inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedSecret ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Copy
                  </button>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Issued Credentials ({clients.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {clients.length === 0 ? (
                  <p className="p-8 text-center text-sm text-slate-500">No API credentials issued yet.</p>
                ) : (
                  clients.map((c) => (
                    <div key={c._id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {c.clientName}
                          </span>
                          <span
                            className={`text-xs font-semibold ${
                              c.status === 'active'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            · {c.status === 'active' ? 'Active' : 'Revoked'}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                          {c.keyPrefix}•••••••• · {c.tenantId} · {c.requestCount} / {c.monthlyQuota.toLocaleString()} calls · {c.rateLimitPerMin}/min
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-mono">
                          Scopes: {c.scopes.join(', ')}
                        </p>
                      </div>

                      {c.status === 'active' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRotateClient(c._id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Rotate
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRevokeClient(c._id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 dark:border-rose-900 px-3 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            Revoke
                          </button>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'client' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 h-fit">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                External Sample College Website Client
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Simulate an external college portal consuming <code className="font-mono">/api/v1/*</code> with your tenant-scoped API key, or verify cross-tenant denial.
              </p>
            </div>

            <div>
              <label htmlFor="playground-api-key" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                X-API-Key Header (Optional for public events, required for tenant analytics)
              </label>
              <input
                id="playground-api-key"
                type="text"
                value={playgroundKey}
                onChange={(e) => setPlaygroundKey(e.target.value)}
                placeholder="Paste newly generated nxs_live_... key"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label htmlFor="playground-endpoint" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                API Endpoint
              </label>
              <input
                id="playground-endpoint"
                type="text"
                value={playgroundEndpoint}
                onChange={(e) => setPlaygroundEndpoint(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={runningPlayground}
                onClick={() => runSampleClientRequest()}
                className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white transition-colors"
              >
                {runningPlayground ? 'Calling API…' : 'Send Live API Request'}
              </button>

              <div className="pt-2 grid grid-cols-1 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const ep = '/api/v1/events?tenant=aurora-sciences';
                    setPlaygroundEndpoint(ep);
                    runSampleClientRequest(ep);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                >
                  Demo 1: Fetch Public Events for Aurora School (College B)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ep = '/api/v1/analytics/events/evt_01';
                    setPlaygroundEndpoint(ep);
                    runSampleClientRequest(ep);
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 text-left"
                >
                  Demo 2: Fetch Own Tenant Analytics (evt_01)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ep =
                      user?.tenantId === 'tenant_aurora'
                        ? '/api/v1/analytics/events/evt_01'
                        : '/api/v1/events/evt_aurora_private_03';
                    setPlaygroundEndpoint(ep);
                    runSampleClientRequest(ep);
                  }}
                  className="rounded-lg border border-rose-300 dark:border-rose-900 bg-rose-50/50 dark:bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300 hover:bg-rose-100/60 dark:hover:bg-rose-950/60 text-left flex items-center gap-2"
                >
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  Demo 3: Test Cross-Tenant Unauthorized Request (Expect 403)
                </button>
              </div>
            </div>
          </div>

          {/* Live Response Output */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 p-6 flex flex-col">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <span className="font-mono text-xs text-slate-400">
                {playgroundEndpoint}
              </span>
              {playgroundOutput && (
                <div className="flex items-center gap-3 text-xs font-mono">
                  <span
                    className={
                      playgroundOutput.status >= 200 && playgroundOutput.status < 300
                        ? 'text-emerald-400 font-bold'
                        : 'text-rose-400 font-bold'
                    }
                  >
                    HTTP {playgroundOutput.status}
                  </span>
                  {playgroundOutput.requestId && (
                    <span className="text-slate-400">X-Request-Id: {playgroundOutput.requestId}</span>
                  )}
                </div>
              )}
            </div>
            <pre className="mt-4 flex-1 overflow-auto max-h-[460px] text-xs font-mono text-slate-200 leading-relaxed">
              {playgroundOutput
                ? JSON.stringify(playgroundOutput.body, null, 2)
                : '// Click "Send Live API Request" or any Demo preset to test live /api/v1 responses.'}
            </pre>
          </div>
        </div>
      ) : tab === 'webhooks' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <form
            onSubmit={handleCreateWebhook}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 h-fit"
          >
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Register HMAC Webhook
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Deliveries include <code className="font-mono">X-Nexus-Signature: t=&lt;ts&gt;,v1=&lt;hmac&gt;</code> for replay-safe verification. Loopback and private IPs are blocked.
              </p>
            </div>

            <div>
              <label htmlFor="webhook-url" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                HTTPS Receiver URL
              </label>
              <input
                id="webhook-url"
                type="url"
                required
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Subscribed Events
              </span>
              <div className="space-y-1.5">
                {WEBHOOK_EVENT_OPTIONS.map((ev) => (
                  <label key={ev} className="flex items-center gap-2 text-xs font-mono text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={webhookEvents.includes(ev)}
                      onChange={() =>
                        setWebhookEvents((prev) =>
                          prev.includes(ev) ? prev.filter((x) => x !== ev) : [...prev, ev]
                        )
                      }
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    {ev}
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2.5 text-sm font-semibold text-white"
            >
              Register Webhook Endpoint
            </button>
          </form>

          <div className="lg:col-span-7 space-y-6">
            {revealedWebhookSecret && (
              <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 space-y-2">
                <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                  HMAC Signing Secret (Shown Once)
                </p>
                <code className="block font-mono text-xs text-slate-900 dark:text-amber-100 break-all">
                  {revealedWebhookSecret}
                </code>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Registered Endpoints ({webhooks.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {webhooks.length === 0 ? (
                  <p className="p-6 text-center text-sm text-slate-500">No webhooks configured.</p>
                ) : (
                  webhooks.map((wh) => (
                    <div key={wh._id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <p className="font-mono text-xs font-semibold text-slate-900 dark:text-white break-all">
                          {wh.url}
                        </p>
                        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono">
                          Secret: {wh.secretPrefix}••• · Events: {wh.eventTypes.join(', ')}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleTestWebhook(wh._id)}
                          className="rounded-lg border border-indigo-300 dark:border-indigo-700 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                        >
                          Send Signed Test
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWebhook(wh._id)}
                          className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label={`Delete webhook ${wh.url}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Recent Signed Delivery Logs
                </h3>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {deliveries.length === 0 ? (
                  <p className="p-6 text-center text-slate-500">No deliveries logged yet.</p>
                ) : (
                  deliveries.map((d) => (
                    <div key={d._id} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white">
                          {d.eventType}
                        </span>
                        <span className="ml-2 text-emerald-600 dark:text-emerald-400 font-semibold">
                          HTTP {d.statusCode}
                        </span>
                        <p className="font-mono text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Signature: {d.signaturePreview}
                        </p>
                      </div>
                      <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                        {new Date(d.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'features' ? (
        <div className="space-y-8">
          {/* Header Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300">
                  <Sparkles className="h-3.5 w-3.5" />
                  Campus Feature Flag &amp; Weather Engine
                </span>
                <h2 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-white">
                  Seasonal Weather &amp; Interactive Overlay Controls
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Control real-time campus ambiance through the Feature Flag API. Toggle snowflake drifts for winter, rain streaks for monsoon, golden sunlight for summer, or let the calendar auto-detect.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  disabled={savingTheme}
                  onClick={() => handleUpdateTheme({ enabled: !seasonalTheme?.enabled })}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    seasonalTheme?.enabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                  }`}
                >
                  {seasonalTheme?.enabled ? 'Feature Flag: ENABLED' : 'Feature Flag: DISABLED'}
                </button>
              </div>
            </div>

            {/* Current State Summary Pill */}
            <div className="mt-6 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs font-mono">
              <div className="flex items-center gap-4">
                <span>
                  Configured: <strong className="text-indigo-600 dark:text-indigo-400 font-bold uppercase">{seasonalTheme?.season || 'auto'}</strong>
                </span>
                <span>
                  Live Active: <strong className="text-emerald-600 dark:text-emerald-400 font-bold uppercase">{seasonalTheme?.effectiveSeason || 'off'}</strong>
                </span>
                <span>
                  Intensity: <strong className="text-slate-900 dark:text-white uppercase">{seasonalTheme?.intensity || 'moderate'}</strong>
                </span>
              </div>
              <span className="text-slate-500">
                Updated: {seasonalTheme?.updatedAt ? new Date(seasonalTheme.updatedAt).toLocaleString() : 'N/A'} by {seasonalTheme?.updatedBy}
              </span>
            </div>
          </div>

          {/* Interactive Season Selection Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              {
                id: 'winter' as const,
                title: 'Winter Season',
                desc: 'Gentle falling snowflakes with realistic sway and depth',
                icon: Snowflake,
                color: 'text-sky-500',
                border: 'hover:border-sky-500',
                presetMsg: '❄️ Winter Campus Edition: Snowflakes & Festive Hackathons across Campus!',
              },
              {
                id: 'rainy' as const,
                title: 'Monsoon Rain',
                desc: 'Slanted translucent rain streaks with soft mist ripples',
                icon: CloudRain,
                color: 'text-blue-500',
                border: 'hover:border-blue-500',
                presetMsg: '🌧️ Monsoon Coding Sessions: Raindrops & High Caffeine Sprints!',
              },
              {
                id: 'summer' as const,
                title: 'Summer Sunlight',
                desc: 'Warm ambient sunlight flares & luminous golden motes',
                icon: Sun,
                color: 'text-amber-500',
                border: 'hover:border-amber-500',
                presetMsg: '☀️ Summer Vibes: Outdoor Campus Events & Sunlit Workshops!',
              },
              {
                id: 'spring' as const,
                title: 'Spring Blossoms',
                desc: 'Blush cherry blossom petals drifting gracefully in the breeze',
                icon: Sparkles,
                color: 'text-pink-500',
                border: 'hover:border-pink-500',
                presetMsg: '🌸 Spring Bloom: Fresh Tech Talks & Cultural Showcases!',
              },
              {
                id: 'autumn' as const,
                title: 'Autumn Foliage',
                desc: 'Warm amber & maple leaves tumbling across the viewport',
                icon: Wind,
                color: 'text-orange-500',
                border: 'hover:border-orange-500',
                presetMsg: '🍂 Autumn Carnival: Fall Competitions & Campus Meetups!',
              },
              {
                id: 'auto' as const,
                title: 'Auto Calendar',
                desc: 'Automatically adapts based on current calendar month',
                icon: Activity,
                color: 'text-indigo-500',
                border: 'hover:border-indigo-500',
                presetMsg: 'Campus Events Intelligence: Dynamic Weather Active',
              },
              {
                id: 'off' as const,
                title: 'Effects Disabled',
                desc: 'Turns off particle overlays completely for plain clean view',
                icon: ShieldAlert,
                color: 'text-slate-400',
                border: 'hover:border-slate-400',
                presetMsg: '',
              },
            ].map((s) => {
              const Icon = s.icon;
              const isSelected = seasonalTheme?.season === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  disabled={savingTheme}
                  onClick={() =>
                    handleUpdateTheme({
                      season: s.id,
                      enabled: s.id !== 'off',
                      bannerMessage: s.presetMsg || seasonalTheme?.bannerMessage,
                    })
                  }
                  className={`text-left p-5 rounded-xl border transition-all ${
                    isSelected
                      ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30 ring-2 ring-indigo-500/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-center justify-between mb-3">
                    <Icon className={`h-6 w-6 ${s.color}`} />
                    {isSelected && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    {s.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {s.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Intensity & Banner Message Customizer */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
              <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                Particle Density &amp; Intensity
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust particle density without causing CPU strain or distracting readers.
              </p>
              <div className="grid grid-cols-3 gap-3">
                {(['light', 'moderate', 'heavy'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    disabled={savingTheme}
                    onClick={() => handleUpdateTheme({ intensity: lvl })}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold capitalize border transition-colors ${
                      seasonalTheme?.intensity === lvl
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <label
                  htmlFor="seasonal-banner-msg"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Custom Festive Banner Message
                </label>
                <div className="flex gap-2">
                  <input
                    id="seasonal-banner-msg"
                    type="text"
                    defaultValue={seasonalTheme?.bannerMessage || ''}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        handleUpdateTheme({ bannerMessage: (e.target as HTMLInputElement).value });
                      }
                    }}
                    onBlur={(e) => {
                      if (e.target.value !== seasonalTheme?.bannerMessage) {
                        handleUpdateTheme({ bannerMessage: e.target.value });
                      }
                    }}
                    placeholder="e.g. ❄️ Winter Edition: Code, Learn & Celebrate!"
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={(e) => {
                      const input = (e.currentTarget.previousElementSibling as HTMLInputElement);
                      if (input) handleUpdateTheme({ bannerMessage: input.value });
                    }}
                    className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>

            {/* Developer API Integration Card */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-900 p-6 text-white space-y-4 font-mono text-xs">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <span className="font-bold text-indigo-400">REST API Integration for External Weather / Cron</span>
                <span className="text-[10px] text-slate-400">PUT /api/v1/theme</span>
              </div>
              <p className="text-slate-300 font-sans text-xs">
                Campus IoT sensors, cron jobs, or external microservices can update the seasonal theme programmatically by calling this endpoint:
              </p>
              
              <div className="space-y-2">
                <p className="text-[11px] text-indigo-300 font-semibold font-sans">PowerShell (Windows):</p>
                <pre className="bg-slate-950 p-3.5 rounded-lg overflow-x-auto text-emerald-400 leading-relaxed text-[11px]">
{`Invoke-RestMethod -Uri "http://localhost:3000/api/v1/theme" -Method Put -Headers @{
  "Content-Type"  = "application/json"
  "Authorization" = "Bearer <ADMIN_ACCESS_TOKEN>"
} -Body (@{
  season        = "winter"
  intensity     = "moderate"
  bannerMessage = "❄️ Winter Fest 2026 is Live!"
} | ConvertTo-Json)`}
                </pre>
              </div>

              <div className="space-y-2">
                <p className="text-[11px] text-indigo-300 font-semibold font-sans">cURL (Bash / Linux / Mac):</p>
                <pre className="bg-slate-950 p-3.5 rounded-lg overflow-x-auto text-emerald-400 leading-relaxed text-[11px]">
{`curl -X PUT http://localhost:3000/api/v1/theme \\
  -H "Content-Type: application/json" \\
  -H "Authorization: Bearer <ADMIN_ACCESS_TOKEN>" \\
  -d '{
    "season": "winter",
    "intensity": "moderate",
    "bannerMessage": "❄️ Winter Fest 2026 is Live!"
  }'`}
                </pre>
              </div>

              <div className="text-[11px] text-slate-400 pt-1 font-sans">
                Public read endpoint: <code className="text-indigo-300 font-mono">GET /api/v1/theme</code> requires no authentication and is cached for high throughput.
              </div>
            </div>
          </div>
        </div>
      ) : tab === 'consent' ? (
        <div className="space-y-8">
          {/* Hero Banner */}
          <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/50 via-white to-sky-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20 p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold">
                  <Cookie className="h-3.5 w-3.5" />
                  Consent-as-a-Service (CaaS) &amp; Cookie Compliance
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Multi-Site Cookie &amp; Privacy Consent Management
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  Provide unified, GDPR / DPDP-compliant cookie consent management to all campus websites, student club portals, and external MERN partner applications via REST API and drop-in React components.
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateConsent({
                      enabled: !consentPolicy?.enabled,
                    })
                  }
                  disabled={savingConsent}
                  className={`px-4 py-2 rounded-lg text-xs font-bold transition-all shadow-sm ${
                    consentPolicy?.enabled
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300'
                  }`}
                >
                  {consentPolicy?.enabled ? 'Service: ACTIVE' : 'Service: DISABLED'}
                </button>
              </div>
            </div>

            {/* Metrics Strip */}
            <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Total Decisions Logged</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {consentStats?.totalConsents ?? 0}
                </p>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Audit trail verified</span>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Opt-in Acceptance Rate</p>
                <p className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {consentStats?.acceptanceRate ?? 100}%
                </p>
                <span className="text-[10px] text-slate-500">
                  {consentStats?.acceptedCount ?? 0} accepted · {consentStats?.rejectedCount ?? 0} essential
                </span>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Integrated Domains</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {consentStats?.domainsCount ?? 0}
                </p>
                <span className="text-[10px] text-slate-500">Active campus portals</span>
              </div>
              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Consent Retention</p>
                <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {consentPolicy?.cookieExpirationDays ?? 365} <span className="text-xs font-normal text-slate-500">days</span>
                </p>
                <span className="text-[10px] text-slate-500">Policy {consentPolicy?.policyVersion || 'v1.0'}</span>
              </div>
            </div>
          </div>

          {/* Main 2-Column: Configuration & Live Simulator */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Configuration Form */}
            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-4">
                <div className="flex items-center gap-2">
                  <Sliders className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Central Policy &amp; Compliance Configuration
                  </h3>
                </div>
                <span className="text-[11px] text-slate-400 font-mono">
                  v{consentPolicy?.policyVersion || '1.0'}
                </span>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Banner Title
                  </label>
                  <input
                    type="text"
                    value={consentPolicy?.bannerTitle || ''}
                    onChange={(e) =>
                      setConsentPolicy((prev) => (prev ? { ...prev, bannerTitle: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    placeholder="Privacy & Cookie Preferences"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Consent Notice Message
                  </label>
                  <textarea
                    rows={3}
                    value={consentPolicy?.bannerMessage || ''}
                    onChange={(e) =>
                      setConsentPolicy((prev) => (prev ? { ...prev, bannerMessage: e.target.value } : null))
                    }
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    placeholder="Describe how cookies and telemetry are used..."
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Privacy Policy URL
                    </label>
                    <input
                      type="text"
                      value={consentPolicy?.privacyPolicyUrl || ''}
                      onChange={(e) =>
                        setConsentPolicy((prev) => (prev ? { ...prev, privacyPolicyUrl: e.target.value } : null))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 font-mono text-[11px]"
                      placeholder="https://nexus.edu/privacy"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Consent Expiration (Days)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={730}
                      value={consentPolicy?.cookieExpirationDays || 365}
                      onChange={(e) =>
                        setConsentPolicy((prev) =>
                          prev ? { ...prev, cookieExpirationDays: parseInt(e.target.value, 10) || 365 } : null
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Banner Screen Position
                    </label>
                    <select
                      value={consentPolicy?.position || 'bottom'}
                      onChange={(e) =>
                        setConsentPolicy((prev) =>
                          prev ? { ...prev, position: e.target.value as any } : null
                        )
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="bottom">Full Width Bottom</option>
                      <option value="bottom-left">Floating Bottom-Left</option>
                      <option value="bottom-right">Floating Bottom-Right</option>
                      <option value="top">Top Bar</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Policy Version
                    </label>
                    <input
                      type="text"
                      value={consentPolicy?.policyVersion || 'v1.0'}
                      onChange={(e) =>
                        setConsentPolicy((prev) => (prev ? { ...prev, policyVersion: e.target.value } : null))
                      }
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 font-mono text-[11px]"
                    />
                  </div>
                </div>

                {/* Categories Breakdown */}
                <div className="pt-2">
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Managed Cookie Categories &amp; Default Behavior
                  </label>
                  <div className="space-y-2 rounded-xl bg-slate-50 dark:bg-slate-800/50 p-3 border border-slate-200 dark:border-slate-800">
                    {consentPolicy?.categories?.map((cat, idx) => (
                      <div
                        key={cat.id}
                        className="flex items-center justify-between p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700/60 text-xs"
                      >
                        <div className="min-w-0 pr-2">
                          <span className="font-semibold text-slate-900 dark:text-white">{cat.name}</span>
                          <p className="text-[11px] text-slate-500 truncate">{cat.description}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {cat.required ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                              Strictly Required
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!consentPolicy) return;
                                const updatedCats = [...consentPolicy.categories];
                                updatedCats[idx] = {
                                  ...cat,
                                  enabledByDefault: !cat.enabledByDefault,
                                };
                                setConsentPolicy({ ...consentPolicy, categories: updatedCats });
                              }}
                              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-colors ${
                                cat.enabledByDefault
                                  ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                              }`}
                            >
                              {cat.enabledByDefault ? 'Opt-In by Default' : 'Opt-Out by Default'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="pt-3 flex items-center justify-end">
                  <button
                    type="button"
                    disabled={savingConsent}
                    onClick={() => {
                      if (consentPolicy) {
                        handleUpdateConsent(consentPolicy);
                      }
                    }}
                    className="px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white shadow-sm transition-colors disabled:opacity-50"
                  >
                    {savingConsent ? 'Saving Policy...' : 'Save Policy Changes'}
                  </button>
                </div>
              </div>
            </div>

            {/* Right: Live Interactive Banner Preview & Audit Logs */}
            <div className="lg:col-span-5 space-y-6">
              {/* Simulator Card */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Live Visitor Banner Preview
                    </h3>
                  </div>
                  <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded text-slate-500">
                    Pos: {consentPolicy?.position || 'bottom'}
                  </span>
                </div>

                {/* Simulated Component Rendering */}
                <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/80 bg-slate-50 dark:bg-slate-950 p-4 shadow-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-base">🍪</span>
                      <p className="font-semibold text-xs text-slate-900 dark:text-white">
                        {consentPolicy?.bannerTitle || 'Privacy & Cookie Preferences'}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400">
                      {consentPolicy?.policyVersion || 'v1.0'}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {consentPolicy?.bannerMessage || 'We use cookies to analyze site traffic and personalize recommendations.'}
                    <span className="text-indigo-600 dark:text-indigo-400 font-medium underline ml-1 cursor-pointer">
                      Learn more →
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <span className="text-[10px] text-slate-500 underline cursor-pointer">Customize Preferences</span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toast('Simulated: Essential cookies only accepted', { icon: '🔒' })}
                        className="px-2.5 py-1 rounded text-[11px] font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Essential Only
                      </button>
                      <button
                        type="button"
                        onClick={() => toast.success('Simulated: All cookie categories accepted!')}
                        className="px-3 py-1 rounded text-[11px] font-semibold bg-indigo-600 hover:bg-indigo-700 text-white"
                      >
                        Accept All
                      </button>
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 italic">
                  👆 This shows exactly how the consent widget appears when embedded on external student or college portals.
                </p>
              </div>

              {/* Active Domains & Recent Consent Audit Records */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-sky-500" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      External Domains &amp; Compliance Audit
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono text-slate-500">
                    {consentRecords.length} records
                  </span>
                </div>

                {/* Domain Badges */}
                <div className="flex flex-wrap gap-1.5">
                  {(consentStats?.recentDomains && consentStats.recentDomains.length > 0
                    ? consentStats.recentDomains
                    : ['aurora-college.edu', 'nit-sports.ac.in', 'hackcampus.org']
                  ).map((domain) => (
                    <span
                      key={domain}
                      className="px-2.5 py-1 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700"
                    >
                      🌐 {domain}
                    </span>
                  ))}
                </div>

                {/* Audit Table */}
                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto text-xs">
                  {consentRecords.map((rec) => (
                    <div key={rec._id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-mono text-slate-900 dark:text-white text-[11px] truncate">
                          {rec.visitorId}
                        </p>
                        <p className="text-slate-500 text-[10px] font-mono">
                          {rec.domain} · v{rec.consentVersion}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            rec.accepted
                              ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {rec.accepted ? 'Accepted' : 'Essential Only'}
                        </span>
                        <span className="block text-[10px] text-slate-400 mt-0.5">
                          {new Date(rec.createdAt).toLocaleDateString()}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Section: External Integration Hub */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  Integration Guide: How External MERN Sites Consume this API
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Show this to evaluators during your presentation to demonstrate multi-tenant API integration!
                </p>
              </div>

              {/* Language Switcher */}
              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
                {[
                  { id: 'react' as const, label: 'React / MERN App' },
                  { id: 'vanilla' as const, label: 'HTML / Vanilla JS' },
                  { id: 'powershell' as const, label: 'PowerShell' },
                  { id: 'curl' as const, label: 'cURL' },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setConsentCodeTab(l.id)}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      consentCodeTab === l.id
                        ? 'bg-white dark:bg-slate-700 text-indigo-600 dark:text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Code Snippets */}
            {consentCodeTab === 'react' && (
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span>Step 1: Install or drop the banner component into any React / MERN site:</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(`// In external MERN App (e.g. App.jsx or Root layout)
import { useEffect, useState } from 'react';

export function NexusCookieConsent({ apiKey }) {
  const [policy, setPolicy] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // 1. Fetch centralized privacy & cookie policy
    fetch('http://localhost:3000/api/v1/consent/policy')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.data?.policy?.enabled) {
          setPolicy(data.data.policy);
          const saved = localStorage.getItem('nexus_consent_status');
          if (!saved) setVisible(true);
        }
      });
  }, []);

  const handleDecision = async (accepted) => {
    localStorage.setItem('nexus_consent_status', accepted ? 'all' : 'essential');
    setVisible(false);

    // 2. Report decision back to Nexus API for compliance audit
    await fetch('http://localhost:3000/api/v1/consent/record', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'X-API-Key': apiKey } : {})
      },
      body: JSON.stringify({
        visitorId: 'vis_' + Math.random().toString(36).substring(2, 9),
        domain: window.location.hostname,
        accepted,
        categories: { strictly_necessary: true, analytics: accepted, marketing: accepted }
      })
    });
  };

  if (!visible || !policy) return null;

  return (
    <div style={{ position: 'fixed', bottom: 16, right: 16, maxWidth: 400, background: '#1e293b', color: '#fff', padding: 20, borderRadius: 12, boxShadow: '0 20px 25px -5px rgba(0,0,0,0.5)', zIndex: 9999 }}>
      <h4 style={{ margin: '0 0 8px 0', fontSize: 16, fontWeight: 'bold' }}>{policy.bannerTitle}</h4>
      <p style={{ margin: '0 0 16px 0', fontSize: 13, color: '#cbd5e1' }}>{policy.bannerMessage}</p>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={() => handleDecision(false)} style={{ padding: '6px 14px', borderRadius: 6, border: '1px solid #475569', background: 'transparent', color: '#fff', cursor: 'pointer' }}>
          Essential Only
        </button>
        <button onClick={() => handleDecision(true)} style={{ padding: '6px 16px', borderRadius: 6, border: 'none', background: '#4f46e5', color: '#fff', fontWeight: 'bold', cursor: 'pointer' }}>
          Accept All
        </button>
      </div>
    </div>
  );
}`);
                      toast.success('React code snippet copied!');
                    }}
                    className="inline-flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy Code
                  </button>
                </div>
                <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`// In external MERN App (e.g. App.jsx or Root layout)
import { useEffect, useState } from 'react';

export function NexusCookieConsent({ apiKey }) {
  const [policy, setPolicy] = useState(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    // 1. Fetch centralized privacy & cookie policy from Nexus CaaS API
    fetch('http://localhost:3000/api/v1/consent/policy')
      .then(res => res.json())
      .then(data => {
        if (data.success && data.data?.policy?.enabled) {
          setPolicy(data.data.policy);
          const saved = localStorage.getItem('nexus_consent_status');
          if (!saved) setVisible(true);
        }
      });
  }, []);

  const handleDecision = async (accepted) => {
    localStorage.setItem('nexus_consent_status', accepted ? 'all' : 'essential');
    setVisible(false);

    // 2. Report decision back to Nexus API for compliance audit
    await fetch('http://localhost:3000/api/v1/consent/record', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey ? { 'X-API-Key': apiKey } : {})
      },
      body: JSON.stringify({
        visitorId: 'vis_' + Math.random().toString(36).substring(2, 9),
        domain: window.location.hostname,
        accepted,
        categories: { strictly_necessary: true, analytics: accepted, marketing: accepted }
      })
    });
  };

  if (!visible || !policy) return null;

  return (
    <div style={{ position: 'fixed', bottom: 16, right: 16, maxWidth: 400, background: '#1e293b', color: '#fff', padding: 20, borderRadius: 12, zIndex: 9999 }}>
      <h4>{policy.bannerTitle}</h4>
      <p>{policy.bannerMessage}</p>
      <button onClick={() => handleDecision(false)}>Essential Only</button>
      <button onClick={() => handleDecision(true)}>Accept All</button>
    </div>
  );
}`}
                </pre>
              </div>
            )}

            {consentCodeTab === 'vanilla' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Drop this lightweight script into any HTML / PHP / Next.js website before <code className="text-indigo-400">&lt;/body&gt;</code>:
                </p>
                <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`<!-- Nexus Consent Management as a Service -->
<script>
(async function() {
  if (localStorage.getItem('nexus_consent_decided')) return;
  try {
    const res = await fetch('http://localhost:3000/api/v1/consent/policy');
    const { data } = await res.json();
    if (!data?.policy?.enabled) return;

    const banner = document.createElement('div');
    banner.id = 'nexus-consent-banner';
    banner.style.cssText = 'position:fixed;bottom:20px;left:20px;right:20px;max-width:440px;background:#0f172a;color:#f8fafc;padding:20px;border-radius:12px;box-shadow:0 10px 25px rgba(0,0,0,0.5);z-index:99999;font-family:sans-serif;';
    banner.innerHTML = \`
      <h3 style="margin:0 0 6px 0;font-size:15px;font-weight:600;">\${data.policy.bannerTitle}</h3>
      <p style="margin:0 0 14px 0;font-size:12px;color:#94a3b8;line-height:1.5;">\${data.policy.bannerMessage}</p>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button id="nexus-btn-essential" style="padding:6px 14px;border:1px solid #334155;border-radius:6px;background:transparent;color:#f8fafc;cursor:pointer;font-size:12px;">Essential Only</button>
        <button id="nexus-btn-accept" style="padding:6px 16px;border:none;border-radius:6px;background:#4f46e5;color:#fff;font-weight:bold;cursor:pointer;font-size:12px;">Accept All</button>
      </div>\`;
    document.body.appendChild(banner);

    const record = async (accepted) => {
      localStorage.setItem('nexus_consent_decided', 'true');
      banner.remove();
      await fetch('http://localhost:3000/api/v1/consent/record', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          visitorId: 'vis_' + Math.random().toString(36).slice(2, 9),
          domain: window.location.hostname,
          accepted
        })
      });
    };
    document.getElementById('nexus-btn-essential').onclick = () => record(false);
    document.getElementById('nexus-btn-accept').onclick = () => record(true);
  } catch(e) {}
})();
</script>`}
                </pre>
              </div>
            )}

            {consentCodeTab === 'powershell' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Test the endpoints directly from Windows PowerShell terminal:
                </p>
                <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`# 1. Fetch live Cookie & Consent Policy (Public Endpoint)
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/consent/policy" -Method Get

# 2. Record visitor consent decision from external college portal
$body = @{
  visitorId = "vis_student_$(Get-Random)"
  domain    = "aurora-college.edu"
  accepted  = $true
  categories = @{
    strictly_necessary = $true
    functional         = $true
    analytics          = $true
    marketing          = $false
  }
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/v1/consent/record" \`
  -Method Post \`
  -Headers @{ "Content-Type" = "application/json" } \`
  -Body $body

# 3. Check visitor consent status
Invoke-RestMethod -Uri "http://localhost:3000/api/v1/consent/check/vis_ext_92a18b" -Method Get`}
                </pre>
              </div>
            )}

            {consentCodeTab === 'curl' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Test using standard cURL commands:
                </p>
                <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`# 1. Fetch Consent Policy
curl http://localhost:3000/api/v1/consent/policy

# 2. Record Visitor Consent Decision
curl -X POST http://localhost:3000/api/v1/consent/record \\
  -H "Content-Type: application/json" \\
  -d '{
    "visitorId": "vis_ext_live_01",
    "domain": "student-portal.ac.in",
    "accepted": true,
    "categories": { "strictly_necessary": true, "analytics": true, "marketing": false }
  }'

# 3. Check Visitor Status
curl http://localhost:3000/api/v1/consent/check/vis_ext_live_01`}
                </pre>
              </div>
            )}
          </div>
        </div>
      ) : tab === 'tickets' ? (
        <div className="space-y-8">
          {/* Hero Banner */}
          <div className="rounded-2xl border border-sky-100 dark:border-sky-900/50 bg-gradient-to-br from-sky-50/50 via-white to-indigo-50/30 dark:from-slate-900 dark:via-slate-900 dark:to-sky-950/20 p-6 md:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300 text-xs font-semibold">
                  <QrCode className="h-3.5 w-3.5" />
                  Ticketing &amp; Verification as a Service (TaaS)
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Dynamic HMAC-Signed QR Passes &amp; Check-In Service
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl leading-relaxed">
                  Empower external college portals and student websites that only post basic notices. With Nexus TaaS, they can issue anti-fraud, 5-minute expiring cryptographic QR passes (<code className="text-indigo-500 font-mono">NXQR2</code>), perform instant door check-ins, and auto-issue verified attendance certificates.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  TaaS Engine: Live Active
                </span>
              </div>
            </div>

            {/* Feature Value Props */}
            <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-1">
                  <RefreshCw className="h-4 w-4" />
                  <span className="text-xs font-bold">5-Min Expiring Tokens</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Time-based cryptographic payload stops proxy attendance and screenshot forwarding dead in its tracks.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-1">
                  <ShieldCheck className="h-4 w-4" />
                  <span className="text-xs font-bold">Cryptographic HMAC-SHA256</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Each pass is signed with tenant secrets; any altered payload or event ID mismatch is instantly rejected.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 mb-1">
                  <QrCode className="h-4 w-4" />
                  <span className="text-xs font-bold">Instant Door Verification</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Single endpoint check-in with sub-50ms latency across high-throughput campus auditorium gates.
                </p>
              </div>

              <div className="p-4 rounded-xl bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/60 shadow-sm">
                <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400 mb-1">
                  <Ticket className="h-4 w-4" />
                  <span className="text-xs font-bold">Auto Digital Certificates</span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Upon verified door check-in, system automatically creates and signs a verifiable digital certificate.
                </p>
              </div>
            </div>
          </div>

          {/* Interactive Playground: Issue Ticket & Simulate Door Check-In */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Left: Issue Ticket Form */}
            <form
              onSubmit={handleIssueTicket}
              className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5"
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                <div className="flex items-center gap-2">
                  <Ticket className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                    Step 1: Issue Dynamic QR Pass (API Simulation)
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-indigo-600 dark:text-indigo-400 font-bold">
                  POST /api/v1/tickets/issue
                </span>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Target Campus Event
                  </label>
                  <select
                    value={ticketEventId}
                    onChange={(e) => setTicketEventId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                  >
                    {eventsList.map((evt) => (
                      <option key={evt._id} value={evt._id}>
                        {evt.title} ({evt.category} · {evt.mode})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Attendee Name
                    </label>
                    <input
                      type="text"
                      value={ticketAttendeeName}
                      onChange={(e) => setTicketAttendeeName(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500"
                      placeholder="Aniket Sharma"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Attendee Email
                    </label>
                    <input
                      type="email"
                      value={ticketAttendeeEmail}
                      onChange={(e) => setTicketAttendeeEmail(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 font-mono text-[11px]"
                      placeholder="aniket@external-college.edu"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Student Enrollment / Roll No (Optional)
                  </label>
                  <input
                    type="text"
                    value={ticketRollNo}
                    onChange={(e) => setTicketRollNo(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 font-mono text-[11px]"
                    placeholder="2K24CS042"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={issuingTicket}
                    className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                  >
                    {issuingTicket ? (
                      <>
                        <RefreshCw className="h-4 w-4 animate-spin" />
                        Generating Dynamic Cryptographic Pass...
                      </>
                    ) : (
                      <>
                        <QrCode className="h-4 w-4" />
                        Issue HMAC Dynamic Pass
                      </>
                    )}
                  </button>
                </div>
              </div>
            </form>

            {/* Right: Rendered Pass & Door Check-In Simulator */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <QrCode className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                      Step 2: Live Pass &amp; Door Verification
                    </h3>
                  </div>
                  <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400 font-bold">
                    POST /api/v1/attendance/check-in
                  </span>
                </div>

                {issuedPass ? (
                  <div className="mt-4 space-y-4">
                    {/* Rendered Pass Card */}
                    <div className="rounded-xl border border-indigo-200 dark:border-indigo-800 bg-slate-50 dark:bg-slate-950 p-4 flex flex-col sm:flex-row items-center gap-5 shadow-sm">
                      <div className="shrink-0 bg-white p-2.5 rounded-xl border border-slate-200 shadow-xs text-center">
                        <img
                          src={issuedPass.qrCodeDataUrl}
                          alt="Dynamic QR Pass"
                          className="w-36 h-36 mx-auto object-contain"
                        />
                        <span className="mt-1 block font-mono text-[10px] font-bold text-slate-800 tracking-wider">
                          {issuedPass.ticketCode}
                        </span>
                      </div>

                      <div className="space-y-1.5 text-xs text-center sm:text-left min-w-0">
                        <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-sky-100 dark:bg-sky-900/60 text-sky-700 dark:text-sky-300">
                          Expires in 5:00 min
                        </span>
                        <h4 className="font-bold text-slate-900 dark:text-white text-sm line-clamp-1">
                          {issuedPass.event?.title}
                        </h4>
                        <p className="text-[11px] text-slate-500">
                          Attendee: <strong>{issuedPass.attendee?.name}</strong> ({issuedPass.attendee?.email})
                        </p>
                        <p className="text-[10px] font-mono text-slate-400 truncate max-w-xs">
                          Token: {issuedPass.qrToken}
                        </p>
                      </div>
                    </div>

                    {/* Check In Action Button */}
                    <div className="flex items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        disabled={checkingIn}
                        onClick={() => handleSimulateCheckIn(issuedPass.qrToken)}
                        className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-bold text-white shadow-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
                      >
                        {checkingIn ? (
                          <>
                            <RefreshCw className="h-4 w-4 animate-spin" />
                            Verifying HMAC Signature at Gate...
                          </>
                        ) : (
                          <>
                            <Check className="h-4 w-4" />
                            Simulate Venue Door Check-In
                          </>
                        )}
                      </button>
                    </div>

                    {/* Result Card */}
                    {checkInResult && (
                      <div
                        className={`p-3.5 rounded-xl text-xs font-mono border ${
                          checkInResult.error
                            ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                        }`}
                      >
                        {checkInResult.error ? (
                          <p>❌ {checkInResult.error}</p>
                        ) : (
                          <div className="space-y-1">
                            <p className="font-bold">✅ Check-In Verified Successfully!</p>
                            <p className="text-[11px]">
                              Attendee: {checkInResult.student?.name || checkInResult.ticketCode} · Method: {checkInResult.method || 'dynamic_qr'}
                            </p>
                            {checkInResult.certificate && (
                              <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
                                🎓 Auto-Issued Certificate: {checkInResult.certificate.verificationCode}
                              </p>
                            )}
                            <p className="text-[10px] text-slate-500">
                              Webhook &apos;attendance.checked_in&apos; dispatched to registered subscribers.
                            </p>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="py-16 text-center text-xs text-slate-400">
                    <QrCode className="h-10 w-10 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
                    <p className="font-semibold text-slate-700 dark:text-slate-300">No ticket issued in playground yet</p>
                    <p className="text-[11px] text-slate-400 mt-1">
                      Fill the form on the left to issue a live cryptographic QR pass and test gate check-in.
                    </p>
                  </div>
                )}
              </div>

              <div className="text-[11px] text-slate-500 pt-3 border-t border-slate-200 dark:border-slate-800">
                💡 <strong>Viva Point:</strong> External colleges integrate this API so their students get real-time anti-fraud entry passes while they use our door scanner.
              </div>
            </div>
          </div>

          {/* Integration Snippets */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <Code2 className="h-4 w-4 text-sky-500" />
                  External Integration Code: How Other Sites Use This Service
                </h3>
              </div>

              <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs font-medium">
                {[
                  { id: 'react' as const, label: 'React / MERN App' },
                  { id: 'powershell' as const, label: 'PowerShell' },
                  { id: 'curl' as const, label: 'cURL' },
                ].map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setTicketCodeTab(l.id)}
                    className={`px-3 py-1 rounded-md transition-colors ${
                      ticketCodeTab === l.id
                        ? 'bg-white dark:bg-slate-700 text-sky-600 dark:text-white font-semibold shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            </div>

            {ticketCodeTab === 'react' && (
              <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`// 1. External MERN App: Student registers on simple college page
async function registerStudentAndGetPass(eventId, studentData) {
  const res = await fetch('http://localhost:3000/api/v1/tickets/issue', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': '<COLLEGE_TENANT_API_KEY>'
    },
    body: JSON.stringify({
      eventId: eventId,
      attendeeName: studentData.name,
      attendeeEmail: studentData.email,
      rollNo: studentData.rollNo
    })
  });
  const { data } = await res.json();
  
  // data contains:
  // - data.ticketCode    => "NX-8K9P2M4Q"
  // - data.qrCodeDataUrl => "data:image/png;base64,..." (Render directly in <img />)
  // - data.qrToken       => "NXQR2.eyJ..." (HMAC-signed 5-minute token)
  return data;
}

// 2. Door Scanner Web App: Organizer scans QR and checks in student
async function verifyDoorQr(scannedQrToken) {
  const res = await fetch('http://localhost:3000/api/v1/attendance/check-in', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': '<COLLEGE_TENANT_API_KEY>'
    },
    body: JSON.stringify({ qrToken: scannedQrToken })
  });
  return await res.json(); // Returns attended status + auto-issued certificate!
}`}
              </pre>
            )}

            {ticketCodeTab === 'powershell' && (
              <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`# 1. Issue an HMAC Dynamic QR Pass for any attendee
$body = @{
  eventId       = "${eventsList[0]?._id || 'evt_001'}"
  attendeeName  = "Pooja Hegde"
  attendeeEmail = "pooja.hegde@external-campus.edu"
  rollNo        = "2024CS088"
} | ConvertTo-Json

$pass = Invoke-RestMethod -Uri "http://localhost:3000/api/v1/tickets/issue" \`
  -Method Post \`
  -Headers @{ "Content-Type" = "application/json" } \`
  -Body $body

Write-Host "Ticket Code: " $pass.data.ticketCode
Write-Host "QR Token:    " $pass.data.qrToken

# 2. Door Gate Scan & Verification (Auto-issues Certificate)
$checkInBody = @{
  qrToken = $pass.data.qrToken
} | ConvertTo-Json

Invoke-RestMethod -Uri "http://localhost:3000/api/v1/attendance/check-in" \`
  -Method Post \`
  -Headers @{ "Content-Type" = "application/json" } \`
  -Body $checkInBody`}
              </pre>
            )}

            {ticketCodeTab === 'curl' && (
              <pre className="bg-slate-950 p-4 rounded-xl overflow-x-auto text-emerald-400 font-mono text-xs leading-relaxed max-h-80">
{`# 1. Issue Dynamic Pass
curl -X POST http://localhost:3000/api/v1/tickets/issue \\
  -H "Content-Type: application/json" \\
  -d '{
    "eventId": "${eventsList[0]?._id || 'evt_001'}",
    "attendeeName": "Pooja Hegde",
    "attendeeEmail": "pooja.hegde@external-campus.edu",
    "rollNo": "2024CS088"
  }'

# 2. Door Gate Attendance Check-In
curl -X POST http://localhost:3000/api/v1/attendance/check-in \\
  -H "Content-Type: application/json" \\
  -d '{
    "qrToken": "<NXQR2_TOKEN_FROM_STEP_1>"
  }'`}
              </pre>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-8">
          {/* OpenAPI Endpoint Table */}
          {openApiSpec?.paths && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Versioned API v1 Contract (OpenAPI 3.0.3)
                </h2>
                <span className="font-mono text-xs text-slate-500">Base: /api/v1</span>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                {Object.entries(openApiSpec.paths as Record<string, Record<string, { summary?: string }>>).flatMap(
                  ([route, methods]) =>
                    Object.entries(methods).map(([method, meta]) => (
                      <div key={`${method}-${route}`} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
                        <span className="w-16 font-mono font-bold uppercase text-indigo-600 dark:text-indigo-400 shrink-0">
                          {method}
                        </span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-white sm:w-64 shrink-0">
                          /api/v1{route}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">{meta.summary}</span>
                      </div>
                    ))
                )}
              </div>
            </div>
          )}

          {/* Request Logs & Security Audit Trail */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  API v1 Request Logs
                </h3>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto text-xs">
                {requestLogs.map((log) => (
                  <div key={log._id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono text-slate-900 dark:text-white truncate">
                        <span className="font-bold">{log.method}</span> {log.route}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                        {log.clientName || 'Caller'} · {log.requestId}
                      </p>
                    </div>
                    <div className="text-right shrink-0 font-mono tabular-nums">
                      <span
                        className={
                          log.statusCode < 400
                            ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                            : 'text-rose-600 dark:text-rose-400 font-semibold'
                        }
                      >
                        {log.statusCode}
                      </span>
                      <span className="block text-[11px] text-slate-400">{log.latencyMs}ms</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  Tenant Security Audit Trail
                </h3>
              </div>
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-96 overflow-y-auto text-xs">
                {auditLogs.map((aud) => (
                  <div key={aud._id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-mono font-semibold text-slate-900 dark:text-white">
                        {aud.action}
                      </p>
                      <p className="text-slate-500 dark:text-slate-400 truncate">
                        {aud.actorEmail || aud.actorId} · {aud.resourceType} ({aud.resourceId})
                      </p>
                    </div>
                    <span className="text-slate-400 text-[11px] shrink-0 tabular-nums">
                      {new Date(aud.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
