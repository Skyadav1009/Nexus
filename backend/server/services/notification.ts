import * as webpushModule from 'web-push';
import nodemailer from 'nodemailer';
import { env, isSmtpConfigured, isVapidConfigured } from '../config/env';
import type { NotificationType, PushSubscriptionRecord, UserRecord } from '../types';

const webpush = (webpushModule as unknown as { default?: typeof webpushModule }).default || webpushModule;

if (isVapidConfigured) {
  webpush.setVapidDetails(env.VAPID_SUBJECT, env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY);
}

const mailTransporter = isSmtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_PORT === 465,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    })
  : null;

export interface DispatchPayload {
  title: string;
  message: string;
  type: NotificationType;
  eventId?: string;
  url?: string;
}

/**
 * Dispatches Web Push notifications to all stored subscriptions for a user.
 */
export async function sendWebPush(
  subscriptions: PushSubscriptionRecord[],
  payload: DispatchPayload
): Promise<string[]> {
  if (!isVapidConfigured || subscriptions.length === 0) return [];
  const expiredEndpoints: string[] = [];

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          sub,
          JSON.stringify({
            title: payload.title,
            body: payload.message,
            url: payload.url || '/student/notifications',
            tag: `nexus-${payload.type}-${payload.eventId || 'general'}`,
          })
        );
      } catch (err: any) {
        if (err?.statusCode === 404 || err?.statusCode === 410) {
          expiredEndpoints.push(sub.endpoint);
        }
      }
    })
  );

  return expiredEndpoints;
}

/**
 * Sends an optional transactional email when SMTP env vars are configured.
 */
export async function sendEmailIfConfigured(to: string, subject: string, text: string): Promise<void> {
  if (!mailTransporter || !to) return;
  try {
    await mailTransporter.sendMail({
      from: env.SMTP_FROM,
      to,
      subject,
      text,
    });
  } catch (err) {
    console.warn('SMTP email warning:', (err as Error).message);
  }
}

export async function dispatchExternalAlerts(user: UserRecord, payload: DispatchPayload): Promise<void> {
  await Promise.allSettled([
    sendWebPush(user.pushSubscriptions || [], payload),
    sendEmailIfConfigured(user.email, `[Nexus Events] ${payload.title}`, payload.message),
  ]);
}
