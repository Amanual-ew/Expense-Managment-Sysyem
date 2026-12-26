import { useState } from "react";
import { useNavigate } from "react-router";
import { apiGet, apiPost } from "../api/client";
import { useApi } from "../api/hooks";
import { etb, formatDate } from "../api/format";
import type { Expense } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, DataTable, Field, Modal, PageHeader, StatusBadge, Textarea, type Column } from "../components/ui";

export default function Approvals() {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [modal, setModal] = useState<{ expense: Expense; decision: "APPROVED" | "REJECTED" } | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: expenses, loading, refresh } = useApi(() => apiGet<Expense[]>("/approvals"));

  async function confirm() {
    if (!modal) return;
    setBusy(true);
    try {
      await apiPost(`/approvals/expenses/${modal.expense.id}/decision`, { decision: modal.decision, comment: comment || undefined });
      toast.success(`Expense ${modal.decision.toLowerCase()}`);
      setModal(null);
      setComment("");
      refresh();
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }

  const columns: Column<Expense>[] = [
    { key: "title", header: "Title", render: (e) => <button onClick={() => navigate(`/expenses/${e.id}`)} className="font-medium text-teal-700 hover:underline">{e.title}</button> },
    { key: "amount", header: "Amount", align: "right", render: (e) => <span className="font-medium tabular-nums">{etb(e.amount)}</span> },
    { key: "user", header: "Requester", render: (e) => e.user.name },
    { key: "department", header: "Department", render: (e) => e.department.name },
    { key: "status", header: "Status", render: (e) => <StatusBadge status={e.status} /> },
    { key: "date", header: "Submitted", render: (e) => formatDate(e.createdAt) },
    { key: "actions", header: "", align: "right", render: (e) => (
      <div className="flex justify-end gap-2">
        {e.userId !== user?.id && (
          <>
            <Button size="sm" onClick={() => { setModal({ expense: e, decision: "APPROVED" }); setComment(""); }}>Approve</Button>
            <Button size="sm" variant="danger" onClick={() => { setModal({ expense: e, decision: "REJECTED" }); setComment(""); }}>Reject</Button>
          </>
        )}
      </div>
    ) },
  ];

  return (
    <>
      <PageHeader title="Approvals" description="Expenses awaiting your decision" />
      <DataTable columns={columns} rows={expenses ?? []} rowKey={(e) => e.id} loading={loading} emptyTitle="Nothing pending" emptyMessage="There are no expenses awaiting your action right now." onRowClick={(e) => navigate(`/expenses/${e.id}`)} />

      <Modal open={!!modal} onClose={() => setModal(null)} title={`${modal?.decision === "APPROVED" ? "Approve" : "Reject"} Expense`} size="sm"
        footer={<><Button variant="ghost" onClick={() => setModal(null)}>Cancel</Button><Button variant={modal?.decision === "REJECTED" ? "danger" : "primary"} onClick={confirm} loading={busy}>Confirm</Button></>}>
        <p className="mb-3 text-sm text-navy-600">You are about to <strong>{modal?.decision.toLowerCase()}</strong> "{modal?.expense.title}" ({etb(modal?.expense.amount ?? "0")}).</p>
        <Field label="Comment (optional)"><Textarea value={comment} onChange={(e) => setComment(e.target.value)} rows={3} placeholder="Add a note for the requester" /></Field>
      </Modal>
    </>
  );
}
