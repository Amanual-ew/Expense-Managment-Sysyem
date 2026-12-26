import { useApi } from "../api/hooks";
import { apiGet } from "../api/client";
import { etb } from "../api/format";
import { useAuth } from "../store/auth";
import { Card, PageHeader, StatCard } from "../components/ui";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

const PIE_COLORS = ["#102a43", "#2c7a7b", "#319795", "#38b2ac", "#4fd1c5", "#81e6d9", "#bcccdc"];

export default function Dashboard() {
  const { user } = useAuth();
  const { data, error, loading } = useApi(() => apiGet<Record<string, unknown>>("/dashboard"));

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-7 w-48 animate-pulse rounded bg-navy-100" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-white" />)}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return <PageHeader title="Dashboard" description={error ?? "Unable to load dashboard"} />;
  }

  const role = data.role as string;

  return (
    <>
      <PageHeader title="Dashboard" description={`Welcome back, ${user?.name}. Live data from the database.`} />
      {role === "SUPER_ADMIN" && <SuperAdminView data={data} />}
      {role === "MANAGEMENT" && <ManagementView data={data} />}
      {role === "FINANCE_OFFICER" && <FinanceView data={data} />}
      {role === "RESOURCE_MANAGER" && <ResourceView data={data} />}
      {role === "DEPARTMENT_MANAGER" && <DeptView data={data} />}
      {role === "EMPLOYEE" && <EmployeeView data={data} />}
    </>
  );
}

