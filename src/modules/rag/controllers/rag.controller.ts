import { Request, Response, NextFunction } from 'express';
import { SuccessMessages } from '@/common/constants/app-messages';
import { streamSSEResponse } from '@/common/utils/sse-stream';
import ragService from '@/modules/rag/services/rag.service';

/**
 * Queries a single document using similarity search and RAG engine.
 * Enforces ownership — only the document's owner can query it.
 */
async function queryDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { id } = req.params;
    const { question, stream } = req.body;
    const userId = req.user!.id;

    if (stream === true) {
      await streamSSEResponse(req, res, next, (signal) =>
        ragService.queryDocumentStream(id, userId, question, signal),
      );
      return;
    }

    const response = await ragService.queryDocument(id, userId, question);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.queryProcessed,
      data: response,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Queries across ALL documents belonging to the authenticated user.
 */
async function queryUserDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { question, stream } = req.body;

    if (stream === true) {
      await streamSSEResponse(req, res, next, (signal) =>
        ragService.queryUserDocumentsStream(userId, question, undefined, signal),
      );
      return;
    }

    const response = await ragService.queryUserDocuments(userId, question);

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.queryProcessed,
      data: response,
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Retrieves paginated Q&A query history for the authenticated user.
 */
async function getQueryHistory(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.id;
    const { document_id, page, limit } = req.query;

    const response = await ragService.getQueryHistory(userId, {
      document_id: document_id ? String(document_id) : undefined,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.historyRetrieved,
      data: response,
    });
  } catch (error) {
    next(error);
  }
}

export default {
  queryDocument,
  queryUserDocuments,
  getQueryHistory,
};
