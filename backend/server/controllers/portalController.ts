import { z } from 'zod';
import { attachShareLink, store } from '../db/store';
import type { AuthRequest } from '../middleware/auth';
import { deleteUploadedImage, uploadImageBuffer } from '../services/cloudinary';
import { dispatchExternalAlerts } from '../services/notification';
import { computeRecommendationMetrics, getPersonalizedRecommendations } from '../services/recommendation';
import { assertSameTenant } from '../services/security';
import { ApiError, sendResponse } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { toPublicUser } from '../utils/sanitize';

// ---------------- RECOMMENDATIONS ----------------
export const getRecommendations = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const [events, allRegs, behaviorEvents, tenants] = await Promise.all([
    store.listEvents(),
    store.listRegistrations(),
    store.listBehaviorEvents({ userId: req.user._id }),
    store.listTenants(),
  ]);
  const tenantMap = new Map(tenants.map((t) => [t._id, t]));
  const studentRegs = allRegs.filter((r) => r.student === req.user!._id);
  const recs = await getPersonalizedRecommendations(req.user, events, studentRegs, behaviorEvents);

  return sendResponse(res, 200, 'Recommendations generated.', {
    mode: req.user.nonPersonalizedMode ? 'non_personalized' : 'personalized',
    trackingConsent: req.user.trackingConsent !== false,
    recommendations: recs.map((r) => {
      const t = tenantMap.get(r.event.tenantId);
      return {
        event: {
          ...attachShareLink(r.event),
          tenantName: t?.name || 'Nexus Institute of Technology',
          tenantBadge: t?.branding.badgeText || 'NIT',
          tenantColor: t?.branding.primaryColor || '#4F46E5',
        },
        score: r.score,
        reason: r.reason,
        mode: r.mode,
      };
    }),
  });
});

// ---------------- NOTIFICATIONS ----------------
export const getNotifications = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const notifications = await store.listNotificationsByUser(req.user._id);
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return sendResponse(res, 200, 'Notifications fetched.', {
    notifications,
    unreadCount,
  });
});

export const markNotificationAsRead = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const updated = await store.markNotificationRead(String(req.params.id || ''), req.user._id);
  if (!updated) throw new ApiError(404, 'Notification not found.');
  return sendResponse(res, 200, 'Notification marked as read.', { notification: updated });
});

export const markAllNotificationsAsRead = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  await store.markAllNotificationsRead(req.user._id);
  return sendResponse(res, 200, 'All notifications marked as read.', null);
});

const pushSubSchema = z.object({
  endpoint: z.string().url(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export const subscribePush = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const sub = pushSubSchema.parse(req.body);
  const existing = req.user.pushSubscriptions || [];
  const filtered = existing.filter((s) => s.endpoint !== sub.endpoint);
  await store.updateUser(req.user._id, {
    pushSubscriptions: [...filtered, sub],
  });
  return sendResponse(res, 200, 'Push notifications enabled for this device.', { subscribed: true });
});

export const unsubscribePush = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const endpoint = String(req.body?.endpoint || '');
  const existing = req.user.pushSubscriptions || [];
  const next = endpoint ? existing.filter((s) => s.endpoint !== endpoint) : [];
  await store.updateUser(req.user._id, { pushSubscriptions: next });
  return sendResponse(res, 200, 'Push notifications disabled.', { subscribed: false });
});

// ---------------- ANNOUNCEMENTS ----------------
export const createAnnouncement = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const eventId = String(req.params.id || '');
  const event = await store.findEventById(eventId);
  if (!event) throw new ApiError(404, 'Event not found.');
  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: event.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed || (req.user.role !== 'superadmin' && event.organizer !== req.user._id)) {
    throw new ApiError(403, 'Not authorized to post announcements for this event.');
  }

  const { title, message } = z
    .object({
      title: z.string().trim().min(3, 'Title is required').max(160),
      message: z.string().trim().min(5, 'Message is required').max(2000),
    })
    .parse(req.body);

  const announcement = await store.createAnnouncement({
    tenantId: event.tenantId,
    event: eventId,
    admin: req.user._id,
    adminName: req.user.name,
    title,
    message,
  });

  // Notify all registered and waitlisted students
  const [regs, users] = await Promise.all([store.listRegistrations(), store.listUsers()]);
  const userMap = new Map(users.map((u) => [u._id, u]));
  const targets = regs.filter(
    (r) => r.event === eventId && (r.status === 'registered' || r.status === 'attended' || r.status === 'waitlisted')
  );

  for (const reg of targets) {
    await store.createNotification({
      user: reg.student,
      title: `Announcement · ${event.title}: ${title}`,
      message,
      type: 'announcement',
      event: eventId,
      isRead: false,
    });
    const stu = userMap.get(reg.student);
    if (stu) {
      dispatchExternalAlerts(stu, {
        title: `${event.title}: ${title}`,
        message,
        type: 'announcement',
        eventId,
        url: `/events/${event.slug}`,
      }).catch(() => {});
    }
  }

  return sendResponse(res, 201, `Announcement posted and sent to ${targets.length} registrants.`, {
    announcement,
    notifiedCount: targets.length,
  });
});

