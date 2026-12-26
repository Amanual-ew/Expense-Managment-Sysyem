import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../api/client";
import { useApi, useDebouncedValue } from "../api/hooks";
import { formatDateTime } from "../api/format";
import type { AuditFacets, AuditLog, Paginated, User } from "../api/types";
import { Badge, Button, Card, DataTable, Input, PageHeader, Pagination, Select, StatCard, type Column } from "../components/ui";

const DEBOUNCE_MS = 350;

/** Badge tone for each audit action family. */
function actionTone(action: string): "teal" | "success" | "danger" | "info" | "neutral" {
  if (action.startsWith("CREATE") || action.startsWith("GENERATE") || action.startsWith("UPLOAD")) return "teal";
  if (action.startsWith("APPROVE") || action.startsWith("PAY") || action.startsWith("FULFILL")) return "success";
  if (action.startsWith("DELETE") || action.startsWith("REJECT") || action.startsWith("CANCEL")) return "danger";
  if (action.startsWith("UPDATE") || action.startsWith("SUBMIT")) return "info";
  return "neutral";
}

export default function AuditLogs() {
  // Free-text search: typed on every keystroke, queried only after typing stops.
  const [searchInput, setSearchInput] = useState("");
  const search = useDebouncedValue(searchInput, DEBOUNCE_MS);

  // Exact filters: dropdowns and dates change in one step, no debounce needed.
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [userId, setUserId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  // Any filter change must land the user back on page 1.
  useEffect(() => {
    setPage(1);
  }, [search, entity, action, userId, fromDate, toDate, pageSize]);

  /** Local-day boundaries sent as absolute ISO instants (timezone-safe). */
  const fromIso = fromDate ? new Date(`${fromDate}T00:00:00`).toISOString() : "";
  const toIso = toDate ? new Date(`${toDate}T23:59:59.999`).toISOString() : "";

  const listQuery = useMemo(() => {
    const query = new URLSearchParams();
    query.set("page", String(page));
    query.set("pageSize", String(pageSize));
    if (search) query.set("search", search);
    if (entity) query.set("entity", entity);
    if (action) query.set("action", action);
    if (userId) query.set("userId", userId);
    if (fromIso) query.set("from", fromIso);
    if (toIso) query.set("to", toIso);
    return query.toString();
  }, [page, pageSize, search, entity, action, userId, fromIso, toIso]);

  // One page of rows per request — the server caps pageSize at 100.
  const { data, loading } = useApi(() => apiGet<Paginated<AuditLog>>(`/audit-logs?${listQuery}`), [listQuery]);

  // Distinct entities/actions + activity stats, loaded once.
  const { data: facets } = useApi(() => apiGet<AuditFacets>("/audit-logs/facets"), []);

  // Actor dropdown: reuse the standard user list (page is SUPER_ADMIN-only).
  const { data: users } = useApi(() => apiGet<User[]>("/users"), []);

  const meta = data?.meta;
  const hasFilters = Boolean(search || entity || action || userId || fromDate || toDate);

  const columns: Column<AuditLog>[] = [
    { key: "createdAt", header: "When", render: (l) => <span className="text-xs text-navy-500">{formatDateTime(l.createdAt)}</span> },
    { key: "user", header: "User", render: (l) => l.user ? <div><div className="font-medium">{l.user.name}</div><div className="text-xs text-navy-500">{l.user.email}</div></div> : "System" },
    { key: "action", header: "Action", render: (l) => <Badge tone={actionTone(l.action)}>{l.action}</Badge> },
    { key: "entity", header: "Entity", render: (l) => l.entity },
    { key: "entityId", header: "Record", align: "right", render: (l) => l.entityId ?? "—" },
    { key: "details", header: "Details", render: (l) => <span className="block max-w-md truncate font-mono text-xs text-navy-400">{l.details ? JSON.stringify(l.details) : "—"}</span> },
  ];

  function clearFilters() {
    setSearchInput("");
    setEntity("");
    setAction("");
    setUserId("");
    setFromDate("");
    setToDate("");
  }

  return (
    <>
      <PageHeader title="Audit Log" description="Append-only record of every important action" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total entries" value={(facets?.stats.total ?? 0).toLocaleString()} hint={facets?.stats.firstEntryAt ? `Since ${formatDateTime(facets.stats.firstEntryAt)}` : undefined} />
        <StatCard label="Last 24 hours" value={(facets?.stats.today ?? 0).toLocaleString()} />
        <StatCard label="Last 7 days" value={(facets?.stats.last7Days ?? 0).toLocaleString()} />
        <StatCard label="Matching entries" value={(meta?.total ?? 0).toLocaleString()} hint={hasFilters ? "With current filters" : "No filters applied"} />
      </div>

      <Card>
        <div className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-12">
          <div className="lg:col-span-3">
            <Input placeholder="Search action, entity, record, user…" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} />
          </div>
          <div className="lg:col-span-2">
            <Select value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Filter by entity">
              <option value="">All entities</option>
              {facets?.entities.map((f) => (
                <option key={f.value} value={f.value}>{f.value} ({f.count})</option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={action} onChange={(e) => setAction(e.target.value)} aria-label="Filter by action">
              <option value="">All actions</option>
              {facets?.actions.map((f) => (
                <option key={f.value} value={f.value}>{f.value} ({f.count})</option>
              ))}
            </Select>
          </div>
          <div className="lg:col-span-2">
            <Select value={userId} onChange={(e) => setUserId(e.target.value)} aria-label="Filter by user">
              <option value="">All users</option>
              {users?.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </Select>
          </div>
          <div className="flex items-center gap-1.5 lg:col-span-3">
            <Input type="date" aria-label="From date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="min-w-0" />
            <span className="shrink-0 text-xs text-navy-400">–</span>
            <Input type="date" aria-label="To date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="min-w-0" />
          </div>
        </div>

        {hasFilters && (
          <div className="mb-3 flex items-center justify-between">
            <p className="text-xs text-navy-500">Filters applied — {meta?.total.toLocaleString() ?? 0} matching entries.</p>
            <Button variant="ghost" size="sm" onClick={clearFilters}>Clear filters</Button>
          </div>
        )}

        <DataTable columns={columns} rows={data?.rows ?? []} rowKey={(l) => l.id} loading={loading} emptyTitle="No audit entries" emptyMessage="No entries match the current filters." />

        {meta && meta.total > 0 && (
          <div className="mt-3">
            <Pagination
              page={meta.page}
              pageSize={meta.pageSize}
              total={meta.total}
              totalPages={meta.totalPages}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              label="entries"
            />
          </div>
        )}
      </Card>
    </>
  );
}
