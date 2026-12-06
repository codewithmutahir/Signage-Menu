import { apiOk, clientAddress, enforceRateLimit, withRoute } from "@/lib/api/http";
import { requestPairingCode } from "@/lib/data/player";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`pairing-code:${clientAddress(request)}`, 60, FIFTEEN_MINUTES);
  return apiOk(await requestPairingCode());
});
