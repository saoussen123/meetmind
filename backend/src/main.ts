import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Autorise le frontend (port 3000) à appeler le backend
  app.enableCors({ origin: 'http://localhost:3000' });

  await app.listen(process.env.PORT ?? 4000);
}
bootstrap();