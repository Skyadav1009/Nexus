import React from 'react';
import { Link } from 'react-router-dom';

export const NotFoundPage: React.FC = () => (
  <div className="mx-auto max-w-lg px-4 py-24 text-center">
    <p className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">404</p>
    <h1 className="mt-2 font-display text-3xl font-bold text-slate-900 dark:text-white">
      Page not found
    </h1>
    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
      The campus event or page you requested could not be found.
    </p>
    <div className="mt-6 flex items-center justify-center gap-3">
      <Link
        to="/"
        className="rounded-lg bg-indigo-600 hover:bg-indigo-700 px-4 py-2 text-sm font-semibold text-white"
      >
        Go Home
      </Link>
      <Link
        to="/events"
        className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
      >
        Browse Events
      </Link>
    </div>
  </div>
);
