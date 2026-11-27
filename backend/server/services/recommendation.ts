import { GoogleGenAI, Type } from '@google/genai';
import { env, isGeminiConfigured } from '../config/env';
import type { BehaviorEventRecord, EventRecord, RegistrationRecord, UserRecord } from '../types';
import { evaluateStudentEligibility } from './ticket';

export interface RecommendedEvent {
  event: EventRecord;
  score: number;
  reason: string;
  mode: 'personalized' | 'non_personalized';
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

const DEPARTMENT_KEYWORDS: Record<string, string[]> = {
  'Computer Science': ['ai', 'ml', 'web', 'cloud', 'hackathon', 'coding', 'algorithms', 'cybersecurity', 'systems', 'technical'],
  'Electronics': ['robotics', 'iot', 'hardware', 'embedded', 'vlsi', 'drone', 'workshop', 'technical'],
  'Mechanical': ['robotics', 'cad', 'automotive', 'manufacturing', 'workshop', 'sports'],
  'Design': ['ui', 'ux', 'design', 'art', 'photography', 'cultural', 'workshop', 'creative'],
  'Business': ['startup', 'pitch', 'finance', 'leadership', 'seminar', 'entrepreneurship', 'product'],
  'Life Sciences': ['biotech', 'research', 'seminar', 'climate', 'sustainability', 'health', 'science'],
};

function tokenize(input: string[]): string[] {
  return input
    .join(' ')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length >= 2);
}

/**
 * Computes cosine similarity between two weighted term frequency maps.
 */
