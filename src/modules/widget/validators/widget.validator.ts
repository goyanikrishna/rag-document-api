import { Joi } from 'express-validation';

const WIDGET_KEY_REGEX = /^wk_[A-Za-z0-9_-]{40,256}$/;

export default {
  updateSettings: {
    body: Joi.object({
      widget_enabled: Joi.boolean().optional(),
      widget_title: Joi.string().trim().min(1).max(80).optional(),
      welcome_message: Joi.string().trim().min(1).max(300).optional(),
      primary_color: Joi.string()
        .pattern(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/)
        .optional()
        .messages({
          'string.pattern.base': 'primary_color must be a valid hex color (e.g. #2563eb).',
        }),
      allowed_origins: Joi.array().items(Joi.string().trim().max(255)).max(20).optional(),
    }).min(1),
  },
  publicConfig: {
    params: Joi.object({
      widgetKey: Joi.string().trim().pattern(WIDGET_KEY_REGEX).required().messages({
        'string.pattern.base': 'Invalid widget key format.',
      }),
    }),
  },
  publicQuery: {
    params: Joi.object({
      widgetKey: Joi.string().trim().pattern(WIDGET_KEY_REGEX).required().messages({
        'string.pattern.base': 'Invalid widget key format.',
      }),
    }),
    body: Joi.object({
      question: Joi.string().trim().min(1).max(1000).required(),
      stream: Joi.boolean().optional(),
    }),
  },
};
