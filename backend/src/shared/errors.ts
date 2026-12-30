import type { NextFunction, Request, Response } from 'express';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    public messageBn: string,
    public messageEn: string,
  ) {
    super(messageEn);
    this.name = 'AppError';
  }
}

export function sendError(
  res: Response,
  statusCode: number,
  code: string,
  messageBn: string,
  messageEn: string,
) {
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message_bn: messageBn,
      message_en: messageEn,
    },
  });
}

export function notImplemented(endpoint: string) {
  return (_req: Request, res: Response) => {
    sendError(
      res,
      501,
      'NOT_IMPLEMENTED',
      `এই এন্ডপয়েন্ট এখনো তৈরি হয়নি: ${endpoint}`,
      `Endpoint not implemented yet: ${endpoint}`,
    );
  };
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  if (err instanceof AppError) {
    return sendError(res, err.statusCode, err.code, err.messageBn, err.messageEn);
  }
  console.error('Unhandled error:', err instanceof Error ? err.message : 'unknown');
  return sendError(
    res,
    500,
    'INTERNAL_ERROR',
    'সার্ভারে একটি সমস্যা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।',
    'Internal server error. Please try again later.',
  );
}
