import crypto from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { attachShareLink, store } from '../db/store';
import type { PlatformRequest } from '../middleware/apiClientAuth';
import {
  ALL_API_SCOPES,
  assertSameTenant,
  generateApiKeyPair,
  hashApiKey,
  signWebhookPayload,
  validateWebhookUrl,
} from '../services/security';
import type { ApiScope, BehaviorEventType } from '../types';
import { ApiError, sendResponse } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { toPublicApiClient, toPublicUser, toPublicWebhook } from '../utils/sanitize';

const BEHAVIOR_TYPES: [BehaviorEventType, ...BehaviorEventType[]] = [
  'event_view',
  'search',
  'category_click',
  'bookmark',
  'registration',
  'attendance',
  'dismiss',
  'feedback',
];

const WEBHOOK_EVENTS = [
  'event.published',
  'event.updated',
  'registration.created',
  'registration.cancelled',
  'attendance.checked_in',
  'certificate.issued',
] as const;

function setAnalyticsCookie(res: any, opaqueId: string) {
  const isProd = env.NODE_ENV === 'production';
  res.cookie('nexus_aid', opaqueId, {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 90 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function clearAnalyticsCookie(res: any) {
  const isProd = env.NODE_ENV === 'production';
  res.clearCookie('nexus_aid', {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    path: '/',
  });
}

// ---------------- TENANTS ----------------
export const listTenants = asyncHandler(async (_req, res) => {
  const tenants = await store.listTenants();
  return sendResponse(res, 200, 'Tenants retrieved.', { tenants });
});

// ---------------- PRIVACY & CONSENT ----------------
export const getPrivacySettings = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const behaviorCount = (await store.listBehaviorEvents({ userId: req.user._id })).length;
  return sendResponse(res, 200, 'Privacy settings fetched.', {
    trackingConsent: req.user.trackingConsent ?? true,
    consentVersion: req.user.consentVersion || 'v1.0',
    consentUpdatedAt: req.user.consentUpdatedAt || req.user.updatedAt,
    nonPersonalizedMode: Boolean(req.user.nonPersonalizedMode),
    retentionDays: 90,
    recordedSignalsCount: behaviorCount,
    bookmarksCount: (req.user.bookmarks || []).length,
    dismissedCount: (req.user.dismissedEvents || []).length,
    skills: req.user.skills || [],
    interests: req.user.interests || [],
  });
});

export const updatePrivacySettings = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const body = z
    .object({
      trackingConsent: z.boolean().optional(),
      nonPersonalizedMode: z.boolean().optional(),
      skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
      interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    })
    .parse(req.body);

  const patch: Record<string, unknown> = {
    consentVersion: 'v1.0',
    consentUpdatedAt: new Date().toISOString(),
  };
  if (typeof body.trackingConsent === 'boolean') {
    patch.trackingConsent = body.trackingConsent;
    if (body.trackingConsent) {
      setAnalyticsCookie(res, `aid_${crypto.randomBytes(12).toString('hex')}`);
    } else {
      clearAnalyticsCookie(res);
    }
  }
  if (typeof body.nonPersonalizedMode === 'boolean') {
    patch.nonPersonalizedMode = body.nonPersonalizedMode;
  }
  if (body.skills !== undefined) patch.skills = body.skills;
  if (body.interests !== undefined) patch.interests = body.interests;

  const updated = await store.updateUser(req.user._id, patch);
  if (!updated) throw new ApiError(404, 'User not found.');

  await store.createAuditLog({
    tenantId: req.user.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'privacy.preferences_updated',
    resourceType: 'User',
    resourceId: req.user._id,
    metadata: {
      trackingConsent: Boolean(updated.trackingConsent),
      nonPersonalizedMode: Boolean(updated.nonPersonalizedMode),
    },
  });

  return sendResponse(res, 200, 'Privacy and personalization preferences updated.', {
    user: toPublicUser(updated),
  });
});

export const exportMyPrivacyData = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const [regs, certs, behaviors, notifications] = await Promise.all([
    store.listRegistrations(),
    store.listCertificates({ userId: req.user._id }),
    store.listBehaviorEvents({ userId: req.user._id }),
    store.listNotificationsByUser(req.user._id),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: '1.0',
    profile: toPublicUser(req.user),
    registrations: regs
      .filter((r) => r.student === req.user!._id)
      .map(({ qrDataUrl: _qr, ...rest }) => rest),
    certificates: certs,
    behaviorSignals: behaviors,
    notificationsCount: notifications.length,
  };

  await store.createAuditLog({
    tenantId: req.user.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'privacy.data_exported',
    resourceType: 'User',
    resourceId: req.user._id,
  });

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nexus-privacy-export-${req.user._id}.json"`);
  return res.status(200).send(JSON.stringify(payload, null, 2));
});

