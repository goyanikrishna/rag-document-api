import { Router } from 'express';
import { validate } from 'express-validation';
import rateLimit from 'express-rate-limit';
import { authenticateUser } from '@/common/middlewares/auth-middleware';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import aiConfigController from './controllers/ai-config.controller';
import aiConfigValidator from './validators/ai-config.validator';

const router = Router();

const aiConfigWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: {
    success: false,
    status: 429,
    message: ErrMessages.tooManyAiConfigRequests,
    error: { code: ErrorCodes.TOO_MANY_REQUESTS },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Public browser callback from OpenRouter OAuth PKCE (validated via one-time state)
router.get('/oauth/openrouter/callback', aiConfigWriteLimiter, aiConfigController.openRouterCallback);

// All other AI config endpoints require JWT authentication
router.use(authenticateUser);

router.get('/', aiConfigController.getConfig);
router.get('/models', validate(aiConfigValidator.getModels), aiConfigController.getModels);
router.get('/usage', aiConfigController.getUsageSummary);
router.get(
  '/oauth/openrouter/authorize',
  aiConfigWriteLimiter,
  aiConfigController.getOpenRouterAuthorizeUrl,
);
router.put(
  '/',
  aiConfigWriteLimiter,
  validate(aiConfigValidator.updateConfig),
  aiConfigController.updateConfig,
);
router.post('/reindex', aiConfigWriteLimiter, aiConfigController.reindexDocuments);
router.delete('/key', aiConfigWriteLimiter, aiConfigController.deleteKey);

export default router;