function SuperAdminView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { totalUsers: number; activeUsers: number; suspendedUsers: number; totalRequests: number };
  const requestsByDate = data.requestsByDate as { date: string; count: number }[];
  const recentAudit = data.recentAudit as {
    id: number;
    action: string;
    entity: string;
    entityId: number | null;
    details: unknown;
    createdAt: string;
    user: { name: string; email: string } | null;
  }[];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Users" value={summary.totalUsers} />
        <StatCard label="Active Users" value={summary.activeUsers} tone="success" />
        <StatCard label="Suspended Users" value={summary.suspendedUsers} tone={summary.suspendedUsers > 0 ? "warning" : "default"} />
        <StatCard label="Total Resource Requests" value={summary.totalRequests} />
      </div>

      <Card title="Resource Requests by Date" description="Daily request volume over the last 14 days">
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={requestsByDate} margin={{ top: 8, right: 12, left: -18, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d9e2ec" vertical={false} />
            <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#627d98" }} tickFormatter={(value) => new Date(`${value}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })} />
            <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: "#627d98" }} />
            <Tooltip labelFormatter={(value) => new Date(`${value}T00:00:00`).toLocaleDateString()} contentStyle={{ borderRadius: 8, border: "1px solid #d9e2ec", fontSize: 12 }} />
            <Bar dataKey="count" name="Requests" fill="#2c7a7b" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </Card>

      <Card title="Recent Audit Activity" description="Latest 10 recorded system actions">
        {recentAudit.length === 0 ? (
          <p className="py-6 text-center text-sm text-navy-400">No audit activity recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-sm">
              <thead><tr className="border-b border-navy-100 text-left text-xs uppercase text-navy-400"><th className="pb-2 pr-4">User</th><th className="pb-2 pr-4">Action</th><th className="pb-2 pr-4">Record</th><th className="pb-2">Date &amp; Time</th></tr></thead>
              <tbody>
                {recentAudit.map((entry) => (
                  <tr key={entry.id} className="border-b border-navy-50 last:border-0">
                    <td className="py-3 pr-4">
                      <p className="font-medium text-navy-800">{entry.user?.name ?? "System"}</p>
                      <p className="text-xs text-navy-400">{entry.user?.email ?? "No user account"}</p>
                    </td>
                    <td className="py-3 pr-4 font-medium text-navy-700">{entry.action.replace(/_/g, " ")}</td>
                    <td className="py-3 pr-4 text-navy-600">{entry.entity}{entry.entityId ? ` #${entry.entityId}` : ""}</td>
                    <td className="py-3 whitespace-nowrap text-navy-500">{new Date(entry.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function ManagementView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { totalExpenses: string; totalBudgets: string; remainingBudget: string; pendingApprovals: number; pendingResourceRequests: number };
  const monthly = data.monthly as { label: string; total: string }[];
  const byDepartment = data.byDepartment as { name: string; total: string }[];
  const byCategory = data.byCategory as { name: string; total: string }[];
  const assets = data.assets as { status: string; count: number }[];

  const chartData = monthly.map((m) => ({ name: m.label, value: Number(m.total) }));
  const pieData = byDepartment.map((d) => ({ name: d.name, value: Number(d.total) }));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Committed" value={etb(summary.totalExpenses)} />
        <StatCard label="Total Budgets" value={etb(summary.totalBudgets)} />
        <StatCard label="Remaining" value={etb(summary.remainingBudget)} tone={Number(summary.remainingBudget) < 0 ? "danger" : "success"} />
        <StatCard label="Pending Approvals" value={summary.pendingApprovals} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Monthly Expense Trend" description="Committed expenses over the last 6 months" className="lg:col-span-2">
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#d9e2ec" vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#627d98" }} />
              <YAxis tick={{ fontSize: 12, fill: "#627d98" }} tickFormatter={(v) => `Br ${(v / 1000).toFixed(0)}k`} />
              <Tooltip formatter={(v) => etb(String(v))} contentStyle={{ borderRadius: 8, border: "1px solid #d9e2ec", fontSize: 12 }} />
              <Bar dataKey="value" fill="#2c7a7b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card title="By Department" description="Committed spend share">
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={90} innerRadius={40}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => etb(String(v))} contentStyle={{ borderRadius: 8, border: "1px solid #d9e2ec", fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : <p className="py-12 text-center text-sm text-navy-400">No data yet.</p>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Expenses by Category">
          <CategoryBars data={byCategory} />
        </Card>
        <Card title="Asset Fleet">
          <div className="space-y-2">
            {assets.map((a) => (
              <div key={a.status} className="flex items-center justify-between border-b border-navy-50 pb-2 text-sm last:border-0">
                <span className="capitalize text-navy-600">{a.status.replace(/_/g, " ").toLowerCase()}</span>
                <span className="font-medium text-navy-900">{a.count}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

function CategoryBars({ data }: { data: { name: string; total: string }[] }) {
  if (data.length === 0) return <p className="py-8 text-center text-sm text-navy-400">No data yet.</p>;
  const max = Math.max(...data.map((d) => Number(d.total)), 1);
  return (
    <div className="space-y-2.5">
      {data.map((d) => (
        <div key={d.name} className="flex items-center gap-3 text-sm">
          <span className="w-32 shrink-0 truncate text-navy-600">{d.name}</span>
          <div className="h-5 flex-1 overflow-hidden rounded bg-navy-50">
            <div className="flex h-full items-center justify-end rounded bg-teal-600 px-2 text-xs text-white" style={{ width: `${Math.max((Number(d.total) / max) * 100, 8)}%` }}>
              {etb(d.total)}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function FinanceView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { pendingVerification: number; approvedUnpaid: string; paidCount: number; totalPaid: string };
  const byStatus = data.byStatus as { status: string; count: number; total: string }[];
  const recentPayments = data.recentPayments as { id: number; title: string; amount: string; method: string; paidBy: string; paidAt: string }[];
  const budgetUtilization = data.budgetUtilization as { id: number; scope: string; period: string; total: string; used: string; utilizationPct: number; overrun: boolean }[];

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Pending Verification" value={summary.pendingVerification} />
        <StatCard label="Approved, Unpaid" value={etb(summary.approvedUnpaid)} tone="warning" />
        <StatCard label="Paid Expenses" value={summary.paidCount} />
        <StatCard label="Total Paid Out" value={etb(summary.totalPaid)} tone="success" />
      </div>
      <Card title="Budget Utilization" description="Committed spend against each budget">
        <div className="space-y-3">
          {budgetUtilization.length === 0 ? (
            <p className="py-6 text-center text-sm text-navy-400">No budgets configured.</p>
          ) : budgetUtilization.map((b) => (
            <div key={b.id}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-medium text-navy-700">{b.scope} <span className="text-xs text-navy-400">({b.period.toLowerCase()})</span></span>
                <span className={b.overrun ? "font-semibold text-danger" : "text-navy-600"}>{etb(b.used)} / {etb(b.total)} · {b.utilizationPct}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-navy-100">
                <div className={`h-full rounded-full ${b.overrun ? "bg-danger" : b.utilizationPct > 80 ? "bg-warning" : "bg-teal-500"}`} style={{ width: `${Math.min(b.utilizationPct, 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
      </Card>
      <Card title="Recent Payments">
        {recentPayments.length === 0 ? (
          <p className="py-6 text-center text-sm text-navy-400">No payments recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-navy-100 text-xs uppercase text-navy-400"><th className="pb-2 text-left">Expense</th><th className="text-right">Amount</th><th className="text-left">Method</th><th className="text-left">By</th></tr></thead>
            <tbody>
              {recentPayments.map((p) => (
                <tr key={p.id} className="border-b border-navy-50">
                  <td className="py-2 text-navy-700">{p.title}</td>
                  <td className="py-2 text-right font-medium text-navy-900">{etb(p.amount)}</td>
                  <td className="py-2 capitalize text-navy-500">{p.method.replace(/_/g, " ").toLowerCase()}</td>
                  <td className="py-2 text-navy-500">{p.paidBy}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function ResourceView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { totalAssets: number; available: number; allocated: number; inMaintenance: number; damaged: number; lost: number; pendingRequests: number; activeAllocations: number };
  const recentMaintenance = data.recentMaintenance as { id: number; asset: string; description: string; status: string; scheduledDate: string | null }[];
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total Assets" value={summary.totalAssets} />
        <StatCard label="Available" value={summary.available} tone="success" />
        <StatCard label="Allocated" value={summary.allocated} />
        <StatCard label="In Maintenance" value={summary.inMaintenance} tone="warning" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Damaged" value={summary.damaged} tone="danger" />
        <StatCard label="Lost" value={summary.lost} tone="danger" />
        <StatCard label="Pending Requests" value={summary.pendingRequests} />
        <StatCard label="Active Allocations" value={summary.activeAllocations} />
      </div>
      <Card title="Open Maintenance">
        {recentMaintenance.length === 0 ? (
          <p className="py-6 text-center text-sm text-navy-400">No open maintenance jobs.</p>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-navy-100 text-xs uppercase text-navy-400"><th className="pb-2 text-left">Asset</th><th className="text-left">Description</th><th className="text-left">Status</th></tr></thead>
            <tbody>
              {recentMaintenance.map((m) => (
                <tr key={m.id} className="border-b border-navy-50">
                  <td className="py-2 text-navy-700">{m.asset}</td>
                  <td className="py-2 text-navy-500">{m.description}</td>
                  <td className="py-2 capitalize text-navy-500">{m.status.replace(/_/g, " ").toLowerCase()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

function DeptView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { totalExpenses: string; pendingApprovals: number; members: number; budget: string; message?: string };
  const utilization = data.utilization as { total: string; used: string; remaining: string; utilizationPct: number } | null;
  if (summary.message) return <Card><p className="text-sm text-navy-500">{summary.message}</p></Card>;
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Dept. Expenses" value={etb(summary.totalExpenses)} />
        <StatCard label="Pending Approvals" value={summary.pendingApprovals} />
        <StatCard label="Members" value={summary.members} />
        <StatCard label="Latest Budget" value={etb(summary.budget)} />
      </div>
      {utilization && (
        <Card title="Budget Utilization">
          <div className="space-y-3">
            <div className="flex justify-between text-sm"><span className="text-navy-600">Budget</span><span className="font-medium">{etb(utilization.total)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-navy-600">Used</span><span className="font-medium">{etb(utilization.used)}</span></div>
            <div className="flex justify-between text-sm"><span className="text-navy-600">Remaining</span><span className="font-medium">{etb(utilization.remaining)}</span></div>
            <div className="mt-2 h-3 overflow-hidden rounded-full bg-navy-100">
              <div className="h-full rounded-full bg-teal-500" style={{ width: `${Math.min(utilization.utilizationPct, 100)}%` }} />
            </div>
            <p className="text-right text-xs text-navy-400">{utilization.utilizationPct}% utilized</p>
          </div>
        </Card>
      )}
    </div>
  );
}

function ExpenseStatusTrack({ status, amount, approvals, totalPaid, remaining }: { status: string; amount: number; approvals: { step: string; decision: string }[]; totalPaid: string; remaining: string }) {
  const normalized = status.toUpperCase();
  const needsManagement = amount > 500000;
  const rejected = normalized === "REJECTED";
  const approved = (step: string) => approvals.some((a) => a.step === step && a.decision === "APPROVED");
  const steps = [
    { key: "SUBMITTED", label: "Submitted", complete: normalized !== "DRAFT" },
    { key: "DEPARTMENT_MANAGER", label: "Dept. Manager", complete: approved("DEPARTMENT_MANAGER") || ["MANAGER_APPROVED", "VERIFIED", "PARTIALLY_PAID", "PAID"].includes(normalized) },
    ...(needsManagement ? [{ key: "MANAGEMENT", label: "Management", complete: approved("MANAGEMENT") }] : []),
    { key: "FINANCE", label: "Finance", complete: approved("FINANCE") || ["VERIFIED", "PARTIALLY_PAID", "PAID"].includes(normalized) },
    { key: "PAID", label: "Paid", complete: normalized === "PAID" },
  ];

  if (rejected) {
    return (
      <div className="inline-flex items-center gap-2 rounded-full bg-danger-50 px-3 py-1.5 text-xs font-semibold text-danger">
        <span className="h-2 w-2 rounded-full bg-danger" /> Rejected
      </div>
    );
  }

  return (
    <div className="min-w-[230px]">
      <div className="flex items-center">
        {steps.map((step, index) => (
          <div key={step.key} className={`flex items-center ${index < steps.length - 1 ? "flex-1" : ""}`}>
            <span title={step.label} className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${step.complete ? "border-teal-600 bg-teal-600 text-white" : "border-navy-200 bg-white text-navy-400"}`}>
              {step.complete ? "✓" : "0"}
            </span>
            {index < steps.length - 1 && <span className={`h-0.5 min-w-5 flex-1 ${step.complete ? "bg-teal-500" : "bg-navy-100"}`} />}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex justify-between gap-1 text-[9px] font-medium text-navy-500">
        {steps.map((step) => <span key={step.key} className="text-center">{step.label}</span>)}
      </div>
      {normalized === "DRAFT" && <p className="mt-1 text-[10px] text-navy-400">Not submitted yet</p>}
      {needsManagement && <p className="mt-1 text-[10px] text-navy-400">Management approval required (over ETB 500,000)</p>}
      {normalized === "VERIFIED" && <p className="mt-1 text-[10px] font-medium text-teal-700">Finance verified · Awaiting payment</p>}
      {normalized === "PARTIALLY_PAID" && <p className="mt-1 text-[10px] font-semibold text-amber-700">Partially paid · {etb(totalPaid)} paid · {etb(remaining)} remaining</p>}
      {normalized === "PAID" && <p className="mt-1 text-[10px] font-medium text-teal-700">Fully paid · {etb(totalPaid)}</p>}
    </div>
  );
}

function EmployeeView({ data }: { data: Record<string, unknown> }) {
  const summary = data.summary as { totalRequests: number; pending: number; approved: number; paid: number; partiallyPaid: number; resourceRequests: number; assignedAssets: number };
  const recentExpenses = data.recentExpenses as { id: number; title: string; amount: string; totalPaid: string; remaining: string; status: string; department: string; createdAt: string; approvals: { step: string; decision: string }[] }[];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My Expenses" value={summary.totalRequests} />
        <StatCard label="Pending Review" value={summary.pending} tone="warning" />
        <StatCard label="Approved" value={summary.approved} />
        <StatCard label="Partially Paid" value={summary.partiallyPaid} tone="warning" />
        <StatCard label="Paid" value={summary.paid} tone="success" />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <StatCard label="Open Resource Requests" value={summary.resourceRequests} />
        <StatCard label="Assets Assigned to Me" value={summary.assignedAssets} />
      </div>

      <Card title="My Recent Expenses" description="Track your expenses and follow each approval stage.">
        {recentExpenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-4 py-12 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M7 3.75h7l4 4v12.5H7a2 2 0 0 1-2-2v-12.5a2 2 0 0 1 2-2Z"/><path d="M14 3.75v4h4M8.5 12h7M8.5 15.5h7"/></svg>
            </div>
            <p className="text-sm font-semibold text-navy-800">No expenses yet</p>
            <p className="mt-1 max-w-sm text-xs text-navy-400">Your submitted expenses will appear here with their approval progress.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
              <thead>
                <tr className="bg-navy-50 text-left text-[10px] font-semibold uppercase tracking-wider text-navy-500">
                  <th className="rounded-l-lg px-4 py-3">Expense</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3">Approval progress</th>
                  <th className="px-4 py-3 text-right">Paid / Balance</th>
                  <th className="rounded-r-lg px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody>
                {recentExpenses.map((expense) => (
                  <tr key={expense.id} className="group transition-colors hover:bg-teal-50/40">
                    <td className="border-b border-navy-50 px-4 py-4">
                      <p className="font-semibold text-navy-800">{expense.title}</p>
                      <p className="mt-1 text-xs text-navy-400">{expense.department} · EXP-{String(expense.id).padStart(4, "0")}</p>
                    </td>
                    <td className="whitespace-nowrap border-b border-navy-50 px-4 py-4 text-right font-semibold tabular-nums text-navy-800">{etb(expense.amount)}</td>
                    <td className="border-b border-navy-50 px-4 py-4"><ExpenseStatusTrack status={expense.status} amount={Number(expense.amount)} approvals={expense.approvals ?? []} totalPaid={expense.totalPaid} remaining={expense.remaining} /></td>
                    <td className="whitespace-nowrap border-b border-navy-50 px-4 py-4 text-right text-xs">
                      <p className="font-semibold text-success">{etb(expense.totalPaid)}</p>
                      <p className="mt-1 text-navy-500">{etb(expense.remaining)} left</p>
                    </td>
                    <td className="whitespace-nowrap border-b border-navy-50 px-4 py-4 text-xs text-navy-500">{new Date(expense.createdAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
