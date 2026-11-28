import { Request, Response, NextFunction } from 'express';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';

export interface ISSEStreamResult<TSource> {
  stream: AsyncGenerator<string, void, unknown>;
  sources: TSource[];
}

/**
 * Shared Server-Sent Events (SSE) streaming helper for RAG & Widget controllers.
 * Handles headers, client disconnect, chunk emission, and safe error framing.
 */
export async function streamSSEResponse<TSource>(
  req: Request,
  res: Response,
  next: NextFunction,
  streamFactory: () => Promise<ISSEStreamResult<TSource>>,
): Promise<void> {
  try {
    const { stream: textStream, sources } = await streamFactory();

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let clientDisconnected = false;
    req.on('close', () => {
      clientDisconnected = true;
    });

    res.write(`event: metadata\ndata: ${JSON.stringify({ sources })}\n\n`);

    for await (const chunk of textStream) {
      if (clientDisconnected) {
        await textStream.return?.(undefined);
        break;
      }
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
}
