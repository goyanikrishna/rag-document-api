import { Request, Response, NextFunction } from 'express';
import { env } from '@/config/env';
import { SuccessMessages } from '@/common/constants/app-messages';
import { AIProvider } from '@/common/enums/ai-config.enum';
import aiConfigService from '../services/ai-config.service';
import aiOAuthService from '../services/ai-oauth.service';

async function getConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await aiConfigService.getConfig(req.user!.id);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiConfigRetrieved,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function getModels(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const provider = (req.query.provider as AIProvider) || AIProvider.GEMINI;
    const data = await aiConfigService.getModels(req.user!.id, provider);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiModelsRetrieved,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function updateConfig(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await aiConfigService.upsertConfig(req.user!.id, req.body, req.ip);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiConfigUpdated,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function deleteKey(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await aiConfigService.deleteKey(req.user!.id, req.ip);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiConfigDeleted,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function reindexDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await aiConfigService.reindexDocuments(req.user!.id, req.ip);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.documentsReindexed,
      data,
    });
  } catch (error) {
    next(error);
  }
}

async function getUsageSummary(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const data = await aiConfigService.getUsageSummary(req.user!.id);
    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiUsageRetrieved,
      data,
    });
  } catch (error) {
    next(error);
  }
}

function resolveFeOrigin(): string {
  return env.FRONTEND_APP_URL.replace(/\/+$/, '');
}

async function getOpenRouterAuthorizeUrl(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const protoHeader = req.headers['x-forwarded-proto'];
    const protocol =
      typeof protoHeader === 'string' ? protoHeader.split(',')[0].trim() : req.protocol;
    const backendOrigin = `${protocol}://${req.get('host')}`;
    const feOrigin = resolveFeOrigin();

    const authorizeUrl = aiOAuthService.createOpenRouterAuthorizeUrl(
      req.user!.id,
      backendOrigin,
      feOrigin,
    );

    res.status(200).json({
      success: true,
      status: 200,
      message: SuccessMessages.aiConfigRetrieved,
      data: { authorize_url: authorizeUrl },
    });
  } catch (error) {
    next(error);
  }
}

async function openRouterCallback(req: Request, res: Response): Promise<void> {
  const fallbackFe = resolveFeOrigin();
  try {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    if (!code || !state) {
      res.redirect(302, `${fallbackFe}/ai-settings?oauth=error`);
      return;
    }
    const { redirectUrl } = await aiOAuthService.handleOpenRouterCallback(code, state, req.ip);
    res.redirect(302, redirectUrl);
  } catch {
    res.redirect(302, `${fallbackFe}/ai-settings?oauth=error`);
  }
}

export default {
  getConfig,
  getModels,
  updateConfig,
  deleteKey,
  reindexDocuments,
  getUsageSummary,
  getOpenRouterAuthorizeUrl,
  openRouterCallback,
};
