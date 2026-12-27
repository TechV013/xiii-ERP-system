"use client";

import { LoginForm } from "@/components/login-form";
import { ApiError } from "@/lib/api";
import { AppShell } from "@/components/app-shell";
import { useSession } from "@/lib/queries";

export default function Home() {
  const session = useSession();

  if (session.isPending) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-slate-500">Loading workspace…</p>
      </main>
    );
  }

  if (session.isError || !session.data || session.data.user === "Guest") {
    const backendError =
      session.error instanceof ApiError && session.error.status >= 400
        ? `Backend API returned ${session.error.status}. Set BACKEND_URL in Vercel project settings to a public HTTPS Frappe site, then redeploy.`
        : undefined;
    return <LoginForm backendError={backendError} />;
  }

  return <AppShell session={session.data} />;
}