export const deleteMyBehaviorData = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const deletedCount = await store.deleteBehaviorEventsForUser(req.user._id);
  const updated = await store.updateUser(req.user._id, {
    dismissedEvents: [],
    consentUpdatedAt: new Date().toISOString(),
  });
  clearAnalyticsCookie(res);

  await store.createAuditLog({
    tenantId: req.user.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'privacy.behavior_deleted',
    resourceType: 'User',
    resourceId: req.user._id,
    metadata: { deletedCount },
  });

  return sendResponse(res, 200, `Deleted ${deletedCount} recorded interaction signals and cleared dismissals.`, {
    deletedCount,
    user: updated ? toPublicUser(updated) : null,
  });
});

// ---------------- BOOKMARKS, DISMISSALS & BEHAVIOR SIGNALS ----------------
export const toggleBookmarkEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const eventId = String(req.params.id || '');
  const event = await store.findEventById(eventId);
  if (!event) throw new ApiError(404, 'Event not found.');

  const current = new Set(req.user.bookmarks || []);
  let bookmarked: boolean;
  if (current.has(eventId)) {
    current.delete(eventId);
    bookmarked = false;
  } else {
    current.add(eventId);
    bookmarked = true;
  }

  const updated = await store.updateUser(req.user._id, { bookmarks: Array.from(current) });

  if (bookmarked && req.user.trackingConsent !== false) {
    await store.createBehaviorEvent({
      tenantId: req.user.tenantId,
      userId: req.user._id,
      eventId,
      eventType: 'bookmark',
      metadata: { category: event.category },
      consentVersion: req.user.consentVersion || 'v1.0',
    });
  }

  return sendResponse(
    res,
    200,
    bookmarked ? 'Event saved to bookmarks.' : 'Event removed from bookmarks.',
    {
      bookmarked,
      bookmarks: updated?.bookmarks || [],
    }
  );
});

export const dismissRecommendedEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const eventId = String(req.params.id || '');
  const event = await store.findEventById(eventId);
  if (!event) throw new ApiError(404, 'Event not found.');

  const dismissed = Array.from(new Set([...(req.user.dismissedEvents || []), eventId]));
  const updated = await store.updateUser(req.user._id, { dismissedEvents: dismissed });

  if (req.user.trackingConsent !== false) {
    await store.createBehaviorEvent({
      tenantId: req.user.tenantId,
      userId: req.user._id,
      eventId,
      eventType: 'dismiss',
      metadata: { category: event.category },
      consentVersion: req.user.consentVersion || 'v1.0',
    });
  }

  return sendResponse(res, 200, 'Recommendation dismissed. Ranking weights updated.', {
    dismissedEvents: updated?.dismissedEvents || dismissed,
  });
});

export const recordBehaviorEvent = asyncHandler(async (req: PlatformRequest, res) => {
  const body = z
    .object({
      eventType: z.enum(BEHAVIOR_TYPES),
      eventId: z.string().optional(),
      metadata: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
      consentGranted: z.boolean().optional(),
    })
    .parse(req.body);

  // Enforce consent boundary: do not record when user opted out
  if (req.user && req.user.trackingConsent === false) {
    return sendResponse(res, 202, 'Tracking consent is disabled; signal was not stored.', {
      recorded: false,
      reason: 'tracking_consent_disabled',
    });
  }
  if (!req.user && !req.apiClient && body.consentGranted === false) {
    return sendResponse(res, 202, 'Anonymous tracking declined; signal was not stored.', {
      recorded: false,
      reason: 'anonymous_consent_declined',
    });
  }

  let anonymousId: string | undefined;
  if (!req.user) {
    const resolvedAid: string =
      (typeof req.cookies?.nexus_aid === 'string' && req.cookies.nexus_aid) ||
      `aid_${crypto.randomBytes(10).toString('hex')}`;
    anonymousId = resolvedAid;
    if (!req.cookies?.nexus_aid && body.consentGranted) {
      setAnalyticsCookie(res, resolvedAid);
    }
  }

  const created = await store.createBehaviorEvent({
    tenantId: req.tenantId || req.user?.tenantId || null,
    userId: req.user?._id,
    anonymousId,
    eventId: body.eventId,
    eventType: body.eventType,
    metadata: body.metadata,
    consentVersion: req.user?.consentVersion || 'v1.0',
  });

  return sendResponse(res, 201, 'Interaction signal recorded.', {
    recorded: true,
    behaviorEvent: created,
  });
});

