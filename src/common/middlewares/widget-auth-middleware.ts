import { Request, Response, NextFunction } from 'express';
import httpStatus from 'http-status';
import APIError from '@/common/errors/api-error';
import { ErrorCodes } from '@/common/constants/error-codes';
import { ErrMessages } from '@/common/constants/app-messages';
import widgetService from '@/modules/widget/services/widget.service';

export interface IWidgetTenantContext {
  adminUserId: string;
  widgetKey: string;
  widgetEnabled: boolean;
  widgetTitle: string;
  welcomeMessage: string;
  primaryColor: string;
}

declare global {
  namespace Express {
    interface Request {
      widgetTenant?: IWidgetTenantContext;
    }
  }
}

function resolveRequestOrigin(req: Request): string | undefined {
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin.length > 0) {
    return origin;
  }
  const referer = req.headers.referer;
  if (typeof referer === 'string' && referer.length > 0) {
    try {
      return new URL(referer).origin;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Middleware for Public Widget User Instance routes.
 * Validates encrypted widgetKey, active status, and allowed_origins BEFORE any handler runs.
 */
export async function authenticatePublicWidget(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const { widgetKey } = req.params;
    if (!widgetKey) {
      throw new APIError(
        ErrMessages.widgetNotFound,
        httpStatus.NOT_FOUND as number,
        true,
        ErrorCodes.WIDGET_NOT_FOUND,
      );
    }

    const requestOrigin = resolveRequestOrigin(req);
    const user = await widgetService.resolveActiveWidgetUser(widgetKey, requestOrigin);

    req.widgetTenant = {
      adminUserId: user.id,
      widgetKey,
      widgetEnabled: user.widgetEnabled,
      widgetTitle: user.widgetTitle,
      welcomeMessage: user.welcomeMessage,
      primaryColor: user.primaryColor,
    };

    return next();
  } catch (error: unknown) {
    return next(error);
  }
}
