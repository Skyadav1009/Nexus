export type UserRole = 'student' | 'admin' | 'superadmin';
export type EventCategory =
  | 'Technical'
  | 'Cultural'
  | 'Sports'
  | 'Workshop'
  | 'Seminar'
  | 'Hackathon'
  | 'Other';
export type EventMode = 'Offline' | 'Online' | 'Hybrid';
export type EventStatus = 'draft' | 'published' | 'cancelled' | 'completed';
export type EventVisibility = 'public' | 'tenant_only';
export type RegistrationStatus = 'registered' | 'waitlisted' | 'cancelled' | 'attended';

export type ApiScope =
  | 'events:read'
  | 'events:write'
  | 'registrations:write'
  | 'recommendations:read'
  | 'behavior:write'
  | 'attendance:write'
  | 'analytics:read'
  | 'webhooks:write';

export interface TenantItem {
  _id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  environment: 'production' | 'sandbox';
  branding: {
    primaryColor: string;
    badgeText: string;
    tagline: string;
    timezone: string;
    domain: string;
  };
  createdAt: string;
}

export interface EligibilityRule {
  ruleType: 'department' | 'year' | 'tenant_only';
  ruleValue: string;
}

export interface MediaAsset {
  url: string;
  publicId: string;
}

export interface CustomFieldDef {
  id: string;
  label: string;
  type: 'text' | 'textarea' | 'select' | 'checkbox' | 'number';
  required: boolean;
  options?: string[];
}

export interface User {
  _id: string;
  tenantId: string;
  name: string;
  email: string;
  role: UserRole;
  college: string;
  department: string;
  year?: string;
  rollNo?: string;
  phone?: string;
  avatar: MediaAsset;
  interests: string[];
  skills?: string[];
  bookmarks?: string[];
  dismissedEvents?: string[];
  trackingConsent?: boolean;
  consentVersion?: string;
  nonPersonalizedMode?: boolean;
  isApproved: boolean;
  isBlocked: boolean;
  createdAt: string;
}

export interface EventItem {
  _id: string;
  tenantId: string;
  tenantName?: string;
  tenantBadge?: string;
  tenantColor?: string;
  title: string;
  slug: string;
  description: string;
  category: EventCategory;
  tags: string[];
  poster: MediaAsset;
  venue: string;
  mode: EventMode;
  visibility?: EventVisibility;
  eligibilityRules?: EligibilityRule[];
  meetingLink?: string;
  startDate: string;
  endDate: string;
  registrationDeadline: string;
  capacity: number;
  registeredCount: number;
  fee: number;
  isPaid: boolean;
  organizer: string;
  organizerName: string;
  contactEmail: string;
  contactPhone?: string;
  status: EventStatus;
  customFields: CustomFieldDef[];
  shareLink: string;
  viewsCount: number;
  createdAt: string;
  stats?: {
    attendedCount: number;
    waitlistedCount: number;
    cancelledCount: number;
  };
}

export interface RegistrationItem {
  _id: string;
  tenantId?: string;
  event: string;
  student: string;
  answers: Record<string, string | boolean | number>;
  status: RegistrationStatus;
  ticketCode: string;
  qrDataUrl: string;
  checkedInAt?: string;
  checkInMethod?: 'dynamic_qr' | 'ticket_code' | 'manual';
  certificateCode?: string;
  createdAt: string;
  eventDetails?: EventItem | null;
  studentDetails?: {
    _id: string;
    name: string;
    email: string;
    college: string;
    department: string;
    year?: string;
    rollNo?: string;
    phone?: string;
  } | null;
}

export interface NotificationItem {
  _id: string;
  user: string;
  title: string;
  message: string;
  type: 'new_event' | 'reminder' | 'update' | 'deadline' | 'announcement' | 'recommendation';
  event?: string;
  isRead: boolean;
  createdAt: string;
}

export interface AnnouncementItem {
  _id: string;
  event: string;
  admin: string;
  adminName?: string;
  eventTitle?: string;
  eventSlug?: string;
  title: string;
  message: string;
  createdAt: string;
}

export interface RecommendedEventItem {
  event: EventItem;
  score: number;
  reason: string;
  mode?: 'personalized' | 'non_personalized';
}

export interface CertificateItem {
  _id: string;
  tenantId: string;
  userId: string;
  studentName: string;
  studentRollNo?: string;
  eventId: string;
  eventTitle: string;
  organizerName: string;
  tenantName: string;
  verificationCode: string;
  status: 'valid' | 'revoked';
  issuedAt: string;
}

export interface RecommendationEvalMetrics {
  precisionAt5: number;
  recallAt5: number;
  ndcgAt5: number;
  ctr: number;
  registrationConversion: number;
  coverage: number;
  diversity: number;
  totalBehaviorEvents: number;
  modelLabel: string;
}

export interface ApiClientItem {
  _id: string;
  tenantId: string;
  clientName: string;
  keyPrefix: string;
  scopes: ApiScope[];
  rateLimitPerMin: number;
  monthlyQuota: number;
  requestCount: number;
  status: 'active' | 'revoked';
  lastUsedAt?: string;
  createdAt: string;
}

export interface ApiRequestLogItem {
  _id: string;
  tenantId: string;
  clientId?: string;
  clientName?: string;
  method: string;
  route: string;
  statusCode: number;
  latencyMs: number;
  requestId: string;
  createdAt: string;
}

export interface WebhookItem {
  _id: string;
  tenantId: string;
  url: string;
  secretPrefix: string;
  eventTypes: string[];
  status: 'active' | 'paused';
  createdAt: string;
}

export interface WebhookDeliveryItem {
  _id: string;
  tenantId: string;
  webhookId: string;
  eventType: string;
  status: 'delivered' | 'failed' | 'retrying';
  statusCode: number;
  attempt: number;
  timestamp: string;
  signaturePreview: string;
  responseSummary: string;
}

export interface AuditLogItem {
  _id: string;
  tenantId: string;
  actorId: string;
  actorEmail?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata?: Record<string, string | number | boolean>;
  createdAt: string;
}

export type SeasonType = 'auto' | 'winter' | 'summer' | 'rainy' | 'spring' | 'autumn' | 'off';

export interface SeasonalThemeConfig {
  season: SeasonType;
  effectiveSeason: 'winter' | 'summer' | 'rainy' | 'spring' | 'autumn' | 'off';
  enabled: boolean;
  intensity: 'light' | 'moderate' | 'heavy';
  bannerMessage: string;
  updatedAt: string;
  updatedBy: string;
}

export interface CookieCategoryConfig {
  id: string;
  name: string;
  description: string;
  required: boolean;
  enabledByDefault: boolean;
}

export interface ConsentPolicyConfig {
  enabled: boolean;
  bannerTitle: string;
  bannerMessage: string;
  privacyPolicyUrl: string;
  cookieExpirationDays: number;
  policyVersion: string;
  requireExplicitOptIn: boolean;
  position: 'bottom' | 'bottom-left' | 'bottom-right' | 'top';
  theme: 'dark' | 'light' | 'system';
  categories: CookieCategoryConfig[];
  updatedAt: string;
  updatedBy: string;
}

export interface ExternalConsentRecord {
  _id: string;
  tenantId: string;
  visitorId: string;
  domain: string;
  accepted: boolean;
  categories: Record<string, boolean>;
  consentVersion: string;
  ipHash?: string;
  userAgent?: string;
  expiresAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentStats {
  totalConsents: number;
  acceptedCount: number;
  rejectedCount: number;
  acceptanceRate: number;
  categoryBreakdown: Record<string, number>;
  domainsCount: number;
  recentDomains: string[];
}
