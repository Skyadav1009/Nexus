import { nanoid } from 'nanoid';
import { z } from 'zod';
import { attachShareLink, store } from '../db/store';
import type { PlatformRequest } from '../middleware/apiClientAuth';
import { deleteUploadedImage, uploadImageBuffer } from '../services/cloudinary';
import { dispatchExternalAlerts } from '../services/notification';
import { assertSameTenant } from '../services/security';
import { buildEventIcs } from '../services/ticket';
import type { CustomFieldDef, EligibilityRule, EventCategory, EventMode, EventStatus } from '../types';
import { ApiError, sendResponse } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { isSafeHttpUrl } from '../utils/sanitize';

const CATEGORIES: [EventCategory, ...EventCategory[]] = [
  'Technical',
  'Cultural',
  'Sports',
  'Workshop',
  'Seminar',
  'Hackathon',
  'Other',
];

const MODES: [EventMode, ...EventMode[]] = ['Offline', 'Online', 'Hybrid'];
const STATUSES: [EventStatus, ...EventStatus[]] = ['draft', 'published', 'cancelled', 'completed'];

const customFieldSchema = z.object({
  id: z.string().min(1).optional(),
  label: z.string().trim().min(1).max(120),
  type: z.enum(['text', 'textarea', 'select', 'checkbox', 'number']).default('text'),
  required: z.boolean().default(false),
  options: z.array(z.string().trim().min(1)).optional().default([]),
});

const eventBodySchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(160),
  description: z.string().trim().min(15, 'Description must be at least 15 characters').max(5000),
  category: z.enum(CATEGORIES),
  tags: z.union([z.array(z.string()), z.string()]).optional().default([]),
  venue: z.string().trim().min(2, 'Venue is required').max(200),
  mode: z.enum(MODES).default('Offline'),
  meetingLink: z.string().trim().optional().default(''),
  startDate: z.string().min(1, 'Start date is required'),
  endDate: z.string().min(1, 'End date is required'),
  registrationDeadline: z.string().min(1, 'Registration deadline is required'),
  capacity: z.coerce.number().int().min(1, 'Capacity must be at least 1').max(50000),
  fee: z.coerce.number().min(0).default(0),
  isPaid: z.union([z.boolean(), z.string()]).optional().default(false),
  organizerName: z.string().trim().optional(),
  contactEmail: z.string().trim().email('Valid contact email is required').optional(),
  contactPhone: z.string().trim().max(30).optional().default(''),
  status: z.enum(STATUSES).optional().default('published'),
  visibility: z.enum(['public', 'tenant_only']).optional().default('public'),
  eligibilityRules: z
    .union([
      z.array(z.object({ ruleType: z.enum(['department', 'year', 'tenant_only']), ruleValue: z.string().trim() })),
      z.string(),
    ])
    .optional()
    .default([]),
  customFields: z.union([z.array(customFieldSchema), z.string()]).optional().default([]),
  posterUrl: z.string().trim().optional(),
});

function parseEligibilityRules(raw: string | EligibilityRule[]): EligibilityRule[] {
  if (Array.isArray(raw)) return raw;
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore malformed string
  }
  return [];
}

function parseTags(raw: string | string[]): string[] {
  const list = Array.isArray(raw) ? raw : raw.split(',');
  return Array.from(
    new Set(
      list
        .map((t) => t.trim().toLowerCase())
        .filter((t) => t.length > 0 && t.length <= 40)
    )
  ).slice(0, 12);
}

function parseCustomFields(raw: string | Array<z.infer<typeof customFieldSchema>>): CustomFieldDef[] {
  let arr: unknown = raw;
  if (typeof raw === 'string') {
    if (!raw.trim()) return [];
    try {
      arr = JSON.parse(raw);
    } catch {
      throw new ApiError(400, 'Invalid customFields JSON format.');
    }
  }
  const parsed = z.array(customFieldSchema).parse(arr);
  return parsed.map((f, idx) => ({
    id: f.id || `cf_${idx + 1}_${nanoid(4)}`,
    label: f.label,
    type: f.type,
    required: f.required,
    options: f.options || [],
  }));
}

