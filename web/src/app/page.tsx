"use client";

import Image from "next/image";
import { LoginForm } from "@/components/login-form";
import { ApiError } from "@/lib/api";
import { AppShell } from "@/components/app-shell";
import { useSession } from "@/lib/queries";

export default function Home() {
  const session = useSession();

  if (session.isPending) {
    return (
      <main className="paper-grain flex min-h-screen flex-col items-center justify-center gap-4 bg-paper">
        <div className="flex h-14 w-14 animate-pop items-center justify-center rounded-[16px] border border-gold/40 bg-cream/70 shadow-tile">
          <Image src="/13-logo.png" alt="13 Solutions" width={36} height={36} className="h-9 w-9 object-contain" />
        </div>
        <div className="space-y-2 text-center">
          <p className="text-sm font-medium tracking-tight text-ink">XIII Platform</p>
          <div className="skeleton mx-auto h-2 w-32" />
        </div>
      </main>
    );
  }

  if (session.isError || !session.data || session.data.user === "Guest") {
    const backendError =
      session.error instanceof ApiError && session.error.status >= 400
        ? `Backend request failed (${session.error.status}): ${session.error.message}. If the backend is unreachable, set BACKEND_URL in Vercel project settings to a public HTTPS Frappe site and redeploy.`
        : undefined;
    return <LoginForm backendError={backendError} />;
  }

  return <AppShell session={session.data} />;
}
