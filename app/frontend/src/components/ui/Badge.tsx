import type { ReactNode } from "react";

type Tone = "neutral" | "navy" | "teal" | "success" | "warning" | "danger" | "info";

const tones: Record<Tone, string> = {
  neutral: "bg-navy-100 text-navy-700",
  navy: "bg-navy-900 text-white",
  teal: "bg-teal-50 text-teal-700",
  success: "bg-success-50 text-success",
  warning: "bg-warning-50 text-warning",
  danger: "bg-danger-50 text-danger",
  info: "bg-blue-50 text-blue-700",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, Tone> = {
    DRAFT: "neutral",
    SUBMITTED: "info",
    MANAGER_APPROVED: "warning",
    VERIFIED: "teal",
    PARTIALLY_PAID: "warning",
    PAID: "success",
    REJECTED: "danger",
    PENDING: "warning",
    APPROVED: "info",
    FULFILLED: "success",
    CANCELLED: "neutral",
    AVAILABLE: "success",
    ALLOCATED: "info",
    IN_MAINTENANCE: "warning",
    DAMAGED: "danger",
    LOST: "danger",
    RETIRED: "neutral",
    REQUESTED: "warning",
    SCHEDULED: "info",
    IN_PROGRESS: "teal",
    COMPLETED: "success",
    PLANNED: "neutral",
    ACTIVE: "success",
    COMPLETED_PROJECT: "success",
  };
  const tone = map[status] ?? "neutral";
  const label = status.replace(/_/g, " ").toLowerCase().replace(/^./, (c) => c.toUpperCase());
  return <Badge tone={tone}>{label}</Badge>;
}