function makeSlug(title: string): string {
  const base = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'event'}-${nanoid(6).toLowerCase()}`;
}

async function notifyNewEventPublished(event: ReturnType<typeof attachShareLink>) {
  const users = await store.listUsers();
  const matchingStudents = users.filter((u) => {
    if (u.role !== 'student' || u.isBlocked) return false;
    if (u.interests.length === 0) return true;
    const lowerInterests = u.interests.map((i) => i.toLowerCase());
    return (
      lowerInterests.includes(event.category.toLowerCase()) ||
      event.tags.some((t) => lowerInterests.includes(t.toLowerCase()))
    );
  });

  for (const stu of matchingStudents.slice(0, 100)) {
    await store.createNotification({
      user: stu._id,
      title: `New ${event.category} Event: ${event.title}`,
      message: `${event.organizerName} published "${event.title}". Register before seats fill up.`,
      type: 'new_event',
      event: event._id,
      isRead: false,
    });
    await dispatchExternalAlerts(stu, {
      title: `New ${event.category} Event: ${event.title}`,
      message: `${event.title} at ${event.venue}. Register via Nexus Events.`,
      type: 'new_event',
      eventId: event._id,
      url: `/events/${event.slug}`,
    });
  }
}

export const listEvents = asyncHandler(async (req: PlatformRequest, res) => {
  const {
    search = '',
    category = '',
    mode = '',
    status = 'published',
    tenant = '',
    tenantSlug = '',
    dateFrom = '',
    dateTo = '',
    sort = 'upcoming',
    page = '1',
    limit = '9',
  } = req.query as Record<string, string>;

  const [allEvents, tenants] = await Promise.all([store.listEvents(), store.listTenants()]);
  const tenantMap = new Map(tenants.map((t) => [t._id, t]));
  const callerTenantId = req.user?.tenantId || req.apiClient?.tenantId || null;
  const isSuperAdmin = req.user?.role === 'superadmin';

  let events = allEvents.filter((e) => {
    if (e.visibility !== 'tenant_only') return true;
    if (isSuperAdmin) return true;
    return Boolean(callerTenantId && e.tenantId === callerTenantId);
  });

  const requestedTenant = tenant || tenantSlug;
  if (requestedTenant && requestedTenant !== 'all') {
    const target = tenants.find((t) => t.slug === requestedTenant || t._id === requestedTenant);
    events = target ? events.filter((e) => e.tenantId === target._id) : [];
  }

  if (status && status !== 'all') {
    events = events.filter((e) => e.status === status);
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
        e.venue.toLowerCase().includes(q) ||
        e.organizerName.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }
  if (dateFrom) {
    const fromMs = new Date(dateFrom).getTime();
    if (Number.isFinite(fromMs)) {
      events = events.filter((e) => new Date(e.startDate).getTime() >= fromMs);
    }
  }
  if (dateTo) {
    const toMs = new Date(dateTo).getTime();
    if (Number.isFinite(toMs)) {
      events = events.filter((e) => new Date(e.startDate).getTime() <= toMs);
    }
  }

  switch (sort) {
    case 'popular':
      events.sort((a, b) => b.registeredCount - a.registeredCount || b.viewsCount - a.viewsCount);
      break;
    case 'newest':
      events.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      break;
    case 'deadline':
      events.sort(
        (a, b) => new Date(a.registrationDeadline).getTime() - new Date(b.registrationDeadline).getTime()
      );
      break;
    case 'upcoming':
    default:
      events.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
      break;
  }

  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(50, Math.max(1, Number.parseInt(limit, 10) || 9));
  const total = events.length;
  const totalPages = Math.max(1, Math.ceil(total / limitNum));
  const slice = events.slice((pageNum - 1) * limitNum, pageNum * limitNum).map((e) => {
    const t = tenantMap.get(e.tenantId);
    return {
      ...attachShareLink(e),
      tenantName: t?.name || 'Nexus Institute of Technology',
      tenantBadge: t?.branding.badgeText || 'NIT',
      tenantColor: t?.branding.primaryColor || '#4F46E5',
    };
  });

  return sendResponse(res, 200, 'Events retrieved.', {
    events: slice,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages,
    },
  });
});

export const getEventBySlug = asyncHandler(async (req: PlatformRequest, res) => {
  const slug = String(req.params.slug || '').trim();
  const event = await store.findEventBySlug(slug);
  if (!event) {
    throw new ApiError(404, 'Event not found.');
  }

  if (event.visibility === 'tenant_only') {
    const tenantCheck = assertSameTenant({
      actorTenantId: req.user?.tenantId || '',
      resourceTenantId: event.tenantId,
      actorRole: req.user?.role,
    });
    if (!tenantCheck.allowed) {
      throw new ApiError(403, 'This event is restricted to members of the hosting college.');
    }
  }

  const updated = (await store.updateEvent(event._id, { viewsCount: (event.viewsCount || 0) + 1 })) || event;
  const [announcements, allRegs, tenant] = await Promise.all([
    store.listAnnouncements(event._id),
    store.listRegistrations(),
    store.findTenantById(event.tenantId),
  ]);
  const waitlistCount = allRegs.filter((r) => r.event === event._id && r.status === 'waitlisted').length;

  return sendResponse(res, 200, 'Event details fetched.', {
    event: {
      ...attachShareLink(updated),
      tenantName: tenant?.name || 'Nexus Institute of Technology',
      tenantBadge: tenant?.branding.badgeText || 'NIT',
      tenantColor: tenant?.branding.primaryColor || '#4F46E5',
    },
    announcements,
    waitlistCount,
  });
});

export const getEventById = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const event = await store.findEventById(id);
  if (!event) throw new ApiError(404, 'Event not found.');
  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: event.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed) {
    throw new ApiError(403, 'Cross-tenant access denied.');
  }
  return sendResponse(res, 200, 'Event fetched.', { event: attachShareLink(event) });
});

export const downloadEventIcs = asyncHandler(async (req, res) => {
  const slug = String(req.params.slug || '').trim();
  const event = await store.findEventBySlug(slug);
  if (!event) throw new ApiError(404, 'Event not found.');

  const withLink = attachShareLink(event);
  const icsContent = buildEventIcs(event, withLink.shareLink);

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${event.slug}.ics"`);
  return res.status(200).send(icsContent);
});

