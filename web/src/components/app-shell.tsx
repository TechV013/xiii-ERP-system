"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dashboard } from "@/components/dashboard";
import { PosTerminal } from "@/components/pos-terminal";
import { ProductsPanel } from "@/components/products-panel";
import { ReturnsPanel } from "@/components/returns-panel";
import { StockPanel } from "@/components/stock-panel";
import { useLogout } from "@/lib/queries";
import type { SessionContext } from "@/lib/types";

type Tab = "overview" | "pos" | "items" | "returns" | "stock";

export function AppShell({ session }: { session: SessionContext }) {
  const [company, setCompany] = useState(session.default_company ?? session.companies[0] ?? "");
  const [branch, setBranch] = useState(() => (session.default_company ? session.branches[session.default_company]?.[0] ?? "" : ""));
  const [tab, setTab] = useState<Tab>("pos");
  const logout = useLogout();

  const branches = branch ? [branch] : session.branches[company] ?? [];

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-3 px-4 py-3">
          <div className="mr-auto">
            <p className="text-base font-bold tracking-tight text-slate-900">XIII <span className="font-normal text-slate-500">Platform</span></p>
            <p className="text-xs text-slate-500">{session.user}{session.read_only ? " · Read only" : ""}</p>
          </div>
          <select
            aria-label="Company"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={company}
            onChange={(event) => {
              setCompany(event.target.value);
              setBranch(session.branches[event.target.value]?.[0] ?? "");
            }}
          >
            {session.companies.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <select
            aria-label="Branch"
            className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm"
            value={branch}
            onChange={(event) => setBranch(event.target.value)}
          >
            <option value="">All branches</option>
            {branches.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <Button variant="outline" size="sm" onClick={() => logout.mutate()} disabled={logout.isPending}>
            Sign out
          </Button>
        </div>
      </header>

      <nav className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl gap-1 px-4">
          {(["pos", "overview", "items", "returns", "stock"] as Tab[]).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`border-b-2 px-4 py-3 text-sm font-medium capitalize ${
                tab === item ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              {item === "pos" ? "Counter / POS" : item === "items" ? "Items & stock in" : item}
            </button>
          ))}
        </div>
      </nav>

      <main className="mx-auto max-w-7xl px-4 py-6">
        {!company ? (
          <Card>
            <CardHeader><CardTitle>No company assigned</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-slate-600">Ask an administrator to assign you to a company.</p></CardContent>
          </Card>
        ) : tab === "overview" ? (
          <Dashboard company={company} branch={branch || undefined} />
        ) : tab === "pos" ? (
          branch ? (
            <PosTerminal company={company} branch={branch} />
          ) : (
            <Card>
              <CardHeader><CardTitle>Select a branch</CardTitle></CardHeader>
              <CardContent><p className="text-sm text-slate-600">Counter billing requires a branch because stock belongs to a specific location.</p></CardContent>
            </Card>
          )
        ) : tab === "items" ? (
          <ProductsPanel company={company} branch={branch} />
        ) : tab === "returns" ? (
          <ReturnsPanel company={company} branch={branch} />
        ) : (
          <StockPanel company={company} branch={branch} />
        )}
      </main>
    </div>
  );
}
