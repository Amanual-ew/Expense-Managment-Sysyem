/**
 * Entity types mirroring the Prisma models + the backend's include shapes.
 * All monetary amounts are strings (Prisma Decimal serializes to string).
 */

export type Role =
  | "SUPER_ADMIN"
  | "MANAGEMENT"
  | "FINANCE_OFFICER"
  | "RESOURCE_MANAGER"
  | "DEPARTMENT_MANAGER"
  | "EMPLOYEE";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
  isActive: boolean;
  departmentId: number | null;
  department?: { name: string } | null;
}

export interface Department {
  id: number;
  name: string;
  isActive: boolean;
  managerId: number | null;
  manager: { name: string } | null;
  _count: { members: number };
}

export interface Category {
  id: number;
  name: string;
  type: "EXPENSE" | "ASSET";
  _count: { expenses: number; assets: number; resourceRequests: number };
}

export interface Project {
  id: number;
  name: string;
  status: "PLANNED" | "ACTIVE" | "COMPLETED" | "CANCELLED";
  managerId: number | null;
  manager: { name: string } | null;
  _count: { expenses: number; allocations: number; budgets: number };
}

export type ExpenseStatus = "DRAFT" | "SUBMITTED" | "MANAGER_APPROVED" | "VERIFIED" | "PARTIALLY_PAID" | "PAID" | "REJECTED";
export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "CHEQUE" | "MOBILE_MONEY";

export interface Attachment {
  id: number;
  fileName: string;
  filePath: string;
  mimeType: string;
  uploadedAt: string;
}

export interface Approval {
  id: number;
  approverId: number;
  approver: { name: string };
  step: "DEPARTMENT_MANAGER" | "MANAGEMENT" | "FINANCE";
  decision: "APPROVED" | "REJECTED";
  comment: string | null;
  decidedAt: string;
}

export interface Payment {
  id: number;
  expenseId: number;
  amount: string;
  method: PaymentMethod;
  reference: string | null;
  paidBy: { name: string };
  paidAt: string;
  expense?: { id: number; title: string; amount: string; user: { name: string } };
}

export interface Expense {
  id: number;
  title: string;
  description: string | null;
  amount: string;
  expenseDate: string;
  paymentMethod: PaymentMethod | null;
  status: ExpenseStatus;
  isRecurring: boolean;
  isReimbursement: boolean;
  userId: number;
  departmentId: number;
  projectId: number | null;
  categoryId: number;
  createdAt: string;
  updatedAt: string;
  user: { name: string };
  department: { name: string };
  project: { name: string } | null;
  category: { name: string };
  attachments: Attachment[];
  approvals: Approval[];
  payments: Payment[];
}

export interface Budget {
  id: number;
  departmentId: number | null;
  projectId: number | null;
  period: "MONTHLY" | "ANNUAL";
  startDate: string;
  endDate: string;
  amount: string;
  createdAt: string;
  department: { name: string } | null;
  project: { name: string } | null;
}

export interface BudgetUtilization {
  total: string;
  used: string;
  remaining: string;
  utilizationPct: number;
  overrun: boolean;
}

export type AssetStatus = "AVAILABLE" | "ALLOCATED" | "IN_MAINTENANCE" | "DAMAGED" | "LOST" | "RETIRED";
export type AssetCondition = "NEW" | "GOOD" | "FAIR" | "POOR";

export interface Asset {
  id: number;
  name: string;
  serialNumber: string | null;
  categoryId: number;
  purchaseDate: string | null;
  cost: string | null;
  condition: AssetCondition;
  status: AssetStatus;
  createdAt: string;
  category: { name: string };
  allocations: Array<{
    id: number;
    user: { name: string } | null;
    department: { name: string } | null;
    project: { name: string } | null;
  }>;
  _count: { maintenance: number };
}

export type RequestStatus = "PENDING" | "APPROVED" | "REJECTED" | "FULFILLED" | "CANCELLED";

