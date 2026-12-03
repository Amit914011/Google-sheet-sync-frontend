import * as React from "react";

function cn(...classes: (string | undefined | null | false)[]): string {
  return classes.filter(Boolean).join(" ");
}

type Variant = "default" | "secondary" | "success" | "warning" | "destructive";

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
}

export function Badge({ className, variant = "default", ...props }: BadgeProps) {
  const variants: Record<Variant, string> = {
    default: "border-transparent bg-indigo-100 text-indigo-700",
    secondary: "border-transparent bg-gray-100 text-gray-700",
    success: "border-transparent bg-green-100 text-green-700",
    warning: "border-transparent bg-amber-100 text-amber-700",
    destructive: "border-transparent bg-red-100 text-red-700",
  };

  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold leading-none",
        variants[variant],
        className
      )}
      {...props}
    />
  );
}

export type { BadgeProps, Variant };