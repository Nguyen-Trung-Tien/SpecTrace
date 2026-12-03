#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function printHelp() {
  console.log(`Usage: node static-audit.mjs [target-dir]

Scans TypeScript/TSX files in SpecTrace (backend/, frontend/, and packages/) for static red flags across
architecture boundaries, security (XSS/secrets), concurrency, timezone, and SSE leaks.

Options:
  --help, -h   Show this help message
`);
}

function walkCodeFiles(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (["node_modules", "dist", ".next", ".git", ".agents"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkCodeFiles(full, results);
    } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      results.push(full);
    }
  }
  return results;
}

const arg = process.argv[2];
if (arg === "--help" || arg === "-h") {
  printHelp();
  process.exit(0);
}

const targetRoot = path.resolve(arg || process.cwd());
const scanDirs = ["backend", "frontend", "packages"].map((d) => path.join(targetRoot, d));
const files = scanDirs.flatMap((d) => walkCodeFiles(d));
const findings = [];

for (const file of files) {
  const rel = path.relative(targetRoot, file).replace(/\\/g, "/");
  const isTest = /\.(spec|test|e2e-spec)\.(ts|tsx)$/.test(rel);
  const content = fs.readFileSync(file, "utf8");
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;

    if (rel.startsWith("backend/") && /from\s+["'].*frontend|@spectrace\/web/.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "cross-app-import", message: "Backend imports from frontend workspace" });
    }
    if (rel.startsWith("frontend/") && /from\s+["'].*backend|@spectrace\/api|drizzle-orm/.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "cross-app-import", message: "Frontend imports from backend or drizzle-orm" });
    }
    if (rel.startsWith("packages/shared/") && /from\s+["'](@nestjs|drizzle-orm|react|next)/.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "shared-framework-dep", message: "Shared package imports framework dependency" });
    }
    if (!isTest && /SELECT\s+MAX\s*\(/i.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "non-atomic-counter", message: "SELECT MAX() detected; use project_counters atomic upsert" });
    }
    if (!isTest && /dangerouslySetInnerHTML/.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "xss-dangerously-set-html", message: "dangerouslySetInnerHTML forbidden; use react-markdown + rehype-sanitize" });
    }
    if (!isTest && /localStorage\.(setItem|getItem)\([^)]*accessToken/i.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "token-in-localstorage", message: "Store accessToken in memory store, never localStorage" });
    }
    if (rel.includes("/db/schema/") && /\btimestamp\s*\(/.test(line) && !/withTimezone\s*:\s*true/.test(line)) {
      findings.push({ severity: "P0", file: rel, line: lineNum, rule: "missing-timestamptz", message: "Drizzle timestamp() must specify { withTimezone: true }" });
    }
    if (!isTest && /(@ts-ignore|:\s*any\b|\bas\s+any\b)/.test(line)) {
      findings.push({ severity: "P1", file: rel, line: lineNum, rule: "strict-type-safety", message: "Forbidden any or @ts-ignore detected" });
    }
  });

  if (!isTest && /\bsetInterval\s*\(/.test(content) && !/\bclearInterval\s*\(/.test(content)) {
    findings.push({ severity: "P0", file: rel, line: 1, rule: "uncleaned-interval", message: "setInterval used without clearInterval in the same module" });
  }
}

const p0Count = findings.filter((f) => f.severity === "P0").length;
const p1Count = findings.filter((f) => f.severity === "P1").length;

console.log(
  JSON.stringify(
    {
      targetRoot,
      status: p0Count > 0 ? "FAIL" : "PASS",
      filesScanned: files.length,
      p0Count,
      p1Count,
      findings,
    },
    null,
    2,
  ),
);

process.exit(p0Count > 0 ? 1 : 0);
