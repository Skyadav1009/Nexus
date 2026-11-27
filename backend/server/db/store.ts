import fs from 'node:fs';
import path from 'node:path';
import { nanoid } from 'nanoid';
import { isMongoConnected } from '../config/db';
import { env } from '../config/env';
import { UserModel } from '../models/User';
import { EventModel } from '../models/Event';
import { RegistrationModel } from '../models/Registration';
import { NotificationModel } from '../models/Notification';
import { AnnouncementModel } from '../models/Announcement';
import { createSeedDataset, type SeedDataset } from '../seed/seedData';
import type {
  AnnouncementRecord,
  ApiClientRecord,
  ApiRequestLogRecord,
  AuditLogRecord,
  BehaviorEventRecord,
  CertificateRecord,
  EventRecord,
  NotificationRecord,
  RegistrationRecord,
  TenantRecord,
  UserRecord,
  WebhookDeliveryRecord,
  WebhookEndpointRecord,
  SeasonalThemeConfig,
  ConsentPolicyConfig,
  ExternalConsentRecord,
  ConsentStats,
} from '../types';

const DATA_FILE = path.resolve(process.cwd(), 'server/db/data.json');

function toPlain<T>(doc: any): T {
  if (!doc) return doc;
  const obj = typeof doc.toObject === 'function' ? doc.toObject({ virtuals: true }) : { ...doc };
  if (obj._id) obj._id = String(obj._id);
  if (obj.organizer && typeof obj.organizer !== 'string') obj.organizer = String(obj.organizer._id || obj.organizer);
  if (obj.event && typeof obj.event !== 'string') obj.event = String(obj.event._id || obj.event);
  if (obj.student && typeof obj.student !== 'string') obj.student = String(obj.student._id || obj.student);
  if (obj.user && typeof obj.user !== 'string') obj.user = String(obj.user._id || obj.user);
  if (obj.admin && typeof obj.admin !== 'string') obj.admin = String(obj.admin._id || obj.admin);
  if (obj.answers instanceof Map) {
    obj.answers = Object.fromEntries(obj.answers.entries());
  }
  return obj as T;
}

export function attachShareLink(event: EventRecord): EventRecord & { shareLink: string } {
  return {
    ...event,
    shareLink: `${env.CLIENT_URL.replace(/\/$/, '')}/events/${event.slug}`,
  };
}

function computeAutoSeason(): 'winter' | 'summer' | 'rainy' | 'spring' | 'autumn' {
  const month = new Date().getMonth();
  if (month === 11 || month === 0 || month === 1) return 'winter';
  if (month === 2 || month === 3) return 'spring';
  if (month === 4 || month === 5) return 'summer';
  if (month === 6 || month === 7 || month === 8) return 'rainy';
  return 'autumn';
}

class DualDataStore {
  private data: SeedDataset | null = null;
  private initPromise: Promise<void> | null = null;

  async ensureInitialized(): Promise<void> {
    if (this.data) return;
    if (!this.initPromise) {
      this.initPromise = this.loadOrSeedLocal();
    }
    await this.initPromise;
  }

  private async loadOrSeedLocal(): Promise<void> {
    try {
      if (fs.existsSync(DATA_FILE)) {
        const raw = fs.readFileSync(DATA_FILE, 'utf-8');
        const parsed = JSON.parse(raw) as Partial<SeedDataset>;
        if (
          parsed &&
          Array.isArray(parsed.tenants) &&
          parsed.tenants.length >= 2 &&
          Array.isArray(parsed.users) &&
          parsed.users.length > 0 &&
          Array.isArray(parsed.certificates)
        ) {
          this.data = {
            tenants: parsed.tenants,
            users: parsed.users,
            events: parsed.events || [],
            registrations: parsed.registrations || [],
            notifications: parsed.notifications || [],
            announcements: parsed.announcements || [],
            behaviorEvents: parsed.behaviorEvents || [],
            certificates: parsed.certificates || [],
            apiClients: parsed.apiClients || [],
            apiRequestLogs: parsed.apiRequestLogs || [],
            webhooks: parsed.webhooks || [],
            webhookDeliveries: parsed.webhookDeliveries || [],
            auditLogs: parsed.auditLogs || [],
            seasonalTheme: parsed.seasonalTheme,
            consentPolicy: parsed.consentPolicy,
            externalConsents: parsed.externalConsents || [],
          };
          return;
        }
      }
    } catch {
      // Rebuild from seed if JSON is corrupt or legacy schema
    }
    this.data = await createSeedDataset();
    this.persistLocal();
  }

