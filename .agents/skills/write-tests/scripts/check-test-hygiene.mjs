#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function printHelp() {
  console.log(`Usage: node check-test-hygiene.mjs [target-dir]

Scans SpecTrace test files (*.spec.ts, *.test.ts, *.e2e-spec.ts, *.spec.tsx) for:
  - Skipped or focused tests (.skip, .only)
  - Hardcoded spectrace_dev database references inside test files
  - Trivial tautology assertions such as expect(true).toBe(true)

Options:
  --help, -h   Show this help message
`);
}

function walkTests(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (["node_modules", "dist", ".next", ".git", ".agents"].includes(entry.name)) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkTests(full, results);
    } else if (/\.(spec|test|e2e-spec)\.(ts|tsx)$/.test(entry.name)) {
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
const files = scanDirs.flatMap((d) => walkTests(d));
const violations = [];

for (const file of files) {
  const rel = path.relative(targetRoot, file).replace(/\\/g, "/");
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);

  lines.forEach((line, idx) => {
    const lineNum = idx + 1;
    if (/\b(it|test|describe)\.(skip|only)\s*\(/.test(line)) {
      violations.push({ file: rel, line: lineNum, rule: "no-skip-or-only", message: "Skipped or focused test blocks are forbidden" });
    }
    if (/spectrace_dev/.test(line)) {
      violations.push({ file: rel, line: lineNum, rule: "no-dev-db-in-tests", message: "Tests must target TEST_DATABASE_URL, never spectrace_dev" });
    }
    if (/expect\s*\(\s*(true|false|1)\s*\)\s*\.toBe\s*\(\s*\1\s*\)/.test(line)) {
      violations.push({ file: rel, line: lineNum, rule: "no-tautology-assertion", message: "Trivial tautology assertion detected" });
    }
  });
}

const passed = violations.length === 0;
console.log(
  JSON.stringify(
    {
      targetRoot,
      status: passed ? "PASS" : "FAIL",
      testFilesScanned: files.length,
      violationCount: violations.length,
      violations,
    },
    null,
    2,
  ),
);

process.exit(passed ? 0 : 1);
