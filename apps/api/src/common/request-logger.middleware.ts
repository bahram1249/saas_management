import type { NextFunction, Request, Response } from 'express';

export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const start = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - start) / 1_000_000;
    const entry = {
      timestamp: new Date().toISOString(),
      level: 'info',
      type: 'http_request',
      requestId: req.requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 10) / 10,
      ip: req.ip,
      userAgent: req.header('user-agent')?.slice(0, 200),
    };
    process.stdout.write(`${JSON.stringify(entry)}\n`);
  });
  next();
}
