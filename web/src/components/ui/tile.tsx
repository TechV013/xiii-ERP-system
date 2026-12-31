import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

/* =====================
   IconTile (Status Tiles)
   Espresso-inspired: neutral backgrounds with optional gold accent
   ===================== */
const iconTileVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-md border transition-transform duration-150 ease-[var(--ease-spring)] group-hover:scale-[1.02]",
  {
    variants: {
      tone: {
        gold: "border-gold/40 bg-gold/10 text-gold-deep",
        ink: "border-ink/20 bg-ink/5 text-ink-3",
        parchment: "border-line/50 bg-parchment text-ink-2",
        sage: "border-sage/25 bg-sage/10 text-sage",
        rust: "border-rust/25 bg-rust/10 text-rust",
        cream: "border-cream bg-cream text-ink-2",
        neutral:
          "border-line/50 bg-paper-2 text-ink-2 hover:border-line/70",
      },
      size: {
        sm: "h-8 w-8 rounded-sm [&>svg]:h-4 [&>svg]:w-4",
        md: "h-10 w-10 [&>svg]:h-5 [&>svg]:w-5",
        lg: "h-12 w-12 rounded-md [&>svg]:h-6 [&>svg]:w-6",
      },
    },
    defaultVariants: { tone: "neutral", size: "md" },
  },
);

export interface IconTileProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof iconTileVariants> {}

export function IconTile({ className, tone, size, ...props }: IconTileProps) {
  return (
    <div
      className={cn(iconTileVariants({ tone, size }), className)}
      {...props}
    />
  );
}

/* =====================
   StatTile (Dashboard stats)
   ===================== */
export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ReactNode;
  tone?: VariantProps<typeof iconTileVariants>["tone"];
}

export function StatTile({
  label,
  value,
  hint,
  icon,
  tone = "gold",
}: StatTileProps) {
  return (
    <Card className="group animate-rise hover:shadow-md">
      <CardContent className="flex items-start gap-3 py-3">
        <IconTile tone={tone} size="md" aria-hidden="true">
          {icon}
        </IconTile>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">
            {label}
          </p>
          <p className="num mt-1 truncate text-[22px] font-semibold leading-tight text-ink">
            {value}
          </p>
          {hint ? (
            <p className="mt-0.5 text-xs text-ink-3">{hint}</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}

/* =====================
   Pill (Branch/org selector badge)
   ===================== */
export function Pill({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex h-7 items-center gap-1.5 rounded-md border border-line/60 bg-paper-2 px-2.5 text-xs font-medium text-ink-2 transition-colors hover:bg-paper-3",
        className,
      )}
      {...props}
    />
  );
}

/* =====================
   PageHeader (Screen titles)
   ===================== */
export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, icon, actions }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 animate-rise">
      <div className="flex items-center gap-2.5">
        {icon ? (
          <IconTile tone="gold" size="sm" aria-hidden="true">
            {icon}
          </IconTile>
        ) : null}
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-ink">
            {title}
          </h1>
          {description ? (
            <p className="mt-0.5 text-xs text-muted">{description}</p>
          ) : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}