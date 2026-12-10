import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SOURCE_DIRS = ["app", "components", "lib", "stores"];
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".mjs"];
const IMPORT_PATTERNS = [
  /\bfrom\s*["']([^"']+)["']/g,
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
  /\bimport\s+["']([^"']+)["']/g,
];

function walk(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (SOURCE_EXTENSIONS.includes(path.extname(entry.name))) files.push(full);
  }
  return files;
}

/** Returns the first meaningful line, skipping comments and blank lines. */
function firstDirective(source: string): string {
  const lines = source.replace(/^\uFEFF/, "").split(/\r?\n/);
  let inBlockComment = false;
  for (const raw of lines) {
    let line = raw.trim();
    if (inBlockComment) {
      const end = line.indexOf("*/");
      if (end === -1) continue;
      line = line.slice(end + 2).trim();
      inBlockComment = false;
      if (!line) continue;
    }
    if (!line) continue;
    if (line.startsWith("//")) continue;
    if (line.startsWith("/*")) {
      const end = line.indexOf("*/");
      if (end === -1) {
        inBlockComment = true;
        continue;
      }
      line = line.slice(end + 2).trim();
      if (!line) continue;
    }
    return line;
  }
  return "";
}

function hasDirective(source: string, directive: "use client" | "use server") {
  return firstDirective(source).startsWith(`"${directive}"`) ||
    firstDirective(source).startsWith(`'${directive}'`);
}

const files = SOURCE_DIRS.flatMap((directory) =>
  walk(path.join(ROOT, directory)),
);
const fileSet = new Set(files);

function resolveLocalImport(fromFile: string, specifier: string): string | null {
  let base: string;
  if (specifier.startsWith("@/")) {
    base = path.join(ROOT, specifier.slice(2));
  } else if (specifier.startsWith(".")) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else {
    return null;
  }

  const candidates = [
    base,
    ...SOURCE_EXTENSIONS.map((extension) => base + extension),
    ...SOURCE_EXTENSIONS.map((extension) => path.join(base, `index${extension}`)),
  ];
  return candidates.find((candidate) => fileSet.has(candidate)) ?? null;
}

function localImports(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const dependencies = new Set<string>();
  for (const pattern of IMPORT_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      const resolved = resolveLocalImport(file, match[1]);
      if (resolved) dependencies.add(resolved);
    }
  }
  return [...dependencies];
}

const sourceByFile = new Map(
  files.map((file) => [file, readFileSync(file, "utf8")] as const),
);

const directServerOnly = new Set(
  files.filter((file) =>
    /^\s*import\s+["']server-only["']/m.test(sourceByFile.get(file) ?? ""),
  ),
);

// Propagate the server-only boundary to every module that (transitively)
// imports one. A `"use server"` action module is a valid boundary for clients,
// so it is excluded when checking client imports.
const importers = new Map<string, string[]>();
for (const file of files) {
  for (const dependency of localImports(file)) {
    const list = importers.get(dependency) ?? [];
    list.push(file);
    importers.set(dependency, list);
  }
}

const contaminated = new Set(directServerOnly);
const queue = [...directServerOnly];
while (queue.length > 0) {
  const current = queue.pop()!;
  for (const importer of importers.get(current) ?? []) {
    if (contaminated.has(importer)) continue;
    contaminated.add(importer);
    queue.push(importer);
  }
}

const serverActionFiles = new Set(
  files.filter((file) => hasDirective(sourceByFile.get(file) ?? "", "use server")),
);

describe("client/server module boundary", () => {
  it("does not let Client Components import server-only modules", () => {
    const violations: string[] = [];

    for (const file of files) {
      if (!hasDirective(sourceByFile.get(file) ?? "", "use client")) continue;
      for (const dependency of localImports(file)) {
        if (serverActionFiles.has(dependency)) continue;
        if (!contaminated.has(dependency)) continue;
        violations.push(
          `${path.relative(ROOT, file)} -> ${path.relative(ROOT, dependency)}`,
        );
      }
    }

    expect(violations).toEqual([]);
  });

  it("keeps the shared agent proposal module free of server-only imports", () => {
    const source = sourceByFile.get(path.join(ROOT, "lib/agent/proposals.ts")) ?? "";
    expect(source).not.toMatch(/["']server-only["']/);
    expect(source).not.toMatch(/["']@prisma\/client["']/);
    expect(source).not.toMatch(/["']@\/lib\/db["']/);
  });
});
