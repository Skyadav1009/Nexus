import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { env } from '../config/env';
import { store } from '../db/store';
import {
  clearRefreshCookie,
  setRefreshCookie,
  signAccessToken,
  signRefreshToken,
  type AuthRequest,
  type JwtTokenPayload,
} from '../middleware/auth';
import { sendEmailIfConfigured } from '../services/notification';
import { ApiError, sendResponse } from '../utils/ApiError';
import { asyncHandler } from '../utils/asyncHandler';
import { toPublicUser } from '../utils/sanitize';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: z.enum(['student', 'admin']).default('student'),
  college: z.string().trim().min(2, 'College or organization name is required').max(160),
  department: z.string().trim().max(100).optional().default('General'),
  year: z.string().trim().max(40).optional().default(''),
  rollNo: z.string().trim().max(40).optional().default(''),
  phone: z.string().trim().max(30).optional().default(''),
  interests: z.array(z.string().trim()).optional().default([]),
  skills: z.array(z.string().trim()).optional().default([]),
  tenantSlug: z.string().trim().optional().default('nexus-tech'),
  trackingConsent: z.boolean().optional().default(true),
  adminInviteCode: z.string().trim().optional().default(''),
});

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').max(128),
});

export const register = asyncHandler(async (req, res) => {
  const data = registerSchema.parse(req.body);
  const existing = await store.findUserByEmail(data.email);
  if (existing) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await bcrypt.hash(data.password, 12);

  // Admin approval: auto-approve ONLY if server env ADMIN_INVITE_CODE is configured and matches
  let isApproved = true;
  if (data.role === 'admin') {
    const inviteMatches =
      Boolean(env.ADMIN_INVITE_CODE) &&
      data.adminInviteCode.length > 0 &&
      data.adminInviteCode === env.ADMIN_INVITE_CODE;
    isApproved = inviteMatches;
  }

  const resolvedTenant =
    (await store.findTenantBySlug(data.tenantSlug)) ||
    (await store.findTenantById('tenant_nexus'));
  const tenantId = resolvedTenant?._id || 'tenant_nexus';

  const user = await store.createUser({
    tenantId,
    name: data.name,
    email: data.email.toLowerCase(),
    password: passwordHash,
    role: data.role,
    college: resolvedTenant?.name || data.college,
    department: data.department || 'General',
    year: data.year || '',
    rollNo: data.rollNo || '',
    phone: data.phone || '',
    avatar: { url: '', publicId: '' },
    interests: data.interests.length > 0 ? data.interests : ['Technical', 'Workshop'],
    skills: data.skills || [],
    bookmarks: [],
    dismissedEvents: [],
    trackingConsent: data.trackingConsent,
    consentVersion: 'v1.0',
    consentUpdatedAt: new Date().toISOString(),
    nonPersonalizedMode: !data.trackingConsent,
    isApproved,
    isBlocked: false,
    pushSubscriptions: [],
  });

  if (data.role === 'admin' && !isApproved) {
    // Notify superadmins about pending admin approval
    const users = await store.listUsers();
    const superAdmins = users.filter((u) => u.role === 'superadmin');
    for (const sa of superAdmins) {
      await store.createNotification({
        user: sa._id,
        title: 'New Organizer Approval Request',
        message: `${user.name} (${user.college}) requested an Admin organizer account.`,
        type: 'update',
        isRead: false,
      });
    }
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setRefreshCookie(res, refreshToken);

  return sendResponse(
    res,
    201,
    data.role === 'admin' && !isApproved
      ? 'Organizer account created. Pending Super Admin approval before publishing events.'
      : 'Account created successfully.',
    {
      user: toPublicUser(user),
      accessToken,
    }
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = loginSchema.parse(req.body);
  const user = await store.findUserByEmail(email);
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.isBlocked) {
    throw new ApiError(403, 'Your account has been blocked by a Super Admin.');
  }

  const accessToken = signAccessToken(user);
  const refreshToken = signRefreshToken(user);
  setRefreshCookie(res, refreshToken);

  return sendResponse(res, 200, 'Signed in successfully.', {
    user: toPublicUser(user),
    accessToken,
  });
});

export const logout = asyncHandler(async (_req, res) => {
  clearRefreshCookie(res);
  return sendResponse(res, 200, 'Signed out successfully.', null);
});

export const refresh = asyncHandler(async (req, res) => {
  const token = req.cookies?.nexus_refresh;
  if (!token) {
    throw new ApiError(401, 'Refresh token missing.');
  }

  let decoded: JwtTokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtTokenPayload;
  } catch {
    clearRefreshCookie(res);
    throw new ApiError(401, 'Refresh session expired. Please sign in again.');
  }

  if (decoded.type !== 'refresh') {
    throw new ApiError(401, 'Invalid refresh token.');
  }

  const user = await store.findUserById(decoded.sub);
  if (!user || user.isBlocked) {
    clearRefreshCookie(res);
    throw new ApiError(401, 'Account unavailable.');
  }

  const accessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  setRefreshCookie(res, newRefreshToken);

  return sendResponse(res, 200, 'Token refreshed.', {
    user: toPublicUser(user),
    accessToken,
  });
});

