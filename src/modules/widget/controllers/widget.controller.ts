import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { SuccessMessages } from '@/common/constants/app-messages';
import { resolveBaseUrl } from '@/common/utils/request-url';
import { streamSSEResponse } from '@/common/utils/sse-stream';
import widgetService from '@/modules/widget/services/widget.service';
import { getWidgetScript } from '@/modules/widget/script/widget-script';

const CACHED_WIDGET_SCRIPT = getWidgetScript();
const CACHED_WIDGET_ETAG = `"${crypto.createHash('sha256').update(CACHED_WIDGET_SCRIPT).digest('hex').slice(0, 16)}"`;

async function getSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const baseUrl = resolveBaseUrl(req);
    const data = await widgetService.getSettings(userId, baseUrl);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.widgetSettingsRetrieved,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function updateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const baseUrl = resolveBaseUrl(req);
    const data = await widgetService.updateSettings(userId, req.body, baseUrl);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.widgetSettingsUpdated,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function rotateKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const baseUrl = resolveBaseUrl(req);
    const data = await widgetService.rotateKey(userId, baseUrl);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.widgetKeyRotated,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function getPublicConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const tenant = req.widgetTenant!;
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.widgetConfigRetrieved,
      data: {
        widget_enabled: tenant.widgetEnabled,
        widget_title: tenant.widgetTitle,
        welcome_message: tenant.welcomeMessage,
        primary_color: tenant.primaryColor,
      },
    });
  } catch (error) {
    next(error);
  }
}

async function queryPublicWidget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const adminUserId = req.widgetTenant!.adminUserId;
    const { question, stream } = req.body;

    if (stream === true) {
      await streamSSEResponse(req, res, next, async (signal) => {
        const result = await widgetService.queryPublicWidgetStream(adminUserId, question, signal);
        return {
          stream: result.stream,
          sources: [],
        };
      });
      return;
    }

    const response = await widgetService.queryPublicWidget(adminUserId, question);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.queryProcessed,
      data: {
        answer: response.answer,
      },
    });
  } catch (error) {
    next(error);
  }
}

function serveWidgetScript(req: Request, res: Response): void {
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=60');
  res.setHeader('ETag', CACHED_WIDGET_ETAG);

  if (req.headers['if-none-match'] === CACHED_WIDGET_ETAG) {
    res.status(304).end();
    return;
  }

  res.status(200).send(CACHED_WIDGET_SCRIPT);
}

export default {
  getSettings,
  updateSettings,
  rotateKey,
  getPublicConfig,
  queryPublicWidget,
  serveWidgetScript,
};
