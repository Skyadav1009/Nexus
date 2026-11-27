import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Parser } from 'json2csv';
import { z } from 'zod';
import { attachShareLink, store } from '../db/store';
import type { PlatformRequest } from '../middleware/apiClientAuth';
import { dispatchExternalAlerts } from '../services/notification';
import { assertSameTenant } from '../services/security';
import {
  evaluateRegistrationEligibility,
  generateCertificateCode,
  generateTicketCode,
  generateTicketQr,
  signDynamicQrToken,
  verifyDynamicQrToken,
} from '../services/ticket';
import type { EventRecord, RegistrationStatus, UserRecord } from '../types';
import { ApiError, sendResponse } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';

async function issueCertificateIfAbsent(event: EventRecord, student: UserRecord) {
  const existing = await store.findCertificateByUserAndEvent(student._id, event._id);
  if (existing) return existing;
  const tenant = await store.findTenantById(event.tenantId);
  const code = generateCertificateCode(tenant?.branding.badgeText || 'NX');
  return store.createCertificate({
    tenantId: event.tenantId,
    userId: student._id,
    studentName: student.name,
    studentRollNo: student.rollNo,
    eventId: event._id,
    eventTitle: event.title,
    organizerName: event.organizerName,
    tenantName: tenant?.name || student.college,
    verificationCode: code,
    status: 'valid',
    issuedAt: new Date().toISOString(),
  });
}

async function recomputeEventRegisteredCount(eventId: string): Promise<number> {
  const regs = await store.listRegistrations();
  const count = regs.filter(
    (r) => r.event === eventId && (r.status === 'registered' || r.status === 'attended')
  ).length;
  await store.updateEvent(eventId, { registeredCount: count });
  return count;
}

export const registerForEvent = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const eventId = String(req.params.id || '');
  const event = await store.findEventById(eventId);
  if (!event) throw new ApiError(404, 'Event not found.');

  const existing = await store.findRegistrationByEventAndStudent(eventId, req.user._id);
  if (existing && existing.status !== 'cancelled') {
    throw new ApiError(409, 'You are already registered for this event.');
  }

  const eligibility = evaluateRegistrationEligibility(event, new Date(), req.user);
  if (!eligibility.allowed || !eligibility.status) {
    throw new ApiError(400, eligibility.reason || 'Registration is closed.');
  }

  // Validate required custom fields
  const rawAnswers = (req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {}) as Record<
    string,
    string | boolean | number
  >;

  for (const field of event.customFields || []) {
    if (field.required) {
      const val = rawAnswers[field.label];
      if (val === undefined || val === null || String(val).trim() === '') {
        throw new ApiError(400, `Please complete required field: "${field.label}".`);
      }
    }
  }

  const ticketCode = existing?.ticketCode || generateTicketCode('NX');
  const qrDataUrl =
    existing?.qrDataUrl ||
    (await generateTicketQr({
      ticketCode,
      eventId,
      studentId: req.user._id,
    }));

  let registration;
  if (existing && existing.status === 'cancelled') {
    registration = await store.updateRegistration(existing._id, {
      answers: rawAnswers,
      status: eligibility.status,
      checkedInAt: undefined,
    });
  } else {
    registration = await store.createRegistration({
      tenantId: event.tenantId,
      event: eventId,
      student: req.user._id,
      answers: rawAnswers,
      status: eligibility.status,
      ticketCode,
      qrDataUrl,
    });
  }

  if (req.user.trackingConsent !== false) {
    store
      .createBehaviorEvent({
        tenantId: req.user.tenantId,
        userId: req.user._id,
        eventId,
        eventType: 'registration',
        metadata: { category: event.category },
        consentVersion: req.user.consentVersion || 'v1.0',
      })
      .catch(() => {});
  }

  await recomputeEventRegisteredCount(eventId);

  const notifTitle =
    eligibility.status === 'waitlisted'
      ? `Waitlisted: ${event.title}`
      : `Registration Confirmed: ${event.title}`;
  const notifMessage =
    eligibility.status === 'waitlisted'
      ? `Seats are currently full for ${event.title}. You are on the waitlist and will be promoted automatically if a spot opens.`
      : `Your seat is confirmed for ${event.title}. Ticket code: ${ticketCode}.`;

  await store.createNotification({
    user: req.user._id,
    title: notifTitle,
    message: notifMessage,
    type: 'update',
    event: eventId,
    isRead: false,
  });

  dispatchExternalAlerts(req.user, {
    title: notifTitle,
    message: notifMessage,
    type: 'update',
    eventId,
    url: '/student/tickets',
  }).catch(() => {});

  return sendResponse(
    res,
    201,
    eligibility.status === 'waitlisted'
      ? 'Added to event waitlist. You will be notified if a seat opens.'
      : 'Registration confirmed! Your QR ticket is ready.',
    { registration }
  );
});

