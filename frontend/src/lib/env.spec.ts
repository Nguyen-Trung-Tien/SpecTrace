import { describe, expect, it } from "vitest";
import { validateFrontendEnv } from "./env.js";

describe("frontend env validation", () => {
  it("uses sensible defaults in local development", () => {
    const env = validateFrontendEnv({});
    expect(env.NEXT_PUBLIC_API_URL).toBe("http://localhost:4000/api/v1");
    expect(env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN).toBe(false);
  });

  it("rejects malformed API URL", () => {
    expect(() =>
      validateFrontendEnv({
        NEXT_PUBLIC_API_URL: "not-a-valid-url",
      }),
    ).toThrow(/Invalid frontend environment variables/i);
  });
});