export const getMyAdminEvents = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const events = await store.listEvents();
  const registrations = await store.listRegistrations();

  // Strictly enforce tenant scoping for organizers
  const mine =
    req.user.role === 'superadmin'
      ? events
      : events.filter((e) => e.tenantId === req.user!.tenantId && e.organizer === req.user!._id);

  const enriched = mine
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .map((evt) => {
      const evtRegs = registrations.filter((r) => r.event === evt._id);
      const attendedCount = evtRegs.filter((r) => r.status === 'attended').length;
      const waitlistedCount = evtRegs.filter((r) => r.status === 'waitlisted').length;
      const cancelledCount = evtRegs.filter((r) => r.status === 'cancelled').length;
      return {
        ...attachShareLink(evt),
        stats: {
          attendedCount,
          waitlistedCount,
          cancelledCount,
        },
      };
    });

  return sendResponse(res, 200, 'Admin events fetched.', { events: enriched });
});

export const createEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const parsed = eventBodySchema.parse(req.body);

  if (parsed.meetingLink && !isSafeHttpUrl(parsed.meetingLink)) {
    throw new ApiError(400, 'Meeting link must be a valid http or https URL.');
  }

  const startMs = new Date(parsed.startDate).getTime();
  const endMs = new Date(parsed.endDate).getTime();
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) {
    throw new ApiError(400, 'End date must be on or after the start date.');
  }

  let poster = { url: parsed.posterUrl || '/src/assets/images/poster_ai_seminar_1795776942723.jpg', publicId: '' };
  if (req.file) {
    poster = await uploadImageBuffer(req.file, 'posters');
  }

  const isPaid = parsed.isPaid === true || parsed.isPaid === 'true' || Number(parsed.fee) > 0;
  const created = await store.createEvent({
    tenantId: req.user.tenantId,
    title: parsed.title,
    slug: makeSlug(parsed.title),
    description: parsed.description,
    category: parsed.category,
    tags: parseTags(parsed.tags),
    poster,
    venue: parsed.venue,
    mode: parsed.mode,
    visibility: parsed.visibility || 'public',
    eligibilityRules: parseEligibilityRules(parsed.eligibilityRules),
    meetingLink: parsed.meetingLink || '',
    startDate: new Date(parsed.startDate).toISOString(),
    endDate: new Date(parsed.endDate).toISOString(),
    registrationDeadline: new Date(parsed.registrationDeadline).toISOString(),
    capacity: parsed.capacity,
    registeredCount: 0,
    fee: isPaid ? Number(parsed.fee || 0) : 0,
    isPaid,
    organizer: req.user._id,
    organizerName: parsed.organizerName || req.user.name,
    contactEmail: parsed.contactEmail || req.user.email,
    contactPhone: parsed.contactPhone || req.user.phone || '',
    status: parsed.status,
    customFields: parseCustomFields(parsed.customFields),
    viewsCount: 0,
  });

  await store.createAuditLog({
    tenantId: req.user.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'event.created',
    resourceType: 'Event',
    resourceId: created._id,
    metadata: { status: created.status, visibility: created.visibility },
  });

  const withLink = attachShareLink(created);
  if (created.status === 'published') {
    notifyNewEventPublished(withLink).catch(() => {});
  }

  return sendResponse(res, 201, 'Event created successfully.', { event: withLink });
});