export const getEventAnnouncements = asyncHandler(async (req, res) => {
  const eventId = String(req.params.id || '');
  const announcements = await store.listAnnouncements(eventId);
  return sendResponse(res, 200, 'Announcements fetched.', { announcements });
});

export const getMyAdminAnnouncements = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const [announcements, events] = await Promise.all([store.listAnnouncements(), store.listEvents()]);
  const eventMap = new Map(events.map((e) => [e._id, e]));

  const filtered =
    req.user.role === 'superadmin'
      ? announcements
      : announcements.filter((a) => a.admin === req.user!._id);

  const enriched = filtered.map((a) => ({
    ...a,
    eventTitle: eventMap.get(a.event)?.title || 'Deleted Event',
    eventSlug: eventMap.get(a.event)?.slug || '',
  }));

  return sendResponse(res, 200, 'Admin announcements fetched.', { announcements: enriched });
});

// ---------------- USER PROFILE & SUPER ADMIN ----------------
export const getProfile = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  return sendResponse(res, 200, 'Profile fetched.', { user: toPublicUser(req.user) });
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  college: z.string().trim().min(2).max(160).optional(),
  department: z.string().trim().max(100).optional(),
  year: z.string().trim().max(40).optional(),
  rollNo: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  interests: z.array(z.string().trim()).optional(),
  skills: z.array(z.string().trim()).optional(),
});

export const updateProfile = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const patch = updateProfileSchema.parse(req.body);
  const updated = await store.updateUser(req.user._id, patch);
  if (!updated) throw new ApiError(404, 'User not found.');
  return sendResponse(res, 200, 'Profile updated successfully.', { user: toPublicUser(updated) });
});

export const updateAvatar = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  if (!req.file) throw new ApiError(400, 'Please select an image file to upload.');

  const uploaded = await uploadImageBuffer(req.file, 'avatars');
  if (req.user.avatar?.publicId) {
    await deleteUploadedImage(req.user.avatar.publicId);
  }
  const updated = await store.updateUser(req.user._id, { avatar: uploaded });
  if (!updated) throw new ApiError(404, 'User not found.');

  return sendResponse(res, 200, 'Avatar updated successfully.', { user: toPublicUser(updated) });
});

