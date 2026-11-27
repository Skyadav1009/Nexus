import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildEventIcs,
  evaluateRegistrationEligibility,
  generateCertificateCode,
  generateTicketCode,
  signDynamicQrToken,
  verifyDynamicQrToken,
} from './ticket';
import type { EventRecord } from '../types';

const sampleEvent: EventRecord = {
  _id: 'evt_test',
  tenantId: 'tenant_nexus',
  title: 'Test Hackathon',
  slug: 'test-hackathon',
  description: 'A sample event for testing ticket eligibility and ICS generation.',
  category: 'Hackathon',
  tags: ['ai', 'web'],
  poster: { url: '', publicId: '' },
  venue: 'Main Auditorium',
  mode: 'Offline',
  visibility: 'public',
  eligibilityRules: [],
  startDate: '2026-12-10T09:00:00.000Z',
  endDate: '2026-12-10T18:00:00.000Z',
  registrationDeadline: '2026-12-09T18:00:00.000Z',
  capacity: 2,
  registeredCount: 1,
  fee: 0,
  isPaid: false,
  organizer: 'usr_admin',
  organizerName: 'Tech Club',
  contactEmail: 'club@nexus.edu',
  status: 'published',
  customFields: [],
  viewsCount: 10,
  createdAt: '2026-11-20T10:00:00.000Z',
  updatedAt: '2026-11-20T10:00:00.000Z',
};

test('generateTicketCode and generateCertificateCode use expected uppercase prefixes', () => {
  const code = generateTicketCode('NX');
  assert.match(code, /^NX-[A-Z2-9]{8}$/);

  const certCode = generateCertificateCode('NIT');
  assert.match(certCode, /^CERT-NIT-[A-Z2-9]{8}$/);
});

test('evaluateRegistrationEligibility routes full events to waitlisted, blocks past deadline, and enforces tenant/department rules', () => {
  const before = new Date('2026-12-01T00:00:00.000Z');
  const after = new Date('2026-12-10T00:00:00.000Z');

  assert.equal(evaluateRegistrationEligibility(sampleEvent, before).status, 'registered');
  assert.equal(
    evaluateRegistrationEligibility({ ...sampleEvent, registeredCount: 2 }, before).status,
    'waitlisted'
  );
  assert.equal(evaluateRegistrationEligibility(sampleEvent, after).allowed, false);

  const restrictedEvent: EventRecord = {
    ...sampleEvent,
    visibility: 'tenant_only',
    eligibilityRules: [{ ruleType: 'department', ruleValue: 'Computer Science' }],
  };

  assert.equal(
    evaluateRegistrationEligibility(restrictedEvent, before, {
      tenantId: 'tenant_aurora',
      department: 'Computer Science',
    }).allowed,
    false
  );
  assert.equal(
    evaluateRegistrationEligibility(restrictedEvent, before, {
      tenantId: 'tenant_nexus',
      department: 'Mechanical',
    }).allowed,
    false
  );
  assert.equal(
    evaluateRegistrationEligibility(restrictedEvent, before, {
      tenantId: 'tenant_nexus',
      department: 'Computer Science',
    }).allowed,
    true
  );
});

test('Dynamic signed QR token verifies valid scans and rejects expired, altered, wrong-event, and wrong-tenant tokens', () => {
  const nowMs = Date.UTC(2026, 11, 1, 10, 0, 0);
  const signed = signDynamicQrToken(
    {
      ticketCode: 'NX-TEST1234',
      regId: 'reg_01',
      eventId: 'evt_01',
      tenantId: 'tenant_nexus',
      studentId: 'usr_stu_01',
    },
    { ttlSeconds: 300, nowMs, secret: 'unit_test_secret' }
  );

  // Valid scan within TTL
  const ok = verifyDynamicQrToken(signed.token, {
    expectedEventId: 'evt_01',
    expectedTenantId: 'tenant_nexus',
    nowMs: nowMs + 60_000,
    secret: 'unit_test_secret',
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.payload?.code, 'NX-TEST1234');

  // Expired token rejected
  const expired = verifyDynamicQrToken(signed.token, {
    expectedEventId: 'evt_01',
    expectedTenantId: 'tenant_nexus',
    nowMs: nowMs + 400_000,
    secret: 'unit_test_secret',
  });
  assert.equal(expired.valid, false);

  // Tampered signature rejected
  const altered = verifyDynamicQrToken(`${signed.token}x`, {
    expectedEventId: 'evt_01',
    nowMs: nowMs + 60_000,
    secret: 'unit_test_secret',
  });
  assert.equal(altered.valid, false);

  // Wrong event rejected
  const wrongEvent = verifyDynamicQrToken(signed.token, {
    expectedEventId: 'evt_99',
    nowMs: nowMs + 60_000,
    secret: 'unit_test_secret',
  });
  assert.equal(wrongEvent.valid, false);

  // Cross-tenant rejected
  const wrongTenant = verifyDynamicQrToken(signed.token, {
    expectedTenantId: 'tenant_aurora',
    nowMs: nowMs + 60_000,
    secret: 'unit_test_secret',
  });
  assert.equal(wrongTenant.valid, false);
});

test('buildEventIcs produces valid VCALENDAR payload with summary and location', () => {
  const ics = buildEventIcs(sampleEvent, 'http://localhost:3000/events/test-hackathon');
  assert.ok(ics.includes('BEGIN:VCALENDAR'));
  assert.ok(ics.includes('SUMMARY:Test Hackathon'));
  assert.ok(ics.includes('LOCATION:Main Auditorium'));
});
