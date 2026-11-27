import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { customAlphabet } from 'nanoid';
import { env } from '../config/env';
import type { EventRecord, UserRecord } from '../types';

const nanoidUpper = customAlphabet('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);

/**
 * Generates a readable, unique ticket code such as NX-7K9P2M4Q.
 */
export function generateTicketCode(prefix = 'NX'): string {
  return `${prefix}-${nanoidUpper()}`;
}

/**
 * Generates a unique verifiable certificate code such as CERT-NX-8R4T9W2A.
 */
export function generateCertificateCode(tenantBadge = 'NX'): string {
  const cleanBadge = tenantBadge.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 4) || 'NX';
  return `CERT-${cleanBadge}-${nanoidUpper()}`;
}

export interface DynamicQrPayload {
  v: 2;
  code: string;
  regId: string;
  eventId: string;
  tenantId: string;
  studentId: string;
  iat: number;
  exp: number;
  nonce: string;
}

/**
 * Signs a short-lived, event- and tenant-bound dynamic QR attendance token using HMAC-SHA256.
 * Default TTL is 300 seconds (5 minutes) to prevent screenshot sharing and replay attacks.
 */
export function signDynamicQrToken(
  input: {
    ticketCode: string;
    regId: string;
    eventId: string;
    tenantId: string;
    studentId: string;
  },
  options?: { ttlSeconds?: number; nowMs?: number; secret?: string }
): { token: string; expiresAt: string; payload: DynamicQrPayload } {
  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  const ttl = options?.ttlSeconds ?? 300;
  const secret = options?.secret ?? env.JWT_ACCESS_SECRET;

  const payload: DynamicQrPayload = {
    v: 2,
    code: input.ticketCode,
    regId: input.regId,
    eventId: input.eventId,
    tenantId: input.tenantId,
    studentId: input.studentId,
    iat: nowSec,
    exp: nowSec + ttl,
    nonce: crypto.randomBytes(6).toString('hex'),
  };

  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const token = `NXQR2.${encoded}.${sig}`;

  return {
    token,
    expiresAt: new Date(payload.exp * 1000).toISOString(),
    payload,
  };
}

/**
 * Validates a signed dynamic QR token for signature authenticity, expiry, event binding, and tenant binding.
 */
export function verifyDynamicQrToken(
  token: string,
  options?: { expectedEventId?: string; expectedTenantId?: string; nowMs?: number; secret?: string }
): { valid: boolean; payload?: DynamicQrPayload; reason?: string } {
  const parts = token.trim().split('.');
  if (parts.length !== 3 || parts[0] !== 'NXQR2') {
    return { valid: false, reason: 'Invalid dynamic QR token format.' };
  }

  const [, encoded, sig] = parts;
  const secret = options?.secret ?? env.JWT_ACCESS_SECRET;
  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, reason: 'QR token signature verification failed (altered token).' };
  }

  let payload: DynamicQrPayload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as DynamicQrPayload;
  } catch {
    return { valid: false, reason: 'Corrupted QR token payload.' };
  }

  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  if (!payload.exp || nowSec > payload.exp) {
    return { valid: false, reason: 'Dynamic QR token has expired. Ask the student to refresh their pass.' };
  }

  if (options?.expectedEventId && payload.eventId !== options.expectedEventId) {
    return { valid: false, reason: 'QR token belongs to a different event.' };
  }

  if (options?.expectedTenantId && payload.tenantId !== options.expectedTenantId) {
    return { valid: false, reason: 'QR token belongs to a different college tenant.' };
  }

  return { valid: true, payload };
}

/**
 * Generates a PNG data URL QR code encoding a static or signed dynamic attendance token.
 */
export async function generateTicketQr(payload: {
  ticketCode: string;
  eventId: string;
  studentId: string;
  signedToken?: string;
}): Promise<string> {
  const data =
    payload.signedToken ||
    JSON.stringify({
      code: payload.ticketCode,
      eventId: payload.eventId,
      studentId: payload.studentId,
    });
  return QRCode.toDataURL(data, {
    width: 320,
    margin: 2,
    color: {
      dark: '#0F172A',
      light: '#FFFFFF',
    },
  });
}

/**
 * Evaluates event-level eligibility rules (department, year, tenant_only) server-side.
 */
export function evaluateStudentEligibility(
  event: Pick<EventRecord, 'tenantId' | 'visibility' | 'eligibilityRules'>,
  student: Pick<UserRecord, 'tenantId' | 'department' | 'year'>
): { eligible: boolean; reason?: string } {
  if (event.visibility === 'tenant_only' && student.tenantId !== event.tenantId) {
    return {
      eligible: false,
      reason: 'This event is restricted to students enrolled in the hosting college.',
    };
  }

  for (const rule of event.eligibilityRules || []) {
    if (rule.ruleType === 'tenant_only' && student.tenantId !== event.tenantId) {
      return {
        eligible: false,
        reason: 'Only students from the hosting institution are eligible for this event.',
      };
    }
    if (
      rule.ruleType === 'department' &&
      rule.ruleValue &&
      student.department.toLowerCase() !== rule.ruleValue.toLowerCase()
    ) {
      return {
        eligible: false,
        reason: `This event is open to ${rule.ruleValue} department students only.`,
      };
    }
    if (
      rule.ruleType === 'year' &&
      rule.ruleValue &&
      (student.year || '').toLowerCase() !== rule.ruleValue.toLowerCase()
    ) {
      return {
        eligible: false,
        reason: `This event is restricted to ${rule.ruleValue} students.`,
      };
    }
  }

  return { eligible: true };
}

/**
 * Pure registration eligibility check: validates status, deadline, optional student rules,
 * and decides confirmed vs waitlisted.
 */
export function evaluateRegistrationEligibility(
  event: Pick<
    EventRecord,
    'status' | 'registrationDeadline' | 'capacity' | 'registeredCount' | 'tenantId' | 'visibility' | 'eligibilityRules'
  >,
  now: Date = new Date(),
  student?: Pick<UserRecord, 'tenantId' | 'department' | 'year'>
): { allowed: boolean; status?: 'registered' | 'waitlisted'; reason?: string } {
  if (event.status !== 'published') {
    return { allowed: false, reason: 'Registrations are only open for published events.' };
  }
  const deadlineMs = new Date(event.registrationDeadline).getTime();
  if (Number.isFinite(deadlineMs) && now.getTime() > deadlineMs) {
    return { allowed: false, reason: 'The registration deadline for this event has passed.' };
  }
  if (student) {
    const ruleCheck = evaluateStudentEligibility(event, student);
    if (!ruleCheck.eligible) {
      return { allowed: false, reason: ruleCheck.reason };
    }
  }
  if (event.registeredCount >= event.capacity) {
    return { allowed: true, status: 'waitlisted' };
  }
  return { allowed: true, status: 'registered' };
}

/**
 * Builds an RFC 5545 .ics calendar string so students can add events to Google/Apple Calendar.
 */
export function buildEventIcs(event: EventRecord, shareUrl: string): string {
  const toIcsUtc = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');

  const escapeText = (val: string) =>
    val.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Nexus Events//College Event Portal//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event._id}@nexusevents.portal`,
    `DTSTAMP:${toIcsUtc(new Date().toISOString())}`,
    `DTSTART:${toIcsUtc(event.startDate)}`,
    `DTEND:${toIcsUtc(event.endDate)}`,
    `SUMMARY:${escapeText(event.title)}`,
    `DESCRIPTION:${escapeText(`${event.description}\n\nEvent Link: ${shareUrl}`)}`,
    `LOCATION:${escapeText(event.venue)}`,
    `URL:${shareUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}