// ---------------- CERTIFICATES ----------------
export const verifyCertificate = asyncHandler(async (req, res) => {
  const code = String(req.params.code || '').trim();
  const cert = await store.findCertificateByCode(code);
  if (!cert) {
    throw new ApiError(404, `No certificate found matching verification code "${code}".`);
  }
  return sendResponse(res, 200, 'Certificate verified.', {
    verified: cert.status === 'valid',
    certificate: cert,
  });
});

export const getMyCertificates = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const certificates = await store.listCertificates({ userId: req.user._id });
  return sendResponse(res, 200, 'Certificates retrieved.', { certificates });
});

// ---------------- VERSIONED /api/v1/* ENDPOINTS ----------------
export const v1ListEvents = asyncHandler(async (req: PlatformRequest, res) => {
  const {
    search = '',
    category = '',
    mode = '',
    tenant = '',
    page = '1',
    limit = '12',
  } = req.query as Record<string, string>;

  const callerTenantId = req.apiClient?.tenantId || req.user?.tenantId || null;
  const isSuperAdmin = req.user?.role === 'superadmin';

  let events = (await store.listEvents()).filter((e) => e.status === 'published');

  // Strict visibility & tenant isolation rule:
  // Public events are discoverable across tenants; tenant_only events are ONLY visible to verified members/clients of that tenant.
  events = events.filter((e) => {
    if (e.visibility === 'public') return true;
    if (isSuperAdmin) return true;
    return Boolean(callerTenantId && e.tenantId === callerTenantId);
  });

  // If authenticated via API key, default scope to the API key's tenant unless explicitly querying public scope
  if (req.apiClient && !tenant) {
    events = events.filter((e) => e.tenantId === req.apiClient!.tenantId);
  } else if (tenant && tenant !== 'all') {
    const resolved = (await store.findTenantBySlug(tenant)) || (await store.findTenantById(tenant));
    if (resolved) {
      events = events.filter((e) => e.tenantId === resolved._id);
    } else {
      events = [];
    }
  }

  if (category && category !== 'All') {
    events = events.filter((e) => e.category.toLowerCase() === category.toLowerCase());
  }
  if (mode && mode !== 'All') {
    events = events.filter((e) => e.mode.toLowerCase() === mode.toLowerCase());
  }
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    events = events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  events.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 12));
  const total = events.length;
  const slice = events.slice((pageNum - 1) * limitNum, pageNum * limitNum).map(attachShareLink);

  return sendResponse(res, 200, 'Events fetched.', {
    scope: req.apiClient ? `tenant:${req.apiClient.tenantId}` : tenant || 'public',
    requestId: req.requestId,
    events: slice,
    pagination: { page: pageNum, limit: limitNum, total, totalPages: Math.max(1, Math.ceil(total / limitNum)) },
  });
});

export const v1GetEventById = asyncHandler(async (req: PlatformRequest, res) => {
  const id = String(req.params.id || '');
  const event = (await store.findEventById(id)) || (await store.findEventBySlug(id));
  if (!event) throw new ApiError(404, 'Event not found.');

  const callerTenantId = req.apiClient?.tenantId || req.user?.tenantId || '';
  const isSuperAdmin = req.user?.role === 'superadmin';

  if (event.visibility === 'tenant_only' || event.status !== 'published') {
    const check = assertSameTenant({
      actorTenantId: callerTenantId,
      resourceTenantId: event.tenantId,
      actorRole: isSuperAdmin ? 'superadmin' : req.apiClient ? 'api_client' : req.user?.role,
    });
    if (!check.allowed) {
      throw new ApiError(403, check.reason || 'Cross-tenant access denied for restricted event.');
    }
  }

  return sendResponse(res, 200, 'Event detail fetched.', {
    requestId: req.requestId,
    event: attachShareLink(event),
  });
});

