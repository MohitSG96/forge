import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { httpMetrics } from './metrics.js';
import { service } from './service.js';

/** HTTP setup shared by main.ts and the tests: metrics, validation, OpenAPI. */
export function configureApp(app: INestApplication): void {
  app.use(httpMetrics);
  app.useGlobalPipes(new StandardSchemaValidationPipe());

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle(service.name)
      .setDescription(service.description)
      .setVersion(service.version)
      .addBearerAuth()
      .build(),
  );
  SwaggerModule.setup('docs', app, document, { jsonDocumentUrl: 'openapi.json' });
}