  private persistLocal(): void {
    if (!this.data) return;
    fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(this.data, null, 2), 'utf-8');
  }

  async resetWithSeed(): Promise<SeedDataset> {
    const dataset = await createSeedDataset();
    this.data = dataset;
    this.persistLocal();

    if (isMongoConnected()) {
      await Promise.all([
        UserModel.deleteMany({}),
        EventModel.deleteMany({}),
        RegistrationModel.deleteMany({}),
        NotificationModel.deleteMany({}),
        AnnouncementModel.deleteMany({}),
      ]);
      const userIdMap = new Map<string, string>();
      for (const u of dataset.users) {
        const { _id, ...rest } = u;
        const created = await UserModel.collection.insertOne({
          ...rest,
          createdAt: new Date(u.createdAt),
          updatedAt: new Date(u.updatedAt),
        });
        userIdMap.set(_id, String(created.insertedId));
      }
      const eventIdMap = new Map<string, string>();
      for (const e of dataset.events) {
        const { _id, ...rest } = e;
        const created = await EventModel.collection.insertOne({
          ...rest,
          organizer: userIdMap.get(e.organizer),
          startDate: new Date(e.startDate),
          endDate: new Date(e.endDate),
          registrationDeadline: new Date(e.registrationDeadline),
          createdAt: new Date(e.createdAt),
          updatedAt: new Date(e.updatedAt),
        });
        eventIdMap.set(_id, String(created.insertedId));
      }
      for (const r of dataset.registrations) {
        const { _id, ...rest } = r;
        await RegistrationModel.collection.insertOne({
          ...rest,
          event: eventIdMap.get(r.event),
          student: userIdMap.get(r.student),
          checkedInAt: r.checkedInAt ? new Date(r.checkedInAt) : undefined,
          createdAt: new Date(r.createdAt),
          updatedAt: new Date(r.updatedAt),
        });
      }
      for (const a of dataset.announcements) {
        const { _id, ...rest } = a;
        await AnnouncementModel.collection.insertOne({
          ...rest,
          event: eventIdMap.get(a.event),
          admin: userIdMap.get(a.admin),
          createdAt: new Date(a.createdAt),
          updatedAt: new Date(a.updatedAt),
        });
      }
      for (const n of dataset.notifications) {
        const { _id, ...rest } = n;
        await NotificationModel.collection.insertOne({
          ...rest,
          user: userIdMap.get(n.user),
          event: n.event ? eventIdMap.get(n.event) : undefined,
          createdAt: new Date(n.createdAt),
          updatedAt: new Date(n.updatedAt),
        });
      }
    }

    return dataset;
  }

  // ---------------- TENANTS ----------------
  async listTenants(): Promise<TenantRecord[]> {
    await this.ensureInitialized();
    return [...this.data!.tenants];
  }

  async findTenantById(id: string): Promise<TenantRecord | null> {
    await this.ensureInitialized();
    return this.data!.tenants.find((t) => t._id === id) || null;
  }

  async findTenantBySlug(slug: string): Promise<TenantRecord | null> {
    await this.ensureInitialized();
    return this.data!.tenants.find((t) => t.slug.toLowerCase() === slug.toLowerCase()) || null;
  }

  // ---------------- USERS ----------------
  async findUserById(id: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await UserModel.findById(id).select('+password +resetPasswordToken +resetPasswordExpire');
      return doc ? toPlain<UserRecord>(doc) : null;
    }
    return this.data!.users.find((u) => u._id === id) || null;
  }

  async findUserByEmail(email: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const norm = email.toLowerCase().trim();
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({ email: norm }).select('+password +resetPasswordToken +resetPasswordExpire');
      return doc ? toPlain<UserRecord>(doc) : null;
    }
    return this.data!.users.find((u) => u.email.toLowerCase() === norm) || null;
  }

  async findUserByResetToken(hashedToken: string): Promise<UserRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await UserModel.findOne({
        resetPasswordToken: hashedToken,
        resetPasswordExpire: { $gt: new Date() },
      }).select('+password +resetPasswordToken +resetPasswordExpire');
      return doc ? toPlain<UserRecord>(doc) : null;
    }
    const now = Date.now();
    return (
      this.data!.users.find(
        (u) =>
          u.resetPasswordToken === hashedToken &&
          u.resetPasswordExpire &&
          new Date(u.resetPasswordExpire).getTime() > now
      ) || null
    );
  }

  async listUsers(): Promise<UserRecord[]> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const docs = await UserModel.find().sort({ createdAt: -1 });
      return docs.map((d) => toPlain<UserRecord>(d));
    }
    return [...this.data!.users].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createUser(input: Omit<UserRecord, '_id' | 'createdAt' | 'updatedAt'>): Promise<UserRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const created = await UserModel.collection.insertOne({
        ...input,
        email: input.email.toLowerCase().trim(),
        createdAt: new Date(now),
        updatedAt: new Date(now),
      });
      const fetched = await UserModel.findById(created.insertedId).select('+password');
      return toPlain<UserRecord>(fetched);
    }
    const record: UserRecord = {
      ...input,
      _id: `usr_${nanoid(10)}`,
      email: input.email.toLowerCase().trim(),
      createdAt: now,
      updatedAt: now,
    };
    this.data!.users.push(record);
    this.persistLocal();
    return record;
  }

  async updateUser(id: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
    await this.ensureInitialized();
    const updatedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await UserModel.findByIdAndUpdate(
        id,
        { $set: { ...patch, updatedAt: new Date(updatedAt) } },
        { new: true }
      ).select('+password');
      return doc ? toPlain<UserRecord>(doc) : null;
    }
    const idx = this.data!.users.findIndex((u) => u._id === id);
    if (idx === -1) return null;
    this.data!.users[idx] = { ...this.data!.users[idx], ...patch, updatedAt };
    this.persistLocal();
    return this.data!.users[idx];
  }

  // ---------------- EVENTS ----------------
  async listEvents(): Promise<EventRecord[]> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const docs = await EventModel.find().sort({ startDate: 1 });
      return docs.map((d) => toPlain<EventRecord>(d));
    }
    return [...this.data!.events];
  }

  async findEventById(id: string): Promise<EventRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await EventModel.findById(id);
      return doc ? toPlain<EventRecord>(doc) : null;
    }
    return this.data!.events.find((e) => e._id === id) || null;
  }

  async findEventBySlug(slug: string): Promise<EventRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await EventModel.findOne({ slug });
      return doc ? toPlain<EventRecord>(doc) : null;
    }
    return this.data!.events.find((e) => e.slug === slug) || null;
  }

  async createEvent(input: Omit<EventRecord, '_id' | 'createdAt' | 'updatedAt'>): Promise<EventRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await EventModel.create(input);
      return toPlain<EventRecord>(doc);
    }
    const record: EventRecord = {
      ...input,
      _id: `evt_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.events.push(record);
    this.persistLocal();
    return record;
  }

  async updateEvent(id: string, patch: Partial<EventRecord>): Promise<EventRecord | null> {
    await this.ensureInitialized();
    const updatedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await EventModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return doc ? toPlain<EventRecord>(doc) : null;
    }
    const idx = this.data!.events.findIndex((e) => e._id === id);
    if (idx === -1) return null;
    this.data!.events[idx] = { ...this.data!.events[idx], ...patch, updatedAt };
    this.persistLocal();
    return this.data!.events[idx];
  }

  async deleteEvent(id: string): Promise<boolean> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const res = await EventModel.findByIdAndDelete(id);
      await RegistrationModel.deleteMany({ event: id });
      await AnnouncementModel.deleteMany({ event: id });
      return Boolean(res);
    }
    const before = this.data!.events.length;
    this.data!.events = this.data!.events.filter((e) => e._id !== id);
    this.data!.registrations = this.data!.registrations.filter((r) => r.event !== id);
    this.data!.announcements = this.data!.announcements.filter((a) => a.event !== id);
    this.persistLocal();
    return this.data!.events.length < before;
  }

  // ---------------- REGISTRATIONS ----------------
  async listRegistrations(): Promise<RegistrationRecord[]> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const docs = await RegistrationModel.find().sort({ createdAt: -1 });
      return docs.map((d) => toPlain<RegistrationRecord>(d));
    }
    return [...this.data!.registrations];
  }

  async findRegistrationById(id: string): Promise<RegistrationRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await RegistrationModel.findById(id);
      return doc ? toPlain<RegistrationRecord>(doc) : null;
    }
    return this.data!.registrations.find((r) => r._id === id) || null;
  }

  async findRegistrationByEventAndStudent(eventId: string, studentId: string): Promise<RegistrationRecord | null> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const doc = await RegistrationModel.findOne({ event: eventId, student: studentId });
      return doc ? toPlain<RegistrationRecord>(doc) : null;
    }
    return this.data!.registrations.find((r) => r.event === eventId && r.student === studentId) || null;
  }

  async findRegistrationByTicketCode(ticketCode: string): Promise<RegistrationRecord | null> {
    await this.ensureInitialized();
    const norm = ticketCode.trim().toUpperCase();
    if (isMongoConnected()) {
      const doc = await RegistrationModel.findOne({ ticketCode: norm });
      return doc ? toPlain<RegistrationRecord>(doc) : null;
    }
    return this.data!.registrations.find((r) => r.ticketCode.toUpperCase() === norm) || null;
  }

  async createRegistration(
    input: Omit<RegistrationRecord, '_id' | 'createdAt' | 'updatedAt'>
  ): Promise<RegistrationRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await RegistrationModel.create(input);
      return toPlain<RegistrationRecord>(doc);
    }
    const record: RegistrationRecord = {
      ...input,
      _id: `reg_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.registrations.push(record);
    this.persistLocal();
    return record;
  }

  async updateRegistration(
    id: string,
    patch: Partial<RegistrationRecord>
  ): Promise<RegistrationRecord | null> {
    await this.ensureInitialized();
    const updatedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await RegistrationModel.findByIdAndUpdate(id, { $set: patch }, { new: true });
      return doc ? toPlain<RegistrationRecord>(doc) : null;
    }
    const idx = this.data!.registrations.findIndex((r) => r._id === id);
    if (idx === -1) return null;
    this.data!.registrations[idx] = { ...this.data!.registrations[idx], ...patch, updatedAt };
    this.persistLocal();
    return this.data!.registrations[idx];
  }

  // ---------------- NOTIFICATIONS ----------------
  async listNotificationsByUser(userId: string): Promise<NotificationRecord[]> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const docs = await NotificationModel.find({ user: userId }).sort({ createdAt: -1 }).limit(100);
      return docs.map((d) => toPlain<NotificationRecord>(d));
    }
    return this.data!.notifications
      .filter((n) => n.user === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createNotification(
    input: Omit<NotificationRecord, '_id' | 'createdAt' | 'updatedAt'>
  ): Promise<NotificationRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await NotificationModel.create(input);
      return toPlain<NotificationRecord>(doc);
    }
    const record: NotificationRecord = {
      ...input,
      _id: `notif_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.notifications.unshift(record);
    this.persistLocal();
    return record;
  }

  async markNotificationRead(id: string, userId: string): Promise<NotificationRecord | null> {
    await this.ensureInitialized();
    const updatedAt = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await NotificationModel.findOneAndUpdate(
        { _id: id, user: userId },
        { $set: { isRead: true } },
        { new: true }
      );
      return doc ? toPlain<NotificationRecord>(doc) : null;
    }
    const idx = this.data!.notifications.findIndex((n) => n._id === id && n.user === userId);
    if (idx === -1) return null;
    this.data!.notifications[idx] = { ...this.data!.notifications[idx], isRead: true, updatedAt };
    this.persistLocal();
    return this.data!.notifications[idx];
  }

  async markAllNotificationsRead(userId: string): Promise<void> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      await NotificationModel.updateMany({ user: userId, isRead: false }, { $set: { isRead: true } });
      return;
    }
    const updatedAt = new Date().toISOString();
    this.data!.notifications = this.data!.notifications.map((n) =>
      n.user === userId ? { ...n, isRead: true, updatedAt } : n
    );
    this.persistLocal();
  }

  // ---------------- ANNOUNCEMENTS ----------------
  async listAnnouncements(eventId?: string): Promise<AnnouncementRecord[]> {
    await this.ensureInitialized();
    if (isMongoConnected()) {
      const filter = eventId ? { event: eventId } : {};
      const docs = await AnnouncementModel.find(filter).sort({ createdAt: -1 });
      return docs.map((d) => toPlain<AnnouncementRecord>(d));
    }
    const list = eventId
      ? this.data!.announcements.filter((a) => a.event === eventId)
      : this.data!.announcements;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createAnnouncement(
    input: Omit<AnnouncementRecord, '_id' | 'createdAt' | 'updatedAt'>
  ): Promise<AnnouncementRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    if (isMongoConnected()) {
      const doc = await AnnouncementModel.create(input);
      return toPlain<AnnouncementRecord>(doc);
    }
    const record: AnnouncementRecord = {
      ...input,
      _id: `ann_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.announcements.unshift(record);
    this.persistLocal();
    return record;
  }

  // ---------------- BEHAVIOR EVENTS ----------------
  async listBehaviorEvents(filter?: { userId?: string; tenantId?: string }): Promise<BehaviorEventRecord[]> {
    await this.ensureInitialized();
    let list = [...this.data!.behaviorEvents];
    if (filter?.userId) list = list.filter((b) => b.userId === filter.userId);
    if (filter?.tenantId) list = list.filter((b) => b.tenantId === filter.tenantId);
    return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async createBehaviorEvent(
    input: Omit<BehaviorEventRecord, '_id' | 'createdAt'>
  ): Promise<BehaviorEventRecord> {
    await this.ensureInitialized();
    const record: BehaviorEventRecord = {
      ...input,
      _id: `beh_${nanoid(10)}`,
      createdAt: new Date().toISOString(),
    };
    this.data!.behaviorEvents.unshift(record);
    // Keep bounded retention window (latest 5000 signals in local store)
    if (this.data!.behaviorEvents.length > 5000) {
      this.data!.behaviorEvents = this.data!.behaviorEvents.slice(0, 5000);
    }
    this.persistLocal();
    return record;
  }

  async deleteBehaviorEventsForUser(userId: string): Promise<number> {
    await this.ensureInitialized();
    const before = this.data!.behaviorEvents.length;
    this.data!.behaviorEvents = this.data!.behaviorEvents.filter((b) => b.userId !== userId);
    this.persistLocal();
    return before - this.data!.behaviorEvents.length;
  }

  // ---------------- CERTIFICATES ----------------
  async listCertificates(filter?: { userId?: string; tenantId?: string }): Promise<CertificateRecord[]> {
    await this.ensureInitialized();
    let list = [...this.data!.certificates];
    if (filter?.userId) list = list.filter((c) => c.userId === filter.userId);
    if (filter?.tenantId) list = list.filter((c) => c.tenantId === filter.tenantId);
    return list.sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
  }

  async findCertificateByCode(code: string): Promise<CertificateRecord | null> {
    await this.ensureInitialized();
    const norm = code.trim().toUpperCase();
    return this.data!.certificates.find((c) => c.verificationCode.toUpperCase() === norm) || null;
  }

  async findCertificateByUserAndEvent(userId: string, eventId: string): Promise<CertificateRecord | null> {
    await this.ensureInitialized();
    return this.data!.certificates.find((c) => c.userId === userId && c.eventId === eventId) || null;
  }

  async createCertificate(input: Omit<CertificateRecord, '_id'>): Promise<CertificateRecord> {
    await this.ensureInitialized();
    const record: CertificateRecord = {
      ...input,
      _id: `cert_${nanoid(10)}`,
    };
    this.data!.certificates.unshift(record);
    this.persistLocal();
    return record;
  }

  // ---------------- API CLIENTS & LOGS ----------------
  async listApiClients(tenantId?: string): Promise<ApiClientRecord[]> {
    await this.ensureInitialized();
    const list = tenantId
      ? this.data!.apiClients.filter((c) => c.tenantId === tenantId)
      : this.data!.apiClients;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async findApiClientById(id: string): Promise<ApiClientRecord | null> {
    await this.ensureInitialized();
    return this.data!.apiClients.find((c) => c._id === id) || null;
  }

  async findApiClientByHash(hashedSecret: string): Promise<ApiClientRecord | null> {
    await this.ensureInitialized();
    return this.data!.apiClients.find((c) => c.hashedSecret === hashedSecret) || null;
  }

  async createApiClient(
    input: Omit<ApiClientRecord, '_id' | 'createdAt' | 'updatedAt'>
  ): Promise<ApiClientRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    const record: ApiClientRecord = {
      ...input,
      _id: `client_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.apiClients.unshift(record);
    this.persistLocal();
    return record;
  }

  async updateApiClient(
    id: string,
    patch: Partial<ApiClientRecord>
  ): Promise<ApiClientRecord | null> {
    await this.ensureInitialized();
    const idx = this.data!.apiClients.findIndex((c) => c._id === id);
    if (idx === -1) return null;
    this.data!.apiClients[idx] = {
      ...this.data!.apiClients[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.persistLocal();
    return this.data!.apiClients[idx];
  }

  async listApiRequestLogs(tenantId?: string, limit = 50): Promise<ApiRequestLogRecord[]> {
    await this.ensureInitialized();
    const list = tenantId
      ? this.data!.apiRequestLogs.filter((l) => l.tenantId === tenantId)
      : this.data!.apiRequestLogs;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async createApiRequestLog(
    input: Omit<ApiRequestLogRecord, '_id' | 'createdAt'>
  ): Promise<ApiRequestLogRecord> {
    await this.ensureInitialized();
    const record: ApiRequestLogRecord = {
      ...input,
      _id: `reqlog_${nanoid(10)}`,
      createdAt: new Date().toISOString(),
    };
    this.data!.apiRequestLogs.unshift(record);
    if (this.data!.apiRequestLogs.length > 500) {
      this.data!.apiRequestLogs = this.data!.apiRequestLogs.slice(0, 500);
    }
    this.persistLocal();
    return record;
  }

  // ---------------- WEBHOOKS & DELIVERIES ----------------
  async listWebhooks(tenantId?: string): Promise<WebhookEndpointRecord[]> {
    await this.ensureInitialized();
    const list = tenantId
      ? this.data!.webhooks.filter((w) => w.tenantId === tenantId)
      : this.data!.webhooks;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async findWebhookById(id: string): Promise<WebhookEndpointRecord | null> {
    await this.ensureInitialized();
    return this.data!.webhooks.find((w) => w._id === id) || null;
  }

  async createWebhook(
    input: Omit<WebhookEndpointRecord, '_id' | 'createdAt' | 'updatedAt'>
  ): Promise<WebhookEndpointRecord> {
    await this.ensureInitialized();
    const now = new Date().toISOString();
    const record: WebhookEndpointRecord = {
      ...input,
      _id: `wh_${nanoid(10)}`,
      createdAt: now,
      updatedAt: now,
    };
    this.data!.webhooks.unshift(record);
    this.persistLocal();
    return record;
  }

  async updateWebhook(
    id: string,
    patch: Partial<WebhookEndpointRecord>
  ): Promise<WebhookEndpointRecord | null> {
    await this.ensureInitialized();
    const idx = this.data!.webhooks.findIndex((w) => w._id === id);
    if (idx === -1) return null;
    this.data!.webhooks[idx] = {
      ...this.data!.webhooks[idx],
      ...patch,
      updatedAt: new Date().toISOString(),
    };
    this.persistLocal();
    return this.data!.webhooks[idx];
  }

  async deleteWebhook(id: string): Promise<boolean> {
    await this.ensureInitialized();
    const before = this.data!.webhooks.length;
    this.data!.webhooks = this.data!.webhooks.filter((w) => w._id !== id);
    this.persistLocal();
    return this.data!.webhooks.length < before;
  }

  async listWebhookDeliveries(tenantId?: string, limit = 40): Promise<WebhookDeliveryRecord[]> {
    await this.ensureInitialized();
    const list = tenantId
      ? this.data!.webhookDeliveries.filter((d) => d.tenantId === tenantId)
      : this.data!.webhookDeliveries;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async createWebhookDelivery(
    input: Omit<WebhookDeliveryRecord, '_id' | 'createdAt'>
  ): Promise<WebhookDeliveryRecord> {
    await this.ensureInitialized();
    const record: WebhookDeliveryRecord = {
      ...input,
      _id: `whd_${nanoid(10)}`,
      createdAt: new Date().toISOString(),
    };
    this.data!.webhookDeliveries.unshift(record);
    if (this.data!.webhookDeliveries.length > 300) {
      this.data!.webhookDeliveries = this.data!.webhookDeliveries.slice(0, 300);
    }
    this.persistLocal();
    return record;
  }

  // ---------------- AUDIT LOGS ----------------
  async listAuditLogs(tenantId?: string, limit = 60): Promise<AuditLogRecord[]> {
    await this.ensureInitialized();
    const list = tenantId
      ? this.data!.auditLogs.filter((l) => l.tenantId === tenantId)
      : this.data!.auditLogs;
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, limit);
  }

  async createAuditLog(input: Omit<AuditLogRecord, '_id' | 'createdAt'>): Promise<AuditLogRecord> {
    await this.ensureInitialized();
    const record: AuditLogRecord = {
      ...input,
      _id: `aud_${nanoid(10)}`,
      createdAt: new Date().toISOString(),
    };
    this.data!.auditLogs.unshift(record);
    if (this.data!.auditLogs.length > 1000) {
      this.data!.auditLogs = this.data!.auditLogs.slice(0, 1000);
    }
    this.persistLocal();
    return record;
  }

  // ---------------- FEATURE FLAGS & SEASONAL THEME ----------------
  async getSeasonalTheme(): Promise<SeasonalThemeConfig> {
    await this.ensureInitialized();
    const current = this.data!.seasonalTheme || {
      season: 'winter',
      effectiveSeason: 'winter',
      enabled: true,
      intensity: 'moderate',
      bannerMessage: '❄️ Winter Season Active: Snowflakes & Holiday Spirits Across Campus!',
      updatedAt: new Date().toISOString(),
      updatedBy: 'system',
    };

    let effectiveSeason: 'winter' | 'summer' | 'rainy' | 'spring' | 'autumn' | 'off';
    if (!current.enabled || current.season === 'off') {
      effectiveSeason = 'off';
    } else if (current.season === 'auto') {
      effectiveSeason = computeAutoSeason();
    } else {
      effectiveSeason = current.season;
    }

    return {
      ...current,
      effectiveSeason,
    };
  }

  async updateSeasonalTheme(
    patch: Partial<Omit<SeasonalThemeConfig, 'effectiveSeason' | 'updatedAt'>>,
    updatedBy: string
  ): Promise<SeasonalThemeConfig> {
    await this.ensureInitialized();
    const current = await this.getSeasonalTheme();
    const updated: SeasonalThemeConfig = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy,
    };

    let effectiveSeason: 'winter' | 'summer' | 'rainy' | 'spring' | 'autumn' | 'off';
    if (!updated.enabled || updated.season === 'off') {
      effectiveSeason = 'off';
    } else if (updated.season === 'auto') {
      effectiveSeason = computeAutoSeason();
    } else {
      effectiveSeason = updated.season;
    }
    updated.effectiveSeason = effectiveSeason;

    this.data!.seasonalTheme = updated;
    this.persistLocal();
    return updated;
  }

  // ---------------- COOKIE & CONSENT AS A SERVICE ----------------
  async getConsentPolicy(): Promise<ConsentPolicyConfig> {
    await this.ensureInitialized();
    if (!this.data!.consentPolicy) {
      this.data!.consentPolicy = {
        enabled: true,
        bannerTitle: 'Privacy & Cookie Preferences',
        bannerMessage: 'We and our campus partners use cookies to analyze site traffic, personalize event recommendations, and ensure platform security.',
        privacyPolicyUrl: 'https://nexus.edu/privacy',
        cookieExpirationDays: 365,
        policyVersion: 'v1.0',
        requireExplicitOptIn: false,
        position: 'bottom',
        theme: 'system',
        categories: [
          {
            id: 'strictly_necessary',
            name: 'Strictly Necessary',
            description: 'Essential for basic site security, authentication, and CSRF protection. Cannot be disabled.',
            required: true,
            enabledByDefault: true,
          },
          {
            id: 'functional',
            name: 'Functional & Preferences',
            description: 'Remembers your campus preferences, theme mode (dark/light), and filter states.',
            required: false,
            enabledByDefault: true,
          },
          {
            id: 'analytics',
            name: 'Analytics & Performance',
            description: 'Allows anonymous telemetry to monitor page views and popular event categories.',
            required: false,
            enabledByDefault: true,
          },
          {
            id: 'marketing',
            name: 'Personalized Recommendations',
            description: 'Customizes campus event recommendations and partner club announcements.',
            required: false,
            enabledByDefault: false,
          },
        ],
        updatedAt: new Date().toISOString(),
        updatedBy: 'system',
      };
      this.persistLocal();
    }
    return this.data!.consentPolicy;
  }

  async updateConsentPolicy(
    patch: Partial<ConsentPolicyConfig>,
    updatedBy: string
  ): Promise<ConsentPolicyConfig> {
    await this.ensureInitialized();
    const current = await this.getConsentPolicy();
    const updated: ConsentPolicyConfig = {
      ...current,
      ...patch,
      updatedAt: new Date().toISOString(),
      updatedBy,
    };
    this.data!.consentPolicy = updated;
    this.persistLocal();
    return updated;
  }

  async recordExternalConsent(input: {
    tenantId?: string;
    visitorId: string;
    domain?: string;
    accepted: boolean;
    categories?: Record<string, boolean>;
    consentVersion?: string;
    ipHash?: string;
    userAgent?: string;
  }): Promise<ExternalConsentRecord> {
    await this.ensureInitialized();
    if (!this.data!.externalConsents) {
      this.data!.externalConsents = [];
    }

    const domain = input.domain || 'external-app';
    const policy = await this.getConsentPolicy();
    const expirationDays = policy.cookieExpirationDays || 365;
    const expires = new Date();
    expires.setDate(expires.getDate() + expirationDays);

    const defaultCats: Record<string, boolean> = { strictly_necessary: true };
    for (const cat of policy.categories) {
      defaultCats[cat.id] = input.accepted ? (input.categories?.[cat.id] ?? cat.enabledByDefault) : cat.required;
    }

    // Check if visitor already exists for this domain
    const existingIndex = this.data!.externalConsents.findIndex(
      (c) => c.visitorId === input.visitorId && c.domain === domain
    );

    const now = new Date().toISOString();
    const record: ExternalConsentRecord = {
      _id: existingIndex >= 0 ? this.data!.externalConsents[existingIndex]._id : `cst_${nanoid(10)}`,
      tenantId: input.tenantId || 'tenant_nexus',
      visitorId: input.visitorId,
      domain,
      accepted: input.accepted,
      categories: input.categories || defaultCats,
      consentVersion: input.consentVersion || policy.policyVersion || 'v1.0',
      ipHash: input.ipHash,
      userAgent: input.userAgent,
      expiresAt: expires.toISOString(),
      createdAt: existingIndex >= 0 ? this.data!.externalConsents[existingIndex].createdAt : now,
      updatedAt: now,
    };

    if (existingIndex >= 0) {
      this.data!.externalConsents[existingIndex] = record;
    } else {
      this.data!.externalConsents.unshift(record);
    }

    if (this.data!.externalConsents.length > 2000) {
      this.data!.externalConsents = this.data!.externalConsents.slice(0, 2000);
    }

    this.persistLocal();
    return record;
  }

  async checkExternalConsent(visitorId: string, domain?: string): Promise<ExternalConsentRecord | null> {
    await this.ensureInitialized();
    if (!this.data!.externalConsents) return null;
    const now = new Date();
    const record = this.data!.externalConsents.find((c) => {
      const matchVisitor = c.visitorId === visitorId;
      const matchDomain = !domain || c.domain === domain;
      const notExpired = new Date(c.expiresAt) > now;
      return matchVisitor && matchDomain && notExpired;
    });
    return record || null;
  }

  async revokeExternalConsent(visitorId: string, domain?: string): Promise<boolean> {
    await this.ensureInitialized();
    if (!this.data!.externalConsents) return false;
    let modified = false;
    this.data!.externalConsents = this.data!.externalConsents.map((c) => {
      if (c.visitorId === visitorId && (!domain || c.domain === domain)) {
        modified = true;
        return {
          ...c,
          accepted: false,
          categories: { strictly_necessary: true, functional: false, analytics: false, marketing: false },
          updatedAt: new Date().toISOString(),
        };
      }
      return c;
    });
    if (modified) {
      this.persistLocal();
    }
    return modified;
  }

  async getConsentStats(tenantId?: string): Promise<ConsentStats> {
    await this.ensureInitialized();
    const consents = (this.data!.externalConsents || []).filter(
      (c) => !tenantId || c.tenantId === tenantId
    );
    const totalConsents = consents.length;
    const acceptedCount = consents.filter((c) => c.accepted).length;
    const rejectedCount = totalConsents - acceptedCount;
    const acceptanceRate = totalConsents > 0 ? Math.round((acceptedCount / totalConsents) * 100) : 100;

    const categoryBreakdown: Record<string, number> = {
      strictly_necessary: totalConsents,
      functional: 0,
      analytics: 0,
      marketing: 0,
    };
    const domainSet = new Set<string>();

    for (const c of consents) {
      if (c.domain) domainSet.add(c.domain);
      if (c.categories) {
        for (const [key, val] of Object.entries(c.categories)) {
          if (val) {
            categoryBreakdown[key] = (categoryBreakdown[key] || 0) + 1;
          }
        }
      }
    }

    return {
      totalConsents,
      acceptedCount,
      rejectedCount,
      acceptanceRate,
      categoryBreakdown,
      domainsCount: domainSet.size,
      recentDomains: Array.from(domainSet).slice(0, 8),
    };
  }

  async listConsentRecords(tenantId?: string, limit = 50): Promise<ExternalConsentRecord[]> {
    await this.ensureInitialized();
    const consents = (this.data!.externalConsents || []).filter(
      (c) => !tenantId || c.tenantId === tenantId
    );
    return consents.slice(0, limit);
  }
}

export const store = new DualDataStore();
