export type RequestStamp = {
  session: number;
  request: number;
};

/** Tracks the newest session and the newest request so a slower response can be dropped. */
export function createRequestScope() {
  let session = 0;
  let request = 0;

  return {
    startSession(): RequestStamp {
      session += 1;
      request += 1;
      return { session, request };
    },
    startRequest(): number {
      request += 1;
      return request;
    },
    isSession(sessionId: number): boolean {
      return sessionId === session;
    },
    isRequest(requestId: number): boolean {
      return requestId === request;
    },
  };
}

/** Lets one async action through and rejects the rest until it finishes. */
export function createSingleFlight() {
  let active = false;

  return {
    tryEnter(): boolean {
      if (active) return false;
      active = true;
      return true;
    },
    leave(): void {
      active = false;
    },
  };
}
