import {
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Plus,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { confirmPrescription } from "../../../api/prescriptions";
import { Badge } from "../../../components/ui/Badge";
import { Button } from "../../../components/ui/Button";
import { Card } from "../../../components/ui/Card";
import { EmptyState } from "../../../components/ui/EmptyState";
import type {
  Medication,
  Prescription,
  PrescriptionItem,
} from "../../../types";

interface PrescriptionsTabProps {
  patientId: number;
  prescriptions: Prescription[];
  medications: Medication[];
  onChanged: () => void;
}

interface ConfirmDialogState {
  open: boolean;
  prescriptionId: number | null;
  submitting: boolean;
  error: string | null;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "Date not recorded";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function ConfidenceBar({ value }: { value: number }) {
  const clamped = Math.max(0, Math.min(1, value));
  const percent = Math.round(clamped * 100);
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-label={`Confidence ${percent}%`}
        className="h-1.5 w-16 overflow-hidden rounded-full bg-brand-100"
      >
        <span
          aria-hidden="true"
          className="block h-full rounded-full bg-brand-500"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="text-xs text-slate-500">{percent}%</span>
    </div>
  );
}

interface ItemRow {
  item: PrescriptionItem;
  medication?: Medication;
}

export function PrescriptionsTab({
  patientId,
  prescriptions,
  medications,
  onChanged,
}: PrescriptionsTabProps) {
  const medicationById = useMemo(() => {
    const map = new Map<number, Medication>();
    medications.forEach((m) => map.set(m.id, m));
    return map;
  }, [medications]);

  const ordered = useMemo(
    () =>
      [...prescriptions].sort((a, b) => {
        const dateA = a.issued_date ? new Date(a.issued_date).getTime() : 0;
        const dateB = b.issued_date ? new Date(b.issued_date).getTime() : 0;
        return dateB - dateA;
      }),
    [prescriptions]
  );

  const [openId, setOpenId] = useState<number | null>(null);

  useEffect(() => {
    if (ordered.length === 0) {
      setOpenId(null);
      return;
    }
    setOpenId((current) => {
      if (current !== null && ordered.some((p) => p.id === current)) {
        return current;
      }
      return ordered[0]?.id ?? null;
    });
  }, [ordered]);

  const [dialog, setDialog] = useState<ConfirmDialogState>({
    open: false,
    prescriptionId: null,
    submitting: false,
    error: null,
  });

  const openConfirmDialog = (prescriptionId: number) => {
    setDialog({
      open: true,
      prescriptionId,
      submitting: false,
      error: null,
    });
  };

  const closeConfirmDialog = () => {
    if (dialog.submitting) return;
    setDialog({
      open: false,
      prescriptionId: null,
      submitting: false,
      error: null,
    });
  };

  useEffect(() => {
    if (!dialog.open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeConfirmDialog();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dialog.open, dialog.submitting]);

  const handleConfirm = async () => {
    if (dialog.prescriptionId === null) return;
    setDialog((prev) => ({ ...prev, submitting: true, error: null }));
    try {
      await confirmPrescription(dialog.prescriptionId);
      setDialog({
        open: false,
        prescriptionId: null,
        submitting: false,
        error: null,
      });
      onChanged();
    } catch {
      setDialog((prev) => ({
        ...prev,
        submitting: false,
        error:
          "We could not confirm this prescription. Please review the details and try again.",
      }));
    }
  };

  const toggle = (prescriptionId: number) => {
    setOpenId((current) =>
      current === prescriptionId ? null : prescriptionId
    );
  };

  const renderItems = (prescription: Prescription): ItemRow[] => {
    return (prescription.items ?? []).map((item) => ({
      item,
      medication: medicationById.get(item.medication_id),
    }));
  };

  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
              <ClipboardList className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-slate-800">
                Prescriptions
              </h2>
              <p className="text-xs text-slate-500">
                {ordered.length} record{ordered.length === 1 ? "" : "s"}
              </p>
            </div>
          </div>
          <Link
            to={`/patients/${patientId}/prescriptions/new`}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New prescription
          </Link>
        </div>
      </Card>

      {ordered.length === 0 ? (
        <Card>
          <EmptyState
            title="No prescriptions recorded"
            description="Prescriptions for this patient will appear here once they are recorded."
            action={
              <Link
                to={`/patients/${patientId}/prescriptions/new`}
                className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New prescription
              </Link>
            }
          />
        </Card>
      ) : (
        <ul className="space-y-4">
          {ordered.map((prescription) => {
            const isOpen = openId === prescription.id;
            const items = renderItems(prescription);
            const isDraft = prescription.status === "draft";
            const panelId = `prescription-panel-${prescription.id}`;
            const headerId = `prescription-header-${prescription.id}`;

            return (
              <li
                key={prescription.id}
                className="overflow-hidden rounded-2xl border border-brand-100 bg-white shadow-soft"
              >
                <h3>
                  <button
                    id={headerId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggle(prescription.id)}
                    className="flex w-full items-center gap-3 px-4 py-4 text-left transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 sm:px-5"
                  >
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                      <ClipboardList
                        className="h-4 w-4"
                        aria-hidden="true"
                      />
                    </span>

                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-800">
                          Issued {formatDate(prescription.issued_date)}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {items.length} item
                          {items.length === 1 ? "" : "s"}
                        </span>
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-500">
                        Prescriber:{" "}
                        {prescription.prescriber_name ?? "not recorded"}
                      </span>
                    </span>

                    <span className="hidden shrink-0 sm:block">
                      <Badge tone={isDraft ? "warning" : "success"}>
                        {isDraft ? "Awaiting pharmacist review" : "Confirmed"}
                      </Badge>
                    </span>

                    <ChevronDown
                      aria-hidden="true"
                      className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>
                </h3>

                <div className="px-4 pb-2 sm:hidden">
                  <Badge tone={isDraft ? "warning" : "success"}>
                    {isDraft ? "Awaiting pharmacist review" : "Confirmed"}
                  </Badge>
                </div>

                {isOpen ? (
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={headerId}
                    className="border-t border-brand-100 px-4 py-4 sm:px-5"
                  >
                    {items.length === 0 ? (
                      <p className="text-sm text-slate-500">
                        No items recorded on this prescription.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead>
                            <tr className="border-b border-brand-100 text-xs uppercase tracking-wide text-slate-500">
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Medication
                              </th>
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Dose
                              </th>
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Frequency
                              </th>
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Duration
                              </th>
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Route
                              </th>
                              <th scope="col" className="py-2.5 pr-3 font-medium">
                                Original text
                              </th>
                              <th scope="col" className="py-2.5 font-medium">
                                Confidence
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-brand-100">
                            {items.map(({ item, medication }) => (
                              <tr key={item.id} className="align-top">
                                <td className="py-3 pr-3 font-medium text-slate-800">
                                  {medication?.name ??
                                    `Medication #${item.medication_id}`}
                                  {medication?.strength ? (
                                    <span className="ml-1.5 font-normal text-slate-500">
                                      {medication.strength}
                                    </span>
                                  ) : null}
                                </td>
                                <td className="py-3 pr-3 text-slate-600">
                                  {item.dose ?? "—"}
                                </td>
                                <td className="py-3 pr-3 text-slate-600">
                                  {item.frequency ?? "—"}
                                </td>
                                <td className="py-3 pr-3 text-slate-600">
                                  {item.duration ?? "—"}
                                </td>
                                <td className="py-3 pr-3 text-slate-600">
                                  {item.route ?? "—"}
                                </td>
                                <td className="py-3 pr-3 text-xs italic text-slate-500">
                                  {item.raw_text ?? "—"}
                                </td>
                                <td className="py-3">
                                  {item.confidence === null ||
                                  item.confidence === undefined ? (
                                    <span className="text-xs text-slate-400">
                                      —
                                    </span>
                                  ) : (
                                    <ConfidenceBar value={item.confidence} />
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    {isDraft ? (
                      <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-amber-100 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
                        <p className="text-xs text-amber-700 sm:text-sm">
                          Check each line against the original prescription
                          before confirming.
                        </p>
                        <Button
                          onClick={() => openConfirmDialog(prescription.id)}
                        >
                          <CheckCircle2
                            className="h-4 w-4"
                            aria-hidden="true"
                          />
                          Confirm prescription
                        </Button>
                      </div>
                    ) : (
                      <div className="mt-4 flex items-center gap-2 rounded-2xl border border-brand-100 bg-brand-50 p-4">
                        <ShieldCheck
                          className="h-4 w-4 text-brand-700"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-medium text-brand-700 sm:text-sm">
                          Reviewed
                        </span>
                        <span className="text-xs text-slate-500">
                          This prescription has been confirmed by a pharmacist.
                        </span>
                      </div>
                    )}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}

      <div className="flex items-start gap-3 rounded-2xl border border-brand-100 bg-white p-4">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </span>
        <p className="text-xs text-slate-500 sm:text-sm">
          Extracted fields are suggestions. Original text is always preserved
          and pharmacist review is recommended before confirmation.
        </p>
      </div>

      {dialog.open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto px-4 py-6">
          <div
            aria-hidden="true"
            onClick={closeConfirmDialog}
            className="fixed inset-0 bg-slate-900/50"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirm-prescription-title"
            className="relative z-10 w-full max-w-md rounded-2xl border border-brand-100 bg-white p-6 shadow-soft"
          >
            <div className="mb-4 flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <h2
                  id="confirm-prescription-title"
                  className="text-lg font-semibold text-slate-800"
                >
                  Confirm prescription
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Confirm that you reviewed and corrected the extracted fields?
                </p>
              </div>
            </div>

            {dialog.error ? (
              <p
                role="alert"
                className="mb-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
              >
                {dialog.error}
              </p>
            ) : null}

            <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={closeConfirmDialog}
                disabled={dialog.submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-brand-200 bg-white px-4 py-2.5 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={dialog.submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {dialog.submitting ? (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                  />
                ) : null}
                Confirm
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}