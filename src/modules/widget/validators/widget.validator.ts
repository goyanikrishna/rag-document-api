import { Joi } from 'express-validation';
import { ErrMessages } from '@/common/constants/app-messages';

const WIDGET_KEY_REGEX = /^wk_[A-Za-z0-9_-]{40,256}$/;
const ALLOWED_ORIGIN_REGEX = /^(\*|https?:\/\/[a-zA-Z0-9.-]+(:\d{1,5})?\/?)$/;

export default {
  updateSettings: {
    body: Joi.object({
      widget_enabled: Joi.boolean().optional(),
      widget_title: Joi.string().trim().min(1).max(80).optional(),
      welcome_message: Joi.string().trim().min(1).max(300).optional(),
      primary_color: Joi.string()
        .trim()
        .pattern(/^#[0-9a-fA-F]{6}$/)
        .optional()
        .messages({
          'string.pattern.base': ErrMessages.invalidPrimaryColor,
        }),
      allowed_origins: Joi.array()
        .items(
          Joi.string().trim().max(255).pattern(ALLOWED_ORIGIN_REGEX).messages({
            'string.pattern.base': ErrMessages.invalidAllowedOrigin,
          }),
        )
        .max(20)
        .optional(),
    }).min(1),
  },
  publicConfig: {
    params: Joi.object({
      widgetKey: Joi.string().trim().pattern(WIDGET_KEY_REGEX).required().messages({
        'string.pattern.base': ErrMessages.invalidWidgetKeyFormat,
      }),
    }),
  },
  publicQuery: {
    params: Joi.object({
      widgetKey: Joi.string().trim().pattern(WIDGET_KEY_REGEX).required().messages({
        'string.pattern.base': ErrMessages.invalidWidgetKeyFormat,
      }),
    }),
    body: Joi.object({
      question: Joi.string().trim().min(1).max(1000).required(),
      stream: Joi.boolean().optional(),
    }),
  },
};
