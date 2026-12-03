import { useAuthStore } from "@/stores/auth.store";
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  AuthTokenResponse,
  PaginationMeta,
} from "@spectrace/shared";
import { validateFrontendEnv } from "./env";

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let refreshPromise: Promise<string | null> | null = null;

function getBaseUrl(): string {
  return validateFrontendEnv().NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
}

async function performTokenRefresh(): Promise<string | null> {
  const baseUrl = getBaseUrl();
  try {
    const response = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
      },
    });

    if (!response.ok) {
      useAuthStore.getState().clearAuth();
      return null;
    }

    const body = (await response.json()) as ApiSuccessResponse<AuthTokenResponse>;
    if (!body.success || !body.data?.accessToken) {
      useAuthStore.getState().clearAuth();
      return null;
    }

    useAuthStore.getState().setAuth(body.data.accessToken, body.data.user);
    return body.data.accessToken;
  } catch {
    useAuthStore.getState().clearAuth();
    return null;
  }
}

export async function refreshSessionWithMutex(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = performTokenRefresh().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

export interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
  skipAuthRefresh?: boolean;
}

export interface PaginatedResult<T> {
  items: T;
  pagination: PaginationMeta;
}

export async function apiRequestEnvelope<T>(
  path: string,
  options: RequestOptions = {},
): Promise<ApiSuccessResponse<T>> {
  const baseUrl = getBaseUrl();
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  const url = `${baseUrl}${normalizedPath}`;

  const execute = async (token: string | null): Promise<Response> => {
    const headers = new Headers(options.headers);
    if (options.body !== undefined && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    return fetch(url, {
      ...options,
      headers,
      credentials: "include",
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  };

  let response = await execute(useAuthStore.getState().accessToken);

  const isAuthBypassPath =
    normalizedPath === "/auth/login" ||
    normalizedPath === "/auth/register" ||
    normalizedPath === "/auth/refresh";

  if (response.status === 401 && !options.skipAuthRefresh && !isAuthBypassPath) {
    const newToken = await refreshSessionWithMutex();
    if (newToken) {
      response = await execute(newToken);
    }
  }

  const json = (await response.json().catch(() => null)) as
    | ApiSuccessResponse<T>
    | ApiErrorResponse
    | null;

  if (!response.ok || !json || !json.success) {
    const errPayload = json && !json.success ? json.error : null;
    throw new ApiClientError(
      response.status,
      errPayload?.code ?? "COMMON_INTERNAL_ERROR",
      errPayload?.message ?? `Request failed with status ${response.status}`,
      errPayload?.details,
    );
  }

  return json;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const envelope = await apiRequestEnvelope<T>(path, options);
  return envelope.data;
}

export const apiClient = {
  get: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "GET" }),
  getPaginated: async <T>(path: string, options?: RequestOptions): Promise<PaginatedResult<T>> => {
    const envelope = await apiRequestEnvelope<T>(path, { ...options, method: "GET" });
    return {
      items: envelope.data,
      pagination: envelope.meta.pagination ?? {
        page: 1,
        limit: 20,
        total: 0,
        totalPages: 0,
        hasNextPage: false,
        hasPrevPage: false,
      },
    };
  },
  post: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "POST", body }),
  patch: <T>(path: string, body?: unknown, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "PATCH", body }),
  delete: <T>(path: string, options?: RequestOptions) =>
    apiRequest<T>(path, { ...options, method: "DELETE" }),
};
