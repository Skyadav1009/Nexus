import express from 'express';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import { connectDB } from './server/config/db';
import { env } from './server/config/env';
import { store } from './server/db/store';
import { startReminderCronJob } from './server/jobs/reminders';
import { errorHandler } from './server/middleware/error';
import apiRoutes from './server/routes/index';
import { sanitizeMiddleware } from './server/utils/sanitize';

async function startServer() {
  await connectDB();
  await store.ensureInitialized();

  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false,
    })
  );

  // Origins allowed to make requests with credentials
  const allowedOrigins = new Set<string>([
    env.CLIENT_URL.replace(/\/$/, ''),
    'http://localhost:3000',
    'http://localhost:5173',
    'http://127.0.0.1:3000',
    'http://127.0.0.1:5173',
  ]);
  if (process.env.APP_URL) {
    allowedOrigins.add(process.env.APP_URL.replace(/\/$/, ''));
  }

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/$/, '');
        // Allow configured frontend, any Vercel preview/production domain, Render domain, or localhost
        if (
          allowedOrigins.has(normalized) ||
          normalized.endsWith('.vercel.app') ||
          normalized.endsWith('.onrender.com') ||
          normalized.endsWith('.run.app') ||
          /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalized)
        ) {
          return callback(null, true);
        }
        // Allow external college portals and clients to consume the public SaaS API
        return callback(null, true);
      },
      credentials: true,
    })
  );

  app.use(morgan(env.NODE_ENV === 'production' ? 'combined' : 'dev'));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true, limit: '2mb' }));
  app.use(cookieParser());
  app.use(sanitizeMiddleware);

  // Serve locally uploaded posters/avatars
  const uploadsDir = path.resolve(process.cwd(), 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  app.use('/uploads', express.static(uploadsDir, { maxAge: '7d' }));

  // Root welcome & API health probe
  app.get('/', (_req, res) => {
    res.json({
      success: true,
      service: 'Nexus Events Backend API',
      status: 'active',
      environment: env.NODE_ENV,
      endpoints: {
        health: '/api/health',
        openapi: '/api/v1/openapi.json',
        events: '/api/v1/events',
        theme: '/api/v1/theme',
        consent: '/api/v1/consent/policy',
      },
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      success: true,
      message: 'Nexus Events API is running smoothly.',
      data: { status: 'ok', timestamp: new Date().toISOString() },
    });
  });

  // Mount REST API
  app.use('/api', apiRoutes);

  // API 404 fallback
  app.use('/api/*', (_req, res) => {
    res.status(404).json({
      success: false,
      message: 'API endpoint not found.',
      data: null,
    });
  });

  // Centralized API error handler
  app.use(errorHandler);

  // Start reminder cron job (every 15 minutes)
  startReminderCronJob();

  const port = process.env.PORT || env.PORT || 5000;
  app.listen(Number(port), '0.0.0.0', () => {
    console.log(`Nexus Events Backend API listening on port ${port} (${env.NODE_ENV})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Nexus Events server:', err);
  process.exit(1);
});
