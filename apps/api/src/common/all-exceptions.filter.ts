import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import { AppException, ErrorDetail, ErrorCodes } from './app-exception';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { requestId?: string }>();
    const requestId = request.requestId ?? 'unknown';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code: string = ErrorCodes.INTERNAL_ERROR;
    let message = 'Unexpected error';
    let details: ErrorDetail[] | undefined;

    if (exception instanceof AppException) {
      status = exception.getStatus();
      code = exception.code;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      if (status === HttpStatus.TOO_MANY_REQUESTS) {
        code = ErrorCodes.RATE_LIMITED;
        message = 'Too many requests';
      } else if (typeof body === 'object' && body !== null) {
        const record = body as Record<string, unknown>;
        code = typeof record.code === 'string' ? record.code : ErrorCodes.VALIDATION_FAILED;
        message = typeof record.message === 'string' ? record.message : exception.message;
        if (Array.isArray(record.details)) details = record.details as ErrorDetail[];
        else if (Array.isArray(record.message)) {
          message = 'Validation failed';
          details = (record.message as string[]).map((m) => ({
            code: ErrorCodes.VALIDATION_FAILED,
            message: m,
          }));
        }
      } else {
        message = exception.message;
      }
      if (status === HttpStatus.UNAUTHORIZED) code = ErrorCodes.UNAUTHENTICATED;
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        code = ErrorCodes.CONFLICT;
        message = 'A record with these values already exists';
      } else if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        code = ErrorCodes.NOT_FOUND;
        message = 'Record not found';
      } else {
        this.logger.error(`Prisma error ${exception.code}`, exception.stack);
      }
    } else {
      const detail = exception instanceof Error ? exception.message : String(exception);
      this.logger.error(
        `Unhandled error: ${detail}`,
        exception instanceof Error ? exception.stack : undefined,
      );
    }

    if (response.headersSent) return;

    response.status(status).json({
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        requestId,
      },
    });
  }
}
