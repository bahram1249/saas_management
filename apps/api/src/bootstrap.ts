import { INestApplication, ValidationError, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppException, ErrorDetail, ErrorCodes } from './common/app-exception';
import { AllExceptionsFilter } from './common/all-exceptions.filter';
import { requestIdMiddleware } from './common/request-id.middleware';
import { requestLogger } from './common/request-logger.middleware';
import { WsAdapter } from '@nestjs/platform-ws';
import { parseOrigins } from './config/env';

function flattenValidationErrors(errors: ValidationError[], parent = ''): ErrorDetail[] {
  const details: ErrorDetail[] = [];
  for (const error of errors) {
    const field = parent ? `${parent}.${error.property}` : error.property;
    if (error.constraints) {
      for (const [code, message] of Object.entries(error.constraints)) {
        details.push({ field, code, message });
      }
    }
    if (error.children?.length) details.push(...flattenValidationErrors(error.children, field));
  }
  return details;
}

export function configureApp(app: INestApplication, config: ConfigService): void {
  const api = app as INestApplication & { set: (key: string, value: unknown) => void };
  api.set('trust proxy', 1);
  app.use(requestIdMiddleware);
  app.use(requestLogger);
  app.use(cookieParser());
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.enableCors({
    origin: parseOrigins(config.get<string>('CORS_ORIGINS') ?? ''),
    credentials: true,
    methods: ['GET', 'HEAD', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id'],
  });

  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
      exceptionFactory: (errors) =>
        new AppException(
          ErrorCodes.VALIDATION_FAILED,
          'Validation failed',
          400,
          flattenValidationErrors(errors),
        ),
    }),
  );
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useWebSocketAdapter(new WsAdapter(app));

  const docsEnabled =
    config.get<boolean>('ENABLE_API_DOCS') === true ||
    config.get<string>('NODE_ENV') !== 'production';
  if (docsEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('AbarHost API')
      .setDescription('Multi-tenant hosting control plane API')
      .setVersion('0.1.0')
      .addCookieAuth(config.get<string>('SESSION_COOKIE_NAME') ?? 'abarhost_session')
      .addBearerAuth()
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document, {
      jsonDocumentUrl: 'api/openapi.json',
    });
  }
}
