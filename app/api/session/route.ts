import { apiOk, withRoute } from "@/lib/api/http";
import { getSessionState } from "@/lib/auth/session";

export const GET = withRoute(async () => apiOk(await getSessionState()));