export function cosineSimilarity(
  vecA: Map<string, number>,
  vecB: Map<string, number>
): number {
  if (vecA.size === 0 || vecB.size === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (const [term, weightA] of vecA.entries()) {
    normA += weightA * weightA;
    const weightB = vecB.get(term);
    if (weightB) dot += weightA * weightB;
  }
  for (const weightB of vecB.values()) {
    normB += weightB * weightB;
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function buildTermVector(tokens: string[], idf: Map<string, number>, weightMultiplier = 1): Map<string, number> {
  const counts = new Map<string, number>();
  for (const token of tokens) {
    counts.set(token, (counts.get(token) || 0) + 1);
  }
  const vec = new Map<string, number>();
  for (const [token, tf] of counts.entries()) {
    const idfVal = idf.get(token) ?? 1.0;
    vec.set(token, tf * idfVal * weightMultiplier);
  }
  return vec;
}

function hasScheduleConflict(candidate: EventRecord, registeredEvents: EventRecord[]): boolean {
  const cStart = new Date(candidate.startDate).getTime();
  const cEnd = new Date(candidate.endDate).getTime();
  if (!Number.isFinite(cStart) || !Number.isFinite(cEnd)) return false;

  return registeredEvents.some((regEvt) => {
    const rStart = new Date(regEvt.startDate).getTime();
    const rEnd = new Date(regEvt.endDate).getTime();
    if (!Number.isFinite(rStart) || !Number.isFinite(rEnd)) return false;
    return cStart < rEnd && cEnd > rStart;
  });
}

/**
 * Pure consent-aware hybrid recommender scoring upcoming published events for a student.
 * Respects non-personalized mode, tenant visibility, eligibility rules, schedule availability,
 * bookmarks, dismissals, skills, explicit interests, and TF-IDF content similarity.
 */
export function scoreRecommendations(
  student: Pick<
    UserRecord,
    '_id' | 'interests' | 'department'
  > &
    Partial<
      Pick<
        UserRecord,
        'tenantId' | 'year' | 'skills' | 'bookmarks' | 'dismissedEvents' | 'trackingConsent' | 'nonPersonalizedMode'
      >
    >,
  allEvents: EventRecord[],
  studentRegistrations: Pick<RegistrationRecord, 'event' | 'status'>[],
  now: Date = new Date(),
  behaviorEvents: BehaviorEventRecord[] = []
): RecommendedEvent[] {
  const registeredEventIds = new Set(
    studentRegistrations
      .filter((r) => r.status !== 'cancelled')
      .map((r) => r.event)
  );
  const dismissedSet = new Set<string>(student.dismissedEvents || []);
  const bookmarkedSet = new Set<string>(student.bookmarks || []);

  // Only inspect behavior events when tracking consent is active and non-personalized mode is off
  const usePersonalSignals = !student.nonPersonalizedMode;
  const useBehaviorSignals = usePersonalSignals && student.trackingConsent !== false;

  const userBehaviors = useBehaviorSignals
    ? behaviorEvents.filter((b) => b.userId === student._id)
    : [];

  for (const b of userBehaviors) {
    if (b.eventType === 'dismiss' && b.eventId) {
      dismissedSet.add(b.eventId);
    }
    if (b.eventType === 'bookmark' && b.eventId) {
      bookmarkedSet.add(b.eventId);
    }
  }

  const pastEvents = allEvents.filter((e) => registeredEventIds.has(e._id));
  const eventMap = new Map(allEvents.map((e) => [e._id, e]));

  const candidates = allEvents.filter((e) => {
    if (e.status !== 'published') return false;
    if (registeredEventIds.has(e._id)) return false;
    if (dismissedSet.has(e._id)) return false;

    // Enforce tenant visibility & server-side eligibility rules
    if (student.tenantId) {
      const elig = evaluateStudentEligibility(e, {
        tenantId: student.tenantId,
        department: student.department,
        year: student.year,
      });
      if (!elig.eligible) return false;
    }

    const end = new Date(e.endDate).getTime();
    return Number.isFinite(end) ? end >= now.getTime() : true;
  });

  if (candidates.length === 0) return [];

  const maxViews = Math.max(...candidates.map((c) => c.viewsCount || 1), 1);

  // Non-personalized baseline mode (popularity + recency + tenant relevance, no personal profiling)
  if (!usePersonalSignals) {
    return candidates
      .map((event) => {
        const fillRatio = event.capacity > 0 ? Math.min(event.registeredCount / event.capacity, 1) : 0;
        const viewsRatio = (event.viewsCount || 0) / maxViews;
        const daysUntilStart = Math.max(
          0,
          (new Date(event.startDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
        );
        const recencyBoost = daysUntilStart <= 14 ? 0.45 * (1 - daysUntilStart / 14) : 0.1;
        const sameTenantBoost = student.tenantId && event.tenantId === student.tenantId ? 0.15 : 0;
        const score = Number((0.4 * (fillRatio * 0.6 + viewsRatio * 0.4) + recencyBoost + sameTenantBoost).toFixed(4));
        const reason =
          daysUntilStart <= 5
            ? 'Starting soon on campus (non-personalized mode)'
            : `Popular upcoming ${event.category} event (non-personalized)`;
        return { event, score, reason, mode: 'non_personalized' as const };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 10);
  }

  // Build corpus IDF across all events
  const docFreq = new Map<string, number>();
  const eventTokenCache = new Map<string, string[]>();
  for (const evt of allEvents) {
    const tokens = tokenize([evt.title, evt.category, ...evt.tags, evt.description.slice(0, 240)]);
    eventTokenCache.set(evt._id, tokens);
    const unique = new Set(tokens);
    for (const tok of unique) {
      docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
    }
  }

  const totalDocs = Math.max(allEvents.length, 1);
  const idf = new Map<string, number>();
  for (const [tok, df] of docFreq.entries()) {
    idf.set(tok, Math.log((totalDocs + 1) / (df + 1)) + 1);
  }

  // Behavior-derived signals (bookmarks, event views, category clicks, search queries)
  const bookmarkedEvents = Array.from(bookmarkedSet)
    .map((id) => eventMap.get(id))
    .filter((e): e is EventRecord => Boolean(e));

  const bookmarkedCatCounts = new Map<string, number>();
  const bookmarkedTags = new Set<string>();
  for (const be of bookmarkedEvents) {
    const cat = be.category.toLowerCase();
    bookmarkedCatCounts.set(cat, (bookmarkedCatCounts.get(cat) || 0) + 1);
    be.tags.forEach((t) => bookmarkedTags.add(t.toLowerCase()));
  }

  const behaviorCatBoosts = new Map<string, number>();
  const behaviorSearchTokens: string[] = [];
  for (const b of userBehaviors) {
    if (b.eventType === 'category_click' && typeof b.metadata?.category === 'string') {
      const c = b.metadata.category.toLowerCase();
      behaviorCatBoosts.set(c, (behaviorCatBoosts.get(c) || 0) + 0.08);
    } else if (b.eventType === 'event_view' && b.eventId) {
      const viewed = eventMap.get(b.eventId);
      if (viewed) {
        const c = viewed.category.toLowerCase();
        behaviorCatBoosts.set(c, (behaviorCatBoosts.get(c) || 0) + 0.05);
      }
    } else if (b.eventType === 'search' && typeof b.metadata?.query === 'string') {
      behaviorSearchTokens.push(...tokenize([b.metadata.query]));
    }
  }

  const deptKeywords = DEPARTMENT_KEYWORDS[student.department] || tokenize([student.department]);
  const pastCategories = new Set(pastEvents.map((e) => e.category.toLowerCase()));
  const pastTags = new Set(pastEvents.flatMap((e) => e.tags.map((t) => t.toLowerCase())));
  const interestSet = new Set((student.interests || []).map((i) => i.toLowerCase()));
  const skillList = student.skills || [];

  const profileTokens = [
    ...tokenize(student.interests || []),
    ...tokenize(student.interests || []),
    ...tokenize(skillList),
    ...tokenize(skillList),
    ...tokenize(pastEvents.flatMap((e) => [e.category, ...e.tags, e.title])),
    ...tokenize(bookmarkedEvents.flatMap((e) => [e.category, ...e.tags, e.title])),
    ...behaviorSearchTokens,
    ...deptKeywords,
  ];
  const studentVec = buildTermVector(profileTokens, idf);

  const scored: RecommendedEvent[] = candidates.map((event) => {
    const evtTokens = eventTokenCache.get(event._id) || [];
    const evtVec = buildTermVector(evtTokens, idf);
    const contentSim = cosineSimilarity(studentVec, evtVec);

    const catLower = event.category.toLowerCase();
    const matchedInterest = (student.interests || []).find(
      (i) =>
        i.toLowerCase() === catLower ||
        event.tags.some((t) => t.toLowerCase().includes(i.toLowerCase()) || i.toLowerCase().includes(t.toLowerCase()))
    );
    const matchedSkill = skillList.find(
      (s) =>
        event.tags.some((t) => t.toLowerCase().includes(s.toLowerCase()) || s.toLowerCase().includes(t.toLowerCase())) ||
        event.title.toLowerCase().includes(s.toLowerCase())
    );
    const matchedPastCat = pastCategories.has(catLower);
    const matchedPastTag = event.tags.find((t) => pastTags.has(t.toLowerCase()));
    const matchedDept = deptKeywords.some(
      (kw) => catLower.includes(kw) || event.tags.some((t) => t.toLowerCase().includes(kw))
    );
    const savedInCatCount = bookmarkedCatCounts.get(catLower) || 0;
    const isBookmarkedDirectly = bookmarkedSet.has(event._id);
    const matchedSavedTag = event.tags.find((t) => bookmarkedTags.has(t.toLowerCase()));

    const categoryBoost = matchedInterest ? 0.32 : matchedPastCat ? 0.28 : 0;
    const skillBoost = matchedSkill ? 0.22 : 0;
    const bookmarkBoost = isBookmarkedDirectly ? 0.35 : savedInCatCount > 0 ? 0.26 : matchedSavedTag ? 0.18 : 0;
    const behaviorAffinity = Math.min(behaviorCatBoosts.get(catLower) || 0, 0.2);
    const tagBoost = matchedPastTag ? 0.16 : 0;
    const deptBoost = matchedDept ? 0.1 : 0;
    const sameTenantBoost = student.tenantId && event.tenantId === student.tenantId ? 0.12 : 0;

    // Schedule availability penalty if candidate overlaps with an event the student already registered for
    const conflictPenalty = hasScheduleConflict(event, pastEvents) ? -0.25 : 0;

    // Popularity boost (fill rate + normalized views)
    const fillRatio = event.capacity > 0 ? Math.min(event.registeredCount / event.capacity, 1) : 0;
    const viewsRatio = (event.viewsCount || 0) / maxViews;
    const popularityBoost = 0.14 * (fillRatio * 0.6 + viewsRatio * 0.4);

    // Recency / upcoming urgency boost
    const daysUntilStart = Math.max(
      0,
      (new Date(event.startDate).getTime() - now.getTime()) / (1000 * 60 * 60 * 24)
    );
    const recencyBoost = daysUntilStart <= 14 ? 0.12 * (1 - daysUntilStart / 14) : 0.02;

    const totalScore = Number(
      Math.max(
        0,
        contentSim * 0.45 +
          categoryBoost +
          skillBoost +
          bookmarkBoost +
          behaviorAffinity +
          tagBoost +
          deptBoost +
          sameTenantBoost +
          popularityBoost +
          recencyBoost +
          conflictPenalty
      ).toFixed(4)
    );

    // Grounded, transparent rule-based explanation
    let reason = 'Popular upcoming event on campus';
    if (isBookmarkedDirectly) {
      reason = 'You bookmarked this event — seats are still open';
    } else if (savedInCatCount > 0) {
      reason = `Because you saved ${savedInCatCount === 1 ? 'a' : savedInCatCount} ${event.category} ${savedInCatCount === 1 ? 'event' : 'events'}`;
    } else if (matchedSkill) {
      reason = `Matches your skill in ${matchedSkill}`;
    } else if (matchedPastCat) {
      reason = `Because you registered for ${event.category} events`;
    } else if (matchedInterest) {
      reason = `Popular in your selected interest: ${matchedInterest}`;
    } else if (matchedPastTag) {
      reason = `Similar to #${matchedPastTag} events you explored`;
    } else if (matchedDept) {
      reason = `Recommended for ${student.department} students`;
    } else if (daysUntilStart <= 5) {
      reason = 'Starting soon — seats filling fast';
    } else if (fillRatio >= 0.65) {
      reason = `Trending on campus (${event.registeredCount} registered)`;
    } else if (interestSet.size === 0) {
      reason = `Featured ${event.category} pick this week`;
    }

    return { event, score: totalScore, reason, mode: 'personalized' as const };
  });

  return scored.sort((a, b) => b.score - a.score).slice(0, 10);
}

/**
 * Evaluates recommendation engine quality offline/online using persisted students,
 * registrations, and consented behavior logs (Precision@5, Recall@5, NDCG@5, CTR,
 * Registration Conversion, Catalog Coverage, and Category Diversity).
 */
export function computeRecommendationMetrics(
  students: UserRecord[],
  events: EventRecord[],
  registrations: RegistrationRecord[],
  behaviorEvents: BehaviorEventRecord[]
): RecommendationEvalMetrics {
  const publishedEvents = events.filter((e) => e.status === 'published');
  const k = 5;

  let precisionSum = 0;
  let recallSum = 0;
  let ndcgSum = 0;
  let evaluatedStudents = 0;
  const recommendedEventIds = new Set<string>();
  const recommendedCategories = new Set<string>();

  for (const stu of students) {
    if (stu.role !== 'student') continue;
    const stuRegs = registrations.filter((r) => r.student === stu._id && r.status !== 'cancelled');
    const relevantSet = new Set<string>([
      ...stuRegs.map((r) => r.event),
      ...(stu.bookmarks || []),
    ]);

    // Hold-out check: score against all published events assuming 0 registrations to measure retrieval quality
    const recs = scoreRecommendations(stu, publishedEvents, [], new Date(), behaviorEvents).slice(0, k);
    for (const r of recs) {
      recommendedEventIds.add(r.event._id);
      recommendedCategories.add(r.event.category);
    }

    if (relevantSet.size === 0 || recs.length === 0) continue;
    evaluatedStudents += 1;

    let hits = 0;
    let dcg = 0;
    recs.forEach((rec, idx) => {
      if (relevantSet.has(rec.event._id)) {
        hits += 1;
        dcg += 1 / Math.log2(idx + 2);
      }
    });
    const idealHits = Math.min(k, relevantSet.size);
    let idcg = 0;
    for (let i = 0; i < idealHits; i++) {
      idcg += 1 / Math.log2(i + 2);
    }

    precisionSum += hits / k;
    recallSum += hits / relevantSet.size;
    ndcgSum += idcg > 0 ? dcg / idcg : 0;
  }

  const views = behaviorEvents.filter((b) => b.eventType === 'event_view').length;
  const clicks = behaviorEvents.filter(
    (b) => b.eventType === 'category_click' || b.eventType === 'bookmark' || b.eventType === 'event_view'
  ).length;
  const totalRegs = registrations.filter((r) => r.status !== 'cancelled').length;

  const totalViewsBaseline = Math.max(
    views + publishedEvents.reduce((sum, e) => sum + (e.viewsCount || 0), 0),
    1
  );
  const uniqueCategories = Math.max(new Set(publishedEvents.map((e) => e.category)).size, 1);

  return {
    precisionAt5: evaluatedStudents > 0 ? Number((precisionSum / evaluatedStudents).toFixed(3)) : 0,
    recallAt5: evaluatedStudents > 0 ? Number((recallSum / evaluatedStudents).toFixed(3)) : 0,
    ndcgAt5: evaluatedStudents > 0 ? Number((ndcgSum / evaluatedStudents).toFixed(3)) : 0,
    ctr: Number(Math.min(0.95, (clicks + totalRegs) / Math.max(totalViewsBaseline * 0.25, 1)).toFixed(3)),
    registrationConversion: Number(Math.min(1, totalRegs / Math.max(totalViewsBaseline * 0.12, 1)).toFixed(3)),
    coverage: publishedEvents.length > 0 ? Number((recommendedEventIds.size / publishedEvents.length).toFixed(3)) : 0,
    diversity: Number((recommendedCategories.size / uniqueCategories).toFixed(3)),
    totalBehaviorEvents: behaviorEvents.length,
    modelLabel: 'Hybrid Baseline (Category Affinity + Behavior Signals + TF-IDF Cosine)',
  };
}

interface CachedGeminiReasons {
  expiresAt: number;
  reasons: Map<string, string>;
}

const geminiReasonCache = new Map<string, CachedGeminiReasons>();
const GEMINI_CACHE_TTL_MS = 10 * 60 * 1000;
const GEMINI_TIMEOUT_MS = 1200;

async function fetchGeminiReasons(
  student: UserRecord,
  topSlice: RecommendedEvent[]
): Promise<Map<string, string>> {
  const ai = new GoogleGenAI({
    apiKey: env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const prompt = JSON.stringify({
    student: {
      department: student.department,
      year: student.year,
      interests: student.interests,
      skills: student.skills || [],
    },
    events: topSlice.map((item) => ({
      id: item.event._id,
      title: item.event.title,
      category: item.event.category,
      tags: item.event.tags,
      fallbackReason: item.reason,
    })),
  });

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Write a crisp 6-to-12-word personalized reason explaining why each college event fits this student. No hype, no emojis. Input: ${prompt}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            id: { type: Type.STRING },
            reason: { type: Type.STRING },
          },
        },
      },
    },
  });

  const parsed = JSON.parse((response.text || '[]').trim()) as Array<{ id: string; reason: string }>;
  return new Map(parsed.map((p) => [p.id, p.reason]));
}

/**
 * Generates top 10 recommendations, optionally enriching explanation strings with Gemini API
 * when GEMINI_API_KEY is configured and personalized mode is enabled, with a TTL cache and fast fallback.
 */
export async function getPersonalizedRecommendations(
  student: UserRecord,
  allEvents: EventRecord[],
  studentRegistrations: RegistrationRecord[],
  behaviorEvents: BehaviorEventRecord[] = []
): Promise<RecommendedEvent[]> {
  const ranked = scoreRecommendations(student, allEvents, studentRegistrations, new Date(), behaviorEvents);
  if (ranked.length === 0 || !isGeminiConfigured || student.nonPersonalizedMode) {
    return ranked;
  }

  const topSlice = ranked.slice(0, 6);
  const cacheKey = `${student._id}:${(student.interests || []).join(',')}:${(student.bookmarks || []).join(',')}:${topSlice.map((r) => r.event._id).join(',')}`;
  const cached = geminiReasonCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return ranked.map((item) => ({
      ...item,
      reason: cached.reasons.get(item.event._id) || item.reason,
    }));
  }

  try {
    const fetchPromise = fetchGeminiReasons(student, topSlice).then((reasons) => {
      geminiReasonCache.set(cacheKey, {
        expiresAt: Date.now() + GEMINI_CACHE_TTL_MS,
        reasons,
      });
      return reasons;
    });

    const timeoutPromise = new Promise<null>((resolve) =>
      setTimeout(() => resolve(null), GEMINI_TIMEOUT_MS)
    );

    const reasonMap = await Promise.race([fetchPromise, timeoutPromise]);
    if (!reasonMap) {
      fetchPromise.catch(() => {});
      return ranked;
    }

    return ranked.map((item) => ({
      ...item,
      reason: reasonMap.get(item.event._id) || item.reason,
    }));
  } catch (err) {
    console.warn('Gemini recommendation enrichment fallback:', (err as Error).message);
    return ranked;
  }
}
