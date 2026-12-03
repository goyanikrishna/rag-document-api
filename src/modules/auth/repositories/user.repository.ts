import { User } from '@prisma/client';
import httpStatus from 'http-status';
import { logger } from '@/config/logger';
import { prisma } from '@/database/client';
import APIError from '@/common/errors/api-error';
import { ErrMessages } from '@/common/constants/app-messages';
import { ErrorCodes } from '@/common/constants/error-codes';
import { generateEncryptedWidgetKey } from '@/common/utils/widget-key';
import { ICreateUserInput } from '@/modules/auth/interfaces/auth.interface';

async function findByEmail(email: string): Promise<User | null> {
  try {
    return await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
    });
  } catch (error: any) {
    logger.error(`Database Error finding user by email: ${error.message}`);
    throw new APIError(
      `Failed to fetch user: ${error.message}`,
      httpStatus.INTERNAL_SERVER_ERROR as number,
      false,
    );
  }
}

async function findById(id: string): Promise<User | null> {
  try {
    return await prisma.user.findUnique({
      where: { id },
    });
  } catch (error: any) {
    logger.error(`Database Error finding user by id: ${error.message}`);
    throw new APIError(
      `Failed to fetch user: ${error.message}`,
      httpStatus.INTERNAL_SERVER_ERROR as number,
      false,
    );
  }
}

async function create(data: ICreateUserInput): Promise<User> {
  try {
    const created = await prisma.user.create({
      data: {
        name: data.name,
        email: data.email.toLowerCase(),
        password: data.passwordHash,
      },
    });
    const widgetKey = generateEncryptedWidgetKey(created.id);
    return await prisma.user.update({
      where: { id: created.id },
      data: { widgetKey },
    });
  } catch (error: any) {
    if (error?.code === 'P2002') {
      throw new APIError(
        ErrMessages.emailAlreadyExists,
        httpStatus.CONFLICT as number,
        true,
        ErrorCodes.EMAIL_ALREADY_EXISTS,
      );
    }
    logger.error(`Database Error creating user: ${error.message}`);
    throw new APIError(
      `Failed to create user: ${error.message}`,
      httpStatus.INTERNAL_SERVER_ERROR as number,
      false,
    );
  }
}

async function findByWidgetKey(widgetKey: string): Promise<User | null> {
  try {
    return await prisma.user.findUnique({
      where: { widgetKey },
    });
  } catch (error: any) {
    logger.error(`Database Error finding user by widgetKey: ${error.message}`);
    throw new APIError(
      `Failed to fetch widget configuration: ${error.message}`,
      httpStatus.INTERNAL_SERVER_ERROR as number,
      false,
    );
  }
}

async function updateWidgetSettings(
  userId: string,
  data: {
    widgetKey?: string;
    widgetEnabled?: boolean;
    widgetTitle?: string;
    welcomeMessage?: string;
    primaryColor?: string;
    allowedOrigins?: string[];
  },
): Promise<User> {
  try {
    return await prisma.user.update({
      where: { id: userId },
      data,
    });
  } catch (error: any) {
    logger.error(`Database Error updating widget settings: ${error.message}`);
    throw new APIError(
      `Failed to update widget settings: ${error.message}`,
      httpStatus.INTERNAL_SERVER_ERROR as number,
      false,
    );
  }
}

export default {
  findByEmail,
  findById,
  findByWidgetKey,
  create,
  updateWidgetSettings,
};
