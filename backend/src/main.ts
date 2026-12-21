import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });
  app.setGlobalPrefix('api/v1');
  // Validate every DTO (body and query) and strip unknown fields.
  // whitelist without forbidNonWhitelisted: extra fields are ignored, not rejected.
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  const port = process.env.PORT ?? 3000;
  await app.listen(port);
  new Logger('Bootstrap').log(`Backend NestJS running on http://localhost:${port}/api/v1`);
}

bootstrap().catch((err: unknown) => {
  new Logger('Bootstrap').error('Failed to start the backend', err);
  process.exit(1);
});
