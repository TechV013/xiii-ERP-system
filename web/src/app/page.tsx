"use client";

import { LoginForm } from "@/components/login-form";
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
    return <LoginForm />;
  }

  return <AppShell session={session.data} />;
}
