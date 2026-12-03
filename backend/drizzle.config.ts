import { defineConfig } from "drizzle-kit";

export default defineConfig({
  schema: "./src/database/schema/index.ts",
  out: "./src/database/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      "postgresql://spectrace:spectrace_dev_password@localhost:5432/spectrace_dev",
  },
  verbose: true,
  strict: true,
});
