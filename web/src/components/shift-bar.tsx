"use client";

import { CheckCircle2, CircleDollarSign, Wallet } from "lucide-react";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, method } from "@/lib/api";
import { useInvalidate } from "@/lib/queries";
import type { PosShift } from "@/lib/types";
import { money } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Notice } from "@/components/ui/notice";
import { IconTile } from "@/components/ui/tile";

export function ShiftBar({ company, branch, shift }: { company: string; branch: string; shift: PosShift | null }) {
  const client = useInvalidate();
  const [opening, setOpening] = useState("");
  const [closing, setClosing] = useState("");

  const invalidate = async () => {
    await Promise.all([
      client.invalidateQueries({ queryKey: ["shift"] }),
      client.invalidateQueries({ queryKey: ["dashboard"] }),
    ]);
  };

  const openMutation = useMutation({
    mutationFn: () =>
      method<{ name: string }>("xiii_retail.api.open_pos_shift", {
        company,
        branch,
        opening_amount: Number(opening) || 0,
      }),
    onSuccess: async () => {
      setOpening("");
      await invalidate();
    },
  });

  const closeMutation = useMutation({
    mutationFn: () =>
      method<{ name: string; shift?: PosShift }>("xiii_retail.api.close_pos_shift", {
        name: shift?.name,
        closing_amount: Number(closing) || 0,
      }),
    onSuccess: async () => {
      setClosing("");
      await invalidate();
    },
  });

  const error = openMutation.error ?? closeMutation.error;
  const difference = shift ? Number(closing || 0) - shift.expected_cash : 0;

  return (
    <Card className="gold-wash animate-rise">
      <CardContent className="space-y-3.5 py-4">
        {error ? (
          <Notice tone="error">{error instanceof ApiError ? error.message : "Shift action failed"}</Notice>
        ) : null}
        {closeMutation.isSuccess ? (
          <Notice tone="success">
            Shift closed. Expected cash was{" "}
            {closeMutation.data?.shift ? money(closeMutation.data.shift.expected_cash) : "—"}.
          </Notice>
        ) : null}

        {!shift ? (
          <div className="flex flex-wrap items-center gap-4">
            <IconTile tone="parchment" size="lg" aria-hidden="true">
              <Wallet strokeWidth={1.7} />
            </IconTile>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-ink">No open shift</p>
              <p className="mt-0.5 text-xs text-muted">
                Open your shift with the cash in the drawer to start selling. All counter sales go onto it.
              </p>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="opening-amount">Opening cash</Label>
              <Input
                id="opening-amount"
                type="number"
                step="0.01"
                min="0"
                className="num w-36"
                placeholder="0"
                value={opening}
                onChange={(event) => setOpening(event.target.value)}
              />
            </div>
            <Button type="button" onClick={() => openMutation.mutate()} disabled={openMutation.isPending} className="self-end">
              {openMutation.isPending ? "Opening…" : "Open shift"}
            </Button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="animate-dot h-2 w-2 rounded-full bg-sage" aria-hidden="true" />
                Shift {shift.name}
              </span>
              <Badge tone="sage">Open</Badge>
              <span className="text-xs text-muted">Since {shift.start_time}</span>
              <div className="ml-auto flex items-center gap-2 rounded-md border border-gold/30 bg-white/80 px-3 py-1.5 shadow-xs">
                <CircleDollarSign className="h-4 w-4 text-gold-deep" strokeWidth={1.7} />
                <span className="text-[11px] text-muted">Expected cash</span>
                <span className="num text-sm font-semibold text-ink">{money(shift.expected_cash)}</span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 text-xs text-ink-3">
              <Badge>Opening {money(shift.opening_amount)}</Badge>
              <Badge>Bills {shift.invoices}</Badge>
              <Badge>Cash sales {money(shift.cash_sales)}</Badge>
              {shift.cash_refunds > 0 ? <Badge tone="rust">Cash refunds −{money(shift.cash_refunds)}</Badge> : null}
            </div>

            <div className="flex flex-wrap items-end gap-3 border-t border-line/70 pt-3">
              <div className="space-y-1.5">
                <Label htmlFor="closing-amount">Cash counted at close</Label>
                <Input
                  id="closing-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  className="num w-40"
                  placeholder="0"
                  value={closing}
                  onChange={(event) => setClosing(event.target.value)}
                />
              </div>
              {closing !== "" ? (
                <Badge tone={difference === 0 ? "sage" : difference < 0 ? "rust" : "gold"}>
                  {difference === 0
                    ? "Matches expected cash"
                    : difference < 0
                      ? `Short by ${money(-difference)}`
                      : `Over by ${money(difference)}`}
                </Badge>
              ) : null}
              <Button
                type="button"
                variant="outline"
                className="ml-auto"
                onClick={() => closeMutation.mutate()}
                disabled={closeMutation.isPending || closing === ""}
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={1.7} />
                {closeMutation.isPending ? "Closing…" : "Close shift"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}