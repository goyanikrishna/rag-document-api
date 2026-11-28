import express from 'express';
import compression from 'compression';
import cors, { CorsOptions } from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import authRoutes from '@/modules/auth/auth.routes';
import documentRoutes from '@/modules/document/document.routes';
import ragRoutes from '@/modules/rag/rag.routes';
import widgetRoutes from '@/modules/widget/widget.routes';
import aiConfigRoutes from '@/modules/ai-config/ai-config.routes';
import widgetController from '@/modules/widget/controllers/widget.controller';
import { errorHandler } from '@/common/middlewares/error-handler';
import { env } from '@/config/env';
import { logger } from '@/config/logger';
import APIError from '@/common/errors/api-error';
import httpStatus from 'http-status';

import { setupSwagger } from '@/config/swagger';

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const corsOptions: CorsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    return callback(
      new APIError(
        `CORS policy: Origin "${origin}" is not allowed.`,
        httpStatus.FORBIDDEN as number,
        true,
      ),
    );
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'Accept', 'Origin'],
  exposedHeaders: ['Content-Disposition'],
  optionsSuccessStatus: 204,
};

const publicWidgetCors = cors({
  origin: '*',
  credentials: false,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Accept', 'Origin'],
  optionsSuccessStatus: 204,
});

const isPublicWidgetPath = (path: string): boolean =>
  path === '/widget.js' || /^\/api\/widget\/[^/]+\/(config|query)$/.test(path);

const strictCorsMiddleware = cors(corsOptions);

// 1. CORS (public widget endpoints allow any site; admin/app endpoints enforce CORS_ORIGINS)
app.use((req, res, next) => {
  if (isPublicWidgetPath(req.path)) {
    return publicWidgetCors(req, res, next);
  }
  return strictCorsMiddleware(req, res, next);
});

// 2. Security Headers (Helmet)
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

// 2b. HTTP Compression (skip SSE event streams so chunks flush immediately)
app.use(
  compression({
    filter: (req, res) => {
      const resContentType = String(res.getHeader('Content-Type') || '');
      if (
        resContentType.includes('text/event-stream') ||
        req.headers.accept === 'text/event-stream' ||
        req.body?.stream === true
      ) {
        return false;
      }
      return compression.filter(req, res);
    },
  }),
);

// 3. Register Swagger UI documentation route at /api-docs
setupSwagger(app);

// 4. Middleware: Parse incoming JSON and URL-encoded payloads
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 5. Middleware: Custom Request Logger
app.use((req, res, next) => {
  const startTime = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    logger.info(
      `[HTTP] ${req.method} ${req.originalUrl} - Status: ${res.statusCode} | Duration: ${duration}ms`,
    );
  });
  next();
});

// 6. Rate Limiter: Authentication endpoints (10 requests per minute per IP)
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: {
    status: 429,
    message: 'Too many authentication attempts. Please try again in a minute.',
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// 7. API Routes Registration
app.get('/widget.js', widgetController.serveWidgetScript);
app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/rag', ragRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/widget', widgetRoutes);
app.use('/api/ai-config', aiConfigRoutes);

// 8. Fallback: Route Not Found (404)
app.use((req, res, next) => {
  next(
    new APIError(
      `Requested resource "${req.method} ${req.originalUrl}" was not found.`,
      httpStatus.NOT_FOUND as number,
      true,
    ),
  );
});

// 9. Global Exception Handler (must be registered last)
app.use(errorHandler);

export default app;
