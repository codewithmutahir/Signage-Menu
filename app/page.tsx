import { DashboardApp } from "@/components/dashboard/dashboard-app";
import { loadDashboard } from "@/lib/data/dashboard";

export const dynamic = "force-dynamic";

type HomeSearchParams = Promise<{ mode?: string | string[]; notice?: string | string[] }>;

function firstParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

export default async function HomePage({ searchParams }: { searchParams: HomeSearchParams }) {
  const [params, initial] = await Promise.all([searchParams, loadDashboard()]);
  const authNotice = firstParam(params.notice) === "confirm-email"
    ? "Check your email to confirm your account, then sign in."
    : "";
  return (
    <DashboardApp
      key={initial.session.status}
      initial={initial}
      accountMode={firstParam(params.mode) === "up" ? "up" : "in"}
      authNotice={authNotice}
      turnstileSiteKey={process.env.CLOUDFLARE_TURNSTILE_SITE_KEY ?? ""}
    />
  );
}
