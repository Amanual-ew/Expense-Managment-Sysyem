import { useNavigate } from "react-router";
import { apiGet } from "../api/client";
import { useApi } from "../api/hooks";
import { etb, formatDate } from "../api/format";
import type { Payment } from "../api/types";
import { Card, DataTable, PageHeader, type Column } from "../components/ui";

export default function Payments() {
  const navigate = useNavigate();
  const { data: payments, loading } = useApi(() => apiGet<Payment[]>("/payments"));

  const columns: Column<Payment>[] = [
    { key: "expense", header: "Expense", render: (p) => <button onClick={() => navigate(`/expenses/${p.expenseId}`)} className="font-medium text-teal-700 hover:underline">{p.expense?.title ?? `#${p.expenseId}`}</button> },
    { key: "amount", header: "Amount", align: "right", render: (p) => <span className="font-medium tabular-nums">{etb(p.amount)}</span> },
    { key: "method", header: "Method", render: (p) => <span className="capitalize">{p.method.replace(/_/g, " ").toLowerCase()}</span> },
    { key: "reference", header: "Reference", render: (p) => p.reference ?? "—" },
    { key: "paidBy", header: "Paid By", render: (p) => p.paidBy.name },
    { key: "paidAt", header: "Date", render: (p) => formatDate(p.paidAt) },
  ];

  return (
    <>
      <PageHeader title="Payments" description="All recorded payments" />
      <DataTable columns={columns} rows={payments ?? []} rowKey={(p) => p.id} loading={loading} emptyTitle="No payments yet" emptyMessage="Verified expenses can be paid from their detail page." />
    </>
  );
}
