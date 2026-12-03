import { z } from "zod";

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  limit: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
  hasNextPage: z.boolean(),
  hasPrevPage: z.boolean(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export const ApiMetaSchema = z.object({
  requestId: z.string(),
  timestamp: z.string().datetime(),
  pagination: PaginationMetaSchema.optional(),
});
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export const ApiErrorDetailSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.record(z.unknown()).optional(),
});
export type ApiErrorDetail = z.infer<typeof ApiErrorDetailSchema>;

export const ApiErrorResponseSchema = z.object({
  success: z.literal(false),
  error: ApiErrorDetailSchema,
  meta: ApiMetaSchema,
});
export type ApiErrorResponse = z.infer<typeof ApiErrorResponseSchema>;

export function createApiSuccessSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    success: z.literal(true),
    data: dataSchema,
    meta: ApiMetaSchema,
  });
}

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta: ApiMeta;
}

export type ApiResponse<T> = ApiSuccessResponse<T> | ApiErrorResponse;

export const HealthCheckResponseSchema = z.object({
  status: z.enum(["ok", "error"]),
  database: z.enum(["up", "down"]),
  timestamp: z.string().datetime(),
});
export type HealthCheckResponse = z.infer<typeof HealthCheckResponseSchema>;
