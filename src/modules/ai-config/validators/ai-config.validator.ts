import { Joi } from 'express-validation';

export default {
  updateConfig: {
    body: Joi.object({
      api_key: Joi.string()
        .trim()
        .min(20)
        .max(256)
        .pattern(/^[A-Za-z0-9._-]+$/)
        .optional()
        .messages({
          'string.pattern.base': 'API key contains invalid characters.',
        }),
      llm_model: Joi.string()
        .trim()
        .pattern(/^[a-zA-Z0-9._:/-]{2,100}$/)
        .optional(),
      embedding_model: Joi.string()
        .trim()
        .pattern(/^[a-zA-Z0-9._:/-]{2,100}$/)
        .optional(),
    }).min(1),
  },
};
