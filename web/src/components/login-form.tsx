"use client";

import Image from "next/image";
import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, LockKeyhole, UserRound } from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ApiError, login } from "@/lib/api";
import { loginSchema, type LoginValues } from "@/lib/schemas";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";

export function LoginForm({ backendError }: { backendError?: string }) {
  const client = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: "", password: "" },
  });
  const mutation = useMutation({
    mutationFn: (values: LoginValues) => login(values.username, values.password),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["session"] });
    },
  });

  const error =
    mutation.error instanceof ApiError
      ? mutation.error.message
      : mutation.isError
        ? "Could not sign in. Check your credentials and try again."
        : undefined;

  return (
    <main className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Brand panel — 13Solutions paper & gold identity */}
      <section className="relative hidden overflow-hidden bg-[#141110] px-12 py-14 text-paper lg:flex lg:flex-col">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(120% 90% at 50% -12%, #3d342c 0%, #241f1c 46%, #141110 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)",
            backgroundSize: "44px 44px",
          }}
        />
        <div
          aria-hidden="true"
          className="paper-grain pointer-events-none absolute inset-0 opacity-[0.05]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 top-1/3 h-80 w-80 rounded-full"
          style={{ background: "radial-gradient(circle, rgba(201,169,110,.22), rgba(0,0,0,0) 65%)" }}
        />

        <div className="relative flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-[13px] border border-gold/40 bg-gold/15">
            <Image src="/13-logo.png" alt="13 Solutions" width={32} height={32} className="h-8 w-8 object-contain" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-[0.14em] text-gold-light">13 SOLUTIONS</p>
            <p className="text-[11px] tracking-wide text-on-dark-muted">Technology. Media. Marketing.</p>
          </div>
        </div>

        <div className="relative my-auto max-w-lg py-16">
          <p className="font-serif text-[52px] italic leading-[1.08] text-paper">
            From the first idea <span className="text-gold-light">to lasting growth.</span>
          </p>
          <p className="mt-6 max-w-sm text-sm leading-relaxed text-on-dark-muted">
            XIII Platform — a considered workspace for your store and counter. Every bill, every item,
            every shift, in one calm place.
          </p>
          <div className="mt-10 flex items-center gap-3 text-[11px] uppercase tracking-[0.18em] text-gold/80">
            <span className="h-px w-8 bg-gold/50" />
            Dream · Build · Achieve
          </div>
        </div>

        <p className="relative text-xs text-on-dark-muted">© 13 Solutions · XIII Platform</p>
      </section>

      {/* Sign-in form — warm paper surface */}
      <section className="paper-grain relative flex items-center justify-center bg-paper px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px] animate-rise">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="flex h-11 w-11 items-center justify-center rounded-[13px] border border-gold/40 bg-cream/70">
              <Image src="/13-logo.png" alt="13 Solutions" width={30} height={30} className="h-[30px] w-[30px] object-contain" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-[0.12em] text-ink">13 SOLUTIONS</p>
              <p className="text-[11px] text-muted">XIII Platform</p>
            </div>
          </div>

          <Card className="shadow-float">
            <CardContent className="p-7 sm:p-9">
              <div className="mb-7">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gold-deep">Workspace access</p>
                <h1 className="mt-2 font-serif text-[36px] font-medium leading-none text-ink">Sign in to XIII</h1>
                <p className="mt-2.5 text-xs text-muted">Enter your credentials to open your counter.</p>
              </div>

              {backendError ? (
                <Notice tone="error" className="mb-5">
                  {backendError}
                </Notice>
              ) : null}

              <form
                className="space-y-4"
                onSubmit={form.handleSubmit((values) => mutation.mutate(values))}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="username">Username</Label>
                  <div className="relative">
                    <UserRound
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      strokeWidth={1.65}
                    />
                    <Input
                      id="username"
                      autoComplete="username"
                      autoFocus
                      placeholder="Administrator"
                      className="pl-10"
                      aria-invalid={Boolean(form.formState.errors.username)}
                      {...form.register("username")}
                    />
                  </div>
                  {form.formState.errors.username && (
                    <p className="text-xs text-rust">{form.formState.errors.username.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password">Password</Label>
                  <div className="relative">
                    <LockKeyhole
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                      strokeWidth={1.65}
                    />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="••••••••"
                      className="pl-10 pr-10"
                      aria-invalid={Boolean(form.formState.errors.password)}
                      {...form.register("password")}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((value) => !value)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-muted transition-colors hover:bg-paper-2 hover:text-ink"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" strokeWidth={1.65} />
                      ) : (
                        <Eye className="h-4 w-4" strokeWidth={1.65} />
                      )}
                    </button>
                  </div>
                  {form.formState.errors.password && (
                    <p className="text-xs text-rust">{form.formState.errors.password.message}</p>
                  )}
                </div>

                {error ? <Notice tone="error">{error}</Notice> : null}

                <Button type="submit" size="lg" className="mt-2 w-full" disabled={mutation.isPending}>
                  {mutation.isPending ? "Signing in…" : "Enter workspace"}
                  {!mutation.isPending ? <ArrowRight className="h-4 w-4" strokeWidth={1.75} /> : null}
                </Button>
              </form>

              <p className="mt-6 border-t border-line pt-5 text-center text-[11px] text-muted">
                Secured by XIII · 13 Solutions
              </p>
            </CardContent>
          </Card>
        </div>
      </section>
    </main>
  );
}
