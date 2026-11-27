import React, { useEffect, useState } from 'react';
import { CheckCircle2, Search, ShieldAlert, ShieldCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { api, extractErrorMessage } from '../../api/client';
import type { User } from '../../types';

export const SuperAdminUsersPage: React.FC = () => {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'all' | 'pending' | 'admin' | 'student'>('all');

  const loadUsers = async () => {
    setLoading(true);
    try {
      const params: Record<string, string> = { limit: '100' };
      if (search.trim()) params.search = search.trim();
      if (tab === 'pending') params.approved = 'pending';
      else if (tab !== 'all') params.role = tab;

      const res = await api.get('/users', { params });
      setUsers(res.data?.data?.users || []);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Failed to load users.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const handleToggleApprove = async (u: User) => {
    try {
      const res = await api.patch(`/users/${u._id}/approve`, { isApproved: !u.isApproved });
      const updated = res.data?.data?.user as User;
      setUsers((prev) => prev.map((item) => (item._id === u._id ? updated : item)));
      toast.success(res.data?.message || 'Approval updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update approval.'));
    }
  };

  const handleToggleBlock = async (u: User) => {
    try {
      const res = await api.patch(`/users/${u._id}/block`, { isBlocked: !u.isBlocked });
      const updated = res.data?.data?.user as User;
      setUsers((prev) => prev.map((item) => (item._id === u._id ? updated : item)));
      toast.success(res.data?.message || 'Account status updated.');
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Could not update block state.'));
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 pb-24 md:pb-16 space-y-6">
      <div>
        <p className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">
          Super Admin Governance
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold text-slate-900 dark:text-white">
          Users & Organizer Approvals
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Approve college clubs and department coordinators before they publish campus-wide events,
          or manage account access.
        </p>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div role="tablist" className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            { key: 'all' as const, label: 'All Users' },
            { key: 'pending' as const, label: 'Pending Organizers' },
            { key: 'admin' as const, label: 'Organizers' },
            { key: 'student' as const, label: 'Students' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={tab === item.key}
              onClick={() => setTab(item.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap ${
                tab === item.key
                  ? 'bg-indigo-600 text-white'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            loadUsers();
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, college…"
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Search
          </button>
        </form>
      </div>

      {/* Users Table */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="px-5 py-3">User / Organization</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">College & Dept</th>
                <th className="px-4 py-3">Approval</th>
                <th className="px-4 py-3">Access</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    Loading directory…
                  </td>
                </tr>
              ) : users.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-5 py-10 text-center text-slate-500">
                    No users match this view.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr key={u._id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900 dark:text-white">{u.name}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold capitalize text-slate-700 dark:text-slate-200">
                      {u.role}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <span>{u.college}</span>
                      <span className="block text-slate-500 dark:text-slate-400">
                        {u.department} {u.rollNo ? `· ${u.rollNo}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                      {u.role === 'admin' ? (
                        u.isApproved ? (
                          <span className="text-emerald-700 dark:text-emerald-400">Approved</span>
                        ) : (
                          <span className="text-amber-600 dark:text-amber-400">Pending</span>
                        )
                      ) : (
                        <span className="text-slate-400">N/A</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-semibold whitespace-nowrap">
                      {u.isBlocked ? (
                        <span className="text-rose-600 dark:text-rose-400">Blocked</span>
                      ) : (
                        <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-3 text-xs font-medium">
                        {u.role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => handleToggleApprove(u)}
                            className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {u.isApproved ? 'Revoke' : 'Approve'}
                          </button>
                        )}
                        {u.role !== 'superadmin' && (
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(u)}
                            className={`inline-flex items-center gap-1 hover:underline ${
                              u.isBlocked
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {u.isBlocked ? (
                              <>
                                <ShieldCheck className="h-3.5 w-3.5" />
                                Unblock
                              </>
                            ) : (
                              <>
                                <ShieldAlert className="h-3.5 w-3.5" />
                                Block
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
