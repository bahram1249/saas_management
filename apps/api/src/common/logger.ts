import type { LoggerService } from '@nestjs/common';

type Level = 'info' | 'warn' | 'error' | 'debug';

/**
 * JSON line logger for the API. Keeps logs machine-parseable and never logs
 * request bodies or secrets. Request-scoped correlation is added by the HTTP
 * request logger middleware.
 */
export class StructuredLogger implements LoggerService {
  private write(level: Level, message: unknown, context?: string, trace?: string): void {
    const entry: Record<string, unknown> = {
      timestamp: new Date().toISOString(),
      level,
      pid: process.pid,
      ...(context ? { context } : {}),
      message: message instanceof Error ? message.message : String(message),
      ...(trace ? { trace } : {}),
    };
    const line = JSON.stringify(entry);
    if (level === 'error') process.stderr.write(`${line}\n`);
    else process.stdout.write(`${line}\n`);
  }

  log(message: unknown, context?: string): void {
    this.write('info', message, context);
  }

  error(message: unknown, trace?: string, context?: string): void {
    this.write('error', message, context, trace);
  }

  warn(message: unknown, context?: string): void {
    this.write('warn', message, context);
  }

  debug(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }

  verbose(message: unknown, context?: string): void {
    this.write('debug', message, context);
  }
}