export const cancelRegistration = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const regId = String(req.params.id || '');
  const reg = await store.findRegistrationById(regId);
  if (!reg) throw new ApiError(404, 'Registration not found.');

  const event = await store.findEventById(reg.event);
  if (!event) throw new ApiError(404, 'Event not found.');

  const isOwnerStudent = reg.student === req.user._id;
  const isEventAdmin = req.user.role === 'superadmin' || event.organizer === req.user._id;
  if (!isOwnerStudent && !isEventAdmin) {
    throw new ApiError(403, 'You are not authorized to cancel this registration.');
  }

  const prevStatus = reg.status;
  await store.updateRegistration(reg._id, { status: 'cancelled' });

  let promotedStudentId: string | null = null;
  if (prevStatus === 'registered' || prevStatus === 'attended') {
    // Promote earliest waitlisted student automatically
    const allRegs = await store.listRegistrations();
    const waitlisted = allRegs
      .filter((r) => r.event === event._id && r.status === 'waitlisted')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    if (waitlisted.length > 0) {
      const nextUp = waitlisted[0];
      await store.updateRegistration(nextUp._id, { status: 'registered' });
      promotedStudentId = nextUp.student;

      await store.createNotification({
        user: nextUp.student,
        title: `Seat Confirmed from Waitlist: ${event.title}`,
        message: `A spot opened up for ${event.title}! Your registration (${nextUp.ticketCode}) is now confirmed.`,
        type: 'update',
        event: event._id,
        isRead: false,
      });

      const promotedUser = await store.findUserById(nextUp.student);
      if (promotedUser) {
        dispatchExternalAlerts(promotedUser, {
          title: `Promoted from Waitlist: ${event.title}`,
          message: `Good news! You now have a confirmed seat for ${event.title}.`,
          type: 'update',
          eventId: event._id,
          url: '/student/tickets',
        }).catch(() => {});
      }
    }
  }

  await recomputeEventRegisteredCount(event._id);

  return sendResponse(res, 200, 'Registration cancelled.', {
    id: reg._id,
    promotedStudentId,
  });
});

export const getMyRegistrations = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const [regs, events] = await Promise.all([store.listRegistrations(), store.listEvents()]);
  const eventMap = new Map(events.map((e) => [e._id, attachShareLink(e)]));

  const mine = regs
    .filter((r) => r.student === req.user!._id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((r) => ({
      ...r,
      eventDetails: eventMap.get(r.event) || null,
    }));

  return sendResponse(res, 200, 'Registrations retrieved.', { registrations: mine });
});

export const getDynamicQrTicket = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const regId = String(req.params.id || '');
  const reg = await store.findRegistrationById(regId);
  if (!reg) throw new ApiError(404, 'Registration not found.');

  // Strict IDOR/BOLA protection: student can only fetch their own dynamic QR pass
  if (reg.student !== req.user._id && req.user.role !== 'superadmin') {
    throw new ApiError(403, 'You cannot access another student’s private QR ticket.');
  }

  const signed = signDynamicQrToken(
    {
      ticketCode: reg.ticketCode,
      regId: reg._id,
      eventId: reg.event,
      tenantId: reg.tenantId || req.user.tenantId,
      studentId: reg.student,
    },
    { ttlSeconds: 300 }
  );

  const dynamicQrDataUrl = await generateTicketQr({
    ticketCode: reg.ticketCode,
    eventId: reg.event,
    studentId: reg.student,
    signedToken: signed.token,
  });

  return sendResponse(res, 200, 'Signed expiring QR token generated.', {
    ticketCode: reg.ticketCode,
    signedToken: signed.token,
    qrDataUrl: dynamicQrDataUrl,
    expiresAt: signed.expiresAt,
    ttlSeconds: 300,
  });
});

