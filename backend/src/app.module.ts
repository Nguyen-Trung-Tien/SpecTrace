import { randomUUID } from "node:crypto";
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { LoggerModule } from "nestjs-pino";
import { type BackendEnv, validateEnv } from "./config/env.schema.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthController } from "./health/health.controller.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService<BackendEnv, true>) => {
        const nodeEnv = configService.get("NODE_ENV", { infer: true });
        const logLevel = configService.get("LOG_LEVEL", { infer: true });

        return {
          pinoHttp: {
            level: logLevel,
            genReqId: (req) => {
              const incoming = req.headers["x-request-id"];
              if (typeof incoming === "string" && incoming.trim().length > 0) {
                return incoming.trim();
              }
              return randomUUID();
            },
            customProps: (req) => ({
              requestId: req.id,
            }),
            redact: {
              paths: [
                "req.headers.authorization",
                "req.headers.cookie",
                'res.headers["set-cookie"]',
                "*.password",
                "*.passwordHash",
                "*.accessToken",
                "*.refreshToken",
                "*.tokenHash",
              ],
              censor: "[REDACTED]",
            },
            transport:
              nodeEnv === "development"
                ? {
                    target: "pino-pretty",
                    options: {
                      colorize: true,
                      singleLine: true,
                    },
                  }
                : undefined,
          },
        };
      },
    }),
    DatabaseModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
