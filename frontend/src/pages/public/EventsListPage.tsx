import React, { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Building2, ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { api } from '../../api/client';
import { EventCard } from '../../components/EventCard';
import { EventCardSkeleton } from '../../components/Skeletons';
import type { EventItem, TenantItem } from '../../types';

const CATEGORIES = ['All', 'Hackathon', 'Technical', 'Workshop', 'Cultural', 'Sports', 'Seminar', 'Other'];
const MODES = ['All', 'Offline', 'Online', 'Hybrid'];

export const EventsListPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [tenants, setTenants] = useState<TenantItem[]>([]);
  const [selectedTenantSlug, setSelectedTenantSlug] = useState(searchParams.get('tenant') || 'all');
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'All');
  const [mode, setMode] = useState(searchParams.get('mode') || 'All');
  const [sort, setSort] = useState(searchParams.get('sort') || 'upcoming');
  const [page, setPage] = useState(Number(searchParams.get('page') || 1));
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const searchTimerRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    api
      .get('/tenants')
      .then((res) => {
        if (!active) return;
        const list = (res.data?.data?.tenants || []) as TenantItem[];
        setTenants(list.filter((t) => t.environment !== 'sandbox'));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const recordConsentedSignal = (eventType: 'search' | 'category_click', metadata: Record<string, string>) => {
    try {
      const saved = window.localStorage.getItem('nexus_consent_choice_v1');
      if (saved) {
        const parsed = JSON.parse(saved) as { allowTracking?: boolean };
        if (parsed.allowTracking === false) return;
      }
    } catch {
      // ignore storage errors
    }
    api.post('/v1/behavior-events', { eventType, metadata }).catch(() => {});
  };

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params: Record<string, string | number> = { page, limit: 9, sort };
    if (search.trim()) params.search = search.trim();
    if (category !== 'All') params.category = category;
    if (mode !== 'All') params.mode = mode;
    if (selectedTenantSlug !== 'all') params.tenant = selectedTenantSlug;

    api
      .get('/events', { params })
      .then((res) => {
        if (!active) return;
        setEvents(res.data?.data?.events || []);
        setTotalPages(res.data?.data?.pagination?.totalPages || 1);
        setTotal(res.data?.data?.pagination?.total || 0);
      })
      .catch(() => {
        if (active) setEvents([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const nextParams = new URLSearchParams();
    if (selectedTenantSlug !== 'all') nextParams.set('tenant', selectedTenantSlug);
    if (search.trim()) nextParams.set('search', search.trim());
    if (category !== 'All') nextParams.set('category', category);
    if (mode !== 'All') nextParams.set('mode', mode);
    if (sort !== 'upcoming') nextParams.set('sort', sort);
    if (page > 1) nextParams.set('page', String(page));
    setSearchParams(nextParams, { replace: true });

    return () => {
      active = false;
    };
  }, [selectedTenantSlug, search, category, mode, sort, page, setSearchParams]);

  // Debounced consented search signal
  useEffect(() => {
    if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    const q = search.trim();
    if (q.length >= 3) {
      searchTimerRef.current = window.setTimeout(() => {
        recordConsentedSignal('search', { query: q });
      }, 900);
    }
    return () => {
      if (searchTimerRef.current) window.clearTimeout(searchTimerRef.current);
    };
  }, [search]);

  const activeTenant = tenants.find((t) => t.slug === selectedTenantSlug) || null;

  const resetFilters = () => {
    setSelectedTenantSlug('all');
    setSearch('');
    setCategory('All');
    setMode('All');
    setSort('upcoming');
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 pb-24 md:pb-14">
      {/* Multi-Tenant Campus Switcher */}
      {tenants.length > 1 && (
        <div
          role="tablist"
          aria-label="Filter events by college campus"
          className="mb-6 flex flex-wrap items-center gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800"
        >
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 mr-1">
            <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
            Campus:
          </span>
          <button
            type="button"
            role="tab"
            aria-selected={selectedTenantSlug === 'all'}
            onClick={() => {
              setSelectedTenantSlug('all');
              setPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              selectedTenantSlug === 'all'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            All Campuses
          </button>
          {tenants.map((tenant) => {
            const selected = selectedTenantSlug === tenant.slug;
            return (
              <button
                key={tenant._id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  setSelectedTenantSlug(tenant.slug);
                  setPage(1);
                }}
                style={selected ? { backgroundColor: tenant.branding.primaryColor } : undefined}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  selected
                    ? 'text-white'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="font-mono mr-1.5 opacity-80">{tenant.branding.badgeText}</span>
                {tenant.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Distinct College Tenant Branding Strip when a specific campus is chosen */}
      {activeTenant && (
        <div
          className="mb-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ borderLeftWidth: 4, borderLeftColor: activeTenant.branding.primaryColor }}
        >
          <div>
            <p className="font-mono text-xs font-semibold tracking-wide" style={{ color: activeTenant.branding.primaryColor }}>
              {activeTenant.branding.badgeText} · {activeTenant.branding.domain}
            </p>
            <h2 className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-white">
              {activeTenant.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
              {activeTenant.branding.tagline}
            </p>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            Timezone: <span className="font-medium text-slate-700 dark:text-slate-200">{activeTenant.branding.timezone}</span>
          </div>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold text-slate-900 dark:text-white">
            {activeTenant ? `${activeTenant.name} Events` : 'Explore Campus Events'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
            Showing {total} published {total === 1 ? 'event' : 'events'}{' '}
            {activeTenant ? `at ${activeTenant.name}` : 'across connected colleges'}
          </p>
        </div>

        {/* Search & Sort Row */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative flex-1 sm:w-72">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles, venues, tags..."
              aria-label="Search events"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="flex items-center gap-2">
            <select
              value={mode}
              onChange={(e) => {
                setMode(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by mode"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              {MODES.map((m) => (
                <option key={m} value={m}>
                  {m === 'All' ? 'All Modes' : m}
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort events"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm text-slate-700 dark:text-slate-200 focus:border-indigo-500 focus:outline-none"
            >
              <option value="upcoming">Soonest First</option>
              <option value="popular">Most Popular</option>
              <option value="deadline">Deadline Closing</option>
              <option value="newest">Recently Added</option>
            </select>
          </div>
        </div>
      </div>

      {/* Category Interactive Filter Tabs */}
      <div
        role="tablist"
        aria-label="Filter events by category"
        className="mt-6 flex items-center gap-1.5 overflow-x-auto pb-2"
      >
        {CATEGORIES.map((cat) => {
          const active = category === cat;
          return (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setCategory(cat);
                setPage(1);
                if (cat !== 'All') {
                  recordConsentedSignal('category_click', { category: cat });
                }
              }}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                active
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {cat}
            </button>
          );
        })}
      </div>

      {/* Results Grid */}
      {loading ? (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <EventCardSkeleton key={idx} />
          ))}
        </div>
      ) : events.length === 0 ? (
        <div className="mt-10 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center">
          <SlidersHorizontal className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-white">
            No matching events found
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Try clearing your search query or switching to another campus or category.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="mt-5 rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-medium text-white transition-colors"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((event) => (
              <EventCard key={event._id} event={event} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-3">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </button>
              <span className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};