export const updateEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const existing = await store.findEventById(id);
  if (!existing) throw new ApiError(404, 'Event not found.');

  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: existing.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed || (req.user.role !== 'superadmin' && existing.organizer !== req.user._id)) {
    throw new ApiError(403, 'You can only edit events created by your organization within your college.');
  }

  const parsed = eventBodySchema.partial().parse(req.body);
  if (parsed.meetingLink && !isSafeHttpUrl(parsed.meetingLink)) {
    throw new ApiError(400, 'Meeting link must be a valid http or https URL.');
  }

  let poster = existing.poster;
  if (req.file) {
    const uploaded = await uploadImageBuffer(req.file, 'posters');
    if (existing.poster?.publicId) {
      await deleteUploadedImage(existing.poster.publicId);
    }
    poster = uploaded;
  }

  const patch: Record<string, unknown> = { poster };
  if (parsed.title !== undefined) patch.title = parsed.title;
  if (parsed.description !== undefined) patch.description = parsed.description;
  if (parsed.category !== undefined) patch.category = parsed.category;
  if (parsed.tags !== undefined) patch.tags = parseTags(parsed.tags);
  if (parsed.venue !== undefined) patch.venue = parsed.venue;
  if (parsed.mode !== undefined) patch.mode = parsed.mode;
  if (parsed.meetingLink !== undefined) patch.meetingLink = parsed.meetingLink;
  if (parsed.startDate !== undefined) patch.startDate = new Date(parsed.startDate).toISOString();
  if (parsed.endDate !== undefined) patch.endDate = new Date(parsed.endDate).toISOString();
  if (parsed.registrationDeadline !== undefined) {
    patch.registrationDeadline = new Date(parsed.registrationDeadline).toISOString();
  }
  if (parsed.capacity !== undefined) patch.capacity = parsed.capacity;
  if (parsed.fee !== undefined || parsed.isPaid !== undefined) {
    const isPaid = parsed.isPaid === true || parsed.isPaid === 'true' || Number(parsed.fee ?? existing.fee) > 0;
    patch.isPaid = isPaid;
    patch.fee = isPaid ? Number(parsed.fee ?? existing.fee) : 0;
  }
  if (parsed.organizerName !== undefined) patch.organizerName = parsed.organizerName;
  if (parsed.contactEmail !== undefined) patch.contactEmail = parsed.contactEmail;
  if (parsed.contactPhone !== undefined) patch.contactPhone = parsed.contactPhone;
  if (parsed.status !== undefined) patch.status = parsed.status;
  if (parsed.customFields !== undefined) patch.customFields = parseCustomFields(parsed.customFields);

  const updated = await store.updateEvent(id, patch);
  if (!updated) throw new ApiError(404, 'Event not found.');

  // Notify registered students of schedule/venue updates
  const regs = (await store.listRegistrations()).filter(
    (r) => r.event === id && (r.status === 'registered' || r.status === 'waitlisted')
  );
  for (const reg of regs) {
    await store.createNotification({
      user: reg.student,
      title: `Event Updated: ${updated.title}`,
      message: `Organizer updated details for ${updated.title}. Check the event page for the latest venue and schedule.`,
      type: 'update',
      event: id,
      isRead: false,
    });
  }

  return sendResponse(res, 200, 'Event updated successfully.', { event: attachShareLink(updated) });
});

