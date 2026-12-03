import './load-env.js';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureApp } from './app.setup.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  configureApp(app);

  // Sin CORS a propósito: a la API solo la llaman servidores (la web y el programador
  // de recordatorios), nunca un navegador.

  // PORT: Vercel asigna el puerto con una variable de entorno.
  await app.listen(process.env.PORT || 3000);
}
void bootstrap();
