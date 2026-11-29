// src/components/ui/Button.tsx
import type { ButtonHTMLAttributes, ReactNode } from "react";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
  children: ReactNode;
}

const variantClasses: Record<NonNullable<ButtonProps["variant"]>, string> = {
  primary:
    "bg-matcha-700 text-matcha-50 shadow-leaf hover:bg-matcha-800 hover:-translate-y-0.5 disabled:bg-matcha-300 disabled:text-matcha-50 disabled:shadow-none disabled:hover:translate-y-0",
  secondary:
    "border-2 border-matcha-300 bg-matcha-50 text-matcha-800 hover:bg-matcha-100 hover:border-matcha-400 disabled:border-matcha-200 disabled:bg-matcha-50 disabled:text-matcha-400",
  ghost:
    "text-matcha-700 hover:bg-matcha-100 disabled:text-matcha-400 disabled:hover:bg-transparent",
  danger:
    "bg-red-600 text-white shadow-soft hover:bg-red-700 hover:-translate-y-0.5 disabled:bg-red-300 disabled:shadow-none disabled:hover:translate-y-0",
};

const sizeClasses: Record<NonNullable<ButtonProps["size"]>, string> = {
  sm: "h-9 px-3 text-sm",
  md: "h-10 px-4 text-sm",
  lg: "h-11 px-5 text-sm",
};

export function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  className = "",
  type = "button",
  disabled,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={[
        "inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200 disabled:cursor-not-allowed",
        variantClasses[variant],
        sizeClasses[size],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {loading ? (
        <span
          className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
          aria-label="Loading"
        />
      ) : null}
      {children}
    </button>
  );
}