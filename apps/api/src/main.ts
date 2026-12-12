import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './bootstrap';
import { StructuredLogger } from './common/logger';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(new StructuredLogger());
  const config = app.get(ConfigService);
  configureApp(app, config);
  app.enableShutdownHooks();

  const port = config.get<number>('API_PORT') ?? 4000;
  await app.listen(port, '0.0.0.0');
  Logger.log(`AbarHost API listening on http://localhost:${port}/api`, 'Bootstrap');
}

void bootstrap();
