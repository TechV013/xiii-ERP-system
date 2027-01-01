"use client";

import Image from "next/image";
import {
  Boxes,
  CircleUserRound,
  LayoutDashboard,
  LogOut,
  Package,
  QrCode,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
} from "lucide-react";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Pill } from "@/components/ui/tile";
import { Select } from "@/components/ui/input";
import { Dashboard } from "@/components/dashboard";
import { PosTerminal } from "@/components/pos-terminal";
import { ProductsPanel } from "@/components/products-panel";
import { QrLabelsPanel } from "@/components/qr-labels-panel";
import { ReturnsPanel } from "@/components/returns-panel";
import { StockPanel } from "@/components/stock-panel";
import { useInvalidate, useLogout } from "@/lib/queries";
import type { SessionContext } from "@/lib/types";
import { cn } from "@/lib/utils";

type Tab = "pos" | "overview" | "items" | "labels" | "returns" | "stock";

const NAV: ReadonlyArray<{
  id: Tab;
  label: string;
  description: string;
  icon: React.ReactNode;
}> = [
  { id: "pos", label: "Counter / POS", description: "Scan, bill and collect", icon: <ShoppingBag strokeWidth={1.65} /> },
  { id: "overview", label: "Overview", description: "Today at a glance", icon: <LayoutDashboard strokeWidth={1.65} /> },
  { id: "items", label: "Items & stock in", description: "Catalog and receiving", icon: <Package strokeWidth={1.65} /> },
  { id: "labels", label: "QR labels", description: "Print product QR codes", icon: <QrCode strokeWidth={1.65} /> },
  { id: "returns", label: "Returns", description: "Refunds and restock", icon: <RotateCcw strokeWidth={1.65} /> },
  { id: "stock", label: "Stock ledger", description: "Balances and history", icon: <Boxes strokeWidth={1.65} /> },
];

