import React from 'react';
import { Link } from 'react-router-dom';

export const Footer: React.FC = () => {
  return (
    <footer className="border-t border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0B0F19] pb-20 md:pb-10 pt-10">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
        <div>
          <span className="font-display text-base font-bold text-slate-900 dark:text-white">
            Nexus Events
          </span>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            College Event Management Portal · Single link registration, QR tickets, and live rosters.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs font-medium text-slate-600 dark:text-slate-400">
          <Link to="/events" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Browse Events
          </Link>
          <Link to="/verify" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Verify Certificate
          </Link>
          <Link to="/student/privacy" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Privacy &amp; Consent
          </Link>
          <Link to="/developer" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Developer API
          </Link>
          <Link to="/login" className="hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors">
            Portal Sign In
          </Link>
          <span className="text-slate-400 dark:text-slate-500">© 2026 Nexus Events</span>
        </div>
      </div>
    </footer>
  );
};