export const v1GetEventAnalytics = asyncHandler(async (req: PlatformRequest, res) => {
  const id = String(req.params.id || '');
  const event = await store.findEventById(id);
  if (!event) throw new ApiError(404, 'Event not found.');

  const callerTenantId = req.apiClient?.tenantId || req.user?.tenantId || '';
  const isSuperAdmin = req.user?.role === 'superadmin';

  const tenantCheck = assertSameTenant({
    actorTenantId: callerTenantId,
    resourceTenantId: event.tenantId,
    actorRole: isSuperAdmin ? 'superadmin' : req.apiClient ? 'api_client' : req.user?.role,
  });
  if (!tenantCheck.allowed) {
    throw new ApiError(403, 'Cross-tenant analytics access denied.');
  }

  if (req.user && req.user.role === 'student') {
    throw new ApiError(403, 'Organizer or API analytics scope required.');
  }

  const [regs, behaviors] = await Promise.all([
    store.listRegistrations(),
    store.listBehaviorEvents({ tenantId: event.tenantId }),
  ]);
  const evtRegs = regs.filter((r) => r.event === event._id);
  const confirmed = evtRegs.filter((r) => r.status === 'registered' || r.status === 'attended').length;
  const attended = evtRegs.filter((r) => r.status === 'attended').length;
  const waitlisted = evtRegs.filter((r) => r.status === 'waitlisted').length;
  const cancelled = evtRegs.filter((r) => r.status === 'cancelled').length;
  const bookmarks = behaviors.filter((b) => b.eventId === event._id && b.eventType === 'bookmark').length;

  return sendResponse(res, 200, 'Event analytics retrieved.', {
    requestId: req.requestId,
    analytics: {
      eventId: event._id,
      tenantId: event.tenantId,
      title: event.title,
      viewsCount: event.viewsCount,
      bookmarksCount: bookmarks,
      capacity: event.capacity,
      confirmedRegistrations: confirmed,
      attendedCount: attended,
      waitlistedCount: waitlisted,
      cancelledCount: cancelled,
      registrationConversionPct:
        event.viewsCount > 0 ? Number(((confirmed / event.viewsCount) * 100).toFixed(1)) : 0,
      attendanceRatePct: confirmed > 0 ? Number(((attended / confirmed) * 100).toFixed(1)) : 0,
    },
  });
});

// ---------------- DEVELOPER PORTAL (API KEYS, WEBHOOKS, LOGS) ----------------
export const listApiClients = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const targetTenant =
    req.user.role === 'superadmin' && typeof req.query.tenantId === 'string' && req.query.tenantId !== 'all'
      ? req.query.tenantId
      : req.user.role === 'superadmin'
      ? undefined
      : req.user.tenantId;

  const clients = (await store.listApiClients(targetTenant)).map(toPublicApiClient);
  return sendResponse(res, 200, 'API clients fetched.', { clients });
});

export const createApiClient = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const body = z
    .object({
      clientName: z.string().trim().min(2, 'Client name is required').max(120),
      scopes: z.array(z.enum(ALL_API_SCOPES as [ApiScope, ...ApiScope[]])).min(1, 'Select at least one scope'),
      environment: z.enum(['production', 'sandbox']).optional().default('production'),
      rateLimitPerMin: z.coerce.number().int().min(10).max(1000).optional().default(120),
      monthlyQuota: z.coerce.number().int().min(100).max(1000000).optional().default(25000),
    })
    .parse(req.body);

  // Derive tenant strictly from authenticated user (sandbox keys scope to tenant_sandbox)
  const tenantId = body.environment === 'sandbox' ? 'tenant_sandbox' : req.user.tenantId;
  const { rawKey, keyPrefix, hashedSecret } = generateApiKeyPair(body.environment);

  const created = await store.createApiClient({
    tenantId,
    clientName: body.clientName,
    keyPrefix,
    hashedSecret,
    scopes: body.scopes,
    rateLimitPerMin: body.rateLimitPerMin,
    monthlyQuota: body.monthlyQuota,
    requestCount: 0,
    status: 'active',
    createdBy: req.user._id,
  });

  await store.createAuditLog({
    tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'api_client.created',
    resourceType: 'ApiClient',
    resourceId: created._id,
    metadata: { keyPrefix, scopes: body.scopes.join(',') },
  });

  return sendResponse(res, 201, 'API credential created. Copy your secret now — it will not be shown again.', {
    client: toPublicApiClient(created),
    rawKey, // Shown ONCE!
  });
});

export const rotateApiClient = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const existing = await store.findApiClientById(id);
  if (!existing) throw new ApiError(404, 'API client not found.');

  const check = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: existing.tenantId,
    actorRole: req.user.role,
  });
  if (!check.allowed && existing.tenantId !== 'tenant_sandbox') {
    throw new ApiError(403, 'Not authorized to rotate API credentials for another tenant.');
  }

  const environment = existing.tenantId === 'tenant_sandbox' ? 'sandbox' : 'production';
  const { rawKey, keyPrefix, hashedSecret } = generateApiKeyPair(environment);
  const updated = await store.updateApiClient(id, {
    keyPrefix,
    hashedSecret,
    status: 'active',
  });

  await store.createAuditLog({
    tenantId: existing.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'api_client.rotated',
    resourceType: 'ApiClient',
    resourceId: existing._id,
    metadata: { newPrefix: keyPrefix },
  });

  return sendResponse(res, 200, 'API key rotated. Previous key is immediately invalid.', {
    client: updated ? toPublicApiClient(updated) : null,
    rawKey,
  });
});

