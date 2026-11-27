import type { RegistrationItem } from '../types';

const CACHE_KEY = 'nexus-offline-tickets-v1';

/**
 * Caches non-sensitive ticket display objects (with QR data URL) so students can view
 * their event passes offline at venue check-in doors.
 */
export function saveTicketsForOffline(userId: string, tickets: RegistrationItem[]) {
  try {
    localStorage.setItem(`${CACHE_KEY}:${userId}`, JSON.stringify(tickets));
  } catch {
    // Ignore quota errors
  }
}

export function loadOfflineTickets(userId: string): RegistrationItem[] {
  try {
    const raw = localStorage.getItem(`${CACHE_KEY}:${userId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RegistrationItem[]) : [];
  } catch {
    return [];
  }
}

export function formatEventDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatEventDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'TBD';
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getCountdownParts(targetIso: string) {
  const diff = new Date(targetIso).getTime() - Date.now();
  if (diff <= 0) {
    return { expired: true, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);
  return { expired: false, days, hours, minutes, seconds };
}
