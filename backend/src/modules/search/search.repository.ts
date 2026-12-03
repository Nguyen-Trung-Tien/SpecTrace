import { Inject, Injectable } from "@nestjs/common";
import type { ProjectSearchItem } from "@spectrace/shared";
import { and, desc, eq, ilike, isNull, or } from "drizzle-orm";
import { DRIZZLE_DB, type DrizzleDatabase } from "../../database/database.module.js";
import { bugs, requirements, testCases } from "../../database/schema/index.js";

@Injectable()
export class SearchRepository {
  constructor(@Inject(DRIZZLE_DB) private readonly db: DrizzleDatabase) {}

  async searchProjectEntities(
    projectId: string,
    q: string,
    limit: number,
  ): Promise<ProjectSearchItem[]> {
    const trimmed = q.trim();
    const titlePattern = `%${trimmed}%`;
    const codePrefix = `${trimmed.toUpperCase()}%`;
    const perEntityLimit = Math.max(3, Math.ceil(limit / 2));

    const [reqRows, tcRows, bugRows] = await Promise.all([
      this.db
        .select({
          id: requirements.id,
          code: requirements.code,
          title: requirements.title,
          status: requirements.status,
        })
        .from(requirements)
        .where(
          and(
            eq(requirements.projectId, projectId),
            isNull(requirements.deletedAt),
            or(ilike(requirements.code, codePrefix), ilike(requirements.title, titlePattern)),
          ),
        )
        .orderBy(desc(requirements.updatedAt))
        .limit(perEntityLimit),

      this.db
        .select({
          id: testCases.id,
          code: testCases.code,
          title: testCases.title,
          status: testCases.status,
        })
        .from(testCases)
        .where(
          and(
            eq(testCases.projectId, projectId),
            isNull(testCases.deletedAt),
            or(ilike(testCases.code, codePrefix), ilike(testCases.title, titlePattern)),
          ),
        )
        .orderBy(desc(testCases.updatedAt))
        .limit(perEntityLimit),

      this.db
        .select({
          id: bugs.id,
          code: bugs.code,
          title: bugs.title,
          status: bugs.status,
        })
        .from(bugs)
        .where(
          and(
            eq(bugs.projectId, projectId),
            isNull(bugs.deletedAt),
            or(ilike(bugs.code, codePrefix), ilike(bugs.title, titlePattern)),
          ),
        )
        .orderBy(desc(bugs.updatedAt))
        .limit(perEntityLimit),
    ]);

    const combined: ProjectSearchItem[] = [
      ...reqRows.map((r) => ({
        entityType: "REQUIREMENT" as const,
        id: r.id,
        code: r.code,
        title: r.title,
        status: r.status,
        link: `/projects/${projectId}/requirements?selected=${r.id}`,
      })),
      ...tcRows.map((tc) => ({
        entityType: "TEST_CASE" as const,
        id: tc.id,
        code: tc.code,
        title: tc.title,
        status: tc.status,
        link: `/projects/${projectId}/test-cases?selected=${tc.id}`,
      })),
      ...bugRows.map((b) => ({
        entityType: "BUG" as const,
        id: b.id,
        code: b.code,
        title: b.title,
        status: b.status,
        link: `/projects/${projectId}/bugs?selected=${b.id}`,
      })),
    ];

    const normalizedQuery = trimmed.toLowerCase();
    combined.sort((a, b) => {
      const aExact = a.code.toLowerCase() === normalizedQuery ? 0 : 1;
      const bExact = b.code.toLowerCase() === normalizedQuery ? 0 : 1;
      if (aExact !== bExact) return aExact - bExact;
      const aStarts = a.code.toLowerCase().startsWith(normalizedQuery) ? 0 : 1;
      const bStarts = b.code.toLowerCase().startsWith(normalizedQuery) ? 0 : 1;
      return aStarts - bStarts;
    });

    return combined.slice(0, limit);
  }
}