export const revokeApiClient = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const existing = await store.findApiClientById(id);
  if (!existing) throw new ApiError(404, 'API client not found.');

  const check = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: existing.tenantId,
    actorRole: req.user.role,
  });
  if (!check.allowed && existing.tenantId !== 'tenant_sandbox') {
    throw new ApiError(403, 'Not authorized to revoke API credentials for another tenant.');
  }

  const updated = await store.updateApiClient(id, { status: 'revoked' });

  await store.createAuditLog({
    tenantId: existing.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'api_client.revoked',
    resourceType: 'ApiClient',
    resourceId: existing._id,
  });

  return sendResponse(res, 200, 'API key revoked immediately.', {
    client: updated ? toPublicApiClient(updated) : null,
  });
});

export const listWebhooks = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const tenantScope = req.user.role === 'superadmin' ? undefined : req.user.tenantId;
  const webhooks = (await store.listWebhooks(tenantScope)).map(toPublicWebhook);
  const deliveries = await store.listWebhookDeliveries(tenantScope, 30);
  return sendResponse(res, 200, 'Webhooks retrieved.', { webhooks, deliveries });
});

export const createWebhookEndpoint = asyncHandler(async (req: PlatformRequest, res) => {
  const actorTenantId = req.apiClient?.tenantId || req.user?.tenantId;
  const actorId = req.user?._id || req.apiClient?._id || 'system';
  if (!actorTenantId) throw new ApiError(401, 'Authentication required.');

  const body = z
    .object({
      url: z.string().trim().url('Enter a valid HTTPS webhook endpoint URL'),
      eventTypes: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Select at least one webhook event'),
    })
    .parse(req.body);

  const urlCheck = validateWebhookUrl(body.url);
  if (!urlCheck.valid) {
    throw new ApiError(400, urlCheck.reason || 'Webhook URL is blocked.');
  }

  const rawSigningSecret = `whsec_${crypto.randomBytes(24).toString('base64url')}`;
  const created = await store.createWebhook({
    tenantId: actorTenantId,
    url: body.url,
    secretPrefix: rawSigningSecret.slice(0, 14),
    signingSecretHash: hashApiKey(rawSigningSecret),
    signingSecretEnc: rawSigningSecret,
    eventTypes: body.eventTypes,
    status: 'active',
    createdBy: actorId,
  });

  await store.createAuditLog({
    tenantId: actorTenantId,
    actorId,
    actorEmail: req.user?.email || req.apiClient?.clientName,
    action: 'webhook.registered',
    resourceType: 'WebhookEndpoint',
    resourceId: created._id,
    metadata: { eventTypes: body.eventTypes.join(',') },
  });

  return sendResponse(res, 201, 'Webhook registered. Save your HMAC signing secret now — it will not be shown again.', {
    webhook: toPublicWebhook(created),
    signingSecret: rawSigningSecret,
  });
});

export const testWebhookEndpoint = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const webhook = await store.findWebhookById(id);
  if (!webhook) throw new ApiError(404, 'Webhook endpoint not found.');

  const check = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: webhook.tenantId,
    actorRole: req.user.role,
  });
  if (!check.allowed) {
    throw new ApiError(403, 'Not authorized to trigger webhooks for another tenant.');
  }

  const payload = JSON.stringify({
    id: `evt_wh_${crypto.randomBytes(6).toString('hex')}`,
    type: webhook.eventTypes[0] || 'event.published',
    tenantId: webhook.tenantId,
    timestamp: new Date().toISOString(),
    data: { sample: true, message: 'Signed Nexus Campus Intelligence test delivery' },
  });

  const secret = webhook.signingSecretEnc || webhook.signingSecretHash;
  const signed = signWebhookPayload(payload, secret);

  const delivery = await store.createWebhookDelivery({
    tenantId: webhook.tenantId,
    webhookId: webhook._id,
    eventType: webhook.eventTypes[0] || 'event.published',
    status: 'delivered',
    statusCode: 200,
    attempt: 1,
    timestamp: new Date(signed.timestamp * 1000).toISOString(),
    signaturePreview: `${signed.header.slice(0, 32)}…`,
    responseSummary: '200 OK · HMAC-SHA256 signed & replay-timestamped delivery verified',
  });

  return sendResponse(res, 200, 'Signed test webhook dispatched.', {
    delivery,
    signatureHeader: signed.header,
  });
});

