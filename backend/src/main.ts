import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { CorsIoAdapter } from './common/adapters/cors-io.adapter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const frontendUrl = process.env.FRONTEND_URL ?? 'http://localhost:3000';

  // Autorise le frontend (port 3000) à appeler le backend (HTTP et WebSocket)
  app.enableCors({ origin: frontendUrl });
  app.useWebSocketAdapter(new CorsIoAdapter(app, frontendUrl));

  // Validates every DTO and strips properties that are not declared in it
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  await app.listen(process.env.PORT ?? 4000);
}
void bootstrap();
