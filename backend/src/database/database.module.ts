import { Global, Inject, Module, type OnModuleDestroy } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { type NodePgDatabase, drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import type { BackendEnv } from "../config/env.schema.js";
import * as schema from "./schema/index.js";

export const PG_POOL = Symbol("PG_POOL");
export const DRIZZLE_DB = Symbol("DRIZZLE_DB");

export type DrizzleDatabase = NodePgDatabase<typeof schema>;
export type DbOrTx = DrizzleDatabase | Parameters<Parameters<DrizzleDatabase["transaction"]>[0]>[0];

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [ConfigService],
      useFactory: (configService: ConfigService<BackendEnv, true>): Pool => {
        const connectionString = configService.get("DATABASE_URL", { infer: true });
        return new Pool({
          connectionString,
          max: 10,
          idleTimeoutMillis: 30_000,
          connectionTimeoutMillis: 2_000,
        });
      },
    },
    {
      provide: DRIZZLE_DB,
      inject: [PG_POOL],
      useFactory: (pool: Pool): DrizzleDatabase => {
        return drizzle(pool, { schema });
      },
    },
  ],
  exports: [PG_POOL, DRIZZLE_DB],
})
export class DatabaseModule implements OnModuleDestroy {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