export const listAllUsers = asyncHandler(async (req, res) => {
  const { search = '', role = 'all', approved = 'all', page = '1', limit = '25' } = req.query as Record<
    string,
    string
  >;
  let users = (await store.listUsers()).map(toPublicUser);

  if (role && role !== 'all') {
    users = users.filter((u) => u.role === role);
  }
  if (approved === 'pending') {
    users = users.filter((u) => u.role === 'admin' && !u.isApproved);
  } else if (approved === 'approved') {
    users = users.filter((u) => u.isApproved);
  }
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    users = users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.college.toLowerCase().includes(q) ||
        u.department.toLowerCase().includes(q)
    );
  }

  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 25));
  const total = users.length;
  const paginated = users.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return sendResponse(res, 200, 'Users retrieved.', {
    users: paginated,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

export const toggleApproveUser = asyncHandler(async (req, res) => {
  const id = String(req.params.id || '');
  const user = await store.findUserById(id);
  if (!user) throw new ApiError(404, 'User not found.');

  const isApproved =
    typeof req.body?.isApproved === 'boolean' ? req.body.isApproved : !user.isApproved;

  const updated = await store.updateUser(id, { isApproved });
  if (!updated) throw new ApiError(404, 'User not found.');

  await store.createNotification({
    user: id,
    title: isApproved ? 'Organizer Account Approved' : 'Organizer Approval Revoked',
    message: isApproved
      ? 'Your organizer account has been approved by the Super Admin. You can now publish campus events.'
      : 'Your organizer publishing privileges were paused by the Super Admin.',
    type: 'update',
    isRead: false,
  });

  return sendResponse(
    res,
    200,
    isApproved ? `${updated.name} approved as organizer.` : `${updated.name} approval revoked.`,
    { user: toPublicUser(updated) }
  );
});

export const toggleBlockUser = asyncHandler(async (req: AuthRequest, res) => {
  const id = String(req.params.id || '');
  if (req.user?._id === id) {
    throw new ApiError(400, 'You cannot block your own Super Admin account.');
  }
  const user = await store.findUserById(id);
  if (!user) throw new ApiError(404, 'User not found.');

  const isBlocked =
    typeof req.body?.isBlocked === 'boolean' ? req.body.isBlocked : !user.isBlocked;

  const updated = await store.updateUser(id, { isBlocked });
  if (!updated) throw new ApiError(404, 'User not found.');

  return sendResponse(
    res,
    200,
    isBlocked ? `${updated.name} has been blocked.` : `${updated.name} has been unblocked.`,
    { user: toPublicUser(updated) }
  );
});

// ---------------- ADMIN ANALYTICS STATS ----------------
export const getAdminStats = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const [allEvents, allRegs, allUsers, allBehaviors, tenant] = await Promise.all([
    store.listEvents(),
    store.listRegistrations(),
    store.listUsers(),
    store.listBehaviorEvents(),
    store.findTenantById(req.user.tenantId),
  ]);

  const scopedEvents =
    req.user.role === 'superadmin'
      ? allEvents
      : allEvents.filter((e) => e.tenantId === req.user!.tenantId && e.organizer === req.user!._id);
  const scopedEventIds = new Set(scopedEvents.map((e) => e._id));
  const scopedRegs = allRegs.filter((r) => scopedEventIds.has(r.event));
  const scopedUsers =
    req.user.role === 'superadmin'
      ? allUsers
      : allUsers.filter((u) => u.tenantId === req.user!.tenantId);
  const scopedBehaviors =
    req.user.role === 'superadmin'
      ? allBehaviors
      : allBehaviors.filter((b) => b.tenantId === req.user!.tenantId);

  const nowMs = Date.now();
  const totalEvents = scopedEvents.length;
  const upcomingEvents = scopedEvents.filter(
    (e) => e.status === 'published' && new Date(e.endDate).getTime() >= nowMs
  ).length;

  const totalViews = scopedEvents.reduce((sum, e) => sum + (e.viewsCount || 0), 0);
  const activeRegs = scopedRegs.filter((r) => r.status !== 'cancelled');
  const confirmedOrAttended = scopedRegs.filter(
    (r) => r.status === 'registered' || r.status === 'attended'
  );
  const attendedCount = scopedRegs.filter((r) => r.status === 'attended').length;
  const attendanceRate =
    confirmedOrAttended.length > 0
      ? Math.round((attendedCount / confirmedOrAttended.length) * 100)
      : 0;
  const conversionRate =
    totalViews > 0 ? Number(((activeRegs.length / totalViews) * 100).toFixed(1)) : 0;

  const registrationsPerEvent = scopedEvents
    .map((e) => ({
      eventId: e._id,
      title: e.title.length > 26 ? `${e.title.slice(0, 24)}…` : e.title,
      registered: scopedRegs.filter((r) => r.event === e._id && r.status !== 'cancelled').length,
      attended: scopedRegs.filter((r) => r.event === e._id && r.status === 'attended').length,
      views: e.viewsCount || 0,
      capacity: e.capacity,
    }))
    .sort((a, b) => b.registered - a.registered)
    .slice(0, 8);

  const dayBuckets = new Map<string, number>();
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() - i);
    const key = d.toISOString().slice(0, 10);
    dayBuckets.set(key, 0);
  }
  for (const reg of activeRegs) {
    const rawDate = reg.createdAt as any;
    const key = (rawDate instanceof Date ? rawDate.toISOString() : String(rawDate)).slice(0, 10);
    if (dayBuckets.has(key)) {
      dayBuckets.set(key, (dayBuckets.get(key) || 0) + 1);
    }
  }
  const registrationsPerDay = Array.from(dayBuckets.entries()).map(([date, count]) => ({
    date: date.slice(5),
    registrations: count,
  }));

  const catMap = new Map<string, { category: string; events: number; registrations: number }>();
  for (const evt of scopedEvents) {
    const entry = catMap.get(evt.category) || { category: evt.category, events: 0, registrations: 0 };
    entry.events += 1;
    entry.registrations += scopedRegs.filter(
      (r) => r.event === evt._id && r.status !== 'cancelled'
    ).length;
    catMap.set(evt.category, entry);
  }
  const categoryBreakdown = Array.from(catMap.values()).sort(
    (a, b) => b.registrations - a.registrations
  );

  const pendingApprovals =
    req.user.role === 'superadmin'
      ? allUsers.filter((u) => u.role === 'admin' && !u.isApproved).length
      : 0;

  const recommendationMetrics = computeRecommendationMetrics(
    scopedUsers,
    scopedEvents.length > 0 ? scopedEvents : allEvents,
    scopedRegs,
    scopedBehaviors
  );

  return sendResponse(res, 200, 'Analytics fetched.', {
    tenant,
    summary: {
      totalEvents,
      totalRegistrations: activeRegs.length,
      totalViews,
      conversionRate,
      upcomingEvents,
      attendanceRate,
      attendedCount,
      waitlistedCount: scopedRegs.filter((r) => r.status === 'waitlisted').length,
      pendingApprovals,
    },
    registrationsPerEvent,
    registrationsPerDay,
    categoryBreakdown,
    recommendationMetrics,
  });
});
