import { useRef, useState } from "react";
import { apiGet, apiPatch, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { formatDate } from "../api/format";
import type { Allocation, Asset, Category, Department, Project, ResourceRequest } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, ConfirmDialog, DataTable, Field, Input, Modal, PageHeader, Select, StatusBadge, Textarea, type Column } from "../components/ui";

export default function ResourceRequests() {
  const { user } = useAuth();
  const toast = useToast();
  const [createOpen, setCreateOpen] = useState(false);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const requestSubmissionInProgress = useRef(false);
  const [requestCategory, setRequestCategory] = useState("");
  const [allocateTarget, setAllocateTarget] = useState<ResourceRequest | null>(null);
  const [selectedAsset, setSelectedAsset] = useState<number | "">("");
  const [assignDept, setAssignDept] = useState<number | "">("");
  const [assignProject, setAssignProject] = useState<number | "">("");
  const [returnTarget, setReturnTarget] = useState<Allocation | null>(null);
  const [returnDamaged, setReturnDamaged] = useState(false);

  const isResourceManager = ["SUPER_ADMIN", "RESOURCE_MANAGER"].includes(user?.role ?? "");

  const { data: requests, loading, refresh } = useApi(() => apiGet<ResourceRequest[]>("/resource-requests"));
  const { data: categories } = useApi(() => apiGet<Category[]>("/categories?type=ASSET"));
  const { data: assets, loading: assetsLoading, refresh: refreshAssets } = useApi<Array<Pick<Asset, "id" | "name" | "serialNumber" | "condition"> & { category: { id: number; name: string } }>>(
    () => apiGet<Array<Pick<Asset, "id" | "name" | "serialNumber" | "condition"> & { category: { id: number; name: string } }>>("/resource-requests/available-assets"),
  );
  const { data: departments } = useApi(() => apiGet<Department[]>("/departments"));
  const { data: projects } = useApi(() => apiGet<Project[]>("/projects"));
  const { data: allocations } = useApi(() => apiGet<Allocation[]>("/resource-requests/allocations/all?active=true"));

  async function create(form: FormData) {
    if (requestSubmissionInProgress.current) return;
    requestSubmissionInProgress.current = true;
    setIsSubmittingRequest(true);
    try {
      await apiPost("/resource-requests", {
        categoryId: Number(form.get("categoryId")),
        itemName: String(form.get("itemName") ?? "").trim(),
        quantity: Number(form.get("quantity")),
        priority: String(form.get("priority") ?? "NORMAL"),
        neededBy: String(form.get("neededBy") ?? "") || null,
        specifications: String(form.get("specifications") ?? "").trim() || null,
        reason: String(form.get("reason") ?? "").trim(),
      });
      toast.success("Resource request submitted successfully");
      setCreateOpen(false);
      setRequestCategory("");
      refresh();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      requestSubmissionInProgress.current = false;
      setIsSubmittingRequest(false);
    }
  }

  async function decide(r: ResourceRequest, decision: "APPROVED" | "REJECTED") {
    try {
      await apiPost(`/resource-requests/${r.id}/decision`, { decision });
      toast.success(`Request ${decision.toLowerCase()}`);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function allocate() {
    if (!allocateTarget || !selectedAsset) return;
    try {
      await apiPost(`/resource-requests/${allocateTarget.id}/allocate`, {
        assetId: Number(selectedAsset),
        departmentId: assignDept ? Number(assignDept) : null,
        projectId: assignProject ? Number(assignProject) : null,
      });
      toast.success("Asset allocated");
      setAllocateTarget(null);
      setSelectedAsset("");
      setAssignDept("");
      setAssignProject("");
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  async function handleReturn() {
    if (!returnTarget) return;
    try {
      await apiPost(`/resource-requests/allocations/${returnTarget.id}/return`, { markDamaged: returnDamaged });
      toast.success(returnDamaged ? "Returned (marked damaged)" : "Asset returned");
      setReturnTarget(null);
      setReturnDamaged(false);
      refresh();
    } catch (err) { toast.error((err as Error).message); }
  }

  const columns: Column<ResourceRequest>[] = [
    { key: "item", header: "Requested Item", render: (r) => <div><p className="font-medium text-navy-900">{r.itemName || r.category.name}</p><p className="text-xs text-navy-500">{r.category.name} · Qty {r.quantity ?? 1}</p></div> },
    { key: "priority", header: "Priority", render: (r) => <span className={`rounded-full px-2 py-1 text-xs font-semibold ${r.priority === "URGENT" ? "bg-rose-50 text-rose-700" : r.priority === "HIGH" ? "bg-amber-50 text-amber-700" : "bg-navy-50 text-navy-600"}`}>{r.priority ?? "NORMAL"}</span> },
    { key: "reason", header: "Purpose", render: (r) => <span className="max-w-xs truncate">{r.reason}</span> },
    { key: "user", header: "Requester", render: (r) => r.user.name },
    { key: "status", header: "Status", render: (r) => <StatusBadge status={r.status} /> },
    { key: "date", header: "Date", render: (r) => formatDate(r.createdAt) },
    { key: "actions", header: "", align: "right", render: (r) => (
      <div className="flex justify-end gap-2">
        {isResourceManager && r.status === "PENDING" && (
          <>
            <Button size="sm" onClick={() => decide(r, "APPROVED")}>Approve</Button>
            <Button size="sm" variant="danger" onClick={() => decide(r, "REJECTED")}>Reject</Button>
          </>
        )}
        {isResourceManager && r.status === "APPROVED" && <Button size="sm" onClick={() => { setAllocateTarget(r); setSelectedAsset(""); }}>Allocate</Button>}
        {r.allocation && <span className="text-xs text-navy-400">→ {r.allocation.asset.name}</span>}
      </div>
    ) },
  ];

  const allocColumns: Column<Allocation>[] = [
    { key: "asset", header: "Asset", render: (a) => a.asset.name },
    { key: "user", header: "Assigned To", render: (a) => a.user?.name ?? "—" },
    { key: "department", header: "Department", render: (a) => a.department?.name ?? "—" },
    { key: "project", header: "Project", render: (a) => a.project?.name ?? "—" },
    { key: "since", header: "Since", render: (a) => formatDate(a.assignedAt) },
    { key: "actions", header: "", align: "right", render: (a) => (
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={() => { setReturnTarget(a); setReturnDamaged(false); }}>Return</Button>
        <Button size="sm" variant="danger" onClick={() => { setReturnTarget(a); setReturnDamaged(true); }}>Damaged</Button>
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Resource Requests" description="Request and manage organizational resources" actions={<Button onClick={() => { refreshAssets(); setCreateOpen(true); }}>New Request</Button>} />

      <DataTable columns={columns} rows={requests ?? []} rowKey={(r) => r.id} loading={loading} emptyTitle="No requests" emptyMessage="Submit a resource request to get started." />

      {isResourceManager && allocations && allocations.length > 0 && (
        <div className="mt-4">
          <PageHeader title="Active Allocations" description="Currently issued resources" />
          <DataTable columns={allocColumns} rows={allocations ?? []} rowKey={(a) => a.id} emptyTitle="No active allocations" />
        </div>
      )}

      <Modal open={createOpen} onClose={() => { if (!isSubmittingRequest) setCreateOpen(false); }} title="New Resource Request" size="lg"
        footer={<><Button variant="ghost" onClick={() => setCreateOpen(false)} disabled={isSubmittingRequest}>Cancel</Button><Button form="rr-form" type="submit" loading={isSubmittingRequest} disabled={isSubmittingRequest} aria-live="polite">{isSubmittingRequest ? "Creating request…" : "Create Resource Request"}</Button></>}>
        <form id="rr-form" onSubmit={(e) => { e.preventDefault(); if (requestSubmissionInProgress.current) return; create(new FormData(e.currentTarget)); }} className="space-y-5">
          {isSubmittingRequest && <div role="status" aria-live="polite" className="flex items-center gap-3 rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-800"><span className="h-4 w-4 animate-spin rounded-full border-2 border-teal-700/25 border-t-teal-700" />Creating your resource request… Please wait and do not close this window.</div>}
          <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-3">
            <div className="flex items-start gap-2">
              <span className="mt-0.5 text-teal-700">ⓘ</span>
              <div><p className="text-sm font-semibold text-teal-900">Before you request</p><p className="mt-0.5 text-xs leading-5 text-teal-800">Check the available inventory below. Your request asks the Resource Manager for a resource; the manager confirms and assigns the exact asset after approval.</p></div>
            </div>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-navy-900">1. What do you need?</h3>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Resource category" required>
                <Select name="categoryId" value={requestCategory} onChange={(e) => setRequestCategory(e.target.value)} required>
                  <option value="">Choose a category…</option>{(categories ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </Select>
              </Field>
              <Field label="Resource / item name" required hint="Example: Laptop, office chair, projector">
                <Input name="itemName" required minLength={2} maxLength={120} placeholder="Enter the item you need" />
              </Field>
              <Field label="Quantity" required><Input name="quantity" type="number" min="1" max="1000" step="1" defaultValue="1" required /></Field>
              <Field label="Priority" required>
                <Select name="priority" defaultValue="NORMAL"><option value="LOW">Low — when convenient</option><option value="NORMAL">Normal — standard request</option><option value="HIGH">High — needed soon</option><option value="URGENT">Urgent — business-critical</option></Select>
              </Field>
              <Field label="Needed by date" hint="Optional. Choose the date you need the resource."><Input name="neededBy" type="date" min={new Date().toISOString().slice(0, 10)} /></Field>
            </div>
          </section>

          <section className="rounded-xl border border-navy-100 bg-navy-50/50 p-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div><h3 className="text-sm font-semibold text-navy-900">2. Check available inventory</h3><p className="text-xs text-navy-500">{requestCategory ? "Showing available items in your selected category." : "Choose a category to narrow the inventory list."}</p></div>
              <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-navy-700 shadow-sm">{assetsLoading ? "Loading…" : `${(assets ?? []).filter((a) => !requestCategory || String(a.category.id) === requestCategory).length} available`}</span>
            </div>
            {assetsLoading ? <p className="rounded-lg bg-white p-3 text-sm text-navy-500">Loading inventory…</p> : (assets ?? []).filter((a) => !requestCategory || String(a.category.id) === requestCategory).length > 0 ? (
              <div className="grid max-h-44 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
                {(assets ?? []).filter((a) => !requestCategory || String(a.category.id) === requestCategory).map((asset) => <div key={asset.id} className="flex min-w-0 items-start justify-between gap-2 rounded-lg border border-navy-100 bg-white p-2.5"><div className="min-w-0"><p className="truncate text-sm font-medium text-navy-900">{asset.name}</p><p className="truncate text-xs text-navy-500">{asset.category.name}{asset.serialNumber ? ` · ${asset.serialNumber}` : ""}</p></div><span className="shrink-0 rounded-full bg-emerald-50 px-2 py-1 text-[10px] font-semibold text-emerald-700">Available</span></div>)}
              </div>
            ) : <p className="rounded-lg bg-white p-3 text-sm text-navy-600">{requestCategory ? "No items in this category are currently available. You can still submit a request; the Resource Manager will review stock and availability." : "No assets are currently available. You can still submit a request for review."}</p>}
          </section>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-navy-900">3. Explain your requirement</h3>
            <Field label="Specifications / preferred details" hint="Optional: model, size, technical requirements, or preferred features."><Textarea name="specifications" rows={2} maxLength={1000} placeholder="Example: Core i5 or higher, 16 GB RAM, 512 GB SSD…" /></Field>
            <Field label="Business purpose / justification" required hint="Explain why this resource is needed and what work it will support."><Textarea name="reason" required minLength={10} maxLength={1000} rows={4} placeholder="Describe the task, project, or operational need this resource will support…" /></Field>
          </section>
          <p className="text-xs leading-5 text-navy-500">Your request will be sent to the Resource Manager for review. Submitting a request does not reserve or automatically assign an asset.</p>
        </form>
      </Modal>

      <Modal open={!!allocateTarget} onClose={() => setAllocateTarget(null)} title={`Allocate Asset for Request #${allocateTarget?.id}`} size="md"
        footer={<><Button variant="ghost" onClick={() => setAllocateTarget(null)}>Cancel</Button><Button onClick={allocate} disabled={!selectedAsset}>Confirm Allocation</Button></>}>
        <div className="space-y-3">
          <Field label="Available Asset" required><Select value={selectedAsset} onChange={(e) => setSelectedAsset(e.target.value ? Number(e.target.value) : "")}><option value="">Select an available asset…</option>{(assets ?? []).filter((a) => a.category.id === allocateTarget?.categoryId).map((a) => <option key={a.id} value={a.id}>{a.name}{a.serialNumber ? ` (${a.serialNumber})` : ""}</option>)}</Select></Field>
          {(assets ?? []).filter((a) => a.category.id === allocateTarget?.categoryId).length === 0 && <p className="text-xs text-amber-700">No available asset matches this request category yet.</p>}
          <Field label="Assign to Department (optional)"><Select value={assignDept} onChange={(e) => setAssignDept(e.target.value ? Number(e.target.value) : "")}><option value="">None</option>{(departments ?? []).map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
          <Field label="Assign to Project (optional)"><Select value={assignProject} onChange={(e) => setAssignProject(e.target.value ? Number(e.target.value) : "")}><option value="">None</option>{(projects ?? []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
        </div>
      </Modal>

      <ConfirmDialog open={!!returnTarget} title={returnDamaged ? "Return as Damaged" : "Return Asset"} message={`Return "${returnTarget?.asset.name}"?${returnDamaged ? " The asset will be marked as damaged." : ""}`} confirmLabel={returnDamaged ? "Return Damaged" : "Return"} danger={returnDamaged} onConfirm={handleReturn} onCancel={() => setReturnTarget(null)} />
    </>
  );
}
