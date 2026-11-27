import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authCtrl from '../controllers/authController';
import * as eventCtrl from '../controllers/eventController';
import * as regCtrl from '../controllers/registrationController';
import * as portalCtrl from '../controllers/portalController';
import * as platformCtrl from '../controllers/platformController';
import {
  attachRequestIdAndLogger,
  optionalResolveIdentity,
  requireApiKeyOrUser,
} from '../middleware/apiClientAuth';
import { authorizeRoles, checkApproved, protect } from '../middleware/auth';
import { uploadImage } from '../middleware/upload';

const router = Router();
router.use(attachRequestIdAndLogger);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again in a few minutes.',
    data: null,
  },
});

// ---------------- TENANTS ----------------
router.get('/tenants', platformCtrl.listTenants);

// ---------------- AUTH ----------------
router.post('/auth/register', authLimiter, authCtrl.register);
router.post('/auth/login', authLimiter, authCtrl.login);
router.post('/auth/logout', authCtrl.logout);
router.post('/auth/refresh', authCtrl.refresh);
router.get('/auth/session', authCtrl.getSession);
router.post('/auth/forgot-password', authLimiter, authCtrl.forgotPassword);
router.post('/auth/reset-password/:token', authLimiter, authCtrl.resetPassword);
router.get('/auth/me', protect, authCtrl.getMe);
router.put('/auth/change-password', protect, authCtrl.changePassword);

// ---------------- EVENTS ----------------
router.get('/events', optionalResolveIdentity, eventCtrl.listEvents);
router.get('/events/admin/mine', protect, authorizeRoles('admin', 'superadmin'), eventCtrl.getMyAdminEvents);
router.get('/events/slug/:slug', optionalResolveIdentity, eventCtrl.getEventBySlug);
router.get('/events/:slug/ics', eventCtrl.downloadEventIcs);
router.get('/events/:id', protect, authorizeRoles('admin', 'superadmin'), eventCtrl.getEventById);
router.post('/events/:id/bookmark', protect, platformCtrl.toggleBookmarkEvent);
router.post('/events/:id/dismiss', protect, platformCtrl.dismissRecommendedEvent);
router.post(
  '/events',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  uploadImage.single('poster'),
  eventCtrl.createEvent
);
router.put(
  '/events/:id',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  uploadImage.single('poster'),
  eventCtrl.updateEvent
);
router.patch(
  '/events/:id/status',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  eventCtrl.updateEventStatus
);
router.delete(
  '/events/:id',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  eventCtrl.deleteEvent
);

// ---------------- REGISTRATIONS & DYNAMIC QR ----------------
router.post('/events/:id/register', protect, authorizeRoles('student'), regCtrl.registerForEvent);
router.get('/registrations/me', protect, authorizeRoles('student'), regCtrl.getMyRegistrations);
router.get('/registrations/:id/dynamic-qr', protect, regCtrl.getDynamicQrTicket);
router.delete('/registrations/:id', protect, regCtrl.cancelRegistration);
router.get(
  '/events/:id/registrations',
  protect,
  authorizeRoles('admin', 'superadmin'),
  regCtrl.getEventRegistrations
);
router.get(
  '/events/:id/registrations/export',
  protect,
  authorizeRoles('admin', 'superadmin'),
  regCtrl.exportRegistrationsCsv
);
router.patch(
  '/registrations/:id/attendance',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  regCtrl.markAttendance
);
router.post(
  '/registrations/checkin',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  regCtrl.checkInByTicket
);

// ---------------- RECOMMENDATIONS & PRIVACY ----------------
router.get('/recommendations', protect, authorizeRoles('student'), portalCtrl.getRecommendations);
router.get('/privacy/settings', protect, platformCtrl.getPrivacySettings);
router.put('/privacy/settings', protect, platformCtrl.updatePrivacySettings);
router.get('/privacy/export', protect, platformCtrl.exportMyPrivacyData);
router.delete('/privacy/behavior-data', protect, platformCtrl.deleteMyBehaviorData);

// ---------------- CERTIFICATES ----------------
router.get('/certificates/me', protect, platformCtrl.getMyCertificates);
router.get('/certificates/:code/verify', platformCtrl.verifyCertificate);

// ---------------- NOTIFICATIONS ----------------
router.get('/notifications', protect, portalCtrl.getNotifications);
router.patch('/notifications/read-all', protect, portalCtrl.markAllNotificationsAsRead);
router.patch('/notifications/:id/read', protect, portalCtrl.markNotificationAsRead);
router.post('/notifications/subscribe', protect, portalCtrl.subscribePush);
router.delete('/notifications/unsubscribe', protect, portalCtrl.unsubscribePush);

// ---------------- ANNOUNCEMENTS ----------------
router.get('/events/:id/announcements', portalCtrl.getEventAnnouncements);
router.get('/announcements/mine', protect, authorizeRoles('admin', 'superadmin'), portalCtrl.getMyAdminAnnouncements);
router.post(
  '/events/:id/announcements',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  portalCtrl.createAnnouncement
);

