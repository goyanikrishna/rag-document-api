import { Joi } from 'express-validation';
import { ErrMessages } from '@/common/constants/app-messages';

const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{8,128}$/;

const emailField = Joi.string()
  .trim()
  .lowercase()
  .max(254)
  .pattern(EMAIL_REGEX)
  .email({ tlds: { allow: false } })
  .required()
  .messages({
    'string.email': ErrMessages.invalidEmail,
    'string.pattern.base': ErrMessages.invalidEmail,
  });

export default {
  register: {
    body: Joi.object({
      name: Joi.string().trim().min(2).max(100).required(),
      email: emailField,
      password: Joi.string().trim().min(8).max(128).pattern(PASSWORD_REGEX).required().messages({
        'string.min': ErrMessages.weakPassword,
        'string.max': ErrMessages.weakPassword,
        'string.pattern.base': ErrMessages.weakPassword,
      }),
    }),
  },
  login: {
    body: Joi.object({
      email: emailField,
      password: Joi.string().trim().min(1).max(128).required(),
    }),
  },
};
