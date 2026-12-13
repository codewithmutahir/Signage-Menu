import { describe, expect, it, vi } from "vitest";

import { createInFlightFetch, createResourceGate } from "@/lib/async/resource-gate";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createInFlightFetch", () => {
  it("shares one pending fetch between concurrent callers", async () => {
    const pending = deferred<string[]>();
    const fetcher = vi.fn(() => pending.promise);
    const flight = createInFlightFetch<string[]>();

    const first = flight.run(fetcher);
    const second = flight.run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);

    pending.resolve(["a"]);
    await expect(first).resolves.toEqual(["a"]);
    await expect(second).resolves.toEqual(["a"]);
  });

  it("starts a fresh fetch on force and keeps the newest result", async () => {
    const slow = deferred<string>();
    const fresh = deferred<string>();
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(slow.promise)
      .mockReturnValueOnce(fresh.promise);
    const flight = createInFlightFetch<string>();

    const older = flight.run(fetcher);
    const forced = flight.run(fetcher, { force: true });
    expect(fetcher).toHaveBeenCalledTimes(2);

    // Old fetch finishes first; the newer one is still pending.
    slow.resolve("old");
    await expect(older).resolves.toBe("old");

    // A normal call while the newer fetch is pending must join it, not start a third.
    const joined = flight.run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);

    fresh.resolve("new");
    await expect(forced).resolves.toBe("new");
    await expect(joined).resolves.toBe("new");
  });

  it("reset() drops a pending fetch so a new caller never gets its result", async () => {
    const oldUser = deferred<string>();
    const newUser = deferred<string>();
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockReturnValueOnce(oldUser.promise)
      .mockReturnValueOnce(newUser.promise);
    const flight = createInFlightFetch<string>();

    const stale = flight.run(fetcher);
    flight.reset();

    const fresh = flight.run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);

    // The old fetch finishing late must not clear the new fetch's slot.
    oldUser.resolve("old user data");
    await expect(stale).resolves.toBe("old user data");

    const joined = flight.run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);

    newUser.resolve("new user data");
    await expect(fresh).resolves.toBe("new user data");
    await expect(joined).resolves.toBe("new user data");
  });

  it("starts a new fetch once the previous one has settled", async () => {
    const fetcher = vi.fn(() => Promise.resolve(1));
    const flight = createInFlightFetch<number>();

    await flight.run(fetcher);
    await flight.run(fetcher);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("clears the pending slot on failure so a retry really fetches again", async () => {
    const boom = new Error("network");
    const fetcher = vi
      .fn<() => Promise<number>>()
      .mockRejectedValueOnce(boom)
      .mockResolvedValueOnce(42);
    const flight = createInFlightFetch<number>();

    await expect(flight.run(fetcher)).rejects.toBe(boom);
    await expect(flight.run(fetcher)).resolves.toBe(42);
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

describe("createResourceGate (existing API)", () => {
  it("loads once until invalidated or forced", () => {
    const gate = createResourceGate();
    expect(gate.shouldLoad()).toBe(true);
    gate.markLoaded();
    expect(gate.shouldLoad()).toBe(false);
    expect(gate.shouldLoad(true)).toBe(true);
    gate.invalidate();
    expect(gate.shouldLoad()).toBe(true);
  });
});
