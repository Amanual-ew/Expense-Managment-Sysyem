import { useState } from "react";
import { apiDelete, apiGet, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import type { Category } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, type Column } from "../components/ui";

export default function Categories() {
  const { user } = useAuth();
  const toast = useToast();
  const [type, setType] = useState<"EXPENSE" | "ASSET">("EXPENSE");
  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);

  const canManage =
    (type === "EXPENSE" && user?.role === "FINANCE_OFFICER") ||
    (type === "ASSET" && user?.role === "RESOURCE_MANAGER");

  const { data: categories, loading, refresh } = useApi(() => apiGet<Category[]>(`/categories?type=${type}`), [type]);

  async function create(form: FormData) {
    try {
      await apiPost("/categories", { name: form.get("name"), type });
      toast.success("Category created");
      setCreateOpen(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    try {
      await apiDelete(`/categories/${deleteTarget.id}`);
      toast.success("Category deleted");
      setDeleteTarget(null);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<Category>[] = [
    { key: "name", header: "Name", render: (c) => <span className="font-medium text-navy-900">{c.name}</span> },
    { key: "usage", header: "In Use", render: (c) => <span className="text-navy-500">{c._count.expenses + c._count.assets + c._count.resourceRequests} records</span> },
    ...(canManage ? [{ key: "actions", header: "", align: "right" as const, render: (c: Category) => <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(c)}>Delete</Button> }] : []),
  ];

  return (
    <>
      <PageHeader title="Categories" description="Expense and asset categories" actions={canManage && <Button onClick={() => setCreateOpen(true)}>New Category</Button>} />

      <div className="mb-4 inline-flex rounded-lg border border-navy-100 bg-white p-1">
        <button onClick={() => setType("EXPENSE")} className={`rounded-md px-3 py-1.5 text-sm ${type === "EXPENSE" ? "bg-navy-900 font-medium text-white" : "text-navy-600"}`}>Expense</button>
        <button onClick={() => setType("ASSET")} className={`rounded-md px-3 py-1.5 text-sm ${type === "ASSET" ? "bg-navy-900 font-medium text-white" : "text-navy-600"}`}>Asset</button>
      </div>

      <DataTable columns={columns} rows={categories ?? []} rowKey={(c) => c.id} loading={loading} emptyTitle={`No ${type.toLowerCase()} categories`} emptyMessage="Create a category to organize your records." />

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title={`New ${type.toLowerCase()} Category`} size="sm"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button><Button form="cat-form" type="submit">Create</Button></>}>
        <form id="cat-form" onSubmit={(e) => { e.preventDefault(); create(new FormData(e.currentTarget)); }}>
          <Field label="Category Name" required><Input name="name" required minLength={2} placeholder="e.g. Travel, Laptops" /></Field>
        </form>
      </Modal>

      <ConfirmDialog open={!!deleteTarget} title="Delete Category" message={`Delete "${deleteTarget?.name}"? Categories in use cannot be deleted.`} confirmLabel="Delete" danger onConfirm={handleDelete} onCancel={() => setDeleteTarget(null)} />
    </>
  );
}
