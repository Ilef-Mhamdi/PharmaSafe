// src/components/layout/Logo.tsx
import { Cross } from "lucide-react";
import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-4 focus-visible:ring-matcha-200"
      aria-label="PharmaSafe home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-matcha-600">
        <Cross className="h-5 w-5 text-matcha-50" aria-hidden="true" />
      </span>
      <span className="font-display text-lg font-black tracking-tight text-matcha-950">
        PharmaSafe
      </span>
    </Link>
  );
}