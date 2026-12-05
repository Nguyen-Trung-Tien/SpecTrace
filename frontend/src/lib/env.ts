import { z } from "zod";

const frontendEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: z.string().url().default("http://localhost:4000/api/v1"),
  INTERNAL_API_URL: z.string().url().default("http://localhost:4000/api/v1"),
  NEXT_PUBLIC_APP_NAME: z.string().min(1).default("SpecTrace"),
  NEXT_PUBLIC_ENABLE_DEMO_LOGIN: z
    .enum(["true", "false"])
    .default("false")
    .transform((val) => val === "true"),
});

export type FrontendEnv = z.infer<typeof frontendEnvSchema>;

function getDefaultRawEnv(): Record<string, string | undefined> {
  return {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
    NEXT_PUBLIC_APP_NAME: process.env.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_ENABLE_DEMO_LOGIN: process.env.NEXT_PUBLIC_ENABLE_DEMO_LOGIN,
  };
}

export function validateFrontendEnv(
  rawEnv: Record<string, string | undefined> = getDefaultRawEnv(),
): FrontendEnv {
  const parsed = frontendEnvSchema.safeParse({
    NEXT_PUBLIC_API_URL: rawEnv.NEXT_PUBLIC_API_URL,
    INTERNAL_API_URL: rawEnv.INTERNAL_API_URL,
    NEXT_PUBLIC_APP_NAME: rawEnv.NEXT_PUBLIC_APP_NAME,
    NEXT_PUBLIC_ENABLE_DEMO_LOGIN: rawEnv.NEXT_PUBLIC_ENABLE_DEMO_LOGIN,
  });

  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Invalid frontend environment variables: ${formatted}`);
  }

  return parsed.data;
}
