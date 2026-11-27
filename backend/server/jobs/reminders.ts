import cron from 'node-cron';
import { store } from '../db/store';
import { dispatchExternalAlerts } from '../services/notification';

/**
 * Scans upcoming published events and dispatches deduplicated:
 * - 24h registration deadline approaching reminders
 * - 24h before event start reminders to registered students
 * - 1h before event start reminders to registered students
 */
export async function runReminderScan(now: Date = new Date()): Promise<{
  deadlineCount: number;
  reminder24hCount: number;
  reminder1hCount: number;
}> {
  const events = await store.listEvents();
  const registrations = await store.listRegistrations();
  const users = await store.listUsers();
  const userMap = new Map(users.map((u) => [u._id, u]));

  let deadlineCount = 0;
  let reminder24hCount = 0;
  let reminder1hCount = 0;

  for (const event of events) {
    if (event.status !== 'published') continue;

    const startMs = new Date(event.startDate).getTime();
    const deadlineMs = new Date(event.registrationDeadline).getTime();
    const nowMs = now.getTime();
    const hoursToStart = (startMs - nowMs) / (1000 * 60 * 60);
    const hoursToDeadline = (deadlineMs - nowMs) / (1000 * 60 * 60);

    const activeRegs = registrations.filter(
      (r) => r.event === event._id && (r.status === 'registered' || r.status === 'attended')
    );

    // 24h event start reminder
    if (!event.reminder24hSent && hoursToStart > 1 && hoursToStart <= 24) {
      for (const reg of activeRegs) {
        await store.createNotification({
          user: reg.student,
          title: `Starts Tomorrow: ${event.title}`,
          message: `Reminder: ${event.title} begins within 24 hours at ${event.venue}. Keep your QR ticket (${reg.ticketCode}) handy.`,
          type: 'reminder',
          event: event._id,
          isRead: false,
        });
        const student = userMap.get(reg.student);
        if (student) {
          await dispatchExternalAlerts(student, {
            title: `Starts Tomorrow: ${event.title}`,
            message: `${event.title} starts within 24 hours at ${event.venue}.`,
            type: 'reminder',
            eventId: event._id,
            url: `/events/${event.slug}`,
          });
        }
      }
      await store.updateEvent(event._id, { reminder24hSent: true });
      reminder24hCount++;
    }

    // 1h event start reminder
    if (!event.reminder1hSent && hoursToStart > 0 && hoursToStart <= 1) {
      for (const reg of activeRegs) {
        await store.createNotification({
          user: reg.student,
          title: `Starting in 1 Hour: ${event.title}`,
          message: `${event.title} begins in under an hour at ${event.venue}.`,
          type: 'reminder',
          event: event._id,
          isRead: false,
        });
        const student = userMap.get(reg.student);
        if (student) {
          await dispatchExternalAlerts(student, {
            title: `Starting in 1 Hour: ${event.title}`,
            message: `Head to ${event.venue} with your QR pass.`,
            type: 'reminder',
            eventId: event._id,
            url: `/student/tickets`,
          });
        }
      }
      await store.updateEvent(event._id, { reminder1hSent: true });
      reminder1hCount++;
    }

    // 24h registration deadline approaching (notify matching interested students not yet registered)
    if (!event.deadlineReminderSent && hoursToDeadline > 0 && hoursToDeadline <= 24) {
      const regStudentIds = new Set(activeRegs.map((r) => r.student));
      const interestedStudents = users.filter(
        (u) =>
          u.role === 'student' &&
          !u.isBlocked &&
          !regStudentIds.has(u._id) &&
          u.interests.some((i) => i.toLowerCase() === event.category.toLowerCase())
      );

      for (const stu of interestedStudents) {
        await store.createNotification({
          user: stu._id,
          title: `Registration Closing Soon: ${event.title}`,
          message: `Less than 24 hours left to register for ${event.title}.`,
          type: 'deadline',
          event: event._id,
          isRead: false,
        });
      }
      await store.updateEvent(event._id, { deadlineReminderSent: true });
      deadlineCount++;
    }
  }

  return { deadlineCount, reminder24hCount, reminder1hCount };
}

export function startReminderCronJob() {
  return cron.schedule('*/15 * * * *', () => {
    runReminderScan().catch((err) => {
      console.warn('Reminder cron scan error:', (err as Error).message);
    });
  });
}
