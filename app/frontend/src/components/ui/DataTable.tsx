import type { ReactNode } from "react";
import { EmptyState, TableSkeleton } from "./EmptyState";

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  className?: string;
  align?: "left" | "right" | "center";
}

interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  loading?: boolean;
  emptyTitle?: string;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  loading,
  emptyTitle = "No records found",
  emptyMessage,
  onRowClick,
}: DataTableProps<T>) {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-navy-100 bg-white">
        <div className="border-b border-navy-100 px-5 py-3.5">
          <div className="h-4 w-32 animate-pulse rounded bg-navy-100" />
        </div>
        <div className="p-5">
          <TableSkeleton />
        </div>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="overflow-hidden rounded-xl border border-navy-100 bg-white">
        <EmptyState title={emptyTitle} message={emptyMessage} />
      </div>
    );
  }

  const alignClass = (align?: string) => (align === "right" ? "text-right" : align === "center" ? "text-center" : "text-left");

  return (
    <div className="overflow-x-auto rounded-xl border border-navy-100 bg-white">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-navy-100 bg-navy-50/50">
            {columns.map((col) => (
              <th key={col.key} className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-navy-500 ${alignClass(col.align)}`}>
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-navy-50">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={`transition-colors ${onRowClick ? "cursor-pointer hover:bg-navy-50/50" : ""}`}
            >
              {columns.map((col) => (
                <td key={col.key} className={`px-4 py-3 text-navy-700 ${alignClass(col.align)} ${col.className ?? ""}`}>
                  {col.render ? col.render(row) : (row as Record<string, ReactNode>)[col.key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
