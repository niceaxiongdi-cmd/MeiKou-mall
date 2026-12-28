import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  const port = Number(config.get('API_PORT', '4000'));
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid API_PORT');
  app.setGlobalPrefix('api');
  app.enableCors({ origin: config.get<string>('CORS_ORIGINS', 'http://localhost:3000,http://localhost:3001').split(',').map(s => s.trim()) });
  app.enableShutdownHooks();
  if (process.env.NODE_ENV !== 'production') {
    const spec = new DocumentBuilder().setTitle('AI Mall API').setVersion('0.1').build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, spec));
  }
  await app.listen(port, '127.0.0.1');
}
void bootstrap();
