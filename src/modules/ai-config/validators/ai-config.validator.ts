import { Joi } from 'express-validation';
import { ErrMessages } from '@/common/constants/app-messages';
import { AIEmbeddingProvider, AIProvider } from '@/common/enums/ai-config.enum';

const MODEL_ID_REGEX = /^[a-zA-Z0-9._:/-]{2,100}$/;

export default {
  updateConfig: {
    body: Joi.object({
      provider: Joi.string()
        .valid(...Object.values(AIProvider))
        .optional(),
      api_key: Joi.string()
        .trim()
        .min(20)
        .max(256)
        .pattern(/^[A-Za-z0-9._-]+$/)
        .optional()
        .messages({
          'string.pattern.base': ErrMessages.invalidAiKeyFormat,
        }),
      llm_model: Joi.string().trim().pattern(MODEL_ID_REGEX).optional(),
      fallback_llm_model: Joi.string().trim().pattern(MODEL_ID_REGEX).allow(null, '').optional(),
      embedding_provider: Joi.string()
        .valid(...Object.values(AIEmbeddingProvider))
        .optional(),
      embedding_model: Joi.string().trim().pattern(MODEL_ID_REGEX).optional(),
      embedding_api_key: Joi.string()
        .trim()
        .min(20)
        .max(256)
        .pattern(/^[A-Za-z0-9._-]+$/)
        .optional()
        .messages({
          'string.pattern.base': ErrMessages.invalidAiKeyFormat,
        }),
    }).min(1),
  },
  getModels: {
    query: Joi.object({
      provider: Joi.string()
        .valid(...Object.values(AIProvider))
        .default(AIProvider.GEMINI),
    }),
  },
};
