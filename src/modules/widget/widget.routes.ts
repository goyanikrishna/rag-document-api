import { Router } from 'express';
import { validate } from 'express-validation';
import rateLimit from 'express-rate-limit';
import { authenticateUser } from '@/common/middlewares/auth-middleware';
import { authenticatePublicWidget } from '@/common/middlewares/widget-auth-middleware';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import widgetController from '@/modules/widget/controllers/widget.controller';
import widgetValidator from '@/modules/widget/validators/widget.validator';

const router = Router();

const publicWidgetLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  keyGenerator: (req) => `${req.ip}:${req.params.widgetKey || 'unknown'}`,
  message: {
    success: false,
    status: 429,
    message: ErrMessages.tooManyWidgetRequests,
    error: { code: ErrorCodes.TOO_MANY_REQUESTS },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const publicConfigLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => `${req.ip}:${req.params.widgetKey || 'unknown'}`,
  message: {
    success: false,
    status: 429,
    message: ErrMessages.tooManyWidgetConfigRequests,
    error: { code: ErrorCodes.TOO_MANY_REQUESTS },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// ─── Authenticated Admin Endpoints ─────────────────────────────────────────────
router.get('/settings', authenticateUser, widgetController.getSettings);
router.patch(
  '/settings',
  authenticateUser,
  validate(widgetValidator.updateSettings),
  widgetController.updateSettings,
);
router.post('/rotate-key', authenticateUser, widgetController.rotateKey);

// ─── Public Embed Endpoints (Middleware-Enforced Key + Origin, No Login) ──────
router.get(
  '/:widgetKey/config',
  publicConfigLimiter,
  validate(widgetValidator.publicConfig),
  authenticatePublicWidget,
  widgetController.getPublicConfig,
);
router.post(
  '/:widgetKey/query',
  publicWidgetLimiter,
  validate(widgetValidator.publicQuery),
  authenticatePublicWidget,
  widgetController.queryPublicWidget,
);

export default router;
