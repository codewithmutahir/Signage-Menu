import { withRoute } from "@/lib/api/http";
import { checkDatabaseHealth } from "@/lib/data/health.server";

export const dynamic = "force-dynamic";

// Plain shape (no `data` wrapper) so uptime monitors can read `ok` directly.
export const GET = withRoute(async () => {
  const dbOk = await checkDatabaseHealth();
  const date = new Date();
  const body = dbOk ? { ok: true, time: date.toISOString() } : { ok: false };
  return Response.json(body, {
    status: dbOk ? 200 : 503,
    headers: { "cache-control": "no-store" },
  });
});
