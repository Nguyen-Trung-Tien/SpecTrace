import { Injectable } from "@nestjs/common";
import { type CounterEntityType, formatEntityCode } from "@spectrace/shared";
import { sql } from "drizzle-orm";
import type { DbOrTx } from "../../database/database.module.js";
import { projectCounters } from "../../database/schema/index.js";

@Injectable()
export class CountersService {
  /**
   * Atomically increments and returns the next human-readable entity code
   * (e.g. SPC-REQ-001) inside the caller's PostgreSQL transaction.
   */
  async nextCode(
    tx: DbOrTx,
    projectId: string,
    projectKey: string,
    entityType: CounterEntityType,
  ): Promise<string> {
    const [counter] = await tx
      .insert(projectCounters)
      .values({
        projectId,
        entityType,
        lastValue: 1,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: [projectCounters.projectId, projectCounters.entityType],
        set: {
          lastValue: sql`${projectCounters.lastValue} + 1`,
          updatedAt: new Date(),
        },
      })
      .returning({ lastValue: projectCounters.lastValue });

    if (!counter) {
      throw new Error(`Failed to increment counter for ${projectId}/${entityType}`);
    }

    return formatEntityCode(projectKey, entityType, counter.lastValue);
  }
}
