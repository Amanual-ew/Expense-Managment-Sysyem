import type { ReactNode } from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: ReactNode;
  tone?: "default" | "success" | "warning" | "danger";
}

const toneStyles = {
  default: "text-navy-900",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
};

export function StatCard({ label, value, hint, icon, tone = "default" }: StatCardProps) {
  return (
    <div className="rounded-xl border border-navy-100 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-navy-500">{label}</p>
          <p className={`mt-1.5 text-2xl font-semibold tabular-nums ${toneStyles[tone]}`}>{value}</p>
          {hint && <p className="mt-1 truncate text-xs text-navy-400">{hint}</p>}
        </div>
        {icon && <div className="ml-2 shrink-0 text-navy-300">{icon}</div>}
      </div>
    </div>
  );
}
