import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ApiErrorResponseSchema,
  ErrorCode,
  ProjectRoleSchema,
  createApiSuccessSchema,
} from "./index.js";

describe("@spectrace/shared contracts", () => {
  it("validates canonical success response envelope", () => {
    const schema = createApiSuccessSchema(z.object({ id: z.string() }));
    const parsed = schema.parse({
      success: true,
      data: { id: "abc" },
      meta: {
        requestId: "req-123",
        timestamp: "2026-12-03T11:30:00.000Z",
      },
    });

    expect(parsed.success).toBe(true);
    expect(parsed.data.id).toBe("abc");
  });

  it("validates canonical error response envelope", () => {
    const parsed = ApiErrorResponseSchema.parse({
      success: false,
      error: {
        code: ErrorCode.COMMON_VALIDATION_ERROR,
        message: "Invalid input",
      },
      meta: {
        requestId: "req-123",
        timestamp: "2026-12-03T11:30:00.000Z",
      },
    });

    expect(parsed.success).toBe(false);
    expect(parsed.error.code).toBe("COMMON_VALIDATION_ERROR");
  });

  it("exposes all 5 project roles", () => {
    expect(ProjectRoleSchema.options).toEqual(["ADMIN", "BA", "QA", "DEV", "VIEWER"]);
  });
});