export const getEventRegistrations = asyncHandler(async (req: PlatformRequest, res) => {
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
    throw new ApiError(403, 'Not authorized to view attendees for this event.');
  }

  const { search = '', status = 'all', page = '1', limit = '20' } = req.query as Record<string, string>;
  const [allRegs, users] = await Promise.all([store.listRegistrations(), store.listUsers()]);
  const userMap = new Map(users.map((u) => [u._id, u]));

  let rows = allRegs
    .filter((r) => r.event === eventId)
    .map((r) => {
      const stu = userMap.get(r.student);
      return {
        ...r,
        studentDetails: stu
          ? {
              _id: stu._id,
              name: stu.name,
              email: stu.email,
              college: stu.college,
              department: stu.department,
              year: stu.year,
              rollNo: stu.rollNo,
              phone: stu.phone,
            }
          : null,
      };
    });

  const summary = {
    total: rows.length,
    registered: rows.filter((r) => r.status === 'registered').length,
    attended: rows.filter((r) => r.status === 'attended').length,
    waitlisted: rows.filter((r) => r.status === 'waitlisted').length,
    cancelled: rows.filter((r) => r.status === 'cancelled').length,
  };

  if (status && status !== 'all') {
    rows = rows.filter((r) => r.status === status);
  }
  if (search.trim()) {
    const q = search.trim().toLowerCase();
    rows = rows.filter(
      (r) =>
        r.ticketCode.toLowerCase().includes(q) ||
        r.studentDetails?.name.toLowerCase().includes(q) ||
        r.studentDetails?.email.toLowerCase().includes(q) ||
        r.studentDetails?.rollNo?.toLowerCase().includes(q)
    );
  }

  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const pageNum = Math.max(1, Number.parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, Number.parseInt(limit, 10) || 20));
  const total = rows.length;
  const paginated = rows.slice((pageNum - 1) * limitNum, pageNum * limitNum);

  return sendResponse(res, 200, 'Event attendees fetched.', {
    event: attachShareLink(event),
    registrations: paginated,
    summary,
    pagination: {
      page: pageNum,
      limit: limitNum,
      total,
      totalPages: Math.max(1, Math.ceil(total / limitNum)),
    },
  });
});

export const markAttendance = asyncHandler(async (req: PlatformRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const regId = String(req.params.id || '');
  const { status } = z
    .object({ status: z.enum(['attended', 'registered', 'waitlisted', 'cancelled']) })
    .parse(req.body);

  const reg = await store.findRegistrationById(regId);
  if (!reg) throw new ApiError(404, 'Registration not found.');

  const event = await store.findEventById(reg.event);
  if (!event) throw new ApiError(404, 'Event not found.');
  const tenantCheck = assertSameTenant({
    actorTenantId: req.user.tenantId,
    resourceTenantId: event.tenantId,
    actorRole: req.user.role,
  });
  if (!tenantCheck.allowed || (req.user.role !== 'superadmin' && event.organizer !== req.user._id)) {
    throw new ApiError(403, 'Not authorized to mark attendance for this event.');
  }

  let certificateCode = reg.certificateCode;
  if (status === 'attended') {
    const stu = await store.findUserById(reg.student);
    if (stu) {
      const cert = await issueCertificateIfAbsent(event, stu);
      certificateCode = cert.verificationCode;
    }
  }

  const updated = await store.updateRegistration(reg._id, {
    status: status as RegistrationStatus,
    checkedInAt: status === 'attended' ? new Date().toISOString() : undefined,
    checkedInBy: status === 'attended' ? req.user._id : undefined,
    checkInMethod: status === 'attended' ? 'manual' : undefined,
    certificateCode,
  });

  await recomputeEventRegisteredCount(event._id);

  return sendResponse(res, 200, `Attendee marked as ${status}.`, {
    registration: updated,
    certificateCode,
  });
});

