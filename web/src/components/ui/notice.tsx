import * as React from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "error" | "success" | "warning" | "info";

const styles: Record<Tone, string> = {
  error:
    "border-rust/25 bg-rust/[0.07] text-rust",
  success:
    "border-sage/25 bg-sage/[0.09] text-sage",
  warning:
    "border-gold/40 bg-gold/[0.12] text-gold-deep",
  info: "border-line bg-paper-2 text-ink-3",
};

const icons: Record<Tone, React.ReactNode> = {
  error: (
    <AlertCircle
      className="h-4 w-4 shrink-0"
      strokeWidth={1.75}
    />
  ),
  success: (
    <CheckCircle2
      className="h-4 w-4 shrink-0 animate-pop"
      strokeWidth={1.75}
    />
  ),
  warning: (
    <TriangleAlert
      className="h-4 w-4 shrink-0"
      strokeWidth={1.75}
    />
  ),
  info: <Info className="h-4 w-4 shrink-0" strokeWidth={1.75} />,
};

export function Notice({
  tone = "info",
  children,
  className,
  role,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  role?: "alert" | "status";
}) {
  return (
    <div
      role={role ?? (tone === "error" || tone === "warning" ? "alert" : "status")}
      className={cn(
        "flex animate-rise items-start gap-2 rounded-md border px-3 py-2 text-xs leading-relaxed",
        styles[tone],
        className,
      )}
    >
      {icons[tone]}
      <span className="flex-1">{children}</span>
    </div>
  );
}