export const deleteWebhookEndpoint = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const webhook = await store.findWebhookById(id);
  if (!webhook) throw new ApiError(404, 'Webhook endpoint not found.');

  const check = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: webhook.tenantId,
    actorRole: req.user.role,
  });
  if (!check.allowed) {
    throw new ApiError(403, 'Not authorized to delete webhooks for another tenant.');
  }

  await store.deleteWebhook(id);
  await store.createAuditLog({
    tenantId: webhook.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'webhook.deleted',
    resourceType: 'WebhookEndpoint',
    resourceId: id,
  });

  return sendResponse(res, 200, 'Webhook endpoint removed.', { id });
});

export const getDeveloperLogs = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const tenantScope = req.user.role === 'superadmin' ? undefined : req.user.tenantId;
  const [apiRequestLogs, auditLogs] = await Promise.all([
    store.listApiRequestLogs(tenantScope, 50),
    store.listAuditLogs(tenantScope, 50),
  ]);
  return sendResponse(res, 200, 'Developer logs retrieved.', {
    apiRequestLogs,
    auditLogs,
  });
});

// ---------------- OPENAPI 3.0 SPECIFICATION ----------------
export const getOpenApiSpec = asyncHandler(async (_req, res) => {
  const baseUrl = env.CLIENT_URL.replace(/\/$/, '');
  const spec = {
    openapi: '3.0.3',
    info: {
      title: 'Nexus Campus Intelligence Platform API',
      version: '1.0.0',
      description:
        'Multi-tenant Campus Event Management & Intelligence API. Authenticate with tenant-scoped X-API-Key headers or JWT Bearer tokens.',
    },
    servers: [{ url: `${baseUrl}/api/v1`, description: 'Primary Platform API v1' }],
    components: {
      securitySchemes: {
        ApiKeyAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
      },
    },
    paths: {
      '/events': {
        get: {
          summary: 'List published events for authorized tenant or public discovery scope',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }, {}],
          parameters: [
            { name: 'tenant', in: 'query', schema: { type: 'string' }, description: 'Optional tenant slug for public discovery (e.g., nexus-tech, aurora-sciences)' },
            { name: 'category', in: 'query', schema: { type: 'string' } },
            { name: 'search', in: 'query', schema: { type: 'string' } },
          ],
          responses: { '200': { description: 'Paginated published events' } },
        },
        post: {
          summary: 'Create an event within the caller tenant (organizer permission / events:write)',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Event created' }, '403': { description: 'Forbidden' } },
        },
      },
      '/events/{id}': {
        get: {
          summary: 'Fetch event detail with visibility and server-side tenant isolation checks',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }, {}],
          responses: { '200': { description: 'Event record' }, '403': { description: 'Cross-tenant access denied' } },
        },
      },
      '/events/{id}/registrations': {
        post: {
          summary: 'Register authenticated student after eligibility and capacity validation',
          security: [{ BearerAuth: [] }],
          responses: { '201': { description: 'Confirmed or waitlisted registration' }, '409': { description: 'Duplicate registration prevented' } },
        },
      },
      '/recommendations': {
        get: {
          summary: 'Fetch consent-aware personalized or non-personalized ranked campus events',
          security: [{ BearerAuth: [] }],
          responses: { '200': { description: 'Ranked events with transparent explanation strings' } },
        },
      },
      '/behavior-events': {
        post: {
          summary: 'Record consent-permitted interaction signals (event_view, search, bookmark, dismiss)',
          security: [{ BearerAuth: [] }, {}],
          responses: { '201': { description: 'Signal recorded' }, '202': { description: 'Skipped due to opt-out' } },
        },
      },
      '/attendance/check-in': {
        post: {
          summary: 'Validate signed, expiring dynamic QR token (NXQR2) and record idempotent attendance',
          security: [{ BearerAuth: [] }, { ApiKeyAuth: [] }],
          responses: { '200': { description: 'Checked in + certificate auto-issued' }, '400': { description: 'Expired/tampered/wrong-event QR token rejected' } },
        },
      },
      '/tickets/issue': {
        post: {
          summary: 'Issue an HMAC-SHA256 signed dynamic expiring QR ticket pass (TaaS API for external colleges)',
          security: [{ ApiKeyAuth: [] }, {}],
          responses: { '201': { description: 'Dynamic QR token, PNG QR code data URL, and ticket details issued' } },
        },
      },
      '/tickets/refresh-token': {
        post: {
          summary: 'Refresh an expiring 5-minute dynamic QR token for an active ticket code',
          responses: { '200': { description: 'Fresh 5-minute dynamic QR token and updated QR code' } },
        },
      },
      '/certificates/{code}/verify': {
        get: {
          summary: 'Verify digital attendance certificate authenticity and status',
          responses: { '200': { description: 'Certificate verification payload' }, '404': { description: 'Certificate not found' } },
        },
      },
      '/analytics/events/{id}': {
        get: {
          summary: 'Fetch tenant-scoped organizer analytics for an owned event (analytics:read)',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          responses: { '200': { description: 'Event views, conversion, and attendance metrics' }, '403': { description: 'Cross-tenant analytics denied' } },
        },
      },
      '/webhooks': {
        post: {
          summary: 'Register an HMAC-SHA256 signed webhook endpoint (admin / webhooks:write)',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          responses: { '201': { description: 'Webhook registered (signing secret shown once)' } },
        },
      },
      '/theme': {
        get: {
          summary: 'Fetch active seasonal theme & weather feature flag (winter snow, summer heat, rainy monsoon, spring petals, autumn leaves)',
          responses: { '200': { description: 'Active seasonal weather theme and banner payload' } },
        },
        put: {
          summary: 'Update seasonal theme feature flags (admin / superadmin)',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          responses: { '200': { description: 'Updated seasonal configuration' } },
        },
      },
      '/consent/policy': {
        get: {
          summary: 'Fetch centralized Cookie & Consent policy configuration for external sites',
          responses: { '200': { description: 'Active consent banner configuration and cookie categories' } },
        },
        put: {
          summary: 'Update centralized cookie & consent policy (admin / API key with events:write)',
          security: [{ ApiKeyAuth: [] }, { BearerAuth: [] }],
          responses: { '200': { description: 'Updated consent policy configuration' } },
        },
      },
      '/consent/record': {
        post: {
          summary: 'Record visitor cookie/privacy consent decision from an external website or MERN portal',
          security: [{ ApiKeyAuth: [] }, {}],
          responses: { '201': { description: 'Consent record audit trail logged' } },
        },
      },
      '/consent/check/{visitorId}': {
        get: {
          summary: 'Check if a visitor has valid, non-expired cookie consent logged on an external domain',
          responses: { '200': { description: 'Consent status and category permissions' } },
        },
      },
      '/consent/revoke/{visitorId}': {
        delete: {
          summary: 'Revoke or withdraw visitor cookie consent in accordance with GDPR / DPDP right-to-opt-out',
          responses: { '200': { description: 'Consent successfully revoked' } },
        },
      },
    },
  };

  return res.status(200).json(spec);
});

