import { OPENAPI_DOCUMENT } from "@/lib/api/openapi";

// Public and cacheable: the document has no org data and changes only with a deploy.
export function GET() {
  return Response.json(OPENAPI_DOCUMENT, {
    headers: { "cache-control": "public, max-age=300" },
  });
}
