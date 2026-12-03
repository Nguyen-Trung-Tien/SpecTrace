import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import argon2 from "argon2";
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { uuidv7 } from "uuidv7";
import * as schema from "../schema/index.js";

const __dirname = dirname(fileURLToPath(import.meta.url));

try {
  process.loadEnvFile?.(resolve(__dirname, "../../../.env"));
} catch {
  // Ignore if .env is not present; rely on process.env
}

const DEMO_PASSWORD = process.env.DEMO_SEED_PASSWORD ?? "Demo@123456";

async function seed(): Promise<void> {
  const connectionString =
    process.env.DATABASE_URL ??
    "postgresql://spectrace:spectrace_dev_password@localhost:5432/spectrace_dev";

  const pool = new Pool({
    connectionString,
    max: 5,
    connectionTimeoutMillis: 5_000,
  });

  const db = drizzle(pool, { schema });

  try {
    console.log("Seeding SpecTrace demo database...");

    // Check if SPC project already exists (idempotency)
    const existingProject = await db
      .select({ id: schema.projects.id })
      .from(schema.projects)
      .where(and(eq(schema.projects.key, "SPC"), isNull(schema.projects.deletedAt)))
      .limit(1);

    if (existingProject.length > 0) {
      console.log("Demo project 'SPC' already exists. Skipping seed.");
      return;
    }

    const passwordHash = await argon2.hash(DEMO_PASSWORD, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });

    const demoUsers = [
      {
        id: uuidv7(),
        email: "admin@spectrace.dev",
        fullName: "Alex Mercer (Admin)",
        role: "ADMIN" as const,
      },
      {
        id: uuidv7(),
        email: "ba@spectrace.dev",
        fullName: "Linh Nguyen (BA)",
        role: "BA" as const,
      },
      {
        id: uuidv7(),
        email: "qa@spectrace.dev",
        fullName: "Minh Tran (QA)",
        role: "QA" as const,
      },
      {
        id: uuidv7(),
        email: "dev@spectrace.dev",
        fullName: "Khai Le (Dev)",
        role: "DEV" as const,
      },
    ];

    await db.transaction(async (tx) => {
      // 1. Upsert/Insert Users
      const userMap = new Map<string, string>();
      for (const u of demoUsers) {
        const existing = await tx
          .select({ id: schema.users.id })
          .from(schema.users)
          .where(and(eq(schema.users.email, u.email), isNull(schema.users.deletedAt)))
          .limit(1);

        if (existing.length > 0 && existing[0]) {
          userMap.set(u.role, existing[0].id);
        } else {
          await tx.insert(schema.users).values({
            id: u.id,
            email: u.email,
            fullName: u.fullName,
            passwordHash,
            isActive: true,
          });
          userMap.set(u.role, u.id);
        }
      }

      const getRoleUserId = (role: string): string => {
        const id = userMap.get(role);
        if (!id) throw new Error(`Missing seeded user for role ${role}`);
        return id;
      };

      const adminId = getRoleUserId("ADMIN");
      const baId = getRoleUserId("BA");
      const qaId = getRoleUserId("QA");
      const devId = getRoleUserId("DEV");

      // 2. Project SPC
      const projectId = uuidv7();
      await tx.insert(schema.projects).values({
        id: projectId,
        key: "SPC",
        name: "SpecTrace Core",
        description:
          "B2B SaaS End-to-End Test Lifecycle & Traceability Platform — Reference Demo Workspace",
        createdBy: adminId,
      });

      // 3. Project Members
      await tx.insert(schema.projectMembers).values(
        demoUsers.map((u) => ({
          id: uuidv7(),
          projectId,
          userId: getRoleUserId(u.role),
          role: u.role,
          invitedBy: adminId,
        })),
      );

      // 4. Project Counters
      await tx.insert(schema.projectCounters).values([
        { projectId, entityType: "REQ", lastValue: 10 },
        { projectId, entityType: "TC", lastValue: 20 },
        { projectId, entityType: "TR", lastValue: 2 },
        { projectId, entityType: "BUG", lastValue: 5 },
      ]);

      // 5. 10 Requirements + Versions
      const reqTitles = [
        "JWT Authentication & Refresh Token Rotation",
        "Project-Scoped RBAC & Anti-IDOR Guard",
        "Requirement Versioning & Snapshot History",
        "Impact Analysis Auto-Flagging (NEEDS_REVIEW)",
        "Test Case Step Editor & Reordering",
        "Test Run Creation with Immutable Snapshots",
        "Step-by-Step Test Execution & Evidence Notes",
        "1-Click Bug Creation from Failed Test Result",
        "Kanban Bug Workflow & Role-Based Transitions",
        "Requirements Traceability Matrix (RTM) & CSV Export",
      ];

      const reqStatuses = [
        "APPROVED",
        "APPROVED",
        "APPROVED",
        "APPROVED",
        "APPROVED",
        "APPROVED",
        "REVIEW",
        "REVIEW",
        "DRAFT",
        "DEPRECATED",
      ] as const;

      const reqPriorities = [
        "CRITICAL",
        "CRITICAL",
        "HIGH",
        "HIGH",
        "MEDIUM",
        "HIGH",
        "MEDIUM",
        "HIGH",
        "LOW",
        "LOW",
      ] as const;

      const reqIds: string[] = [];
      for (let i = 0; i < 10; i++) {
        const reqId = uuidv7();
        reqIds.push(reqId);
        const code = `SPC-REQ-${String(i + 1).padStart(3, "0")}`;
        const version = i < 4 ? 2 : 1;
        const title = reqTitles[i] ?? `Requirement ${code}`;
        const status = reqStatuses[i] ?? "DRAFT";
        const priority = reqPriorities[i] ?? "MEDIUM";

        await tx.insert(schema.requirements).values({
          id: reqId,
          projectId,
          code,
          title,
          description: `Detailed specification for ${title}. Enforces strict auditability and traceability.`,
          acceptanceCriteria: `- Given valid user context\n- When executing ${title}\n- Then system enforces all security & consistency invariants`,
          status,
          priority,
          version,
          createdBy: baId,
          updatedBy: baId,
        });

        await tx.insert(schema.requirementVersions).values({
          id: uuidv7(),
          requirementId: reqId,
          projectId,
          versionNumber: 1,
          title,
          description: `Initial draft specification for ${title}.`,
          acceptanceCriteria: `- Initial acceptance criteria for ${code}`,
          status: "DRAFT",
          changeSummary: "Initial requirement creation",
          changedBy: baId,
        });

        if (version === 2) {
          await tx.insert(schema.requirementVersions).values({
            id: uuidv7(),
            requirementId: reqId,
            projectId,
            versionNumber: 2,
            title,
            description: `Detailed specification for ${title}. Enforces strict auditability and traceability.`,
            acceptanceCriteria: `- Given valid user context\n- When executing ${title}\n- Then system enforces all security & consistency invariants`,
            status,
            changeSummary: "Refined edge-case validation and security rules",
            changedBy: baId,
          });
        }
      }

      // 6. 20 Test Cases (including 4 NEEDS_REVIEW) + Links
      const tcIds: string[] = [];
      const tcSnapshots: Array<{
        id: string;
        code: string;
        title: string;
        preconditions: string;
        steps: schema.TestStepJson[];
      }> = [];

      for (let i = 0; i < 20; i++) {
        const tcId = uuidv7();
        tcIds.push(tcId);
        const code = `SPC-TC-${String(i + 1).padStart(3, "0")}`;
        const reqIndex = Math.floor(i / 2);
        const reqId = reqIds[reqIndex];
        if (!reqId) throw new Error(`Missing reqId at index ${reqIndex}`);
        const title = `Verify ${reqTitles[reqIndex]} — Scenario ${(i % 2) + 1}`;
        const status = i >= 4 && i < 8 ? "NEEDS_REVIEW" : i >= 16 ? "DRAFT" : ("READY" as const);
        const priority = i < 6 ? "CRITICAL" : i < 14 ? "HIGH" : ("MEDIUM" as const);
        const preconditions = "User is authenticated and assigned to project SPC.";

        const steps: schema.TestStepJson[] = [
          {
            id: uuidv7(),
            order: 1,
            action: `Navigate to module for ${code} and prepare valid payload`,
            expectedResult: "Screen loads with expected initial state",
          },
          {
            id: uuidv7(),
            order: 2,
            action: "Execute primary action and inspect API response",
            expectedResult: "HTTP 200/201 returned with valid JSON envelope",
          },
        ];

        await tx.insert(schema.testCases).values({
          id: tcId,
          projectId,
          code,
          title,
          preconditions,
          steps,
          status,
          priority,
          version: 1,
          createdBy: qaId,
          updatedBy: qaId,
        });

        tcSnapshots.push({ id: tcId, code, title, preconditions, steps });

        // Link to requirement; NEEDS_REVIEW test cases lag behind req v2 (linkedReqVersion = 1)
        const linkedReqVersion = status === "NEEDS_REVIEW" ? 1 : reqIndex < 4 ? 2 : 1;
        await tx.insert(schema.reqTestcaseLinks).values({
          id: uuidv7(),
          projectId,
          requirementId: reqId,
          testCaseId: tcId,
          linkedReqVersion,
          linkedBy: qaId,
        });
      }

      // 7. 2 Test Runs + Test Results
      const run1Id = uuidv7();
      const run2Id = uuidv7();
      const now = new Date();
      const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

      await tx.insert(schema.testRuns).values([
        {
          id: run1Id,
          projectId,
          code: "SPC-TR-001",
          name: "Sprint 1 Regression — Auth & RBAC",
          description: "Full regression run on Staging v1.0",
          status: "COMPLETED",
          environment: "Staging v1.0",
          createdBy: qaId,
          startedAt: yesterday,
          completedAt: now,
        },
        {
          id: run2Id,
          projectId,
          code: "SPC-TR-002",
          name: "Sprint 2 Smoke — Core Traceability",
          description: "Active smoke test execution on Preview",
          status: "IN_PROGRESS",
          environment: "Preview v1.1",
          createdBy: qaId,
          startedAt: now,
        },
      ]);

      const run1ResultIds: string[] = [];
      for (let i = 0; i < 8; i++) {
        const snap = tcSnapshots[i];
        if (!snap) continue;
        const resultId = uuidv7();
        run1ResultIds.push(resultId);
        const resultStatus = i === 2 || i === 5 ? "FAIL" : i === 7 ? "BLOCKED" : "PASS";

        await tx.insert(schema.testResults).values({
          id: resultId,
          projectId,
          testRunId: run1Id,
          testCaseId: snap.id,
          testCaseSnapshot: {
            code: snap.code,
            title: snap.title,
            preconditions: snap.preconditions,
            steps: snap.steps,
          },
          stepsSnapshot: snap.steps,
          status: resultStatus,
          stepResults: snap.steps.map((s, idx) => ({
            stepId: s.id,
            status: resultStatus === "FAIL" && idx === 1 ? "FAIL" : "PASS",
            actualResult:
              resultStatus === "FAIL" && idx === 1
                ? "Unexpected 500 error on concurrent refresh"
                : "Matched expected behavior",
          })),
          actualNotes:
            resultStatus === "FAIL" ? "Reproduced consistently on Staging v1.0" : "Verified clean",
          environment: "Staging v1.0",
          executedBy: qaId,
          executedAt: now,
        });
      }

      for (let i = 8; i < 14; i++) {
        const snap = tcSnapshots[i];
        if (!snap) continue;
        const resultStatus = i < 11 ? "PASS" : i === 11 ? "FAIL" : "UNTESTED";
        await tx.insert(schema.testResults).values({
          id: uuidv7(),
          projectId,
          testRunId: run2Id,
          testCaseId: snap.id,
          testCaseSnapshot: {
            code: snap.code,
            title: snap.title,
            preconditions: snap.preconditions,
            steps: snap.steps,
          },
          stepsSnapshot: snap.steps,
          status: resultStatus,
          stepResults: [],
          environment: "Preview v1.1",
          executedBy: resultStatus === "UNTESTED" ? null : qaId,
          executedAt: resultStatus === "UNTESTED" ? null : now,
        });
      }

      // 8. 5 Bugs covering multiple statuses (OPEN, IN_PROGRESS, FIXED, VERIFIED, CLOSED)
      const bugSeedData = [
        {
          code: "SPC-BUG-001",
          title: "Concurrent 401 requests trigger false AUTH_TOKEN_REUSED",
          severity: "CRITICAL" as const,
          status: "OPEN" as const,
          testResultId: run1ResultIds[2] ?? null,
          testCaseId: tcIds[2] ?? null,
          requirementId: reqIds[0] ?? null,
          assigneeId: devId,
        },
        {
          code: "SPC-BUG-002",
          title: "Cross-project UUID in member endpoint leaks 403 instead of 404",
          severity: "BLOCKER" as const,
          status: "IN_PROGRESS" as const,
          testResultId: run1ResultIds[5] ?? null,
          testCaseId: tcIds[5] ?? null,
          requirementId: reqIds[1] ?? null,
          assigneeId: devId,
        },
        {
          code: "SPC-BUG-003",
          title: "Requirement version diff highlights trailing whitespace",
          severity: "MINOR" as const,
          status: "FIXED" as const,
          testResultId: null,
          testCaseId: tcIds[4] ?? null,
          requirementId: reqIds[2] ?? null,
          assigneeId: devId,
        },
        {
          code: "SPC-BUG-004",
          title: "Test Case step reorder loses focus on keyboard Tab",
          severity: "MAJOR" as const,
          status: "VERIFIED" as const,
          testResultId: null,
          testCaseId: tcIds[8] ?? null,
          requirementId: reqIds[4] ?? null,
          assigneeId: devId,
        },
        {
          code: "SPC-BUG-005",
          title: "CSV export formula prefix missing for leading '+' values",
          severity: "MAJOR" as const,
          status: "CLOSED" as const,
          testResultId: null,
          testCaseId: tcIds[18] ?? null,
          requirementId: reqIds[9] ?? null,
          assigneeId: devId,
        },
      ];

      for (const b of bugSeedData) {
        await tx.insert(schema.bugs).values({
          id: uuidv7(),
          projectId,
          code: b.code,
          title: b.title,
          description: `Tracked defect ${b.code} in SpecTrace Core.`,
          stepsToReproduce: "1. Authenticate\n2. Trigger endpoint\n3. Observe behavior",
          expectedResult: "System handles request gracefully per spec",
          actualResult: "Observed defect in staging verification",
          environment: "Staging v1.0",
          severity: b.severity,
          status: b.status,
          version: 1,
          testResultId: b.testResultId,
          testCaseId: b.testCaseId,
          requirementId: b.requirementId,
          reporterId: qaId,
          assigneeId: b.assigneeId,
          resolvedAt:
            b.status === "FIXED" || b.status === "VERIFIED" || b.status === "CLOSED" ? now : null,
        });
      }

      // 9. Audit Log entry for project creation
      await tx.insert(schema.auditLogs).values({
        id: uuidv7(),
        projectId,
        actorId: adminId,
        entityType: "PROJECT",
        entityId: projectId,
        entityCode: "SPC",
        action: "CREATE",
        diffJson: { seeded: true, key: "SPC" },
      });
    });

    console.log(
      "Seed completed successfully: 4 users, 1 project (SPC), 10 REQs, 20 TCs, 2 TRs, 5 Bugs.",
    );
  } finally {
    await pool.end();
  }
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
