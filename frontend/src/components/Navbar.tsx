import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Calendar,
  Compass,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  QrCode,
  ShieldCheck,
  Sun,
  Ticket,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import type { NotificationItem } from '../types';
import { PWAInstallButton } from './PWAControls';

export const Navbar: React.FC = () => {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    let mounted = true;
    const fetchNotifs = async () => {
      try {
        const res = await api.get('/notifications');
        if (mounted) {
          setNotifications((res.data.data.notifications || []).slice(0, 5));
          setUnreadCount(res.data.data.unreadCount || 0);
        }
      } catch {
        // ignore transient network errors
      }
    };
    fetchNotifs();
    const interval = window.setInterval(fetchNotifs, 45000);
    return () => {
      mounted = false;
      window.clearInterval(interval);
    };
  }, [user]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleLogout = async () => {
    await logout();
    setMobileMenuOpen(false);
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors whitespace-nowrap shrink-0 py-1 border-b-2 ${
      isActive
        ? 'text-indigo-600 dark:text-indigo-400 border-indigo-600 dark:border-indigo-400'
        : 'text-slate-600 dark:text-slate-300 border-transparent hover:text-slate-900 dark:hover:text-white'
    }`;

  // Concise role-adapted links (4-5 links max)
  const links = !user
    ? [
        { to: '/events', label: 'Events' },
        { to: '/verify', label: 'Verify Cert' },
        { to: '/#how-it-works', label: 'How It Works', anchor: true },
        { to: '/login', label: 'Sign In' },
      ]
    : user.role === 'student'
    ? [
        { to: '/student/home', label: 'For You' },
        { to: '/events', label: 'Explore' },
        { to: '/student/tickets', label: 'My Tickets' },
        { to: '/student/privacy', label: 'Privacy' },
        { to: '/student/profile', label: 'Profile' },
      ]
    : user.role === 'admin'
    ? [
        { to: '/admin/dashboard', label: 'Dashboard' },
        { to: '/admin/events', label: 'Events' },
        { to: '/admin/checkin', label: 'QR Check-In' },
        { to: '/admin/announcements', label: 'Announcements' },
        { to: '/developer', label: 'Developer API' },
      ]
    : [
        { to: '/superadmin/users', label: 'Users & Approvals' },
        { to: '/admin/dashboard', label: 'Analytics' },
        { to: '/admin/events', label: 'All Events' },
        { to: '/developer', label: 'Developer API' },
        { to: '/events', label: 'Public Portal' },
      ];

  const tenantBadgeLabel =
    user?.tenantId === 'tenant_aurora'
      ? 'ASAS'
      : user?.tenantId === 'tenant_sandbox'
      ? 'SBX'
      : user?.tenantId
      ? 'NIT'
      : '';

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6">
          {/* Zone 1: Clean single-line Brand Wordmark + Verified Tenant Code */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to={
                !user
                  ? '/'
                  : user.role === 'student'
                  ? '/student/home'
                  : user.role === 'admin'
                  ? '/admin/dashboard'
                  : '/superadmin/users'
              }
              className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
            >
              Nexus Events
            </Link>
            {user && tenantBadgeLabel && (
              <span
                title={`Verified Campus Workspace: ${user.college}`}
                className="hidden sm:inline-block font-mono text-[11px] font-semibold tracking-wider text-indigo-600 dark:text-indigo-400 border-l border-slate-300 dark:border-slate-700 pl-2.5 whitespace-nowrap"
              >
                {tenantBadgeLabel}
              </span>
            )}
          </div>

          {/* Zone 2: 3-4 clean single-line navigation links */}
          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7">
            {links.map((item) =>
              item.anchor ? (
                <a
                  key={item.to}
                  href={item.to}
                  className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 py-1"
                >
                  {item.label}
                </a>
              ) : (
                <NavLink key={item.to} to={item.to} className={navLinkClass}>
                  {item.label}
                </NavLink>
              )
            )}
          </nav>

          {/* Zone 3: Compact Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <div className="relative" ref={notifRef}>
                <button
                  type="button"
                  onClick={() => setNotifOpen((o) => !o)}
                  aria-label={`Notifications (${unreadCount} unread)`}
                  aria-expanded={notifOpen}
                  className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-indigo-600 text-[10px] font-semibold text-white flex items-center justify-center tabular-nums">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden z-50">
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        Notifications
                      </span>
                      <Link
                        to="/student/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        View all
                      </Link>
                    </div>
                    <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                          No notifications yet.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <div
                            key={n._id}
                            className={`px-4 py-3 text-sm ${
                              n.isRead
                                ? 'bg-white dark:bg-slate-900'
                                : 'bg-indigo-50/60 dark:bg-indigo-950/30'
                            }`}
                          >
                            <p className="font-medium text-slate-900 dark:text-slate-100 line-clamp-1">
                              {n.title}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {n.message}
                            </p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {!user ? (
              <Link
                to="/register"
                className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                Get Started
              </Link>
            ) : user.role === 'admin' ? (
              <div className="hidden md:flex items-center gap-2">
                <Link
                  to="/admin/events/new"
                  className="px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
                >
                  Create Event
                </Link>
                <button
                  type="button"
                  onClick={handleLogout}
                  aria-label="Sign out"
                  className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleLogout}
                className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-4 space-y-2">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {item.label}
              </Link>
            ))}
            {user?.role === 'admin' && (
              <>
                <Link
                  to="/admin/events/new"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-sm font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                >
                  Create New Event
                </Link>
                <Link
                  to="/student/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="block px-3 py-2.5 rounded-lg text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Organization Profile
                </Link>
              </>
            )}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <PWAInstallButton compact />
              {user && (
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </button>
              )}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Bottom Navigation for Signed-in Students (compact height ~56px <= 15% sticky cap) */}
      {user?.role === 'student' && (
        <nav
          aria-label="Student mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md grid grid-cols-4"
        >
          <NavLink
            to="/student/home"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Compass className="h-4 w-4" />
            For You
          </NavLink>
          <NavLink
            to="/events"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Calendar className="h-4 w-4" />
            Events
          </NavLink>
          <NavLink
            to="/student/tickets"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Ticket className="h-4 w-4" />
            Tickets
          </NavLink>
          <NavLink
            to="/student/profile"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <UserIcon className="h-4 w-4" />
            Profile
          </NavLink>
        </nav>
      )}

      {/* Mobile Bottom Navigation for Admin */}
      {user?.role === 'admin' && (
        <nav
          aria-label="Organizer mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 z-40 h-14 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md grid grid-cols-4"
        >
          <NavLink
            to="/admin/dashboard"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <LayoutDashboard className="h-4 w-4" />
            Dashboard
          </NavLink>
          <NavLink
            to="/admin/events"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <Calendar className="h-4 w-4" />
            Events
          </NavLink>
          <NavLink
            to="/admin/checkin"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <QrCode className="h-4 w-4" />
            Check-In
          </NavLink>
          <NavLink
            to="/student/profile"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${
                isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-500 dark:text-slate-400'
              }`
            }
          >
            <ShieldCheck className="h-4 w-4" />
            Profile
          </NavLink>
        </nav>
      )}
    </>
  );
};