export const updateEventStatus = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const { status } = z.object({ status: z.enum(STATUSES) }).parse(req.body);

  const existing = await store.findEventById(id);
  if (!existing) throw new ApiError(404, 'Event not found.');
  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: existing.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed || (req.user.role !== 'superadmin' && existing.organizer !== req.user._id)) {
    throw new ApiError(403, 'Not authorized to change status of this event.');
  }

  const updated = await store.updateEvent(id, { status });
  if (!updated) throw new ApiError(404, 'Event not found.');

  const withLink = attachShareLink(updated);
  if (existing.status !== 'published' && status === 'published') {
    notifyNewEventPublished(withLink).catch(() => {});
  }

  if (status === 'cancelled') {
    const regs = (await store.listRegistrations()).filter(
      (r) => r.event === id && r.status !== 'cancelled'
    );
    const users = await store.listUsers();
    const userMap = new Map(users.map((u) => [u._id, u]));
    for (const reg of regs) {
      await store.createNotification({
        user: reg.student,
        title: `Event Cancelled: ${updated.title}`,
        message: `${updated.title} has been cancelled by ${updated.organizerName}.`,
        type: 'update',
        event: id,
        isRead: false,
      });
      const stu = userMap.get(reg.student);
      if (stu) {
        dispatchExternalAlerts(stu, {
          title: `Event Cancelled: ${updated.title}`,
          message: `${updated.title} has been cancelled.`,
          type: 'update',
          eventId: id,
          url: `/events/${updated.slug}`,
        }).catch(() => {});
      }
    }
  }

  return sendResponse(res, 200, `Event status updated to ${status}.`, { event: withLink });
});

export const deleteEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const id = String(req.params.id || '');
  const existing = await store.findEventById(id);
  if (!existing) throw new ApiError(404, 'Event not found.');

  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: existing.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed || (req.user.role !== 'superadmin' && existing.organizer !== req.user._id)) {
    throw new ApiError(403, 'Not authorized to delete this event.');
  }

  if (existing.poster?.publicId) {
    await deleteUploadedImage(existing.poster.publicId);
  }
  await store.deleteEvent(id);
  await store.createAuditLog({
    tenantId: existing.tenantId,
    actorId: req.user._id,
    actorEmail: req.user.email,
    action: 'event.deleted',
    resourceType: 'Event',
    resourceId: id,
  });

  return sendResponse(res, 200, 'Event deleted successfully.', { id });
});
