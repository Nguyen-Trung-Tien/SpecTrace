import { Controller, Get, HttpStatus, Inject, Res } from "@nestjs/common";
import { ApiOperation, ApiResponse, ApiTags } from "@nestjs/swagger";
import type { HealthCheckResponse } from "@spectrace/shared";
import type { FastifyReply } from "fastify";
import type { Pool } from "pg";
import { Public } from "../common/decorators/public.decorator.js";
import { PG_POOL } from "../database/database.module.js";
import { Public } from "../common/decorators/public.decorator.js";

const HEALTH_CHECK_TIMEOUT_MS = 1_000;

@ApiTags("Health")
@Public()
@Controller("api/health")
export class HealthController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Get()
  @ApiOperation({ summary: "Check API and PostgreSQL database health" })
  @ApiResponse({ status: 200, description: "Service and database are healthy" })
  @ApiResponse({ status: 503, description: "Database is unreachable" })
  async check(@Res() reply: FastifyReply): Promise<FastifyReply> {
    const timestamp = new Date().toISOString();

    try {
      await Promise.race([
        this.pool.query("SELECT 1"),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error("Health check DB timeout")), HEALTH_CHECK_TIMEOUT_MS);
        }),
      ]);

      const body: HealthCheckResponse = {
        status: "ok",
        database: "up",
        timestamp,
      };
      return reply.status(HttpStatus.OK).send(body);
    } catch {
      const body: HealthCheckResponse = {
        status: "error",
        database: "down",
        timestamp,
      };
      return reply.status(HttpStatus.SERVICE_UNAVAILABLE).send(body);
    }
  }
}
