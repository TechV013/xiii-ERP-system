import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Card, CardContent } from "@/components/ui/card";

const iconTileVariants = cva(
  "inline-flex shrink-0 items-center justify-center rounded-[13px] border shadow-[inset_0_1px_0_rgba(255,255,255,.35)] transition-transform duration-200 ease-[var(--ease-spring)] group-hover:scale-[1.04]",
  {
    variants: {
      tone: {
        gold: "border-gold/40 bg-gradient-to-br from-gold-light/90 to-gold/80 text-ink",
        ink: "border-ink/20 bg-gradient-to-br from-ink-3 to-ink text-paper",
        parchment: "border-parchment-3 bg-gradient-to-br from-parchment to-parchment-2 text-ink-2",
        sage: "border-sage/25 bg-gradient-to-br from-sage/20 to-sage/10 text-sage",
        rust: "border-rust/25 bg-gradient-to-br from-rust/20 to-rust/10 text-rust",
        cream: "border-cream bg-gradient-to-br from-cream/80 to-parchment-2 text-ink-2",
      },
      size: {
        sm: "h-8 w-8 rounded-[10px] [&>svg]:h-4 [&>svg]:w-4",
        md: "h-10 w-10 [&>svg]:h-5 [&>svg]:w-5",
        lg: "h-12 w-12 rounded-[15px] [&>svg]:h-6 [&>svg]:w-6",
      },
    },
    defaultVariants: { tone: "gold", size: "md" },
  },
);

export interface IconTileProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof iconTileVariants> {}

export function IconTile({ className, tone, size, ...props }: IconTileProps) {
  return <div className={cn(iconTileVariants({ tone, size }), className)} {...props} />;
}

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: React.ReactNode;
  tone?: VariantProps<typeof iconTileVariants>["tone"];
}

export function StatTile({ label, value, hint, icon, tone = "gold" }: StatTileProps) {
  return (
    <Card className="group animate-rise hover:shadow-raised">
      <CardContent className="flex items-start gap-4 py-5">
        <IconTile tone={tone} size="lg" aria-hidden="true">
          {icon}
        </IconTile>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.09em] text-muted">{label}</p>
          <p className="num mt-1.5 truncate text-[26px] font-semibold leading-tight tracking-tight text-ink">
            {value}
          </p>
          {hint ? <p className="mt-1 text-xs text-ink-3">{hint}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}

export function Pill({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-line/80 bg-paper-2/90 px-3 text-xs font-medium text-ink-3",
        className,
      )}
      {...props}
    />
  );
}

export interface PageHeaderProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, icon, actions }: PageHeaderProps) {
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 animate-rise">
      <div className="flex items-center gap-3">
        {icon ? (
          <IconTile tone="gold" size="md" aria-hidden="true">
            {icon}
          </IconTile>
        ) : null}
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-ink">{title}</h2>
          {description ? <p className="mt-0.5 text-xs text-muted">{description}</p> : null}
        </div>
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
