import { ShieldCheck } from "lucide-react";

export function SafetyBanner() {
  return (
    <div
      role="note"
      className="flex w-full items-center gap-2.5 border-b border-brand-200 bg-brand-50 px-6 py-2.5"
    >
      <ShieldCheck
        className="h-4 w-4 shrink-0 text-brand-600"
        aria-hidden="true"
      />
      <p className="text-xs text-brand-800 sm:text-sm">
        PharmaSafe supports pharmacists with information and potential-issue
        flags. It does not prescribe or diagnose.
      </p>
    </div>
  );
}