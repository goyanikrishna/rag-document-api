import { Router } from 'express';
import { validate } from 'express-validation';
import rateLimit from 'express-rate-limit';
import { authenticateUser } from '@/common/middlewares/auth-middleware';
import aiConfigController from './controllers/ai-config.controller';
import aiConfigValidator from './validators/ai-config.validator';

const router = Router();

router.use(authenticateUser);

const aiConfigWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: {
    success: false,
    status: 429,
    message: 'Too many AI configuration requests. Please try again in a minute.',
    error: { code: 'TOO_MANY_REQUESTS' },
  },
  standardHeaders: true,
  legacyHeaders: false,
});

router.get('/', aiConfigController.getConfig);
router.put(
  '/',
  aiConfigWriteLimiter,
  validate(aiConfigValidator.updateConfig),
  aiConfigController.updateConfig,
);
router.delete('/key', aiConfigWriteLimiter, aiConfigController.deleteKey);

export default router;
