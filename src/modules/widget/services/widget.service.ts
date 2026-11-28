import { User } from '@prisma/client';
import httpStatus from 'http-status';
import APIError from '@/common/errors/api-error';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import { QuerySource } from '@/common/enums/ai-config.enum';
import { generateEncryptedWidgetKey, verifyEncryptedWidgetKey } from '@/common/utils/widget-key';
import { TTLCache } from '@/common/utils/ttl-cache';
import userRepository from '@/modules/auth/repositories/user.repository';
import ragService from '@/modules/rag/services/rag.service';
import { IQueryResponse } from '@/modules/rag/interfaces/rag.interface';
import {
  IPublicWidgetConfigResponse,
  IUpdateWidgetSettingsInput,
  IWidgetSettingsResponse,
  IWidgetStreamResponse,
} from '@/modules/widget/interfaces/widget.interface';

async function ensureUserWithWidgetKey(userId: string): Promise<User> {
  const user = await userRepository.findById(userId);
  if (!user) {
    throw new APIError(
      ErrMessages.userNotFound,
      httpStatus.NOT_FOUND as number,
      true,
      ErrorCodes.USER_NOT_FOUND,
    );
  }

  if (!user.widgetKey) {
    const widgetKey = generateEncryptedWidgetKey(user.id);
    return await userRepository.updateWidgetSettings(user.id, { widgetKey });
  }

  return user;
}

function buildEmbedScript(baseUrl: string, widgetKey: string): string {
  return `<script src="${baseUrl}/widget.js" data-widget-key="${widgetKey}" defer></script>`;
}

function formatSettingsResponse(user: User, baseUrl: string): IWidgetSettingsResponse {
  const widgetKey = user.widgetKey!;
  return {
    widget_key: widgetKey,
    widget_enabled: user.widgetEnabled,
    widget_title: user.widgetTitle,
    welcome_message: user.welcomeMessage,
    primary_color: user.primaryColor,
    allowed_origins: user.allowedOrigins,
    embed_script: buildEmbedScript(baseUrl, widgetKey),
  };
}

const widgetUserCache = new TTLCache<string, User>(60 * 1000, 500);

function validateOriginAllowed(allowedOrigins: string[], requestOrigin?: string): void {
  if (!allowedOrigins || allowedOrigins.length === 0) {
    return;
  }

  if (allowedOrigins.includes('*')) {
    return;
  }

  // Strict enforcement: when allowlist is configured, missing Origin/Referer must be rejected
  if (!requestOrigin) {
    throw new APIError(
      ErrMessages.widgetOriginForbidden,
      httpStatus.FORBIDDEN as number,
      true,
      ErrorCodes.ORIGIN_NOT_ALLOWED,
    );
  }

  const normalizedRequestOrigin = requestOrigin.replace(/\/+$/, '').toLowerCase();
  const isAllowed = allowedOrigins.some(
    (origin) => origin.trim().replace(/\/+$/, '').toLowerCase() === normalizedRequestOrigin,
  );

  if (!isAllowed) {
    throw new APIError(
      ErrMessages.widgetOriginForbidden,
      httpStatus.FORBIDDEN as number,
      true,
      ErrorCodes.ORIGIN_NOT_ALLOWED,
    );
  }
}

async function resolveActiveWidgetUser(widgetKey: string, requestOrigin?: string): Promise<User> {
  let user = widgetUserCache.get(widgetKey);
  if (!user) {
    const found = await userRepository.findByWidgetKey(widgetKey);
    if (found) {
      user = found;
      widgetUserCache.set(widgetKey, found);
    }
  }

  if (!user || !verifyEncryptedWidgetKey(widgetKey, user.id)) {
    throw new APIError(
      ErrMessages.widgetNotFound,
      httpStatus.NOT_FOUND as number,
      true,
      ErrorCodes.WIDGET_NOT_FOUND,
    );
  }

  if (!user.widgetEnabled) {
    throw new APIError(
      ErrMessages.widgetDisabled,
      httpStatus.FORBIDDEN as number,
      true,
      ErrorCodes.WIDGET_DISABLED,
    );
  }

  validateOriginAllowed(user.allowedOrigins, requestOrigin);
  return user;
}

async function getSettings(userId: string, baseUrl: string): Promise<IWidgetSettingsResponse> {
  const user = await ensureUserWithWidgetKey(userId);
  return formatSettingsResponse(user, baseUrl);
}

async function updateSettings(
  userId: string,
  input: IUpdateWidgetSettingsInput,
  baseUrl: string,
): Promise<IWidgetSettingsResponse> {
  const existing = await ensureUserWithWidgetKey(userId);
  if (existing.widgetKey) {
    widgetUserCache.delete(existing.widgetKey);
  }

  const updated = await userRepository.updateWidgetSettings(userId, {
    ...(input.widget_enabled !== undefined && { widgetEnabled: input.widget_enabled }),
    ...(input.widget_title !== undefined && { widgetTitle: input.widget_title }),
    ...(input.welcome_message !== undefined && { welcomeMessage: input.welcome_message }),
    ...(input.primary_color !== undefined && { primaryColor: input.primary_color }),
    ...(input.allowed_origins !== undefined && {
      allowedOrigins: input.allowed_origins.map((o) => o.trim()).filter(Boolean),
    }),
  });

  if (updated.widgetKey) {
    widgetUserCache.set(updated.widgetKey, updated);
  }
  return formatSettingsResponse(updated, baseUrl);
}

async function rotateKey(userId: string, baseUrl: string): Promise<IWidgetSettingsResponse> {
  const existing = await ensureUserWithWidgetKey(userId);
  if (existing.widgetKey) {
    widgetUserCache.delete(existing.widgetKey);
  }

  const newWidgetKey = generateEncryptedWidgetKey(userId);
  const updated = await userRepository.updateWidgetSettings(userId, { widgetKey: newWidgetKey });
  widgetUserCache.set(newWidgetKey, updated);
  return formatSettingsResponse(updated, baseUrl);
}

async function getPublicConfig(
  widgetKey: string,
  requestOrigin?: string,
): Promise<IPublicWidgetConfigResponse> {
  const user = await resolveActiveWidgetUser(widgetKey, requestOrigin);
  return {
    widget_enabled: user.widgetEnabled,
    widget_title: user.widgetTitle,
    welcome_message: user.welcomeMessage,
    primary_color: user.primaryColor,
  };
}

async function queryPublicWidget(
  widgetKey: string,
  question: string,
  requestOrigin?: string,
): Promise<IQueryResponse> {
  const user = await resolveActiveWidgetUser(widgetKey, requestOrigin);
  return await ragService.queryUserDocuments(user.id, question, QuerySource.WIDGET);
}

async function queryPublicWidgetStream(
  widgetKey: string,
  question: string,
  requestOrigin?: string,
): Promise<IWidgetStreamResponse> {
  const user = await resolveActiveWidgetUser(widgetKey, requestOrigin);
  return await ragService.queryUserDocumentsStream(user.id, question, QuerySource.WIDGET);
}

export default {
  getSettings,
  updateSettings,
  rotateKey,
  getPublicConfig,
  queryPublicWidget,
  queryPublicWidgetStream,
};
