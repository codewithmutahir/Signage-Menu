import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { requireDeviceToken } from "@/lib/api/validation";
import { loadScreenContent } from "@/lib/data/player";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`player-content:${clientAddress(request)}`, 5000, FIFTEEN_MINUTES);
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["token"]);
  return apiOk(await loadScreenContent(requireDeviceToken(body.token)));
});
