import { Router } from 'express';
import { validate } from 'express-validation';
import rateLimit from 'express-rate-limit';
import { authenticateUser } from '@/common/middlewares/auth-middleware';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import widgetController from '@/modules/widget/controllers/widget.controller';
import widgetValidator from '@/modules/widget/validators/widget.validator';

const router = Router();

const publicWidgetLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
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

// ─── Public Embed Endpoints (No JWT Required) ─────────────────────────────────
router.get(
  '/:widgetKey/config',
  publicConfigLimiter,
  validate(widgetValidator.publicConfig),
  widgetController.getPublicConfig,
);
router.post(
  '/:widgetKey/query',
  publicWidgetLimiter,
  validate(widgetValidator.publicQuery),
  widgetController.queryPublicWidget,
);

export default router;
