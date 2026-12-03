import { HttpStatus, Inject, Injectable, Optional } from "@nestjs/common";
import {
  type CompareRequirementVersionsQuery,
  type CreateRequirementRequest,
  ErrorCode,
  type PaginationMeta,
  type RequirementDetail,
  type RequirementListQuery,
  type RequirementSummary,
  type RequirementVersion,
  type RequirementVersionCompare,
  type UpdateRequirementRequest,
} from "@spectrace/shared";
import { uuidv7 } from "uuidv7";
import { AppException } from "../../common/exceptions/app.exception.js";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { AuditLogsService } from "../audit-logs/audit-logs.service.js";
import type { RequestMeta } from "../auth/auth.service.js";
import { CountersService } from "../counters/counters.service.js";
import { NotificationsService } from "../notifications/notifications.service.js";
import { ProjectsRepository } from "../projects/projects.repository.js";
import { RequirementsRepository } from "./requirements.repository.js";

function sanitizeMarkdown(input: string): string {
  return input
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, "")
    .replace(/javascript:/gi, "");
}

function mapVersionRow(row: {
  id: string;
  requirementId: string;
  projectId: string;
  versionNumber: number;
  title: string;
  description: string;
  acceptanceCriteria: string | null;
  status: RequirementVersion["status"];
  changeSummary: string | null;
  changedBy: string;
  createdAt: Date;
}): RequirementVersion {
  return {
    id: row.id,
    requirementId: row.requirementId,
    projectId: row.projectId,
    versionNumber: row.versionNumber,
    title: row.title,
    description: row.description,
    acceptanceCriteria: row.acceptanceCriteria,
    status: row.status,
    changeSummary: row.changeSummary,
    changedBy: row.changedBy,
    createdAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class RequirementsService {
  constructor(
    @Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase,
    private readonly requirementsRepository: RequirementsRepository,
    private readonly projectsRepository: ProjectsRepository,
    private readonly countersService: CountersService,
    private readonly auditLogsService: AuditLogsService,
    @Optional() private readonly notificationsService?: NotificationsService,
  ) {}

  async list(
    projectId: string,
    query: RequirementListQuery,
  ): Promise<{ items: RequirementSummary[]; pagination: PaginationMeta }> {
    const { rows, countsMap, total } = await this.requirementsRepository.list(projectId, query);
    const totalPages = total === 0 ? 0 : Math.ceil(total / query.limit);

    const items: RequirementSummary[] = rows.map((row) => {
      const counts = countsMap.get(row.id) ?? { linkedTestCaseCount: 0, needsReviewCount: 0 };
      return {
        id: row.id,
        projectId: row.projectId,
        code: row.code,
        title: row.title,
        status: row.status,
        priority: row.priority,
        version: row.version,
        linkedTestCaseCount: counts.linkedTestCaseCount,
        needsReviewCount: counts.needsReviewCount,
        createdBy: row.createdBy,
        updatedBy: row.updatedBy,
        createdAt: row.createdAt.toISOString(),
        updatedAt: row.updatedAt.toISOString(),
      };
    });

    return {
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages,
        hasNextPage: query.page < totalPages,
        hasPrevPage: query.page > 1 && totalPages > 0,
      },
    };
  }

  async getById(projectId: string, reqId: string): Promise<RequirementDetail> {
    const req = await this.requirementsRepository.findById(projectId, reqId);
    if (!req) {
      throw new AppException(
        ErrorCode.REQ_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Requirement not found",
      );
    }

    const linkedTestCases = await this.requirementsRepository.findLinkedTestCases(projectId, reqId);
    const needsReviewCount = linkedTestCases.filter((tc) => tc.status === "NEEDS_REVIEW").length;

    return {
      id: req.id,
      projectId: req.projectId,
      code: req.code,
      title: req.title,
      description: req.description,
      acceptanceCriteria: req.acceptanceCriteria,
      status: req.status,
      priority: req.priority,
      version: req.version,
      linkedTestCaseCount: linkedTestCases.length,
      needsReviewCount,
      linkedTestCases,
      createdBy: req.createdBy,
      updatedBy: req.updatedBy,
      createdAt: req.createdAt.toISOString(),
      updatedAt: req.updatedAt.toISOString(),
    };
  }

  async create(
    projectId: string,
    userId: string,
    dto: CreateRequirementRequest,
    meta: RequestMeta,
  ): Promise<RequirementDetail> {
    const project = await this.projectsRepository.findActiveProjectById(projectId);
    if (!project) {
      throw new AppException(
        ErrorCode.PROJECT_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Project not found",
      );
    }

    const sanitizedDescription = sanitizeMarkdown(dto.description ?? "");
    const sanitizedAcceptance =
      dto.acceptanceCriteria != null ? sanitizeMarkdown(dto.acceptanceCriteria) : null;

    const reqId = uuidv7();
    const versionId = uuidv7();

    const created = await this.db.transaction(async (tx) => {
      const code = await this.countersService.nextCode(tx, projectId, project.key, "REQ");

      const reqRow = await this.requirementsRepository.create(
        {
          id: reqId,
          projectId,
          code,
          title: dto.title,
          description: sanitizedDescription,
          acceptanceCriteria: sanitizedAcceptance,
          status: dto.status,
          priority: dto.priority,
          version: 1,
          createdBy: userId,
          updatedBy: userId,
        },
        tx,
      );

      await this.requirementsRepository.createVersionSnapshot(
        {
          id: versionId,
          requirementId: reqRow.id,
          projectId,
          versionNumber: 1,
          title: reqRow.title,
          description: reqRow.description,
          acceptanceCriteria: reqRow.acceptanceCriteria,
          status: reqRow.status,
          changeSummary: "Initial version",
          changedBy: userId,
        },
        tx,
      );

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "REQUIREMENT",
        entityId: reqRow.id,
        entityCode: reqRow.code,
        action: "CREATE",
        diffJson: {
          after: {
            title: reqRow.title,
            status: reqRow.status,
            priority: reqRow.priority,
            version: 1,
          },
        },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return reqRow;
    });

    return {
      id: created.id,
      projectId: created.projectId,
      code: created.code,
      title: created.title,
      description: created.description,
      acceptanceCriteria: created.acceptanceCriteria,
      status: created.status,
      priority: created.priority,
      version: created.version,
      linkedTestCaseCount: 0,
      needsReviewCount: 0,
      linkedTestCases: [],
      createdBy: created.createdBy,
      updatedBy: created.updatedBy,
      createdAt: created.createdAt.toISOString(),
      updatedAt: created.updatedAt.toISOString(),
    };
  }

  async update(
    projectId: string,
    reqId: string,
    userId: string,
    dto: UpdateRequirementRequest,
    meta: RequestMeta,
  ): Promise<RequirementDetail> {
    const current = await this.requirementsRepository.findById(projectId, reqId);
    if (!current) {
      throw new AppException(
        ErrorCode.REQ_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Requirement not found",
      );
    }

    const nextTitle = dto.title ?? current.title;
    const nextDescription =
      dto.description !== undefined ? sanitizeMarkdown(dto.description) : current.description;
    const nextAcceptance =
      dto.acceptanceCriteria !== undefined
        ? dto.acceptanceCriteria !== null
          ? sanitizeMarkdown(dto.acceptanceCriteria)
          : null
        : current.acceptanceCriteria;
    const nextStatus = dto.status ?? current.status;
    const nextPriority = dto.priority ?? current.priority;

    const contentChanged =
      nextTitle !== current.title ||
      nextDescription !== current.description ||
      nextAcceptance !== current.acceptanceCriteria;

    const nextVersion = contentChanged ? current.version + 1 : current.version;

    const impactResult = await this.db.transaction(async (tx) => {
      const updated = await this.requirementsRepository.updateWithOptimisticLock(
        projectId,
        reqId,
        dto.expectedVersion,
        {
          title: nextTitle,
          description: nextDescription,
          acceptanceCriteria: nextAcceptance,
          status: nextStatus,
          priority: nextPriority,
          version: nextVersion,
          updatedBy: userId,
        },
        tx,
      );

      if (!updated) {
        const latest = await this.requirementsRepository.findById(projectId, reqId, tx);
        throw new AppException(
          ErrorCode.REQ_VERSION_CONFLICT,
          HttpStatus.CONFLICT,
          "Requirement has been modified by another user. Please reload before saving.",
          {
            expectedVersion: dto.expectedVersion,
            currentVersion: latest?.version ?? null,
          },
        );
      }

      if (contentChanged) {
        await this.requirementsRepository.createVersionSnapshot(
          {
            id: uuidv7(),
            requirementId: updated.id,
            projectId,
            versionNumber: nextVersion,
            title: updated.title,
            description: updated.description,
            acceptanceCriteria: updated.acceptanceCriteria,
            status: updated.status,
            changeSummary: dto.changeSummary ?? null,
            changedBy: userId,
          },
          tx,
        );

        await this.auditLogsService.record(tx, {
          projectId,
          actorId: userId,
          entityType: "REQUIREMENT",
          entityId: updated.id,
          entityCode: updated.code,
          action: "VERSION_BUMP",
          diffJson: {
            before: {
              version: current.version,
              title: current.title,
              status: current.status,
              priority: current.priority,
            },
            after: {
              version: nextVersion,
              title: updated.title,
              status: updated.status,
              priority: updated.priority,
            },
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });

        const flaggedTestCases = await this.requirementsRepository.flagLinkedTestCasesNeedsReview(
          projectId,
          updated.id,
          userId,
          tx,
        );

        if (flaggedTestCases.length > 0) {
          await this.auditLogsService.record(tx, {
            projectId,
            actorId: userId,
            entityType: "REQUIREMENT",
            entityId: updated.id,
            entityCode: updated.code,
            action: "FLAG_NEEDS_REVIEW",
            diffJson: {
              after: {
                requirementVersion: nextVersion,
                flaggedTestCaseIds: flaggedTestCases.map((tc) => tc.id),
                flaggedTestCaseCodes: flaggedTestCases.map((tc) => tc.code),
              },
            },
            ipAddress: meta.ipAddress,
            userAgent: meta.userAgent,
          });

          const qaUserIds = await this.requirementsRepository.findProjectQaMemberIds(
            projectId,
            userId,
            tx,
          );

          await this.requirementsRepository.insertNotifications(
            qaUserIds.map((qaUserId) => ({
              userId: qaUserId,
              projectId,
              type: "IMPACT_NEEDS_REVIEW",
              title: `${updated.code} updated to v${nextVersion} — ${flaggedTestCases.length} test case(s) need review`,
              metadata: {
                entityCode: updated.code,
                version: nextVersion,
                count: flaggedTestCases.length,
              },
              link: `/projects/${projectId}/test-cases?status=NEEDS_REVIEW`,
            })),
            tx,
          );

          return {
            code: updated.code,
            flaggedCount: flaggedTestCases.length,
            recipientUserIds: qaUserIds,
          };
        }
      } else {
        const action = nextStatus !== current.status ? "STATUS_CHANGE" : "UPDATE";
        await this.auditLogsService.record(tx, {
          projectId,
          actorId: userId,
          entityType: "REQUIREMENT",
          entityId: updated.id,
          entityCode: updated.code,
          action,
          diffJson: {
            before: { status: current.status, priority: current.priority },
            after: { status: updated.status, priority: updated.priority },
          },
          ipAddress: meta.ipAddress,
          userAgent: meta.userAgent,
        });
      }

      return null;
    });

    if (impactResult) {
      this.notificationsService?.emitProjectEventAfterCommit({
        projectId,
        type: "requirement.updated_impact",
        actorId: userId,
        entityCode: impactResult.code,
        message: `${impactResult.code} updated to v${nextVersion} — ${impactResult.flaggedCount} test case(s) need review`,
        metadata: {
          entityCode: impactResult.code,
          version: nextVersion,
          count: impactResult.flaggedCount,
        },
        link: `/projects/${projectId}/test-cases?status=NEEDS_REVIEW`,
        recipientUserIds: impactResult.recipientUserIds,
      });
    }

    return this.getById(projectId, reqId);
  }

  async softDelete(
    projectId: string,
    reqId: string,
    userId: string,
    meta: RequestMeta,
  ): Promise<{ id: string; deleted: true }> {
    const deleted = await this.db.transaction(async (tx) => {
      const row = await this.requirementsRepository.softDelete(projectId, reqId, userId, tx);
      if (!row) {
        throw new AppException(
          ErrorCode.REQ_NOT_FOUND,
          HttpStatus.NOT_FOUND,
          "Requirement not found",
        );
      }

      await this.auditLogsService.record(tx, {
        projectId,
        actorId: userId,
        entityType: "REQUIREMENT",
        entityId: row.id,
        entityCode: row.code,
        action: "DELETE",
        diffJson: { before: { code: row.code, title: row.title, version: row.version } },
        ipAddress: meta.ipAddress,
        userAgent: meta.userAgent,
      });

      return row;
    });

    return { id: deleted.id, deleted: true };
  }

  async listVersions(projectId: string, reqId: string): Promise<RequirementVersion[]> {
    const req = await this.requirementsRepository.findById(projectId, reqId);
    if (!req) {
      throw new AppException(
        ErrorCode.REQ_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Requirement not found",
      );
    }

    const rows = await this.requirementsRepository.listVersions(projectId, reqId);
    return rows.map(mapVersionRow);
  }

  async compareVersions(
    projectId: string,
    reqId: string,
    query: CompareRequirementVersionsQuery,
  ): Promise<RequirementVersionCompare> {
    const req = await this.requirementsRepository.findById(projectId, reqId);
    if (!req) {
      throw new AppException(
        ErrorCode.REQ_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        "Requirement not found",
      );
    }

    const [fromRow, toRow] = await Promise.all([
      this.requirementsRepository.findVersionByNumber(projectId, reqId, query.from),
      this.requirementsRepository.findVersionByNumber(projectId, reqId, query.to),
    ]);

    if (!fromRow || !toRow) {
      throw new AppException(
        ErrorCode.REQ_VERSION_NOT_FOUND,
        HttpStatus.NOT_FOUND,
        `Requested version snapshot (${!fromRow ? query.from : query.to}) not found`,
      );
    }

    return {
      requirementId: req.id,
      code: req.code,
      from: mapVersionRow(fromRow),
      to: mapVersionRow(toRow),
      changedFields: {
        title: fromRow.title !== toRow.title,
        description: fromRow.description !== toRow.description,
        acceptanceCriteria: fromRow.acceptanceCriteria !== toRow.acceptanceCriteria,
        status: fromRow.status !== toRow.status,
      },
    };
  }
}
