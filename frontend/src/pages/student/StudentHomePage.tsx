import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, ShieldCheck, Ticket } from 'lucide-react';
import { api } from '../../api/client';
import { EventCard } from '../../components/EventCard';
import { EventCardSkeleton } from '../../components/Skeletons';
import { useAuth } from '../../context/AuthContext';
import type { EventItem, RecommendedEventItem } from '../../types';

const QUICK_CATEGORIES = ['Hackathon', 'Technical', 'Workshop', 'Cultural', 'Sports', 'Seminar'];

export const StudentHomePage: React.FC = () => {
  const { user } = useAuth();
  const [recommendations, setRecommendations] = useState<RecommendedEventItem[]>([]);
  const [recMode, setRecMode] = useState<'personalized' | 'non_personalized'>('personalized');
  const [upcoming, setUpcoming] = useState<EventItem[]>([]);
  const [activeTicketCount, setActiveTicketCount] = useState(0);
  const [recsLoading, setRecsLoading] = useState(true);
  const [eventsLoading, setEventsLoading] = useState(true);
  const carouselRef = useRef<HTMLDivElement>(null);

  const loadRecommendations = useCallback(async () => {
    try {
      const recRes = await api.get('/recommendations');
      setRecommendations(recRes.data?.data?.recommendations || []);
      setRecMode(recRes.data?.data?.mode || 'personalized');
    } catch {
      setRecommendations([]);
    } finally {
      setRecsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    setRecsLoading(true);
    setEventsLoading(true);

    loadRecommendations();

    api
      .get('/events', { params: { limit: 6, sort: 'upcoming' } })
      .then((evtRes) => {
        if (active) setUpcoming(evtRes.data?.data?.events || []);
      })
      .catch(() => {
        if (active) setUpcoming([]);
      })
      .finally(() => {
        if (active) setEventsLoading(false);
      });

    api
      .get('/registrations/me')
      .then((regRes) => {
        if (!active) return;
        const regs = regRes.data?.data?.registrations || [];
        setActiveTicketCount(
          regs.filter((r: { status: string }) => r.status === 'registered' || r.status === 'waitlisted').length
        );
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [loadRecommendations]);

  const handleDismissRecommendation = (eventId: string) => {
    setRecommendations((prev) => prev.filter((r) => r.event._id !== eventId));
    loadRecommendations();
  };

  const scrollCarousel = (dir: 'left' | 'right') => {
    if (!carouselRef.current) return;
    const offset = dir === 'left' ? -360 : 360;
    carouselRef.current.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-12">
      {/* Welcome Strip */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
            {user?.college} · {user?.department}
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Welcome back, {user?.name?.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {recMode === 'non_personalized'
              ? 'Non-personalized mode is active — events are ranked by campus popularity and upcoming deadlines.'
              : 'Your recommendations update automatically from your skills, bookmarks, interests, and consented campus activity.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/student/tickets"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
          >
            <Ticket className="h-4 w-4" aria-hidden="true" />
            My Tickets ({activeTicketCount})
          </Link>
          <Link
            to="/student/privacy"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="h-4 w-4 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            Privacy &amp; Signals
          </Link>
        </div>
      </section>

      {/* Recommended For You Carousel */}
      <section aria-labelledby="rec-heading">
        <div className="flex items-end justify-between gap-4 mb-5">
          <div>
            <h2 id="rec-heading" className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {recMode === 'non_personalized' ? 'Trending Across Campus' : 'Recommended for you'}
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              {recMode === 'non_personalized' ? (
                <>
                  Showing non-personalized rankings.{' '}
                  <Link to="/student/privacy" className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                    Enable personalization
                  </Link>
                </>
              ) : (
                <>
                  Explainable picks based on interests, skills, bookmarks &amp; schedule fit · Bookmark or hide cards to tune rankings.
                </>
              )}
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel('left')}
              aria-label="Scroll recommendations left"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel('right')}
              aria-label="Scroll recommendations right"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        {recsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, idx) => (
              <EventCardSkeleton key={idx} />
            ))}
          </div>
        ) : recommendations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 text-center">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You are already registered for all matching upcoming events! Explore all categories below.
            </p>
          </div>
        ) : (
          <div
            ref={carouselRef}
            className="flex gap-5 overflow-x-auto pb-3 snap-x snap-mandatory scroll-smooth"
          >
            {recommendations.map((rec) => (
              <div
                key={rec.event._id}
                className="w-[300px] sm:w-[340px] shrink-0 snap-start"
              >
                <EventCard
                  event={rec.event}
                  reason={rec.reason}
                  onDismiss={handleDismissRecommendation}
                  onBookmarkChange={() => loadRecommendations()}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Browse by Category */}
      <section>
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white mb-4">
          Browse by Category
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {QUICK_CATEGORIES.map((cat) => (
            <Link
              key={cat}
              to={`/events?category=${encodeURIComponent(cat)}`}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3.5 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:border-indigo-400 dark:hover:border-indigo-600 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors flex items-center justify-between"
            >
              <span>{cat}</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Upcoming Events */}
      <section>
        <div className="flex items-end justify-between gap-4 mb-5">
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            All Upcoming Events
          </h2>
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap"
          >
            Explore full catalog
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {eventsLoading
            ? Array.from({ length: 3 }).map((_, idx) => <EventCardSkeleton key={idx} />)
            : upcoming.map((evt) => <EventCard key={evt._id} event={evt} />)}
        </div>
      </section>
    </div>
  );
};
