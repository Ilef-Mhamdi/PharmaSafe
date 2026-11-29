// src/components/ui/Card.tsx
import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  title?: string;
  subtitle?: string;
  icon?: ReactNode;
  children?: ReactNode;
}

export function Card({ children, className = "", ...props }: CardProps) {
  return (
    <div
      className={[
        "rounded-2xl border border-matcha-200 bg-matcha-50 p-4 shadow-soft sm:p-6",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ title, subtitle, icon, className = "", children }: CardProps) {
  return (
    <div
      className={[
        "mb-4 flex items-center justify-between gap-3 border-b border-matcha-200 pb-4",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex items-center gap-3">
        {icon ? (
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-matcha-200 text-matcha-800">
            {icon}
          </span>
        ) : null}
        <div>
          {title ? (
            <h3 className="text-base font-semibold text-matcha-950">
              {title}
            </h3>
          ) : null}
          {subtitle ? (
            <p className="text-xs text-matcha-800/70">{subtitle}</p>
          ) : null}
        </div>
      </div>
      {children}
    </div>
  );
}