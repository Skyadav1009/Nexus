import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRecommendationMetrics,
  cosineSimilarity,
  scoreRecommendations,
} from './recommendation';
import type { EventRecord, UserRecord } from '../types';

function makeEvent(partial: Partial<EventRecord>): EventRecord {
  return {
    _id: partial._id || 'evt_x',
    tenantId: partial.tenantId || 'tenant_nexus',
    title: partial.title || 'Sample Event',
    slug: partial.slug || 'sample-event',
    description: partial.description || 'Sample campus event description.',
    category: partial.category || 'Technical',
    tags: partial.tags || [],
    poster: { url: '', publicId: '' },
    venue: 'Campus Hall',
    mode: 'Offline',
    visibility: partial.visibility || 'public',
    eligibilityRules: partial.eligibilityRules || [],
    startDate: partial.startDate || '2026-12-05T10:00:00.000Z',
    endDate: partial.endDate || '2026-12-05T14:00:00.000Z',
    registrationDeadline: partial.registrationDeadline || '2026-12-04T18:00:00.000Z',
    capacity: partial.capacity || 100,
    registeredCount: partial.registeredCount || 20,
    fee: 0,
    isPaid: false,
    organizer: 'usr_admin',
    organizerName: 'Tech Club',
    contactEmail: 'club@nexus.edu',
    status: partial.status || 'published',
    customFields: [],
    viewsCount: partial.viewsCount || 50,
    createdAt: '2026-11-20T00:00:00.000Z',
    updatedAt: '2026-11-20T00:00:00.000Z',
  };
}

test('cosineSimilarity computes 1 for identical vectors and 0 for disjoint vectors', () => {
  const a = new Map([['ai', 2], ['cloud', 1]]);
  const b = new Map([['ai', 2], ['cloud', 1]]);
  const c = new Map([['music', 3]]);

  assert.ok(Math.abs(cosineSimilarity(a, b) - 1) < 1e-6);
  assert.equal(cosineSimilarity(a, c), 0);
});

test('scoreRecommendations prioritizes interests/bookmarks, excludes dismissed & registered, and supports non-personalized mode', () => {
  const now = new Date('2026-11-27T00:00:00.000Z');
  const events: EventRecord[] = [
    makeEvent({ _id: 'evt_reg', title: 'Registered Hackathon', category: 'Hackathon', tags: ['ai'] }),
    makeEvent({ _id: 'evt_ai', title: 'Cloud AI Workshop', category: 'Technical', tags: ['ai', 'cloud', 'kubernetes'] }),
    makeEvent({ _id: 'evt_dismissed', title: 'Dismissed Tech Talk', category: 'Technical', tags: ['ai', 'cloud'] }),
    makeEvent({ _id: 'evt_sports', title: 'Athletics Meet', category: 'Sports', tags: ['track', 'relay'], viewsCount: 500 }),
    makeEvent({ _id: 'evt_private_other', tenantId: 'tenant_aurora', visibility: 'tenant_only', title: 'Aurora Only', category: 'Technical', tags: ['ai'] }),
  ];

  const ranked = scoreRecommendations(
    {
      _id: 'stu_1',
      tenantId: 'tenant_nexus',
      department: 'Computer Science',
      interests: ['AI', 'Cloud'],
      skills: ['Kubernetes'],
      bookmarks: ['evt_ai'],
      dismissedEvents: ['evt_dismissed'],
      trackingConsent: true,
      nonPersonalizedMode: false,
    },
    events,
    [{ event: 'evt_reg', status: 'registered' }],
    now
  );

  // Registered, dismissed, and other-tenant private events must be excluded
  assert.equal(ranked.some((r) => r.event._id === 'evt_reg'), false);
  assert.equal(ranked.some((r) => r.event._id === 'evt_dismissed'), false);
  assert.equal(ranked.some((r) => r.event._id === 'evt_private_other'), false);
  assert.equal(ranked[0].event._id, 'evt_ai');
  assert.equal(ranked[0].mode, 'personalized');

  // Non-personalized mode switches to transparent baseline without personal profiling
  const nonPers = scoreRecommendations(
    {
      _id: 'stu_1',
      tenantId: 'tenant_nexus',
      department: 'Computer Science',
      interests: ['AI'],
      nonPersonalizedMode: true,
    },
    events,
    [],
    now
  );
  assert.equal(nonPers[0].mode, 'non_personalized');
  assert.match(nonPers[0].reason, /non-personalized/i);
});

test('computeRecommendationMetrics returns valid bounded Precision@5, Recall@5, NDCG@5, Coverage, and Diversity', () => {
  const events = [
    makeEvent({ _id: 'e1', category: 'Technical', tags: ['ai', 'cloud'] }),
    makeEvent({ _id: 'e2', category: 'Workshop', tags: ['robotics'] }),
    makeEvent({ _id: 'e3', category: 'Cultural', tags: ['music'] }),
  ];
  const students: UserRecord[] = [
    {
      _id: 'u1',
      tenantId: 'tenant_nexus',
      name: 'Student 1',
      email: 's1@nexus.edu',
      password: 'hash',
      role: 'student',
      college: 'Nexus',
      department: 'Computer Science',
      avatar: { url: '', publicId: '' },
      interests: ['Technical', 'AI'],
      skills: [],
      bookmarks: ['e1'],
      dismissedEvents: [],
      trackingConsent: true,
      consentVersion: 'v1.0',
      nonPersonalizedMode: false,
      isApproved: true,
      isBlocked: false,
      pushSubscriptions: [],
      createdAt: '2026-11-20T00:00:00.000Z',
      updatedAt: '2026-11-20T00:00:00.000Z',
    },
  ];
  const metrics = computeRecommendationMetrics(students, events, [], []);
  assert.ok(metrics.precisionAt5 >= 0 && metrics.precisionAt5 <= 1);
  assert.ok(metrics.ndcgAt5 >= 0 && metrics.ndcgAt5 <= 1);
  assert.ok(metrics.coverage > 0);
  assert.ok(metrics.diversity > 0);
});
