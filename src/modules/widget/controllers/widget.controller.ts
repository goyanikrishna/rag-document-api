import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { ErrMessages, SuccessMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import widgetService from '@/modules/widget/services/widget.service';
import { getWidgetScript } from '@/modules/widget/script/widget-script';
import { IQueryResponse } from '@/modules/rag/interfaces/rag.interface';
import { IPublicWidgetSource } from '@/modules/widget/interfaces/widget.interface';

const CACHED_WIDGET_SCRIPT = getWidgetScript();
const CACHED_WIDGET_ETAG = `"${crypto.createHash('sha256').update(CACHED_WIDGET_SCRIPT).digest('hex').slice(0, 16)}"`;

function sanitizePublicSources(sources: IQueryResponse['sources']): IPublicWidgetSource[] {
  const seen = new Set<string>();
  const sanitized: IPublicWidgetSource[] = [];
  for (const s of sources || []) {
    const docName = s.document_name || 'Document';
    const key = `${docName}:${s.page_number ?? ''}`;
    if (!seen.has(key)) {
      seen.add(key);
      sanitized.push({
        document_name: docName,
        page_number: s.page_number ?? null,
      });
    }
  }
  return sanitized;
}

function resolveBaseUrl(req: Request): string {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const protocol =
    typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : req.protocol;
  const host = req.get('host');
  return `${protocol}://${host}`;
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
    const { widgetKey } = req.params;
    const requestOrigin = resolveRequestOrigin(req);
    const data = await widgetService.getPublicConfig(widgetKey, requestOrigin);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.widgetConfigRetrieved,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function queryPublicWidget(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { widgetKey } = req.params;
    const { question, stream } = req.body;
    const requestOrigin = resolveRequestOrigin(req);

    if (stream === true) {
      try {
        const { stream: textStream, sources } = await widgetService.queryPublicWidgetStream(
          widgetKey,
          question,
          requestOrigin,
        );

        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        let clientDisconnected = false;
        req.on('close', () => {
          clientDisconnected = true;
        });

        res.write(
          `event: metadata\ndata: ${JSON.stringify({ sources: sanitizePublicSources(sources) })}\n\n`,
        );

        for await (const chunk of textStream) {
          if (clientDisconnected) break;
          res.write(`event: content\ndata: ${JSON.stringify({ text: chunk })}\n\n`);
        }

        if (!clientDisconnected) {
          res.write(`event: done\ndata: [DONE]\n\n`);
        }
      } catch (streamError: unknown) {
        if (!res.headersSent) {
          return next(streamError);
        }
        const err = streamError as { message?: string; errorCode?: string };
        res.write(
          `event: error\ndata: ${JSON.stringify({
            message: err.message || ErrMessages.streamProcessingError,
            error_code: err.errorCode || ErrorCodes.TOO_MANY_REQUESTS,
          })}\n\n`,
        );
      } finally {
        if (res.headersSent) {
          res.end();
        }
      }
      return;
    }

    const response = await widgetService.queryPublicWidget(widgetKey, question, requestOrigin);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.queryProcessed,
      data: {
        answer: response.answer,
        sources: sanitizePublicSources(response.sources),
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