export const checkInByTicket = asyncHandler(async (req: PlatformRequest, res) => {
  const actorTenantId = req.apiClient?.tenantId || req.user?.tenantId;
  const actorId = req.user?._id || req.apiClient?._id;
  if (!actorTenantId || !actorId) throw new ApiError(401, 'Not authenticated.');

  const { ticketCode: rawInput, qrToken, eventId } = z
    .object({
      ticketCode: z.string().trim().optional(),
      qrToken: z.string().trim().optional(),
      eventId: z.string().optional(),
    })
    .parse(req.body);

  const input = (qrToken || rawInput || '').trim();
  if (input.length < 3) {
    throw new ApiError(400, 'Signed QR token or ticket code is required.');
  }

  let code = input;
  let method: 'dynamic_qr' | 'ticket_code' = 'ticket_code';

  // Verify signed expiring dynamic QR token (NXQR2.<payload>.<hmac>)
  if (input.startsWith('NXQR2.')) {
    const verified = verifyDynamicQrToken(input, {
      expectedEventId: eventId || undefined,
      expectedTenantId: req.user?.role === 'superadmin' ? undefined : actorTenantId,
    });
    if (!verified.valid || !verified.payload) {
      throw new ApiError(400, verified.reason || 'Dynamic QR token verification failed.');
    }
    code = verified.payload.code;
    method = 'dynamic_qr';
  } else if (input.startsWith('{')) {
    try {
      const parsed = JSON.parse(input) as { code?: string };
      if (parsed.code) code = parsed.code;
    } catch {
      // treat as raw code
    }
  }

  const reg = await store.findRegistrationByTicketCode(code);
  if (!reg) {
    throw new ApiError(404, `No registration found for ticket code "${code}".`);
  }

  if (eventId && reg.event !== eventId) {
    throw new ApiError(400, 'This ticket belongs to a different event.');
  }

  const event = await store.findEventById(reg.event);
  if (!event) throw new ApiError(404, 'Event not found.');

  const tenantCheck = assertSameTenant({
    actorTenantId,
    resourceTenantId: event.tenantId,
    actorRole: req.user?.role || 'api_client',
  });
  if (
    !tenantCheck.allowed ||
    (req.user && req.user.role !== 'superadmin' && event.organizer !== req.user._id)
  ) {
    throw new ApiError(403, 'This ticket does not belong to your college or organization.');
  }

  if (reg.status === 'cancelled') {
    throw new ApiError(400, 'This registration has been cancelled and cannot check in.');
  }
  if (reg.status === 'waitlisted') {
    throw new ApiError(400, 'Attendee is currently waitlisted, not confirmed.');
  }

  const student = await store.findUserById(reg.student);
  const alreadyCheckedIn = reg.status === 'attended';
  const checkedInAt = reg.checkedInAt || new Date().toISOString();

  let certificateCode = reg.certificateCode;
  if (!alreadyCheckedIn && student) {
    const cert = await issueCertificateIfAbsent(event, student);
    certificateCode = cert.verificationCode;
  }

  const updated = alreadyCheckedIn
    ? reg
    : await store.updateRegistration(reg._id, {
        status: 'attended',
        checkedInAt,
        checkedInBy: actorId,
        checkInMethod: method,
        certificateCode,
      });

  if (!alreadyCheckedIn) {
    await store.createAuditLog({
      tenantId: event.tenantId,
      actorId,
      actorEmail: req.user?.email || req.apiClient?.clientName,
      action: 'attendance.checked_in',
      resourceType: 'Registration',
      resourceId: reg._id,
      metadata: { method, eventId: event._id, certificateCode: certificateCode || '' },
    });
  }

  return sendResponse(
    res,
    200,
    alreadyCheckedIn
      ? `${student?.name || 'Attendee'} was already checked in (duplicate prevented).`
      : `${student?.name || 'Attendee'} checked in via ${method === 'dynamic_qr' ? 'signed dynamic QR' : 'ticket code'}!`,
    {
      alreadyCheckedIn,
      checkInMethod: method,
      certificateCode,
      registration: updated,
      eventTitle: event.title,
      student: student
        ? {
            name: student.name,
            email: student.email,
            rollNo: student.rollNo,
            department: student.department,
            year: student.year,
          }
        : null,
    }
  );
});

export const exportRegistrationsCsv = asyncHandler(async (req: PlatformRequest, res) => {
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
    throw new ApiError(403, 'Not authorized to export attendees for this event.');
  }

  const [allRegs, users] = await Promise.all([store.listRegistrations(), store.listUsers()]);
  const userMap = new Map(users.map((u) => [u._id, u]));

  const rows = allRegs
    .filter((r) => r.event === eventId)
    .map((r) => {
      const stu = userMap.get(r.student);
      const customAnswers: Record<string, string> = {};
      for (const [k, v] of Object.entries(r.answers || {})) {
        customAnswers[`Answer: ${k}`] = String(v);
      }
      return {
        TicketCode: r.ticketCode,
        Status: r.status,
        Name: stu?.name || '',
        Email: stu?.email || '',
        College: stu?.college || '',
        Department: stu?.department || '',
        Year: stu?.year || '',
        RollNo: stu?.rollNo || '',
        Phone: stu?.phone || '',
        RegisteredAt: r.createdAt,
        CheckedInAt: r.checkedInAt || '',
        ...customAnswers,
      };
    });

  const parser = new Parser();
  const csv = rows.length > 0 ? parser.parse(rows) : 'TicketCode,Status,Name,Email\n';

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${event.slug}-registrations.csv"`);
  return res.status(200).send(csv);
});

