import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap",
  {
    variants: {
      tone: {
        neutral:
          "border-line/50 bg-paper-2 text-ink-3 hover:bg-paper-3",
        gold: "border-gold/35 bg-gold/10 text-gold-deep",
        sage: "border-sage/25 bg-sage/5 text-sage",
        rust: "border-rust/25 bg-rust/5 text-rust",
        ink: "border-ink/15 bg-ink text-paper",
        success: "border-sage/25 bg-sage/5 text-sage",
        warning: "border-gold/40 bg-gold/8 text-gold-deep",
        error: "border-rust/25 bg-rust/5 text-rust",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return (
    <span
      className={cn(badgeVariants({ tone }), "transition-colors")}
      {...props}
    />
  );
}