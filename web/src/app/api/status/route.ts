import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const raw = process.env.BACKEND_URL?.trim();
  const configured = Boolean(raw && raw !== "http://127.0.0.1:8000" && raw !== "http://localhost:8000");
  let host: string | null = null;
  let probeStatus: number | null = null;
  let probeError: string | null = null;

  if (raw) {
    try {
      host = new URL(raw).host;
    } catch {
      probeError = "BACKEND_URL is not a valid URL";
    }
  }

  if (configured && raw) {
    try {
      const response = await fetch(`${raw.replace(/\/$/, "")}/api/method/xiii_core.api.get_session_context`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        signal: AbortSignal.timeout(4_000),
        cache: "no-store",
      });
      probeStatus = response.status;
    } catch (error) {
      probeError = error instanceof Error ? error.message : "Backend unreachable";
    }
  }

  return NextResponse.json({
    configured,
    backendHost: host,
    probeStatus,
    probeError,
    hint: configured
      ? null
      : "Set BACKEND_URL to a public HTTPS Frappe site URL in Vercel project settings, then redeploy.",
  });
}