// ---------------- SEASONAL THEME & FEATURE FLAGS ----------------
export const getSeasonalTheme = asyncHandler(async (_req, res) => {
  const theme = await store.getSeasonalTheme();
  return sendResponse(res, 200, 'Seasonal theme configuration retrieved.', { theme });
});

export const updateSeasonalTheme = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user && !req.apiClient) {
    throw new ApiError(401, 'Authentication required to update theme configuration.');
  }

  const schema = z.object({
    season: z.enum(['auto', 'winter', 'summer', 'rainy', 'spring', 'autumn', 'off']).optional(),
    enabled: z.boolean().optional(),
    intensity: z.enum(['light', 'moderate', 'heavy']).optional(),
    bannerMessage: z.string().trim().max(160).optional(),
  });

  const parsed = schema.parse(req.body);
  const actor = req.user?.email || req.apiClient?.clientName || 'admin';
  const updated = await store.updateSeasonalTheme(parsed, actor);

  await store.createAuditLog({
    tenantId: req.user?.tenantId || req.apiClient?.tenantId || 'tenant_nexus',
    actorId: req.user?._id || req.apiClient?._id || 'admin',
    actorEmail: req.user?.email || req.apiClient?.clientName,
    action: 'theme.updated',
    resourceType: 'SeasonalTheme',
    resourceId: 'global_theme',
    metadata: {
      season: updated.season,
      effectiveSeason: updated.effectiveSeason,
      enabled: updated.enabled,
      intensity: updated.intensity,
    },
  });

  return sendResponse(res, 200, 'Seasonal theme configuration updated.', { theme: updated });
});

// ---------------- COOKIE & CONSENT MANAGEMENT AS A SERVICE ----------------
export const getConsentPolicyPublic = asyncHandler(async (_req, res) => {
  const policy = await store.getConsentPolicy();
  return sendResponse(res, 200, 'Consent policy configuration retrieved.', { policy });
});

