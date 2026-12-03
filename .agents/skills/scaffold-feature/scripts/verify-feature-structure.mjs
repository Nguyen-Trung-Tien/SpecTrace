#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function printHelp() {
  console.log(`Usage: node verify-feature-structure.mjs <feature-slug> [--root <repo-root>]

Validates that a SpecTrace vertical feature slice follows standard Monorepo boundaries
across packages/shared, apps/api/src/modules/<feature>, and apps/web/src/features/<feature>.

Options:
  --root <path>   Repository root directory (defaults to current working directory)
  --help, -h      Show this help message
`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  if (args.includes("--help") || args.includes("-h") || args.length === 0) {
    return { help: true };
  }

  let feature = null;
  let root = process.cwd();

  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--root" && args[i + 1]) {
      root = path.resolve(args[i + 1]);
      i += 1;
    } else if (!args[i].startsWith("-")) {
      feature = args[i];
    }
  }

  return { help: false, feature, root };
}

function walkFiles(dirPath, results = []) {
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "dist" || entry.name === ".next") {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, results);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function singularize(slug) {
  if (slug.endsWith("ies")) return `${slug.slice(0, -3)}y`;
  if (slug.endsWith("s")) return slug.slice(0, -1);
  return slug;
}

const parsed = parseArgs(process.argv);
if (parsed.help || !parsed.feature) {
  printHelp();
  process.exit(parsed.help ? 0 : 1);
}

const { feature, root } = parsed;
const singular = singularize(feature);

const checks = [
  {
    layer: "shared",
    path: path.join(root, "packages", "shared", "src", "schemas", `${feature}.schema.ts`),
    altPath: path.join(root, "packages", "shared", "src", "schemas", `${singular}.schema.ts`),
  },
  { layer: "api", path: path.join(root, "apps", "api", "src", "modules", feature, `${feature}.module.ts`) },
  { layer: "api", path: path.join(root, "apps", "api", "src", "modules", feature, `${feature}.controller.ts`) },
  { layer: "api", path: path.join(root, "apps", "api", "src", "modules", feature, `${feature}.service.ts`) },
  { layer: "api", path: path.join(root, "apps", "api", "src", "modules", feature, `${feature}.repository.ts`) },
  { layer: "web", path: path.join(root, "apps", "web", "src", "features", feature, "hooks", "query-keys.ts") },
  { layer: "web", path: path.join(root, "apps", "web", "src", "features", feature, "api", `${feature}.api.ts`) },
];

const missing = [];
const present = [];

for (const item of checks) {
  const existsPrimary = fs.existsSync(item.path);
  const existsAlt = item.altPath ? fs.existsSync(item.altPath) : false;
  if (existsPrimary || existsAlt) {
    present.push(path.relative(root, existsPrimary ? item.path : item.altPath));
  } else {
    missing.push({ layer: item.layer, expected: path.relative(root, item.path) });
  }
}

const boundaryViolations = [];
const apiFiles = walkFiles(path.join(root, "apps", "api", "src", "modules", feature));
for (const file of apiFiles) {
  const content = fs.readFileSync(file, "utf8");
  if (/from\s+["'].*apps\/web|@spectrace\/web/.test(content)) {
    boundaryViolations.push({ file: path.relative(root, file), issue: "API imports from web workspace" });
  }
}

const webFiles = walkFiles(path.join(root, "apps", "web", "src", "features", feature));
for (const file of webFiles) {
  const content = fs.readFileSync(file, "utf8");
  if (/from\s+["'].*apps\/api|@spectrace\/api|drizzle-orm/.test(content)) {
    boundaryViolations.push({ file: path.relative(root, file), issue: "Web imports from api/drizzle" });
  }
}

const sharedFiles = walkFiles(path.join(root, "packages", "shared", "src"));
for (const file of sharedFiles) {
  const content = fs.readFileSync(file, "utf8");
  if (/from\s+["'](@nestjs|drizzle-orm|react|next)/.test(content)) {
    boundaryViolations.push({ file: path.relative(root, file), issue: "Shared package imports framework dependency" });
  }
}

const passed = missing.length === 0 && boundaryViolations.length === 0;
console.log(
  JSON.stringify(
    {
      feature,
      root,
      status: passed ? "PASS" : "FAIL",
      presentCount: present.length,
      missing,
      boundaryViolations,
    },
    null,
    2,
  ),
);

process.exit(passed ? 0 : 1);
