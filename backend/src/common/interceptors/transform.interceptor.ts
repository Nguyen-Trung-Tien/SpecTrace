import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from "@nestjs/common";
import type { ApiSuccessResponse, PaginationMeta } from "@spectrace/shared";
import type { FastifyRequest } from "fastify";
import { type Observable, map } from "rxjs";

export interface PaginatedPayload<T> {
  items: T;
  pagination: PaginationMeta;
}

function isPaginatedPayload(val: unknown): val is PaginatedPayload<unknown> {
  return (
    typeof val === "object" &&
    val !== null &&
    "items" in val &&
    "pagination" in val &&
    typeof (val as Record<string, unknown>).pagination === "object"
  );
}

@Injectable()
export class TransformInterceptor<T> implements NestInterceptor<T, ApiSuccessResponse<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<ApiSuccessResponse<T>> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const requestId = String(request.id ?? "");

    return next.handle().pipe(
      map((payload) => {
        const timestamp = new Date().toISOString();

        if (isPaginatedPayload(payload)) {
          return {
            success: true as const,
            data: payload.items as T,
            meta: {
              requestId,
              timestamp,
              pagination: payload.pagination,
            },
          };
        }

        return {
          success: true as const,
          data: payload,
          meta: {
            requestId,
            timestamp,
          },
        };
      }),
    );
  }
}
