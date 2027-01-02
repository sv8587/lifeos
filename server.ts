import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import coreRoutes from './src/server/coreRoutes.ts';
import moduleRoutes from './src/server/moduleRoutes.ts';
import nutritionRoutes from './src/server/nutritionRoutes.ts';
import learningRoutes from './src/server/learningRoutes.ts';
import integrationsRoutes, { handleGitHubOAuthCallback, handleGitHubWebhook } from './src/server/integrationsRoutes.ts';
import routinesRoutes from './src/server/routinesRoutes.ts';
import routineEngineRoutes from './src/server/routineEngineRoutes.ts';
import cycleRoutes from './src/server/cycleRoutes.ts';
import privacyAndReminderRoutes from './src/server/privacyAndReminderRoutes.ts';
import languageHubRoutes from './src/server/languageHubRoutes.ts';
import financeRoutes from './src/server/financeRoutes.ts';
import financeExtendedRoutes from './src/server/financeExtendedRoutes.ts';
import readingRoutes from './src/server/readingRoutes.ts';
import growthRoutes from './src/server/growthRoutes.ts';
import lifeCoreExpansionRoutes from './src/server/lifeCoreExpansionRoutes.ts';
import lifeLifestyleRoutes from './src/server/lifeLifestyleRoutes.ts';
import visionBoardRoutes, { ensureVisionBoardSchema } from './src/server/visionBoardRoutes.ts';
import aiRoutes from './src/server/aiRoutes.ts';
import { getAllowedOrigins } from './src/server/cryptoHelpers.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic in-memory rate limit for AI endpoints (per-IP, lightweight)
const aiBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api/ai', (req, res, next) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = aiBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    aiBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  bucket.count += 1;
  if (bucket.count > 30) {
    res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
    return;
  }
  next();
});

app.use(cookieParser());
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin) {
    const allowedOrigins = getAllowedOrigins();
    if (allowedOrigins.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') {
      res.status(allowedOrigins.has(origin) ? 204 : 403).end();
      return;
    }
  }
  next();
});
app.use(
  express.json({
    limit: '8mb',
    verify: (req, _res, buf) => {
      (req as express.Request & { rawBody?: Buffer }).rawBody = buf;
    },
  }),
);

// Health check
app.get('/api/health-check', (_req, res) => {
  res.json({ ok: true });
});

// OAuth popup callback (register both with and without trailing slash)
app.get('/auth/callback', handleGitHubOAuthCallback);
app.get('/auth/callback/', handleGitHubOAuthCallback);

// GitHub Webhook receiver (HMAC-SHA256 verified against raw body)
app.post('/api/webhooks/github', handleGitHubWebhook);

// Mount authenticated API routers
app.use('/api', coreRoutes);
app.use('/api', moduleRoutes);
app.use('/api', learningRoutes);
app.use('/api/integrations', integrationsRoutes);
app.use('/api/routines', routinesRoutes);
app.use('/api/routine-engine', routineEngineRoutes);
app.use('/api/nutrition', nutritionRoutes);
app.use('/api/cycle', cycleRoutes);
app.use('/api', privacyAndReminderRoutes);
app.use('/api/language-hub', languageHubRoutes);
app.use('/api/finance', financeRoutes);
app.use('/api/finance', financeExtendedRoutes);
app.use('/api/reading', readingRoutes);
app.use('/api/growth', growthRoutes);
app.use('/api/life', lifeCoreExpansionRoutes);
app.use('/api/life', lifeLifestyleRoutes);
app.use('/api/vision-board', visionBoardRoutes);
app.use('/api/ai', aiRoutes);

const isProd = process.env['NODE_ENV'] === 'production';

async function start() {
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: process.env['DISABLE_HMR'] === 'true' ? null : {},
      },
      appType: 'spa',
    });
    // Vite 8 injects /@vite/client and unconditionally connects a WebSocket even when hmr/ws are false.
    // Strip only the WS connect call while preserving style helpers and exports.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const patched = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */',
          )
          .replace(
            'else throw new SendBeforeConnectError("send was called before connect");',
            'else return;',
          );
        res.setHeader('Content-Type', 'application/javascript');
        res.setHeader('Cache-Control', 'no-cache');
        res.send(patched);
      } catch (err) {
        next(err);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (req, res) => {
        if (req.path.startsWith('/api/')) {
          res.status(404).json({ error: 'API route not found' });
          return;
        }
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LifeOS server listening on http://0.0.0.0:${PORT}`);
    void ensureVisionBoardSchema();
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
