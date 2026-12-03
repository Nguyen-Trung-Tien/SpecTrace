import { z } from "zod";

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  API_PREFIX: z.string().min(1).default("api/v1"),
  DATABASE_URL: z
    .string()
    .url()
    .refine((val) => val.startsWith("postgresql://") || val.startsWith("postgres://"), {
      message: "DATABASE_URL must be a valid PostgreSQL connection string",
    }),
  CORS_ORIGINS: z
    .string()
    .min(1, "CORS_ORIGINS is required")
    .refine(
      (val) =>
        val
          .split(",")
          .map((origin) => origin.trim())
          .every((origin) => origin.length > 0 && origin !== "*"),
      {
        message: "CORS_ORIGINS must not contain wildcard '*' or empty origins",
      },
    ),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug"]).default("info"),
});

export type BackendEnv = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): BackendEnv {
  const parsed = envSchema.safeParse(config);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid backend environment variables: ${formatted}`);
  }
  return parsed.data;
}
