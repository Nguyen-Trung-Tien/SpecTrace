import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));

function loadLocalEnv(): void {
  try {
    process.loadEnvFile?.(resolve(__dirname, "../../.env"));
  } catch {
    // Ignore if .env is not present; rely on process.env
  }
}

async function runMigrations(): Promise<void> {
  loadLocalEnv();
  const connectionString =
    process.env.DATABASE_URL ??
    "postgresql://spectrace:spectrace_dev_password@localhost:5432/spectrace_dev";

  const pool = new Pool({
    connectionString,
    max: 1,
    connectionTimeoutMillis: 5_000,
  });

  try {
    const db = drizzle(pool);
    const migrationsFolder = resolve(__dirname, "migrations");
    console.log(`Running Drizzle migrations from ${migrationsFolder}...`);
    await migrate(db, { migrationsFolder });
    console.log("Migrations applied successfully.");
  } finally {
    await pool.end();
  }
}

runMigrations().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
