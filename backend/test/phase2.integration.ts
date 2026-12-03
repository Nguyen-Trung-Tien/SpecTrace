import { ErrorCode } from "@spectrace/shared";
try {
  process.loadEnvFile(".env");
} catch {
  // Ignore when .env is absent and env vars are injected externally
}
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { uuidv7 } from "uuidv7";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import * as schema from "../src/database/schema/index.js";
import { AuditLogsService } from "../src/modules/audit-logs/audit-logs.service.js";
import { CountersService } from "../src/modules/counters/counters.service.js";
import { ProjectsRepository } from "../src/modules/projects/projects.repository.js";
import { RequirementsRepository } from "../src/modules/requirements/requirements.repository.js";
import { RequirementsService } from "../src/modules/requirements/requirements.service.js";
import { TestCasesRepository } from "../src/modules/test-cases/test-cases.repository.js";
import { TestCasesService } from "../src/modules/test-cases/test-cases.service.js";

const dbUrl = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL;

describe.skipIf(!dbUrl)("Phase 2 PostgreSQL Integration Tests", () => {
  let pool: Pool;
  let db: ReturnType<typeof drizzle<typeof schema>>;
  let requirementsService: RequirementsService;
  let testCasesService: TestCasesService;
  let auditLogsService: AuditLogsService;

  let testUserId: string;
  let testQaId: string;
  let testProjectId: string;
  const projectKey = `T${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  beforeAll(async () => {
    pool = new Pool({ connectionString: dbUrl });
    db = drizzle(pool, { schema });

    auditLogsService = new AuditLogsService(db);
    const countersService = new CountersService();
    const projectsRepo = new ProjectsRepository(db);
    const reqRepo = new RequirementsRepository(db);
    const tcRepo = new TestCasesRepository(db);

    requirementsService = new RequirementsService(
      db,
      reqRepo,
      projectsRepo,
      countersService,
      auditLogsService,
    );
    testCasesService = new TestCasesService(
      db,
      tcRepo,
      reqRepo,
      projectsRepo,
      countersService,
      auditLogsService,
    );

    testUserId = uuidv7();
    testQaId = uuidv7();
    testProjectId = uuidv7();

    await db.insert(schema.users).values([
      {
        id: testUserId,
        email: `ba-${testUserId}@test.local`,
        passwordHash: "hash",
        fullName: "Test BA",
      },
      {
        id: testQaId,
        email: `qa-${testQaId}@test.local`,
        passwordHash: "hash",
        fullName: "Test QA",
      },
    ]);

    await db.insert(schema.projects).values({
      id: testProjectId,
      key: projectKey,
      name: "Integration Test Project",
      createdBy: testUserId,
    });

    await db.insert(schema.projectMembers).values([
      { id: uuidv7(), projectId: testProjectId, userId: testUserId, role: "BA" },
      { id: uuidv7(), projectId: testProjectId, userId: testQaId, role: "QA" },
    ]);
  });

  afterAll(async () => {
    if (pool) {
      await db.delete(schema.projects).where(eq(schema.projects.id, testProjectId));
      await db.delete(schema.users).where(eq(schema.users.id, testUserId));
      await db.delete(schema.users).where(eq(schema.users.id, testQaId));
      await pool.end();
    }
  });

  it("generates gap-free sequential codes under concurrent Promise.all requests", async () => {
    const results = await Promise.all(
      Array.from({ length: 10 }, (_, idx) =>
        requirementsService.create(
          testProjectId,
          testUserId,
          {
            title: `Concurrent Req ${idx + 1}`,
            description: "Concurrency test",
            priority: "MEDIUM",
            status: "DRAFT",
          },
          {},
        ),
      ),
    );

    const codes = results.map((r) => r.code).sort();
    expect(codes).toEqual([
      `${projectKey}-REQ-001`,
      `${projectKey}-REQ-002`,
      `${projectKey}-REQ-003`,
      `${projectKey}-REQ-004`,
      `${projectKey}-REQ-005`,
      `${projectKey}-REQ-006`,
      `${projectKey}-REQ-007`,
      `${projectKey}-REQ-008`,
      `${projectKey}-REQ-009`,
      `${projectKey}-REQ-010`,
    ]);
  });

  it("enforces Optimistic Locking (409 REQ_VERSION_CONFLICT) on stale expectedVersion", async () => {
    const created = await requirementsService.create(
      testProjectId,
      testUserId,
      {
        title: "Lock Target",
        description: "v1",
        priority: "HIGH",
        status: "DRAFT",
      },
      {},
    );

    const updated = await requirementsService.update(
      testProjectId,
      created.id,
      testUserId,
      { expectedVersion: 1, description: "v2" },
      {},
    );
    expect(updated.version).toBe(2);

    await expect(
      requirementsService.update(
        testProjectId,
        created.id,
        testUserId,
        { expectedVersion: 1, description: "stale v2" },
        {},
      ),
    ).rejects.toMatchObject({
      status: 409,
      code: ErrorCode.REQ_VERSION_CONFLICT,
    });
  });

  it("rolls back entire transaction (version, snapshot, NEEDS_REVIEW) if an error occurs mid-transaction", async () => {
    const req = await requirementsService.create(
      testProjectId,
      testUserId,
      {
        title: "Rollback Target",
        description: "v1",
        priority: "HIGH",
        status: "APPROVED",
      },
      {},
    );

    const tc = await testCasesService.create(
      testProjectId,
      testQaId,
      {
        title: "Linked TC for Rollback",
        priority: "HIGH",
        status: "READY",
        steps: [
          {
            id: uuidv7(),
            order: 1,
            action: "Open page",
            expectedResult: "Page loads",
          },
        ],
        requirementIds: [req.id],
      },
      {},
    );

    const spy = vi
      .spyOn(auditLogsService, "record")
      .mockRejectedValueOnce(new Error("Simulated DB failure during audit log write"));

    await expect(
      requirementsService.update(
        testProjectId,
        req.id,
        testUserId,
        { expectedVersion: 1, description: "v2 should rollback" },
        {},
      ),
    ).rejects.toThrow("Simulated DB failure");

    spy.mockRestore();

    const persistedReq = await requirementsService.getById(testProjectId, req.id);
    const persistedTc = await testCasesService.getById(testProjectId, tc.id);
    const versions = await requirementsService.listVersions(testProjectId, req.id);

    expect(persistedReq.version).toBe(1);
    expect(persistedReq.description).toBe("v1");
    expect(persistedTc.status).toBe("READY");
    expect(versions).toHaveLength(1);
  });
});
