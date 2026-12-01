import 'reflect-metadata';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { DEFAULT_API_PREFIX } from '@ementaris/config';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/prisma-exception.filter';
import { createRateLimitMiddleware } from './common/rate-limit.middleware';
import { isSwaggerEnabled, isTrustProxyEnabled } from './common/runtime-config';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  if (isTrustProxyEnabled()) {
    app.set('trust proxy', 1);
  }

  app.use(helmet());
  app.use(createRateLimitMiddleware());

  const rawCors = process.env.CORS_ORIGINS || process.env.CORS_ORIGIN;
  const configuredOrigins = rawCors
    ? rawCors
        .split(',')
        .map((origin) => origin.trim())
        .filter((origin) => origin.length > 0 && origin !== '*')
    : ['https://ementaris.vercel.app', 'https://ementaris-seven.vercel.app', 'http://localhost:5173'];

  app.enableCors({
    origin: (requestOrigin, callback) => {
      // Allow non-browser requests (e.g. mobile apps, curl, server-to-server)
      if (!requestOrigin) {
        callback(null, true);
        return;
      }
      const isAllowed =
        configuredOrigins.includes(requestOrigin) ||
        /^https:\/\/.*\.vercel\.app$/.test(requestOrigin) ||
        /^http:\/\/localhost(:\d+)?$/.test(requestOrigin) ||
        /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(requestOrigin);

      if (isAllowed) {
        callback(null, true);
      } else {
        callback(new Error(`Origem CORS não permitida: ${requestOrigin}`), false);
      }
    },
    credentials: true,
  });

  const apiPrefix = process.env.API_PREFIX || DEFAULT_API_PREFIX;
  app.setGlobalPrefix(apiPrefix);

  app.useGlobalFilters(new PrismaExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  if (isSwaggerEnabled()) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Ementaris API')
      .setDescription(
        'API pública e institucional da Plataforma Ementaris (Cloud Central e Self-Hosted).',
      )
      .setVersion(process.env.APP_VERSION || '0.1.0')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('api/docs', app, document);
  }

  const port = Number(process.env.API_PORT || process.env.PORT || 3001);
  await app.listen(port, '0.0.0.0');
  console.log(`Ementaris API listening on http://0.0.0.0:${port}/${apiPrefix}`);
}

void bootstrap();
