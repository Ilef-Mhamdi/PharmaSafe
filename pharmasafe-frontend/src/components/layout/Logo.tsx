// src/components/layout/Logo.tsx
import { Cross } from "lucide-react";
import { Link } from "react-router-dom";

export function Logo() {
  return (
    <Link
      to="/"
      className="flex items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
      aria-label="PharmaSafe home"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-600">
        <Cross className="h-5 w-5 text-white" aria-hidden="true" />
      </span>
      <span className="text-lg font-bold text-brand-800">PharmaSafe</span>
    </Link>
  );
}