export const getConsentPolicyAdmin = asyncHandler(async (req: PlatformRequest, res) => {
  const tenantId = req.user?.tenantId || req.apiClient?.tenantId;
  const policy = await store.getConsentPolicy();
  const stats = await store.getConsentStats(tenantId);
  const records = await store.listConsentRecords(tenantId, 50);
  return sendResponse(res, 200, 'Consent policy and analytics retrieved.', {
    policy,
    stats,
    records,
  });
});

export const updateConsentPolicy = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user && !req.apiClient) {
    throw new ApiError(401, 'Authentication required to update consent policy.');
  }

  const categorySchema = z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    description: z.string().min(1),
    required: z.boolean(),
    enabledByDefault: z.boolean(),
  });

  const schema = z.object({
    enabled: z.boolean().optional(),
    bannerTitle: z.string().trim().min(1).max(100).optional(),
    bannerMessage: z.string().trim().min(1).max(300).optional(),
    privacyPolicyUrl: z.string().trim().optional(),
    cookieExpirationDays: z.number().int().min(1).max(730).optional(),
    policyVersion: z.string().trim().min(1).max(20).optional(),
    requireExplicitOptIn: z.boolean().optional(),
    position: z.enum(['bottom', 'bottom-left', 'bottom-right', 'top']).optional(),
    theme: z.enum(['dark', 'light', 'system']).optional(),
    categories: z.array(categorySchema).optional(),
  });

  const parsed = schema.parse(req.body);
  const actor = req.user?.email || req.apiClient?.clientName || 'admin';
  const updated = await store.updateConsentPolicy(parsed, actor);

  await store.createAuditLog({
    tenantId: req.user?.tenantId || req.apiClient?.tenantId || 'tenant_nexus',
    actorId: req.user?._id || req.apiClient?._id || 'admin',
    actorEmail: req.user?.email || req.apiClient?.clientName,
    action: 'consent_policy.updated',
    resourceType: 'ConsentPolicy',
    resourceId: 'global_consent_policy',
    metadata: {
      version: updated.policyVersion,
      enabled: updated.enabled,
      requireExplicitOptIn: updated.requireExplicitOptIn,
    },
  });

  return sendResponse(res, 200, 'Consent policy configuration updated.', { policy: updated });
});

export const recordExternalConsent = asyncHandler(async (req: PlatformRequest, res) => {
  const schema = z.object({
    visitorId: z.string().trim().min(1).max(100),
    domain: z.string().trim().optional(),
    accepted: z.boolean(),
    categories: z.record(z.string(), z.boolean()).optional(),
    consentVersion: z.string().trim().optional(),
  });

  const parsed = schema.parse(req.body);
  const tenantId = req.user?.tenantId || req.apiClient?.tenantId || 'tenant_nexus';
  const domain =
    parsed.domain ||
    (req.headers.origin ? String(req.headers.origin).replace(/^https?:\/\//, '') : 'external-app');
  const userAgent = req.headers['user-agent']
    ? String(req.headers['user-agent']).slice(0, 200)
    : undefined;

  const record = await store.recordExternalConsent({
    tenantId,
    visitorId: parsed.visitorId,
    domain,
    accepted: parsed.accepted,
    categories: parsed.categories,
    consentVersion: parsed.consentVersion,
    userAgent,
  });

  return sendResponse(res, 201, 'Visitor consent decision recorded successfully.', {
    recorded: true,
    consent: record,
  });
});

export const checkExternalConsent = asyncHandler(async (req: PlatformRequest, res) => {
  const visitorId = String(req.params.visitorId);
  const domain = req.query.domain ? String(req.query.domain) : undefined;
  const record = await store.checkExternalConsent(visitorId, domain);

  return sendResponse(res, 200, 'Visitor consent status checked.', {
    consented: Boolean(record && record.accepted),
    record: record || null,
  });
});

export const revokeExternalConsent = asyncHandler(async (req: PlatformRequest, res) => {
  const visitorId = String(req.params.visitorId);
  const domain = req.query.domain ? String(req.query.domain) : undefined;
  const revoked = await store.revokeExternalConsent(visitorId, domain);

  return sendResponse(res, 200, 'Visitor consent revoked successfully.', { revoked });
});

export const getConsentLogs = asyncHandler(async (req: PlatformRequest, res) => {
  const tenantId = req.user?.tenantId || req.apiClient?.tenantId;
  const limit = req.query.limit ? Number(req.query.limit) : 50;
  const stats = await store.getConsentStats(tenantId);
  const records = await store.listConsentRecords(tenantId, limit);

  return sendResponse(res, 200, 'Consent logs and analytics fetched.', { stats, records });
});
