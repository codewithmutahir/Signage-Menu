import type { Metadata } from "next";

import { PlayerApp } from "@/components/player/player-app";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: { absolute: "MenuLoop Player" },
};

export default function PlayerPage() {
  return <PlayerApp />;
}