// ---------------- USERS & SUPER ADMIN ----------------
router.get('/users/profile', protect, portalCtrl.getProfile);
router.put('/users/profile', protect, portalCtrl.updateProfile);
router.put('/users/avatar', protect, uploadImage.single('avatar'), portalCtrl.updateAvatar);
router.get('/users', protect, authorizeRoles('superadmin'), portalCtrl.listAllUsers);
router.patch('/users/:id/approve', protect, authorizeRoles('superadmin'), portalCtrl.toggleApproveUser);
router.patch('/users/:id/block', protect, authorizeRoles('superadmin'), portalCtrl.toggleBlockUser);

// ---------------- ADMIN STATS ----------------
router.get('/admin/stats', protect, authorizeRoles('admin', 'superadmin'), portalCtrl.getAdminStats);

// ---------------- DEVELOPER PORTAL (TENANT-SCOPED ADMIN / SUPERADMIN) ----------------
router.get('/developer/api-clients', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.listApiClients);
router.post('/developer/api-clients', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.createApiClient);
router.post('/developer/api-clients/:id/rotate', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.rotateApiClient);
router.delete('/developer/api-clients/:id', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.revokeApiClient);
router.get('/developer/webhooks', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.listWebhooks);
router.post('/developer/webhooks', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.createWebhookEndpoint);
router.post('/developer/webhooks/:id/test', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.testWebhookEndpoint);
router.delete('/developer/webhooks/:id', protect, authorizeRoles('admin', 'superadmin'), checkApproved, platformCtrl.deleteWebhookEndpoint);
router.get('/developer/logs', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.getDeveloperLogs);
router.get('/developer/theme', platformCtrl.getSeasonalTheme);
router.put('/developer/theme', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.updateSeasonalTheme);
router.get('/developer/consent/policy', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.getConsentPolicyAdmin);
router.put('/developer/consent/policy', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.updateConsentPolicy);
router.get('/developer/consent/logs', protect, authorizeRoles('admin', 'superadmin'), platformCtrl.getConsentLogs);

// ---------------- VERSIONED SAAS PUBLIC & DEVELOPER API (/api/v1/*) ----------------
router.get('/v1/openapi.json', platformCtrl.getOpenApiSpec);
router.get('/v1/theme', platformCtrl.getSeasonalTheme);
router.put('/v1/theme', requireApiKeyOrUser('events:write'), platformCtrl.updateSeasonalTheme);
router.get('/theme', platformCtrl.getSeasonalTheme);
router.get('/v1/consent/policy', platformCtrl.getConsentPolicyPublic);
router.get('/v1/consent/config', platformCtrl.getConsentPolicyPublic);
router.get('/consent/policy', platformCtrl.getConsentPolicyPublic);
router.put('/v1/consent/policy', requireApiKeyOrUser('events:write'), platformCtrl.updateConsentPolicy);
router.post('/v1/consent/record', optionalResolveIdentity, platformCtrl.recordExternalConsent);
router.post('/consent/record', optionalResolveIdentity, platformCtrl.recordExternalConsent);
router.get('/v1/consent/check/:visitorId', optionalResolveIdentity, platformCtrl.checkExternalConsent);
router.delete('/v1/consent/revoke/:visitorId', optionalResolveIdentity, platformCtrl.revokeExternalConsent);
router.get('/v1/events', optionalResolveIdentity, platformCtrl.v1ListEvents);
router.post(
  '/v1/events',
  protect,
  authorizeRoles('admin', 'superadmin'),
  checkApproved,
  uploadImage.single('poster'),
  eventCtrl.createEvent
);
router.get('/v1/events/:id', optionalResolveIdentity, platformCtrl.v1GetEventById);
router.post('/v1/events/:id/registrations', protect, authorizeRoles('student'), regCtrl.registerForEvent);
router.post('/v1/tickets/issue', optionalResolveIdentity, regCtrl.v1IssueTicketPass);
router.post('/v1/tickets/refresh-token', optionalResolveIdentity, regCtrl.v1RefreshTicketToken);
router.post('/tickets/issue', optionalResolveIdentity, regCtrl.v1IssueTicketPass);
router.get('/v1/recommendations', protect, authorizeRoles('student'), portalCtrl.getRecommendations);
router.post('/v1/behavior-events', optionalResolveIdentity, platformCtrl.recordBehaviorEvent);
router.post('/v1/attendance/check-in', requireApiKeyOrUser('attendance:write'), regCtrl.checkInByTicket);
router.get('/v1/certificates/:code/verify', platformCtrl.verifyCertificate);
router.get('/v1/analytics/events/:id', requireApiKeyOrUser('analytics:read'), platformCtrl.v1GetEventAnalytics);
router.post('/v1/webhooks', requireApiKeyOrUser('webhooks:write'), platformCtrl.createWebhookEndpoint);

export default router;
