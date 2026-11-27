import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sentMessage, setSentMessage] = useState('');
  const [devResetPath, setDevResetPath] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setSubmitting(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setSentMessage(res.data?.message || 'Reset link generated.');
      if (res.data?.data?.devResetPath) {
        setDevResetPath(res.data.data.devResetPath);
      }
      toast.success('Password reset instructions processed.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not process reset request.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-7 sm:p-8">
        <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Reset your password
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Enter your campus email address and we will send you a 30-minute reset link.
        </p>

        {sentMessage ? (
          <div className="mt-6 space-y-4">
            <div className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 p-4 text-sm text-emerald-800 dark:text-emerald-300">
              {sentMessage}
            </div>
            {devResetPath && (
              <Link
                to={devResetPath}
                className="block w-full text-center rounded-lg bg-indigo-600 hover:bg-indigo-700 py-2.5 px-4 text-sm font-semibold text-white"
              >
                Open Reset Link
              </Link>
            )}
            <Link
              to="/login"
              className="block text-center text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Return to Sign In
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="forgot-email" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Email Address
              </label>
              <input
                id="forgot-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@nexus.edu"
                className="mt-1.5 w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 py-2.5 px-4 text-sm font-semibold text-white transition-colors"
            >
              {submitting ? 'Sending…' : 'Send Reset Link'}
            </button>

            <p className="text-center text-sm text-slate-600 dark:text-slate-400">
              <Link to="/login" className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline">
                Back to Sign In
              </Link>
            </p>
          </form>
        )}
      </div>
    </div>
  );
};
