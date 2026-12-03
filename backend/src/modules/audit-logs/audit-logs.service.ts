import { Inject, Injectable } from "@nestjs/common";
import type { AuditAction, AuditEntityType } from "@spectrace/shared";
import { uuidv7 } from "uuidv7";
import { DRIZZLE_DB, type DbOrTx, type DrizzleDatabase } from "../../database/database.module.js";
import { type AuditDiffJson, auditLogs } from "../../database/schema/index.js";

export interface RecordAuditInput {
  projectId?: string | null;
  actorId?: string | null;
  entityType: AuditEntityType;
  entityId: string;
  entityCode?: string | null;
  action: AuditAction;
  diffJson?: AuditDiffJson;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditLogsService {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async record(tx: DbOrTx | undefined, input: RecordAuditInput): Promise<void> {
    const executor = tx ?? this.db;
    await executor.insert(auditLogs).values({
      id: uuidv7(),
      projectId: input.projectId ?? null,
      actorId: input.actorId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      entityCode: input.entityCode ?? null,
      action: input.action,
      diffJson: input.diffJson ?? {},
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    });
  }
}