// ---------------- DYNAMIC QR TICKETING AS A SERVICE (TaaS) ----------------
export const v1IssueTicketPass = asyncHandler(async (req: PlatformRequest, res) => {
  const actorTenantId = req.apiClient?.tenantId || req.user?.tenantId || 'tenant_nexus';

  const schema = z.object({
    eventId: z.string().trim().min(1),
    attendeeName: z.string().trim().min(2).max(120),
    attendeeEmail: z.string().trim().email(),
    rollNo: z.string().trim().optional(),
    department: z.string().trim().optional(),
    answers: z.record(z.string(), z.union([z.string(), z.boolean(), z.number()])).optional(),
  });

  const body = schema.parse(req.body);
  const event = await store.findEventById(body.eventId);
  if (!event) throw new ApiError(404, 'Event not found.');

  const tenantCheck = assertSameTenant({
    actorTenantId,
    resourceTenantId: event.tenantId,
    actorRole: req.user?.role || 'api_client',
  });
  if (!tenantCheck.allowed && event.visibility !== 'public') {
    throw new ApiError(403, 'Cross-tenant ticket issuance denied for tenant-scoped event.');
  }

  // Find or create student attendee
  let student = await store.findUserByEmail(body.attendeeEmail);
  if (!student) {
    const passwordHash = await bcrypt.hash('NexusAttendee@2026', 10);
    student = await store.createUser({
      tenantId: event.tenantId,
      name: body.attendeeName,
      email: body.attendeeEmail.toLowerCase(),
      password: passwordHash,
      role: 'student',
      college: event.tenantId === 'tenant_nexus' ? 'Nexus Institute of Technology' : 'Affiliated Campus',
      department: body.department || 'General',
      rollNo: body.rollNo || '',
      avatar: { url: '', publicId: '' },
      interests: [event.category],
      skills: [],
      bookmarks: [],
      dismissedEvents: [],
      trackingConsent: true,
      consentVersion: 'v1.0',
      nonPersonalizedMode: false,
      isApproved: true,
      isBlocked: false,
      pushSubscriptions: [],
    });
  }

  // Create or retrieve registration
  let reg = await store.findRegistrationByEventAndStudent(event._id, student._id);
  if (!reg || reg.status === 'cancelled') {
    const ticketCode = generateTicketCode();
    const initialQr = await generateTicketQr({
      ticketCode,
      eventId: event._id,
      studentId: student._id,
    });
    reg = await store.createRegistration({
      tenantId: event.tenantId,
      event: event._id,
      student: student._id,
      answers: body.answers || {},
      status: 'registered',
      ticketCode,
      qrDataUrl: initialQr,
    });
    await recomputeEventRegisteredCount(event._id);
  }

  // Generate signed expiring dynamic QR token (NXQR2)
  const tokenPayload = signDynamicQrToken({
    ticketCode: reg.ticketCode,
    regId: reg._id,
    eventId: event._id,
    tenantId: event.tenantId,
    studentId: student._id,
  });

  // Generate QR code data URL (PNG)
  const qrCodeDataUrl = await generateTicketQr({
    ticketCode: reg.ticketCode,
    eventId: event._id,
    studentId: student._id,
    signedToken: tokenPayload.token,
  });

  return sendResponse(res, 201, 'Dynamic HMAC QR Ticket Pass issued successfully.', {
    ticketCode: reg.ticketCode,
    qrToken: tokenPayload.token,
    qrCodeDataUrl,
    expiresAt: tokenPayload.expiresAt,
    ttlSeconds: 300,
    event: {
      id: event._id,
      title: event.title,
      venue: event.venue,
      startDate: event.startDate,
      mode: event.mode,
    },
    attendee: {
      id: student._id,
      name: student.name,
      email: student.email,
      department: student.department,
    },
  });
});

export const v1RefreshTicketToken = asyncHandler(async (req: PlatformRequest, res) => {
  const schema = z.object({
    ticketCode: z.string().trim().min(3),
  });

  const { ticketCode } = schema.parse(req.body);
  const reg = await store.findRegistrationByTicketCode(ticketCode);
  if (!reg) throw new ApiError(404, `No registration found for ticket "${ticketCode}".`);

  const event = await store.findEventById(reg.event);
  if (!event) throw new ApiError(404, 'Event not found.');

  const tokenPayload = signDynamicQrToken({
    ticketCode: reg.ticketCode,
    regId: reg._id,
    eventId: event._id,
    tenantId: event.tenantId,
    studentId: reg.student,
  });

  const qrCodeDataUrl = await generateTicketQr({
    ticketCode: reg.ticketCode,
    eventId: event._id,
    studentId: reg.student,
    signedToken: tokenPayload.token,
  });

  return sendResponse(res, 200, 'Ticket token refreshed successfully.', {
    ticketCode: reg.ticketCode,
    qrToken: tokenPayload.token,
    qrCodeDataUrl,
    expiresAt: tokenPayload.expiresAt,
    ttlSeconds: 300,
  });
});
