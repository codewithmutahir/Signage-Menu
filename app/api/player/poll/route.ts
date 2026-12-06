import { apiOk, assertAllowedKeys, clientAddress, enforceRateLimit, readJsonObject, withRoute } from "@/lib/api/http";
import { requirePairingCode, requireSecret } from "@/lib/api/validation";
import { pollPairing } from "@/lib/data/player";

const FIFTEEN_MINUTES = 15 * 60 * 1000;

export const POST = withRoute(async (request) => {
  await enforceRateLimit(`pairing-poll:${clientAddress(request)}`, 5000, FIFTEEN_MINUTES);
  const body = await readJsonObject(request);
  assertAllowedKeys(body, ["code", "secret"]);
  return apiOk(await pollPairing(requirePairingCode(body.code), requireSecret(body.secret)));
});
