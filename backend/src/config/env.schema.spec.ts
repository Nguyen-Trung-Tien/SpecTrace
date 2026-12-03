import { describe, expect, it } from "vitest";
import { validateEnv } from "./env.schema.js";

describe("backend env validation", () => {
  it("accepts valid configuration", () => {
    const env = validateEnv({
      NODE_ENV: "test",
      PORT: "4000",
      API_PREFIX: "api/v1",
      DATABASE_URL: "postgresql://spectrace:pass@localhost:5432/spectrace_test",
      CORS_ORIGINS: "http://localhost:3000",
      LOG_LEVEL: "info",
    });

    expect(env.PORT).toBe(4000);
    expect(env.CORS_ORIGINS).toBe("http://localhost:3000");
  });

  it("rejects wildcard '*' in CORS_ORIGINS", () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: "postgresql://spectrace:pass@localhost:5432/spectrace_test",
        CORS_ORIGINS: "*",
      }),
    ).toThrow(/wildcard/i);
  });
});
