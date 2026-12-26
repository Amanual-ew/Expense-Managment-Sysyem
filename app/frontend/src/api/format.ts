import type { AssetStatus, ExpenseStatus, Role } from "./types";

export const roles: Role[] = [
  "EMPLOYEE",
  "DEPARTMENT_MANAGER",
  "FINANCE_OFFICER",
  "RESOURCE_MANAGER",
  "MANAGEMENT",
  "SUPER_ADMIN",
];

export const roleLabel = (role: Role | string | undefined | null) =>
  role ? role.toLowerCase().replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase()) : "Unknown";

export const expenseStatusLabel: Record<ExpenseStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  MANAGER_APPROVED: "Manager approved",
  VERIFIED: "Verified",
  PARTIALLY_PAID: "Partially paid",
  PAID: "Paid",
  REJECTED: "Rejected",
};

export const assetStatusLabel: Record<AssetStatus, string> = {
  AVAILABLE: "Available",
  ALLOCATED: "Allocated",
  IN_MAINTENANCE: "In maintenance",
  DAMAGED: "Damaged",
  LOST: "Lost",
  RETIRED: "Retired",
};

/** Format a Decimal-serialized amount string as Ethiopian Birr. */
export const etb = (amount: string | number | null | undefined) => {
  if (amount === null || amount === undefined) return "Br 0.00";
  const n = typeof amount === "number" ? amount : Number(amount);
  if (!Number.isFinite(n)) return "Br 0.00";
  return `Br ${n.toLocaleString("en", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const formatDate = (value: string | Date | null | undefined) => {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric" });
};

export const formatDateTime = (value: string | Date | null | undefined) => {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (isNaN(d.getTime())) return "—";
  return d.toLocaleString("en", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
};
