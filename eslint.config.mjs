import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const ROOT = fileURLToPath(new URL(".", import.meta.url));
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".mjs"]);

function walk(directory) {
  if (!directory) return [];
  const files = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (["node_modules", ".next", ".git"].includes(entry.name)) continue;
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(full));
    else if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) files.push(full);
  }
  return files;
}

// Any module that opts into the server-only boundary must never be reachable
// from a Client Component. The build catches transitively, but this rule gives
// an immediate, actionable error at the offending import.
const SERVER_IMPORTS = new Set(["server-only", "@prisma/client"]);
for (const file of walk(path.join(ROOT, "lib"))) {
  const source = readFileSync(file, "utf8");
  if (!/^\s*import\s+["']server-only["']/m.test(source)) continue;
  const relative = path
    .relative(ROOT, file)
    .split(path.sep)
    .join("/")
    .replace(/\.(ts|tsx|js|mjs)$/, "");
  SERVER_IMPORTS.add(`@/${relative}`);
  if (relative.endsWith("/index")) {
    SERVER_IMPORTS.add(`@/${relative.slice(0, -"/index".length)}`);
  }
}

const clientServerBoundary = {
  rules: {
    "no-server-imports": {
      meta: {
        type: "problem",
        docs: {
          description:
            "Forbid Client Components from importing modules marked as server-only.",
        },
        schema: [],
        messages: {
          forbidden:
            'Un Client Component no puede importar "{{module}}": es un módulo exclusivo del servidor. Mueve el acceso a datos a un Server Component o Server Action, o comparte solo tipos y schemas.',
        },
      },
      create(context) {
        const sourceCode = context.sourceCode ?? context.getSourceCode();
        const program = sourceCode.ast;
        const isClient = program.body.some(
          (node) =>
            node.type === "ExpressionStatement" && node.directive === "use client",
        );
        if (!isClient) return {};

        return {
          ImportDeclaration(node) {
            if (node.importKind === "type") return;
            const onlyTypes =
              node.specifiers.length > 0 &&
              node.specifiers.every(
                (specifier) => specifier.importKind === "type",
              );
            if (onlyTypes) return;

            const moduleName = String(node.source.value);
            if (!SERVER_IMPORTS.has(moduleName)) return;
            context.report({
              node,
              messageId: "forbidden",
              data: { module: moduleName },
            });
          },
        };
      },
    },
  },
};

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    files: [
      "app/**/*.{ts,tsx}",
      "components/**/*.{ts,tsx}",
      "stores/**/*.{ts,tsx}",
    ],
    plugins: { "client-boundary": clientServerBoundary },
    rules: { "client-boundary/no-server-imports": "error" },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;
