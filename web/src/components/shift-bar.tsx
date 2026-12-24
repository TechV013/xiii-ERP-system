"use client";

import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError, method } from "@/lib/api";
import { useInvalidate } from "@/lib/queries";
import type { PosShift } from "@/lib/types";
import { money } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";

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
    <Card>
      <CardContent className="space-y-3 py-4">
        {error && (
          <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error instanceof ApiError ? error.message : "Shift action failed"}
          </p>
        )}
        {closeMutation.isSuccess && (
          <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Shift closed. Expected cash was{" "}
            {closeMutation.data?.shift ? money(closeMutation.data.shift.expected_cash) : "—"}.
          </p>
        )}

        {!shift ? (
          <div className="flex flex-wrap items-end gap-3">
            <div className="mr-auto">
              <p className="text-sm font-semibold text-slate-900">No open shift</p>
              <p className="text-xs text-slate-500">
                Open your shift with the cash in the drawer to start selling. All counter sales go onto it.
              </p>
            </div>
            <div className="space-y-1">
              <label htmlFor="opening-amount" className="block text-xs font-medium text-slate-600">
                Opening cash
              </label>
              <Input
                id="opening-amount"
                type="number"
                step="0.01"
                min="0"
                className="w-36"
                value={opening}
                onChange={(event) => setOpening(event.target.value)}
              />
            </div>
            <Button type="button" onClick={() => openMutation.mutate()} disabled={openMutation.isPending}>
              {openMutation.isPending ? "Opening…" : "Open shift"}
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
              <span className="font-semibold text-slate-900">
                Shift {shift.name} <span className="font-normal text-emerald-700">· Open</span>
              </span>
              <span className="text-slate-600">Since {shift.start_time}</span>
              <span className="text-slate-600">Opening {money(shift.opening_amount)}</span>
              <span className="text-slate-600">Bills {shift.invoices}</span>
              <span className="text-slate-600">Cash sales {money(shift.cash_sales)}</span>
              {shift.cash_refunds > 0 && <span className="text-slate-600">Cash refunds −{money(shift.cash_refunds)}</span>}
              <span className="font-semibold text-slate-900">Expected cash {money(shift.expected_cash)}</span>
            </div>
            <div className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <label htmlFor="closing-amount" className="block text-xs font-medium text-slate-600">
                  Cash counted at close
                </label>
                <Input
                  id="closing-amount"
                  type="number"
                  step="0.01"
                  min="0"
                  className="w-40"
                  value={closing}
                  onChange={(event) => setClosing(event.target.value)}
                />
              </div>
              {closing !== "" && (
                <p className={`pb-2 text-sm font-medium ${difference === 0 ? "text-emerald-700" : difference < 0 ? "text-rose-700" : "text-amber-700"}`}>
                  {difference === 0
                    ? "Matches expected cash"
                    : difference < 0
                      ? `Short by ${money(-difference)}`
                      : `Over by ${money(difference)}`}
                </p>
              )}
              <Button
                type="button"
                variant="outline"
                onClick={() => closeMutation.mutate()}
                disabled={closeMutation.isPending || closing === ""}
              >
                {closeMutation.isPending ? "Closing…" : "Close shift"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
