import { useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { apiGet, apiPatch, apiPost, apiUpload } from "../api/client";
import { useApi } from "../api/hooks";
import { etb, formatDate } from "../api/format";
import type { Asset, Expense, PaymentMethod } from "../api/types";
import { useAuth } from "../store/auth";
import { useToast } from "../store/toast";
import { Button, Card, Field, Input, Modal, PageHeader, Select, StatusBadge } from "../components/ui";

const METHODS: PaymentMethod[] = ["CASH", "BANK_TRANSFER", "CHEQUE", "MOBILE_MONEY"];

export default function ExpenseDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [decisionOpen, setDecisionOpen] = useState(false);
  const [decision, setDecision] = useState<"APPROVED" | "REJECTED">("APPROVED");
  const [comment, setComment] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  const [payMethod, setPayMethod] = useState<PaymentMethod>("BANK_TRANSFER");
  const [payRef, setPayRef] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [busy, setBusy] = useState(false);

  const { data: expense, refresh } = useApi(() => apiGet<Expense>(`/expenses/${id}`), [id]);

  async function submit() {
    setBusy(true);
    try {
      await apiPost(`/expenses/${id}/submit`);
      toast.success("Submitted for approval");
      refresh();
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }

  async function upload() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      await apiUpload(`/expenses/${id}/attachments`, file);
      toast.success("Receipt uploaded");
      refresh();
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }

  async function confirmDecision() {
    setBusy(true);
    try {
      await apiPost(`/approvals/expenses/${id}/decision`, { decision, comment: comment || undefined });
      toast.success(`Decision recorded: ${decision.toLowerCase()}`);
      setDecisionOpen(false);
      setComment("");
      refresh();
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }

  async function recordPayment() {
    setBusy(true);
    try {
      await apiPost(`/payments/expenses/${id}/payment`, { amount: Number(payAmount), method: payMethod, reference: payRef || undefined });
      toast.success("Payment recorded");
      setPayOpen(false);
      setPayRef("");
      setPayAmount("");
      refresh();
    } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); }
  }

  if (!expense) return <PageHeader title="Loading…" />;

  const isOwner = expense.userId === user?.id;
  const needsManagementApproval = Number(expense.amount) > 500000;
  const managementApproved = expense.approvals.some((approval) => approval.step === "MANAGEMENT" && approval.decision === "APPROVED");
  const canApprove = expense.userId !== user?.id && (
    (user?.role === "DEPARTMENT_MANAGER" && expense.status === "SUBMITTED") ||
    (user?.role === "MANAGEMENT" && expense.status === "MANAGER_APPROVED" && needsManagementApproval && !managementApproved) ||
    (user?.role === "FINANCE_OFFICER" && expense.status === "MANAGER_APPROVED" && (!needsManagementApproval || managementApproved))
  );
  const canPay = user?.role === "FINANCE_OFFICER";

  return (
    <>
      <Link to="/expenses" className="mb-3 inline-block text-sm text-teal-700 hover:underline">← Back to expenses</Link>
      <PageHeader title={expense.title} description={`Requester: ${expense.user.name} · ${expense.department.name}${expense.project ? ` · ${expense.project.name}` : ""}`} actions={<StatusBadge status={expense.status} />} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Details">
          <dl className="space-y-2.5 text-sm">
            <div className="flex justify-between"><dt className="text-navy-500">Amount</dt><dd className="font-semibold tabular-nums">{etb(expense.amount)}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Date</dt><dd>{formatDate(expense.expenseDate)}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Category</dt><dd>{expense.category.name}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Payment Method</dt><dd>{expense.paymentMethod ?? "—"}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Reimbursement</dt><dd>{expense.isReimbursement ? "Yes" : "No"}</dd></div>
            <div className="flex justify-between"><dt className="text-navy-500">Recurring</dt><dd>{expense.isRecurring ? "Yes" : "No"}</dd></div>
          </dl>
          {expense.description && <p className="mt-3 border-t border-navy-50 pt-3 text-sm text-navy-600">{expense.description}</p>}
          {isOwner && expense.status === "DRAFT" && (
            <Button onClick={submit} loading={busy} className="mt-4 w-full">Submit for Approval</Button>
          )}
        </Card>

        <Card title="Receipts">
          {expense.attachments.length === 0 ? (
            <p className="py-4 text-center text-sm text-navy-400">No attachments.</p>
          ) : (
            <ul className="space-y-1.5 text-sm">
              {expense.attachments.map((a) => (
                <li key={a.id} className="flex items-center justify-between">
                  <a href={`/api/expenses/${expense.id}/attachments/${a.id}`} target="_blank" rel="noreferrer" className="truncate text-teal-700 hover:underline">{a.fileName}</a>
                  <span className="ml-2 shrink-0 text-xs text-navy-400">{formatDate(a.uploadedAt)}</span>
                </li>
              ))}
            </ul>
          )}
          {isOwner && expense.status !== "PAID" && expense.status !== "REJECTED" && (
            <div className="mt-3 flex gap-2">
              <input ref={fileRef} type="file" accept=".jpg,.jpeg,.png,.pdf" className="text-xs text-navy-500 file:mr-2 file:rounded file:border-0 file:bg-navy-100 file:px-2 file:py-1 file:text-xs file:font-medium file:text-navy-700" />
              <Button size="sm" onClick={upload} loading={busy}>Upload</Button>
            </div>
          )}
        </Card>

        <Card title="Payment">
          {expense.payments.length > 0 && (() => {
            const totalPaid = expense.payments.reduce((sum, payment) => sum + Number(payment.amount), 0);
            const remaining = Math.max(0, Number(expense.amount) - totalPaid);
            return (
              <div className="mb-3 rounded-lg bg-navy-50 p-3 text-sm">
                <div className="flex justify-between"><span className="text-navy-500">Total expense</span><strong>{etb(expense.amount)}</strong></div>
                <div className="mt-1 flex justify-between"><span className="text-navy-500">Total paid</span><strong className="text-success">{etb(totalPaid)}</strong></div>
                <div className="mt-1 flex justify-between"><span className="text-navy-500">Remaining balance</span><strong>{etb(remaining)}</strong></div>
              </div>
            );
          })()}
          {expense.payments.length > 0 && (
            <div className="mb-3 space-y-2 text-sm">
              {expense.payments.map((payment) => (
                <div key={payment.id} className="rounded-lg border border-navy-100 p-2">
                  <div className="flex justify-between"><span className="font-medium">{etb(payment.amount)}</span><span>{payment.method.replace(/_/g, " ")}</span></div>
                  <div className="text-xs text-navy-500">{payment.paidBy.name} · {formatDate(payment.paidAt)} · {payment.reference ?? "No reference"}</div>
                </div>
              ))}
            </div>
          )}
          {canPay && (expense.status === "VERIFIED" || expense.status === "PARTIALLY_PAID") ? (
            <Button onClick={() => { setPayAmount(""); setPayOpen(true); }} className="w-full">Record {expense.payments.length ? "Another " : ""}Payment</Button>
          ) : expense.status === "PAID" ? (
            <p className="text-center text-sm text-success">Fully paid</p>
          ) : (
            <p className="py-4 text-center text-sm text-navy-400">Not yet eligible for payment.</p>
          )}
        </Card>
      </div>

      <Card title="Approval History" className="mt-4">
        {expense.approvals.length === 0 ? (
          <p className="py-4 text-center text-sm text-navy-400">No decisions recorded yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead><tr className="border-b border-navy-100 text-xs uppercase text-navy-400"><th className="pb-2 text-left">Step</th><th className="text-left">Approver</th><th className="text-left">Decision</th><th className="text-left">Comment</th><th className="text-left">When</th></tr></thead>
            <tbody>
              {expense.approvals.map((a) => (
                <tr key={a.id} className="border-b border-navy-50">
                  <td className="py-2 capitalize text-navy-700">{a.step.replace(/_/g, " ").toLowerCase()}</td>
                  <td className="py-2 text-navy-500">{a.approver.name}</td>
                  <td className={`py-2 font-medium ${a.decision === "APPROVED" ? "text-success" : "text-danger"}`}>{a.decision.toLowerCase()}</td>
                  <td className="py-2 text-navy-500">{a.comment ?? "—"}</td>
                  <td className="py-2 text-navy-400">{formatDate(a.decidedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {canApprove && (
          <div className="mt-4 border-t border-navy-50 pt-4">
            <Button onClick={() => { setDecision("APPROVED"); setDecisionOpen(true); }} className="mr-2">Approve</Button>
            <Button variant="danger" onClick={() => { setDecision("REJECTED"); setDecisionOpen(true); }}>Reject</Button>
          </div>
        )}
      </Card>

      <Modal open={decisionOpen} onClose={() => setDecisionOpen(false)} title={`${decision === "APPROVED" ? "Approve" : "Reject"} Expense`} size="sm"
        footer={<><Button variant="ghost" onClick={() => setDecisionOpen(false)}>Cancel</Button><Button variant={decision === "REJECTED" ? "danger" : "primary"} onClick={confirmDecision} loading={busy}>Confirm {decision.toLowerCase()}</Button></>}>
        <Field label="Comment (optional)"><Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Add a note for the requester" /></Field>
      </Modal>

      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Record Payment" size="sm"
        footer={<><Button variant="ghost" onClick={() => setPayOpen(false)}>Cancel</Button><Button onClick={recordPayment} loading={busy}>Record Payment</Button></>}>
        <div className="space-y-3">
          <Field label="Payment Amount (ETB)" required><Input type="number" min="0.01" step="0.01" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} required /></Field>
          <Field label="Payment Method" required><Select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}>{METHODS.map((m) => <option key={m} value={m}>{m.replace(/_/g, " ").toLowerCase()}</option>)}</Select></Field>
          <Field label="Reference (optional)"><Input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Cheque #, transaction ID, etc." /></Field>
        </div>
      </Modal>
    </>
  );
}
