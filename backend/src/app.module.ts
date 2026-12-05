import { randomUUID } from "node:crypto";
import { Module } from "@nestjs/common";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { LoggerModule } from "nestjs-pino";
import { ZodValidationPipe } from "nestjs-zod";
import { AllExceptionsFilter } from "./common/filters/all-exceptions.filter.js";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor.js";
import { type BackendEnv, validateEnv } from "./config/env.schema.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthController } from "./health/health.controller.js";
import { AuditLogsModule } from "./modules/audit-logs/audit-logs.module.js";
import { AuthModule } from "./modules/auth/auth.module.js";
import { JwtAuthGuard } from "./modules/auth/guards/jwt-auth.guard.js";
import { BugsModule } from "./modules/bugs/bugs.module.js";
import { CountersModule } from "./modules/counters/counters.module.js";
import { NotificationsModule } from "./modules/notifications/notifications.module.js";
import { ProjectsModule } from "./modules/projects/projects.module.js";
import { RequirementsModule } from "./modules/requirements/requirements.module.js";
import { SearchModule } from "./modules/search/search.module.js";
import { TestCasesModule } from "./modules/test-cases/test-cases.module.js";
import { TestRunsModule } from "./modules/test-runs/test-runs.module.js";
import { TraceabilityModule } from "./modules/traceability/traceability.module.js";
import { UsersModule } from "./modules/users/users.module.js";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
    }),
    ThrottlerModule.forRoot({
      throttlers: [
        {
          name: "default",
          ttl: 60_000,
          limit: 100,
        },
      ],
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
    AuditLogsModule,
    CountersModule,
    AuthModule,
    ProjectsModule,
    NotificationsModule,
    RequirementsModule,
    TestCasesModule,
    TestRunsModule,
    BugsModule,
    TraceabilityModule,
    SearchModule,
    UsersModule,
  ],
  controllers: [HealthController],
  providers: [
    {
      provide: APP_PIPE,
      useClass: ZodValidationPipe,
    },
    {
      provide: APP_INTERCEPTOR,
      useClass: TransformInterceptor,
    },
    {
      provide: APP_FILTER,
      useClass: AllExceptionsFilter,
    },
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
