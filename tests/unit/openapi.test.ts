import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { OPENAPI_DOCUMENT } from "@/lib/api/openapi";

// Fails when a route is added or removed without updating lib/api/openapi.ts.
const API_ROOT = join(process.cwd(), "app", "api");
const HTTP_METHODS = ["get", "post", "put", "patch", "delete"] as const;
const EXPORTED_METHOD = /export\s+(?:const|function|async function)\s+(GET|POST|PUT|PATCH|DELETE)\b/g;

function findRouteFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return findRouteFiles(full);
    return name === "route.ts" ? [full] : [];
  });
}

/** Maps app/api/items/[id]/route.ts to the OpenAPI path /items/{id}. The v1 folder holds the spec route itself. */
function routePathOf(file: string): string | null {
  const rel = relative(API_ROOT, dirname(file)).split(sep).join("/");
  if (rel === "v1" || rel.startsWith("v1/")) return null;
  return rel === "" ? "/" : `/${rel.replace(/\[([^\]]+)\]/g, "{$1}")}`;
}

function exportedMethodsOf(file: string): string[] {
  const source = readFileSync(file, "utf8");
  return [...source.matchAll(EXPORTED_METHOD)].map((match) => match[1]!.toLowerCase()).sort();
}

const documentedPaths = OPENAPI_DOCUMENT.paths as Record<string, Record<string, unknown>>;

function documentedMethodsOf(path: string): string[] {
  return HTTP_METHODS.filter((method) => method in (documentedPaths[path] ?? {})).sort();
}

describe("OpenAPI document", () => {
  const routes = findRouteFiles(API_ROOT)
    .map((file) => ({ file, path: routePathOf(file) }))
    .filter((route): route is { file: string; path: string } => route.path !== null);

  it("documents every route file with the same HTTP methods", () => {
    for (const { file, path } of routes) {
      expect(documentedPaths[path], `${path} is missing from lib/api/openapi.ts`).toBeDefined();
      expect(documentedMethodsOf(path), `${path} methods`).toEqual(exportedMethodsOf(file));
    }
  });

  it("does not document paths that have no route file", () => {
    const routePaths = new Set(routes.map((route) => route.path));
    for (const path of Object.keys(documentedPaths)) {
      expect(routePaths.has(path), `${path} has no route in app/api`).toBe(true);
    }
  });

  it("uses unique operationIds", () => {
    const ids = Object.values(documentedPaths).flatMap((operations) =>
      HTTP_METHODS.flatMap((method) => {
        const operation = operations[method] as { operationId?: string } | undefined;
        return operation?.operationId ? [operation.operationId] : [];
      }),
    );
    expect(new Set(ids).size).toBe(ids.length);
  });
});
