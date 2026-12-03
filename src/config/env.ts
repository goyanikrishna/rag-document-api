import dotenv from 'dotenv';
import path from 'path';
import Joi from 'joi';

// Load environment variables from .env file
dotenv.config();

const envSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').required(),
  PORT: Joi.number().integer().required(),
  DATABASE_URL: Joi.string().uri().required(),
  GEMINI_API_KEY: Joi.string().when('ALLOW_PLATFORM_FALLBACK', {
    is: true,
    then: Joi.string().min(1).required(),
    otherwise: Joi.string().allow('').optional(),
  }),
  GEMINI_MODEL: Joi.string().required(),
  GEMINI_EMBEDDING_MODEL: Joi.string().required(),
  UPLOAD_PATH: Joi.string().required(),
  MAX_UPLOAD_SIZE: Joi.number().integer().required(), // bytes
  CHUNK_SIZE: Joi.number().integer().required(),
  CHUNK_OVERLAP: Joi.number().integer().required(),
  TOP_K_RESULTS: Joi.number().integer().required(),
  MIN_SIMILARITY_THRESHOLD: Joi.number().min(0).max(1).required(),
  // JWT_SECRET is required — no default is allowed to prevent insecure deployments.
  JWT_SECRET: Joi.string().min(32).required(),
  JWT_EXPIRES_IN: Joi.string().required(),
  CORS_ORIGINS: Joi.string().required(),
  FRONTEND_APP_URL: Joi.string().uri().required(),
  AI_KEY_ENCRYPTION_SECRET: Joi.string().min(32).required(),
  WIDGET_KEY_ENCRYPTION_SECRET: Joi.string().min(32).required(),
  ALLOW_PLATFORM_FALLBACK: Joi.boolean().required(),
  GEMINI_API_BASE_URL: Joi.string().uri().required(),
  OPENAI_API_BASE_URL: Joi.string().uri().required(),
  ANTHROPIC_API_BASE_URL: Joi.string().uri().required(),
  GROQ_API_BASE_URL: Joi.string().uri().required(),
  OPENROUTER_API_BASE_URL: Joi.string().uri().required(),
  OPENROUTER_AUTH_URL: Joi.string().uri().required(),
}).unknown(true);

const { error, value: envVars } = envSchema.validate(process.env, { abortEarly: false });

if (error) {
  console.error('❌ Invalid environment variables configuration:');
  console.error(error.message);
  process.exit(1);
}

export const env = {
  NODE_ENV: envVars.NODE_ENV as 'development' | 'production' | 'test',
  PORT: envVars.PORT as number,
  DATABASE_URL: envVars.DATABASE_URL as string,
  GEMINI_API_KEY: envVars.GEMINI_API_KEY as string,
  GEMINI_MODEL: envVars.GEMINI_MODEL as string,
  GEMINI_EMBEDDING_MODEL: envVars.GEMINI_EMBEDDING_MODEL as string,
  UPLOAD_PATH: envVars.UPLOAD_PATH as string,
  MAX_UPLOAD_SIZE: envVars.MAX_UPLOAD_SIZE as number,
  CHUNK_SIZE: envVars.CHUNK_SIZE as number,
  CHUNK_OVERLAP: envVars.CHUNK_OVERLAP as number,
  TOP_K_RESULTS: envVars.TOP_K_RESULTS as number,
  MIN_SIMILARITY_THRESHOLD: envVars.MIN_SIMILARITY_THRESHOLD as number,
  JWT_SECRET: envVars.JWT_SECRET as string,
  JWT_EXPIRES_IN: envVars.JWT_EXPIRES_IN as string,
  CORS_ORIGINS: envVars.CORS_ORIGINS as string,
  FRONTEND_APP_URL: envVars.FRONTEND_APP_URL as string,
  AI_KEY_ENCRYPTION_SECRET: envVars.AI_KEY_ENCRYPTION_SECRET as string,
  WIDGET_KEY_ENCRYPTION_SECRET: envVars.WIDGET_KEY_ENCRYPTION_SECRET as string,
  ALLOW_PLATFORM_FALLBACK: Boolean(envVars.ALLOW_PLATFORM_FALLBACK),
  GEMINI_API_BASE_URL: String(envVars.GEMINI_API_BASE_URL).replace(/\/+$/, ''),
  OPENAI_API_BASE_URL: String(envVars.OPENAI_API_BASE_URL).replace(/\/+$/, ''),
  ANTHROPIC_API_BASE_URL: String(envVars.ANTHROPIC_API_BASE_URL).replace(/\/+$/, ''),
  GROQ_API_BASE_URL: String(envVars.GROQ_API_BASE_URL).replace(/\/+$/, ''),
  OPENROUTER_API_BASE_URL: String(envVars.OPENROUTER_API_BASE_URL).replace(/\/+$/, ''),
  OPENROUTER_AUTH_URL: String(envVars.OPENROUTER_AUTH_URL).replace(/\/+$/, ''),
};

// Resolve upload path to an absolute path
export const UPLOAD_DIR = path.resolve(env.UPLOAD_PATH);