export interface ResourceRequest {
  id: number;
  userId: number;
  categoryId: number;
  itemName: string;
  quantity: number;
  priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
  neededBy: string | null;
  specifications: string | null;
  reason: string;
  status: RequestStatus;
  comment: string | null;
  createdAt: string;
  user: { name: string };
  category: { name: string };
  allocation: { asset: { name: string; serialNumber: string | null } } | null;
}

export interface Allocation {
  id: number;
  assetId: number;
  assignedAt: string;
  returnedAt: string | null;
  asset: { name: string; serialNumber: string | null };
  user: { name: string } | null;
  department: { name: string } | null;
  project: { name: string } | null;
}

export type MaintenanceStatus = "REQUESTED" | "SCHEDULED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";

export interface MaintenanceRecord {
  id: number;
  assetId: number;
  description: string;
  status: MaintenanceStatus;
  scheduledDate: string | null;
  completedDate: string | null;
  cost: string | null;
  createdAt: string;
  asset: { name: string; serialNumber: string | null };
}

export interface Notification {
  id: number;
  message: string;
  isRead: boolean;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  userId: number | null;
  action: string;
  entity: string;
  entityId: number | null;
  details: unknown;
  createdAt: string;
  user: { name: string; email: string } | null;
}

/* ── Pagination envelope (server-side paging) ── */

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  rows: T[];
  meta: PageMeta;
}

/* ── Audit log filter bar data (distinct values + activity stats) ── */

export interface AuditFacets {
  entities: { value: string; count: number }[];
  actions: { value: string; count: number }[];
  stats: {
    total: number;
    today: number;
    last7Days: number;
    firstEntryAt: string | null;
  };
}

/* ── Summary reports (restricted to FINANCE_OFFICER and RESOURCE_MANAGER) ── */

export interface ReportNamedTotal {
  name: string;
  count: number;
  total: string;
}

export interface FinanceSummaryReport {
  reportType: "FINANCE_SUMMARY";
  reportId: string;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  generatedAt: string;
  generatedBy: { id: number; name: string; role: string };
  summary: {
    totalExpenses: string;
    expenseCount: number;
    totalPaid: string;
    paymentCount: number;
    outstanding: string;
    pendingVerification: number;
    pendingVerificationAmount: string;
    totalBudget: string;
    budgetUsed: string;
    budgetRemaining: string;
    budgetUtilizationPct: number;
  };
  expensesByStatus: { status: ExpenseStatus; count: number; total: string }[];
  expensesByCategory: ReportNamedTotal[];
  expensesByDepartment: ReportNamedTotal[];
  expensesByProject: ReportNamedTotal[];
  monthlyTrend: { month: string; total: string }[];
  paymentsByMethod: ReportNamedTotal[];
  budgetUtilization: {
    scope: string;
    period: string;
    dateRange: string;
    amount: string;
    used: string;
    remaining: string;
    utilizationPct: number;
    overrun: boolean;
  }[];
  notes: string[];
}

export interface ResourceSummaryReport {
  reportType: "RESOURCE_SUMMARY";
  reportId: string;
  title: string;
  periodLabel: string;
  from: string;
  to: string;
  generatedAt: string;
  generatedBy: { id: number; name: string; role: string };
  summary: {
    totalAssets: number;
    available: number;
    allocated: number;
    inMaintenance: number;
    damaged: number;
    lost: number;
    retired: number;
    fleetValue: string;
    activeAllocations: number;
    allocationsMade: number;
    allocationsReturned: number;
    pendingRequests: number;
    requestsReceived: number;
    maintenanceCost: string;
    openMaintenance: number;
  };
  assetsByStatus: { status: AssetStatus; count: number; value: string }[];
  assetsByCondition: { condition: "NEW" | "GOOD" | "FAIR" | "POOR"; count: number }[];
  assetsByCategory: ReportNamedTotal[];
  maintenanceByStatus: { status: MaintenanceStatus; count: number; cost: string }[];
  requestsByStatus: { status: RequestStatus; count: number }[];
  requestsByPriority: { priority: "LOW" | "NORMAL" | "HIGH" | "URGENT"; count: number }[];
  topRequestedItems: ReportNamedTotal[];
  notes: string[];
}

export type SummaryReport = FinanceSummaryReport | ResourceSummaryReport;
