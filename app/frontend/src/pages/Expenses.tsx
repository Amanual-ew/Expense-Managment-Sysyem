import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { apiGet, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { etb, expenseStatusLabel, formatDate } from "../api/format";
import type { Category, Department, Expense, ExpenseStatus, PaymentMethod, Project } from "../api/types";
import { useToast } from "../store/toast";
import { useAuth } from "../store/auth";
import { Button, Card, DataTable, Field, Input, Modal, PageHeader, Select, StatusBadge, type Column } from "../components/ui";

const STATUSES: ExpenseStatus[] = ["DRAFT", "SUBMITTED", "MANAGER_APPROVED", "VERIFIED", "PARTIALLY_PAID", "PAID", "REJECTED"];
const METHODS: PaymentMethod[] = ["CASH", "BANK_TRANSFER", "CHEQUE", "MOBILE_MONEY"];

export default function Expenses() {
  const navigate = useNavigate();
  const toast = useToast();
  const { user } = useAuth();
  const canCreateExpense = user?.role !== "SUPER_ADMIN";
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const { data: expenses, loading, error, refresh } = useApi(
    () => apiGet<Expense[]>(`/expenses${statusFilter || search ? `?${new URLSearchParams({ ...(statusFilter && { status: statusFilter }), ...(search && { search }) }).toString()}` : ""}`),
    [statusFilter, search],
  );

  const { data: categories } = useApi(() => apiGet<Category[]>("/categories?type=EXPENSE"));
  const { data: departments } = useApi(() => apiGet<Department[]>("/departments"));
  const userDepartment = departments?.find((department) => department.id === user?.departmentId);
  const { data: projects } = useApi(() => apiGet<Project[]>("/projects"));

  async function handleCreate(form: FormData) {
    setCreating(true);
    try {
      const body = {
        title: form.get("title"),
        description: form.get("description") || undefined,
        amount: form.get("amount"),
        expenseDate: form.get("expenseDate"),
        paymentMethod: form.get("paymentMethod") || undefined,
        categoryId: Number(form.get("categoryId")),
        projectId: form.get("projectId") ? Number(form.get("projectId")) : null,
        isReimbursement: form.get("isReimbursement") === "on",
        isRecurring: form.get("isRecurring") === "on",
      };
      const expense = await apiPost<Expense>("/expenses", body);
      setCreateOpen(false);
      toast.success(`Expense #${expense.id} — "${expense.title}" was created successfully.`);
      refresh();
      navigate(`/expenses/${expense.id}`);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreating(false);
    }
  }

  const columns: Column<Expense>[] = [
    { key: "title", header: "Title", render: (e) => <button onClick={() => navigate(`/expenses/${e.id}`)} className="font-medium text-teal-700 hover:underline">{e.title}</button> },
    { key: "amount", header: "Amount", align: "right", render: (e) => <span className="font-medium tabular-nums">{etb(e.amount)}</span> },
    { key: "department", header: "Department", render: (e) => e.department.name },
    { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
    { key: "date", header: "Date", render: (e) => formatDate(e.expenseDate) },
    { key: "user", header: "Requester", render: (e) => e.user.name },
  ];

  return (
    <>
      <PageHeader title="Expenses" description={user?.role === "SUPER_ADMIN" ? "Complete organization-wide expense history (read-only)" : "Create and track expense requests"} actions={canCreateExpense ? <Button onClick={() => setCreateOpen(true)}>New Expense</Button> : undefined} />

      <Card>
        {error && (
          <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <div>
              <p className="font-semibold">Unable to load expenses</p>
              <p>{error}</p>
            </div>
            <Button variant="secondary" onClick={refresh}>Try again</Button>
          </div>
        )}
        <div className="mb-4 flex flex-wrap gap-2">
          <Input placeholder="Search by title…" value={search} onChange={(e) => setSearch(e.target.value)} className="max-w-xs" />
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="max-w-xs">
            <option value="">All statuses</option>
            {STATUSES.map((s) => <option key={s} value={s}>{expenseStatusLabel[s]}</option>)}
          </Select>
        </div>
        <DataTable
          columns={columns}
          rows={expenses ?? []}
          rowKey={(e) => e.id}
          loading={loading}
          emptyTitle="No expenses found"
          emptyMessage={error ? "The expense list could not be retrieved. Check the error above and try again." : "Create your first expense request to get started."}
          onRowClick={(e) => navigate(`/expenses/${e.id}`)}
        />
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New Expense Request" size="lg"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="expense-form" type="submit" loading={creating} disabled={!user?.departmentId || !userDepartment}>Create Draft</Button></>}>
        <form id="expense-form" onSubmit={(e) => { e.preventDefault(); handleCreate(new FormData(e.currentTarget)); }} className="grid gap-3 sm:grid-cols-2">
          <Field label="Title" required><Input name="title" required minLength={3} placeholder="Brief title" /></Field>
          <Field label="Amount (ETB)" required><Input name="amount" type="number" step="0.01" min="0.01" required placeholder="0.00" /></Field>
          <Field label="Expense Date" required><Input name="expenseDate" type="date" required /></Field>
          <Field label="Payment Method"><Select name="paymentMethod"><option value="">—</option>{METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ").toLowerCase()}</option>)}</Select></Field>
          <Field label="Category" required><Select name="categoryId" required><option value="">Select…</option>{(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Department">
            <Input value={userDepartment?.name ?? (user?.departmentId ? "Loading department…" : "No department assigned to your account")} readOnly />
          </Field>
          <Field label="Project"><Select name="projectId"><option value="">None</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
          <Field label="Description"><Input name="description" placeholder="Optional details" /></Field>
          <label className="flex items-center gap-2 text-sm text-navy-700"><input type="checkbox" name="isReimbursement" className="rounded" /> Reimbursement</label>
          <label className="flex items-center gap-2 text-sm text-navy-700"><input type="checkbox" name="isRecurring" className="rounded" /> Recurring</label>
        </form>
      </Modal>
    </>
  );
}
