"use client";

import { useEffect, useState } from "react";

import { fetchPlayerContent, pollPairing, requestPairingCode } from "@/lib/api/browser";
import { MenuBoard } from "@/components/board/menu-board";
import { createRequestScope, createSingleFlight } from "@/lib/async/concurrency";
import type { PlayerContent, PlaylistTransition } from "@/lib/menu/types";
import { applyShownContent, decideContent, decidePoll, settleWakeLock, type PlaybackState } from "@/lib/player/playback";

const DEVICE_STORAGE_KEY = "menuloop-device";

function readDeviceToken(): string | null {
  try {
    const raw = localStorage.getItem(DEVICE_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || !("token" in parsed)) return null;
    const token = (parsed as { token: unknown }).token;
    return typeof token === "string" && token.length > 0 && token.length <= 500 ? token : null;
  } catch (error) {
    console.error("Could not read the saved screen token.", error);
    return null;
  }
}

function transitionClass(transition: PlaylistTransition | undefined): string {
  if (transition === "slide") return "pl-enter-slide";
  if (transition === "none") return "pl-enter-none";
  return "pl-enter-fade";
}

export function PlayerApp() {
  const [code, setCode] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [content, setContent] = useState<PlayerContent | null>(null);
  const [frameIndex, setFrameIndex] = useState(0);
  const [enterClass, setEnterClass] = useState("pl-enter-none");
  const [isOffline, setIsOffline] = useState(false);

  useEffect(() => {
    const scope = createRequestScope();
    const polling = createSingleFlight();
    let timer = 0;
    let frameTimer = 0;
    let wakeLock: WakeLockSentinel | null = null;
    let wakeActive = true;
    const playback: PlaybackState = { version: undefined, hasBoard: false };

    function clearTimer() {
      window.clearInterval(timer);
      window.clearTimeout(timer);
      timer = 0;
    }

    function clearFrameTimer() {
      window.clearTimeout(frameTimer);
      frameTimer = 0;
    }

    function isCurrent(sessionId: number, requestId: number): boolean {
      return scope.isSession(sessionId) && scope.isRequest(requestId);
    }

    function scheduleFrames(next: PlayerContent) {
      clearFrameTimer();
      const frames = next.mode === "playlist" ? next.playlist?.frames ?? [] : [];
      if (frames.length === 0) {
        setFrameIndex(0);
        setEnterClass("pl-enter-none");
        return;
      }
      setFrameIndex(0);
      setEnterClass(transitionClass(frames[0]?.transition));
      let index = 0;
      const advance = () => {
        const current = frames[index];
        const delay = Math.max(2, current?.durationSec ?? 10) * 1000;
        frameTimer = window.setTimeout(() => {
          index = (index + 1) % frames.length;
          const frame = frames[index];
          setFrameIndex(index);
          setEnterClass(transitionClass(frame?.transition));
          advance();
        }, delay);
      };
      advance();
    }

    async function runPlayer(token: string) {
      clearTimer();
      clearFrameTimer();
      const session = scope.startSession();
      setMessage(null);
      setCode(null);
      await tick(token, session.session);
      if (!scope.isSession(session.session)) return;
      timer = window.setInterval(() => {
        void tick(token, session.session);
      }, 30_000);
    }

    async function tick(token: string, sessionId: number) {
      const requestId = scope.startRequest();
      let result: Parameters<typeof decideContent>[1];
      try {
        result = { ok: true, content: await fetchPlayerContent(token) };
      } catch (error) {
        console.error(error);
        result = { ok: false };
      }
      const decision = decideContent(playback, result, isCurrent(sessionId, requestId));
      if (decision.type === "ignore") return;
      if (decision.type === "offline") {
        setIsOffline(true);
        return;
      }
      if (decision.type === "unchanged") {
        setIsOffline(false);
        return;
      }
      if (decision.type === "unpair") {
        playback.version = undefined;
        playback.hasBoard = false;
        localStorage.removeItem(DEVICE_STORAGE_KEY);
        clearFrameTimer();
        await beginPairing();
        return;
      }
      const shown = applyShownContent(decision.content);
      playback.version = shown.version;
      playback.hasBoard = shown.hasBoard;
      setIsOffline(false);
      setContent(decision.content);
      scheduleFrames(decision.content);
      setMessage(null);
      setCode(null);
    }

    async function beginPairing() {
      clearTimer();
      clearFrameTimer();
      const session = scope.startSession();
      setContent(null);
      setIsOffline(false);
      playback.version = undefined;
      playback.hasBoard = false;
      try {
        const issued = await requestPairingCode();
        if (!scope.isSession(session.session)) return;
        setMessage(null);
        setCode(issued.code);
        timer = window.setInterval(() => {
          if (!scope.isSession(session.session) || !polling.tryEnter()) return;
          const requestId = scope.startRequest();
          void (async () => {
            try {
              const result = await pollPairing(issued.code, issued.secret);
              const decision = decidePoll(result, isCurrent(session.session, requestId));
              if (decision.type === "paired") {
                clearTimer();
                localStorage.setItem(DEVICE_STORAGE_KEY, JSON.stringify({ token: decision.token }));
                setCode(null);
                await runPlayer(decision.token);
              } else if (decision.type === "expired") {
                clearTimer();
                await beginPairing();
              }
            } catch (error) {
              console.error(error);
            } finally {
              polling.leave();
            }
          })();
        }, 3000);
      } catch (error) {
        console.error(error);
        if (!scope.isSession(session.session)) return;
        setCode(null);
        setMessage("Cannot reach MenuLoop. Trying again...");
        timer = window.setTimeout(() => {
          if (!scope.isSession(session.session)) return;
          void beginPairing();
        }, 5000);
      }
    }

    document.documentElement.classList.add("is-player");
    void navigator.wakeLock?.request("screen").then(async (lock) => {
      const kept = await settleWakeLock(lock, wakeActive);
      if (kept) wakeLock = kept;
    }).catch((error: unknown) => {
      // Browsers deny the wake lock until the page is visible and has had a user gesture. A TV grants it later; the player still runs.
      if (error instanceof DOMException && (error.name === "NotAllowedError" || error.name === "SecurityError")) return;
      console.error("Screen wake lock was not granted.", error);
    });
    const savedToken = readDeviceToken();
    if (savedToken) void runPlayer(savedToken);
    else void beginPairing();

    return () => {
      wakeActive = false;
      scope.startSession();
      clearTimer();
      clearFrameTimer();
      document.documentElement.classList.remove("is-player");
      void wakeLock?.release().catch(() => undefined);
    };
  }, []);

  const playlistFrames = content?.mode === "playlist" ? content.playlist?.frames ?? [] : [];
  const activeFrame = playlistFrames[frameIndex] ?? playlistFrames[0];
  const boardOrientation = activeFrame?.orientation ?? content?.screen.orientation ?? "landscape";
  const boardZones = activeFrame?.zones ?? content?.screen.zones ?? [];
  const hasBoard = boardZones.length > 0;

  if (content && hasBoard) {
    return (
      <>
        <div key={`${content.version}-${frameIndex}`} className={`player-frame ${enterClass}`}>
          <MenuBoard className="player-board" orientation={boardOrientation} zones={boardZones} items={content.items} />
        </div>
        {isOffline ? <div className="player-status">Offline. Showing the last content.</div> : null}
      </>
    );
  }

  return (
    <div className="player-message">
      <div>
        {content ? (
          <>
            <p style={{ opacity: 0.7 }}>Connected</p>
            <h1 className="player-connected">{content.screen.name}</h1>
            <p>No design yet. In MenuLoop, open Screens and click Design.</p>
          </>
        ) : code ? (
          <>
            <p>Pair this screen</p>
            <h1>{code}</h1>
            <p>In MenuLoop, open Screens and enter this code.</p>
          </>
        ) : (
          <p>{message ?? "Connecting..."}</p>
        )}
      </div>
    </div>
  );
}
