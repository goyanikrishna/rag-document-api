import { Request, Response, NextFunction } from 'express';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';

export interface ISSEStreamResult<TSource> {
  stream: AsyncGenerator<string, void, unknown>;
  sources: TSource[];
}

/**
 * Shared Server-Sent Events (SSE) streaming helper for RAG & Widget controllers.
 * Handles headers, immediate client disconnect via AbortSignal, chunk emission, and safe error framing.
 */
export async function streamSSEResponse<TSource>(
  _req: Request,
  res: Response,
  next: NextFunction,
  streamFactory: (signal: AbortSignal) => Promise<ISSEStreamResult<TSource>>,
): Promise<void> {
  let clientDisconnected = false;
  const abortController = new AbortController();

  const onClientClose = () => {
    if (!res.writableEnded) {
      clientDisconnected = true;
      abortController.abort();
    }
  };
  res.on('close', onClientClose);

  try {
    const { stream: textStream, sources } = await streamFactory(abortController.signal);

    if (clientDisconnected) {
      await textStream.return?.(undefined);
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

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
    if (clientDisconnected || abortController.signal.aborted) {
      return;
    }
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
    res.off('close', onClientClose);
    if (res.headersSent && !res.writableEnded) {
      res.end();
    }
  }
}
