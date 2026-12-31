import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-all duration-200 ease-[var(--ease-spring)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold focus-visible:ring-offset-2 focus-visible:ring-offset-paper disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        default:
          "bg-gold text-ink shadow-xs hover:bg-gold-light hover:shadow-md",
        dark: "bg-ink text-paper shadow-xs hover:bg-ink-2 hover:shadow-md",
        outline:
          "border border-line bg-white text-ink-2 shadow-xs hover:border-parchment-3 hover:bg-paper-2 hover:text-ink",
        ghost: "text-ink-3 hover:bg-parchment/60 hover:text-ink",
        subtle: "bg-paper-2 text-ink-2 shadow-xs hover:bg-paper-3 hover:text-ink",
        destructive:
          "bg-rust text-paper shadow-xs hover:bg-rust/90",
      },
      size: {
        default: "h-10 px-4 py-[13px]",
        sm: "h-8 px-3 text-xs py-[9px]",
        lg: "h-11 px-6 text-[15px] py-[15px]",
        icon: "h-9 w-9 p-0",
      },
    },
    defaultVariants: { variant: "default", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />;
  },
);
Button.displayName = "Button";