export function AppShell({ session }: { session: SessionContext }) {
  const [company, setCompany] = useState(session.default_company ?? session.companies[0] ?? "");
  const [branch, setBranch] = useState(() =>
    session.default_company ? (session.branches[session.default_company]?.[0] ?? "") : "",
  );
  const [tab, setTab] = useState<Tab>("pos");
  const logout = useLogout();
  const client = useInvalidate();

  const branches = session.branches[company] ?? [];
  const active = NAV.find((item) => item.id === tab) ?? NAV[0];

  const refresh = () => void client.invalidateQueries();

  return (
    <div className="flex min-h-screen bg-paper text-ink">
      {/* Skip link */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-50 focus:rounded-[10px] focus:border focus:border-gold focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-ink focus:shadow-float"
      >
        Skip to content
      </a>

      {/* Global icon rail - minimalist Frappe Desk structure */}
      <aside
        aria-label="Sections"
        className="sticky top-0 hidden h-screen w-[68px] shrink-0 flex-col items-center border-r border-line/80 bg-paper-2/60 py-4 md:flex"
      >
        <div
          className="mb-6 flex h-11 w-11 items-center justify-center rounded-[13px] border border-gold/40 bg-cream/70 shadow-[inset_0_1px_0_rgba(255,255,255,.6)]"
          title="XIII Platform · 13 Solutions"
        >
          <Image src="/13-logo.png" alt="13 Solutions" width={32} height={32} className="h-8 w-8 object-contain" />
        </div>

        <div className="flex flex-1 flex-col items-center gap-2">
          {NAV.map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.label}
                aria-label={item.label}
                aria-current={selected ? "page" : undefined}
                onClick={() => setTab(item.id)}
                className={cn(
                  "flex h-11 w-11 items-center justify-center rounded-[12px] transition-all duration-200 ease-[var(--ease-spring)]",
                  selected
                    ? "border border-line/80 bg-white text-ink shadow-tile"
                    : "border border-transparent text-ink-3 hover:bg-white/60 hover:text-ink",
                )}
              >
                <span className="[&>svg]:h-5 [&>svg]:w-5">{item.icon}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2 border-t border-line/80 pt-3">
          <button
            type="button"
            title="Refresh data"
            aria-label="Refresh data"
            onClick={refresh}
            className="flex h-10 w-10 items-center justify-center rounded-[11px] text-ink-3 transition-colors hover:bg-white/60 hover:text-ink active:scale-[0.94]"
          >
            <RefreshCw className="h-[18px] w-[18px]" strokeWidth={1.65} />
          </button>
          <button
            type="button"
            title="Sign out"
            aria-label="Sign out"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            className="flex h-10 w-10 items-center justify-center rounded-[11px] text-ink-3 transition-colors hover:bg-rust/10 hover:text-rust active:scale-[0.94] disabled:opacity-50"
          >
            <LogOut className="h-[18px] w-[18px]" strokeWidth={1.65} />
          </button>
        </div>
      </aside>

      {/* Context panel - workspace switch + active section list */}
      <aside
        aria-label="Workspace"
        className="sticky top-0 hidden h-screen w-[244px] shrink-0 flex-col border-r border-line/80 bg-paper-2/60 px-3 py-4 md:flex"
      >
        <div className="px-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">Workspace</p>
          <div className="mt-2.5 space-y-2">
            <Select
              aria-label="Company"
              value={company}
              onChange={(event) => {
                setCompany(event.target.value);
                setBranch(session.branches[event.target.value]?.[0] ?? "");
              }}
            >
              {session.companies.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
            <Select aria-label="Branch" value={branch} onChange={(event) => setBranch(event.target.value)}>
              <option value="">All branches</option>
              {branches.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="mt-6 px-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">XIII Retail</p>
        </div>
        <nav className="mt-2 flex-1 space-y-1">
          {NAV.map((item) => {
            const selected = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-current={selected ? "page" : undefined}
                className={cn(
                  "group flex w-full items-center gap-2.5 rounded-[10px] px-2.5 py-2.5 text-left transition-all duration-200 ease-[var(--ease-spring)]",
                  selected
                    ? "border border-line/80 bg-white text-ink shadow-tile"
                    : "border border-transparent text-ink-3 hover:bg-white/60 hover:text-ink",
                )}
              >
                <span className={cn("[&>svg]:h-4 [&>svg]:w-4", selected ? "text-gold-deep" : "text-muted")}>
                  {item.icon}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium">{item.label}</span>
                  <span className="block truncate text-[11px] text-muted">{item.description}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-3 flex items-center gap-2.5 rounded-[12px] border border-line/80 bg-white/80 px-3 py-2.5 shadow-tile">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-parchment text-ink-2">
            <CircleUserRound className="h-4 w-4" strokeWidth={1.65} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-ink">{session.user}</p>
            <p className="truncate text-[11px] text-muted">{session.read_only ? "Read only" : "Active session"}</p>
          </div>
        </div>
      </aside>

      {/* Main canvas */}
      <div className="flex min-w-0 flex-1 flex-col pb-16 md:pb-0">
        <header className="glass-bar sticky top-0 z-20 flex items-center gap-3 border-b border-line/80 px-4 py-3 md:px-6">
          <div className="flex items-center gap-2 md:hidden">
            <Image src="/13-logo.png" alt="13 Solutions" width={28} height={28} className="h-7 w-7 object-contain" />
            <span className="text-sm font-semibold tracking-tight text-ink">XIII</span>
          </div>
          <div className="hidden items-center gap-2 text-xs text-muted md:flex">
            <span>XIII Platform</span>
            <span className="text-parchment-3">/</span>
            <span className="font-medium text-ink-2">{active.label}</span>
          </div>

          <div className="ml-auto flex min-w-0 items-center gap-1.5 sm:gap-2">
            <div className="flex min-w-0 items-center gap-1.5 md:hidden">
              <Select
                aria-label="Company"
                className="h-8 w-24 min-w-0 text-xs"
                value={company}
                onChange={(event) => {
                  setCompany(event.target.value);
                  setBranch(session.branches[event.target.value]?.[0] ?? "");
                }}
              >
                {session.companies.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
              <Select
                aria-label="Branch"
                className="h-8 w-20 min-w-0 text-xs"
                value={branch}
                onChange={(event) => setBranch(event.target.value)}
              >
                <option value="">All branches</option>
                {branches.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </Select>
              <Pill className="hidden lg:inline-flex">{branch || "All branches"}</Pill>
              <Button variant="outline" size="sm" onClick={refresh} className="gap-1.5">
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span className="hidden sm:inline">Refresh</span>
              </Button>
              <button
                type="button"
                onClick={() => logout.mutate()}
                disabled={logout.isPending}
                aria-label="Sign out"
                title={`Sign out (${session.user})`}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-line bg-white text-ink-3 transition-colors hover:text-ink md:hidden"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 md:px-7 md:py-7" key={tab}>
          {!company ? (
            <Card>
              <EmptyState
                icon={<CircleUserRound strokeWidth={1.6} />}
                title="No company assigned"
                description="Ask an administrator to assign you to a company before you can use the workspace."
              />
            </Card>
          ) : tab === "overview" ? (
            <Dashboard company={company} branch={branch || undefined} />
          ) : tab === "pos" ? (
            branch ? (
              <PosTerminal company={company} branch={branch} />
            ) : (
              <Card>
                <EmptyState
                  icon={<ShoppingBag strokeWidth={1.6} />}
                  title="Select a branch"
                  description="Counter billing requires a branch because stock belongs to a specific location."
                />
              </Card>
            )
          ) : tab === "items" ? (
            <ProductsPanel company={company} branch={branch} />
          ) : tab === "labels" ? (
            <QrLabelsPanel company={company} />
          ) : tab === "returns" ? (
            <ReturnsPanel company={company} branch={branch} />
          ) : (
            <StockPanel company={company} branch={branch} />
          )}
        </main>
      </div>

      {/* Mobile bottom navigation */}
      <nav
        aria-label="Sections"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-line bg-white/95 px-1 py-1.5 backdrop-blur md:hidden"
      >
        {NAV.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-label={item.label}
              aria-current={selected ? "page" : undefined}
              className={cn(
                "flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-[10px] py-1 text-[10px] font-medium transition-colors",
                selected ? "bg-parchment/70 text-ink" : "text-muted",
              )}
            >
              <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
              <span className="truncate">{item.label.split(" ")[0]}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}