export const getSession = asyncHandler(async (req, res) => {
  const token = req.cookies?.nexus_refresh;
  if (!token) {
    return sendResponse(res, 200, 'No active session.', {
      user: null,
      accessToken: null,
    });
  }

  let decoded: JwtTokenPayload;
  try {
    decoded = jwt.verify(token, env.JWT_REFRESH_SECRET) as JwtTokenPayload;
  } catch {
    clearRefreshCookie(res);
    return sendResponse(res, 200, 'Session expired.', {
      user: null,
      accessToken: null,
    });
  }

  if (decoded.type !== 'refresh') {
    clearRefreshCookie(res);
    return sendResponse(res, 200, 'Invalid session.', {
      user: null,
      accessToken: null,
    });
  }

  const user = await store.findUserById(decoded.sub);
  if (!user || user.isBlocked) {
    clearRefreshCookie(res);
    return sendResponse(res, 200, 'Account unavailable.', {
      user: null,
      accessToken: null,
    });
  }

  const accessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);
  setRefreshCookie(res, newRefreshToken);

  return sendResponse(res, 200, 'Session restored.', {
    user: toPublicUser(user),
    accessToken,
  });
});

export const getMe = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) {
    throw new ApiError(401, 'Not authenticated.');
  }
  return sendResponse(res, 200, 'Profile fetched.', {
    user: toPublicUser(req.user),
  });
});

export const changePassword = asyncHandler(async (req: AuthRequest, res) => {
  if (!req.user) throw new ApiError(401, 'Not authenticated.');
  const { currentPassword, newPassword } = changePasswordSchema.parse(req.body);

  const valid = await bcrypt.compare(currentPassword, req.user.password);
  if (!valid) {
    throw new ApiError(400, 'Current password is incorrect.');
  }

  const newHash = await bcrypt.hash(newPassword, 12);
  await store.updateUser(req.user._id, { password: newHash });

  return sendResponse(res, 200, 'Password updated successfully.', null);
});

export const forgotPassword = asyncHandler(async (req, res) => {
  const { email } = z.object({ email: z.string().trim().email() }).parse(req.body);
  const user = await store.findUserByEmail(email);

  // Always return generic success message to prevent email enumeration
  if (!user) {
    return sendResponse(
      res,
      200,
      'If an account exists with that email, a password reset link has been generated.',
      { sent: true }
    );
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  const expireAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();

  await store.updateUser(user._id, {
    resetPasswordToken: hashedToken,
    resetPasswordExpire: expireAt,
  });

  const resetUrl = `${env.CLIENT_URL.replace(/\/$/, '')}/reset-password/${rawToken}`;
  await sendEmailIfConfigured(
    user.email,
    'Reset your Nexus Events password',
    `Use this link within 30 minutes to reset your password:\n\n${resetUrl}`
  );

  return sendResponse(
    res,
    200,
    'If an account exists with that email, a password reset link has been sent.',
    {
      sent: true,
      // In local development without SMTP, expose preview reset path so flows can be tested end-to-end
      ...(env.NODE_ENV !== 'production' ? { devResetPath: `/reset-password/${rawToken}` } : {}),
    }
  );
});

export const resetPassword = asyncHandler(async (req, res) => {
  const rawToken = String(req.params.token || '');
  const { password } = z
    .object({ password: z.string().min(8, 'Password must be at least 8 characters').max(128) })
    .parse(req.body);

  const hashedToken = crypto.createHash('sha256').update(rawToken).digest('hex');
  const user = await store.findUserByResetToken(hashedToken);
  if (!user) {
    throw new ApiError(400, 'Reset link is invalid or has expired.');
  }

  const newHash = await bcrypt.hash(password, 12);
  await store.updateUser(user._id, {
    password: newHash,
    resetPasswordToken: undefined,
    resetPasswordExpire: undefined,
  });

  return sendResponse(res, 200, 'Password reset successfully. You may now sign in.', null);
});
