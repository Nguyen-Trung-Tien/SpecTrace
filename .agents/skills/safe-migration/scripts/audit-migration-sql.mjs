#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

const SOFT_DELETABLE_TABLES = ["projects", "requirements", "test_cases", "test_runs", "bugs"];

function printHelp() {
  console.log(`Usage: node audit-migration-sql.mjs <sql-file-or-directory>

Audits Drizzle-generated PostgreSQL migration SQL files against SpecTrace safety rules:
  ERROR: DROP TABLE, DROP COLUMN, TRUNCATE, bare TIMESTAMP (non-UTC), ADD COLUMN NOT NULL without DEFAULT
  WARN:  Unique index on soft-deletable tables missing WHERE deleted_at IS NULL, non-concurrent CREATE INDEX

Options:
  --help, -h   Show this help message
`);
}

function collectSqlFiles(targetPath) {
  if (!fs.existsSync(targetPath)) return [];
  const stat = fs.statSync(targetPath);
  if (stat.isFile()) {
    return targetPath.endsWith(".sql") ? [targetPath] : [];
  }
  const files = [];
  for (const entry of fs.readdirSync(targetPath, { withFileTypes: true })) {
    const full = path.join(targetPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectSqlFiles(full));
    } else if (entry.name.endsWith(".sql")) {
      files.push(full);
    }
  }
  return files.sort();
}

function auditFile(filePath) {
  const raw = fs.readFileSync(filePath, "utf8");
  const lines = raw.split(/\r?\n/);
  const findings = [];

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("--")) return;

    if (/\bDROP\s+TABLE\b/i.test(trimmed)) {
      findings.push({ severity: "ERROR", line: lineNum, rule: "no-drop-table", message: "DROP TABLE detected; requires explicit Expand-and-Contract sign-off" });
    }
    if (/\bDROP\s+COLUMN\b/i.test(trimmed)) {
      findings.push({ severity: "ERROR", line: lineNum, rule: "no-drop-column", message: "DROP COLUMN detected; ensure previous release stopped reading/writing this column" });
    }
    if (/\bTRUNCATE\b/i.test(trimmed)) {
      findings.push({ severity: "ERROR", line: lineNum, rule: "no-truncate", message: "TRUNCATE is forbidden in migrations" });
    }
    if (/\bTIMESTAMP\b(?!\s+WITH\s+TIME\s+ZONE|\s*TZ)/i.test(trimmed)) {
      findings.push({ severity: "ERROR", line: lineNum, rule: "require-timestamptz", message: "Use TIMESTAMPTZ / TIMESTAMP WITH TIME ZONE instead of bare TIMESTAMP" });
    }
    if (/\bADD\s+COLUMN\b/i.test(trimmed) && /\bNOT\s+NULL\b/i.test(trimmed) && !/\bDEFAULT\b/i.test(trimmed)) {
      findings.push({ severity: "ERROR", line: lineNum, rule: "not-null-needs-default", message: "ADD COLUMN ... NOT NULL without DEFAULT fails on populated tables" });
    }
    if (/\bCREATE\s+UNIQUE\s+INDEX\b/i.test(trimmed)) {
      const matchesSoftTable = SOFT_DELETABLE_TABLES.some((t) => new RegExp(`\\bON\\s+"?${t}"?\\b`, "i").test(trimmed));
      if (matchesSoftTable && !/WHERE\s+.*deleted_at\s+IS\s+NULL/i.test(trimmed)) {
        findings.push({ severity: "WARN", line: lineNum, rule: "partial-unique-soft-delete", message: "Unique index on soft-deletable table should include WHERE deleted_at IS NULL" });
      }
    }
    if (/\bCREATE\s+(?:UNIQUE\s+)?INDEX\b/i.test(trimmed) && !/\bCONCURRENTLY\b/i.test(trimmed)) {
      findings.push({ severity: "WARN", line: lineNum, rule: "consider-concurrent-index", message: "Consider CREATE INDEX CONCURRENTLY for large populated tables" });
    }
  });

  return findings;
}

const arg = process.argv[2];
if (!arg || arg === "--help" || arg === "-h") {
  printHelp();
  process.exit(arg ? 0 : 1);
}

const resolvedTarget = path.resolve(arg);
if (!fs.existsSync(resolvedTarget)) {
  console.log(JSON.stringify({ target: resolvedTarget, status: "PASS", filesScanned: 0, note: "Target path does not exist yet", findings: [] }, null, 2));
  process.exit(0);
}

const sqlFiles = collectSqlFiles(resolvedTarget);
const allFindings = [];

for (const file of sqlFiles) {
  const fileFindings = auditFile(file).map((f) => ({ file: path.relative(process.cwd(), file), ...f }));
  allFindings.push(...fileFindings);
}

const errorCount = allFindings.filter((f) => f.severity === "ERROR").length;
const warnCount = allFindings.filter((f) => f.severity === "WARN").length;

console.log(
  JSON.stringify(
    {
      target: resolvedTarget,
      status: errorCount > 0 ? "FAIL" : "PASS",
      filesScanned: sqlFiles.length,
      errorCount,
      warnCount,
      findings: allFindings,
    },
    null,
    2,
  ),
);

process.exit(errorCount > 0 ? 1 : 0);
