import fastifyCookie from "@fastify/cookie";
import fastifyCors from "@fastify/cors";
import fastifyHelmet from "@fastify/helmet";
import { RequestMethod } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter, type NestFastifyApplication } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { Logger } from "nestjs-pino";
import { patchNestJsSwagger } from "nestjs-zod";
import { AppModule } from "./app.module.js";
import type { BackendEnv } from "./config/env.schema.js";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, new FastifyAdapter(), {
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  const configService = app.get(ConfigService<BackendEnv, true>);
  const nodeEnv = configService.get("NODE_ENV", { infer: true });
  const port = configService.get("PORT", { infer: true });
  const apiPrefix = configService.get("API_PREFIX", { infer: true });
  const corsOriginsRaw = configService.get("CORS_ORIGINS", { infer: true });

  const allowedOrigins = corsOriginsRaw
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);

  await app.register(fastifyCookie);

  await app.register(fastifyHelmet, {
    contentSecurityPolicy: nodeEnv === "production" ? undefined : false,
  });

  await app.register(fastifyCors, {
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-request-id"],
    exposedHeaders: ["x-request-id"],
  });

  const fastifyInstance = app.getHttpAdapter().getInstance();
  fastifyInstance.addHook("onSend", async (request, reply, payload) => {
    if (request.id) {
      reply.header("x-request-id", String(request.id));
    }
    return payload;
  });

  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: "api/health", method: RequestMethod.GET },
      { path: "api/docs", method: RequestMethod.GET },
    ],
  });

  if (nodeEnv !== "production") {
    try {
      patchNestJsSwagger();
    } catch {
      // @nestjs/swagger v11+ restricts subpath exports in Node 22+
    }
    const swaggerConfig = new DocumentBuilder()
      .setTitle("SpecTrace API")
      .setDescription("B2B SaaS End-to-End Test Lifecycle & Traceability Platform API")
      .setVersion("0.1.0")
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("api/docs", app, document);
  }

  await app.listen(port, "0.0.0.0");
}

void bootstrap();
