import { Request, Response, NextFunction } from 'express';
import { SuccessMessages } from '@/common/constants/app-messages';
import aiConfigService from '../services/ai-config.service';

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

export default {
  getConfig,
  updateConfig,
  deleteKey,
};
