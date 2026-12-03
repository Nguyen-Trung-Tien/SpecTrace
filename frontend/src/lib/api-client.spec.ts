import { useAuthStore } from "@/stores/auth.store";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiClient, refreshSessionWithMutex } from "./api-client";

describe("apiClient Refresh Token Mutex", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    useAuthStore.getState().setAuth("expired-token", {
      id: "01938b00-0000-7000-8000-000000000001",
      email: "qa@spectrace.dev",
      fullName: "Minh Tran",
      isActive: true,
      createdAt: "2026-12-03T10:00:00.000Z",
    });
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("coalesces concurrent 401 responses into a single /auth/refresh call", async () => {
    let refreshCallCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/auth/refresh")) {
        refreshCallCount += 1;
        await new Promise((r) => setTimeout(r, 15));
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              accessToken: "fresh-token",
              expiresIn: 900,
              user: useAuthStore.getState().user,
            },
            meta: { requestId: "req-refresh", timestamp: "2026-12-03T10:00:00.000Z" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      const authHeader = new Headers(init?.headers).get("Authorization");
      if (authHeader === "Bearer fresh-token") {
        return new Response(
          JSON.stringify({
            success: true,
            data: { ok: true },
            meta: { requestId: "req-ok", timestamp: "2026-12-03T10:00:00.000Z" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: { code: "AUTH_TOKEN_EXPIRED", message: "Expired" },
          meta: { requestId: "req-401", timestamp: "2026-12-03T10:00:00.000Z" },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } },
      );
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const results = await Promise.all([
      apiClient.get<{ ok: boolean }>("/projects"),
      apiClient.get<{ ok: boolean }>("/projects"),
      apiClient.get<{ ok: boolean }>("/projects"),
    ]);

    expect(refreshCallCount).toBe(1);
    expect(results).toEqual([{ ok: true }, { ok: true }, { ok: true }]);
    expect(useAuthStore.getState().accessToken).toBe("fresh-token");
  });

  it("sends /auth/refresh without Content-Type header when body is empty", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
      return new Response(
        JSON.stringify({
          success: true,
          data: {
            accessToken: "fresh-token",
            expiresIn: 900,
            user: useAuthStore.getState().user,
          },
          meta: { requestId: "req-refresh", timestamp: "2026-12-03T10:00:00.000Z" },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    });

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const token = await refreshSessionWithMutex();
    expect(token).toBe("fresh-token");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const requestInit = fetchMock.mock.calls[0]?.[1];
    expect(new Headers(requestInit?.headers).has("Content-Type")).toBe(false);
  });
});
