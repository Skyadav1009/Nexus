import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { api } from '../../api/client';
import { EventCard } from '../../components/EventCard';
import { EventCardSkeleton } from '../../components/Skeletons';
import type { EventItem } from '../../types';

const HERO_IMAGE = '/src/assets/images/hero_campus_events_1795776941188.jpg';

const WORKFLOW_STEPS = [
  {
    num: '01.',
    title: 'Publish once with a single shareable link',
    body: 'Replace scattered WhatsApp forwards and PDF posters. Every event gets a clean campus URL with live schedule, venue map details, seat availability, and instant calendar export.',
  },
  {
    num: '02.',
    title: 'Collect structured registrations & auto-waitlists',
    body: 'Add custom registration fields for team names, tracks, or T-shirt sizes. When seats reach capacity, new applicants join an automated waitlist and promote the moment someone cancels.',
  },
  {
    num: '03.',
    title: 'Scan QR passes at the door and export rosters',
    body: 'Students receive an offline-ready QR ticket in the Nexus PWA. Organizers scan tickets from any phone camera, post live announcements to attendees, and download clean CSV sheets.',
  },
];

export const LandingPage: React.FC = () => {
  const [upcoming, setUpcoming] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/events', { params: { limit: 6, sort: 'upcoming' } })
      .then((res) => {
        if (active) setUpcoming(res.data?.data?.events || []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="bg-[#F8F9FC] dark:bg-[#0B0F19]">
      {/* Hero Split */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-semibold tracking-wide text-indigo-600 dark:text-indigo-400">
              Campus Event Management Portal
            </p>
            <h1 className="mt-3 font-display text-4xl sm:text-5xl font-bold tracking-tight text-slate-900 dark:text-white leading-[1.08] [text-wrap:balance]">
              Every college event, registration, and QR ticket in one place.
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
              Stop burying event details inside noisy WhatsApp groups. Publish events once, share a
              single registration link, and keep rosters, check-ins, and student updates completely
              organized.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <Link
                to="/events"
                className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-5 py-3 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                Browse Campus Events
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/register?role=admin"
                className="inline-flex items-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-3 text-sm font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                Register as Organizer
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-900">
              <img
                src={HERO_IMAGE}
                alt="University campus courtyard hosting a student technology and cultural festival"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>

        {/* Full-width 4-column metric strip directly below hero */}
        <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-slate-200 dark:border-slate-800 py-6">
          <div>
            <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              1 Link
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Shareable slug URL per event
            </p>
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              Offline QR
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              PWA tickets work without Wi-Fi
            </p>
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              Auto Waitlist
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Instant promotion on cancellations
            </p>
          </div>
          <div>
            <p className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
              1-Click CSV
            </p>
            <p className="mt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Attendance & custom field exports
            </p>
          </div>
        </div>
      </section>

      {/* Upcoming Events Showcase */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
              Upcoming on Campus
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Open registrations across hackathons, labs, cultural nights, and inter-college sports.
            </p>
          </div>
          <Link
            to="/events"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 dark:text-indigo-400 hover:underline whitespace-nowrap shrink-0"
          >
            View all events
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {loading
            ? Array.from({ length: 6 }).map((_, i) => <EventCardSkeleton key={i} />)
            : upcoming.map((evt) => <EventCard key={evt._id} event={evt} />)}
        </div>
      </section>

      {/* How It Works — Asymmetric Editorial Workflow */}
      <section id="how-it-works" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white [text-wrap:balance]">
              Built for student clubs and department coordinators
            </h2>
            <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              Whether running a 40-seat hardware workshop or a 300-seat amphitheater night, Nexus
              Events handles discovery, ticketing, reminders, and post-event reporting without
              spreadsheets.
            </p>
          </div>

          <div className="lg:col-span-8 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
            {WORKFLOW_STEPS.map((step) => (
              <div key={step.num} className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3 sm:gap-6">
                <div className="sm:col-span-2 font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                  {step.num}
                </div>
                <div className="sm:col-span-10">
                  <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {step.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Conversion Section */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Ready to launch your next campus event?
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Sign in as a student to get personalized AI event recommendations, or request an
              organizer account to publish events and scan QR tickets.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to="/register"
              className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap"
            >
              Create Account
            </Link>
            <Link
              to="/login"
              className="rounded-lg border border-slate-300 dark:border-slate-700 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              Sign In
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
