# ETRMS implementation notes

## Department assignment
- Expense creation uses the authenticated user's department on the backend.
- The frontend displays the user's department as read-only.
- Project assignment remains optional.

## Expense history and workflow
- The Super Admin expense view is organization-wide and read-only.
- Employees can create, edit, submit, and cancel only their own draft expenses.
- Department managers see pending expenses for departments they are assigned to manage.
- Management approval is required only when the amount is above ETB 500,000.
- Finance's pending queue excludes expenses requiring management approval until that approval exists.
- Finance officers alone can record payments.

## Role boundaries
- Super Admin is a system-administration role: user and department administration, and audit-log access.
- Super Admin is excluded from expense creation/mutation, expense approvals, payments, asset operations, resource allocation, maintenance operations, budget mutations, and project mutations/deletion.
- Department Managers, Management, Finance Officers, and Resource Managers receive their respective operational permissions through backend route guards.
- Asset and maintenance endpoints are available to Management and Resource Managers; asset writes and resource-request decisions/allocations are restricted to Resource Managers. Super Admin is excluded from asset, maintenance, and resource-request endpoints.

## Audit and suspended accounts
- Audit log rows show the acting user's name and email address.
- Suspended accounts are labelled `Suspended` in user administration.
- Suspended users receive a clear suspension message at login and when an existing session is checked.

## Verification limits
- ZIP archive integrity and source-level assertions were checked.
- A full TypeScript build and database-backed integration tests were not run because the extracted workspace does not contain usable TypeScript compiler/frontend dependency installations or a configured test database.
- Review the role matrix with the business owner before production deployment and run migrations/deployment checks in the target environment.


## Additional role rules (December 2026)
- Super Admin has no budget access: budget list, detail, utilization, create, update, and delete endpoints reject Super Admin; the budget navigation item and direct page route are also blocked.
- Finance Officer is the only role that creates, updates, and deletes budgets. Management and Department Managers can view budgets.
- Department Managers create projects. The authenticated Department Manager is automatically assigned as project manager; the frontend no longer allows selecting another manager. Management retains project update/delete capability. Other authenticated roles may still view the project list where the app needs it for reference.
- Finance Officers create and delete EXPENSE categories only. Resource Managers create and delete ASSET categories only. The backend checks category type against the authenticated role; Super Admin can view categories but cannot create or delete them.

## Super Admin monitoring dashboard (December 2026)
- The Super Admin dashboard is a read-only system overview and is separated from the Management financial dashboard.
- It displays total user accounts, active accounts (`User.isActive = true`), suspended accounts, and total resource requests.
- It charts resource requests by creation date for the most recent 14 calendar days.
- It displays the latest 10 audit entries, including actor name/email, action, record, and timestamp.
- The dashboard does not expose budget totals, expense approval actions, asset operations, or other operational controls to Super Admin.
- `Active Users` represents enabled accounts, not a live online-presence count; the current schema does not track last-seen/session activity.

## Expense list retrieval troubleshooting update
- The frontend route `/expense` now redirects to the canonical `/expenses` page. The API endpoint remains `/api/expenses`.
- The Expenses page now displays the actual API error returned by the backend and provides a retry action. Previously, `useApi` captured request errors but the page did not render them, which could make a failed database/API request look like an empty expense list.
- Expense persistence was already implemented in `ExpenseService.create()` with `prisma.expense.create()`; retrieval was already implemented in `ExpenseService.list()` with `prisma.expense.findMany()` and the `/api/expenses` GET route.
- List visibility remains role-scoped: Super Admin, Management, Finance Officer, and Resource Manager can read organization-wide history; Department Managers read their department; employees read their own expenses.
- The frontend uses cookie-authenticated requests (`credentials: "include"`) to `/api/expenses` and unwraps the `{ data }` response envelope.


## Department Manager budget visibility update
- Department Managers receive only budgets for their assigned department, plus project budgets for projects they manage.
- Budget list filtering is enforced in the backend; client-supplied department/project filters cannot expand access.
- Individual budget detail and utilization endpoints enforce the same scope and return not-found for out-of-scope budgets.
- The Budget page no longer makes unnecessary department/project list requests for read-only viewers.
- Finance Officer remains the only role allowed to create, update, or delete budgets; Super Admin remains excluded.

## Resource request submit feedback and expense approval tracker update

- The resource request modal now keeps itself open while submission is in progress, disables the cancel action, displays an in-form progress message, and changes the submit button label to `Creating request…` while showing the button spinner. Duplicate submissions remain blocked.
- The employee expense tracker now separates Submitted, Department Manager, Finance, and Paid. Expenses above ETB 500,000 also display a conditional Management approval stage between Department Manager and Finance.
- The employee dashboard API now returns approval step/decision data for recent expenses so the tracker can show the actual Management approval state rather than guessing from the expense status alone.
- Validation note: ZIP integrity checked. Full TypeScript build and database integration tests were not run in this environment.

## Partial payment visibility and Department Manager-created expenses (December 2026)
- Added `PARTIALLY_PAID` to the expense status workflow. Finance can continue recording payments while an expense is `VERIFIED` or `PARTIALLY_PAID`; the status becomes `PAID` only when cumulative payments equal the approved expense amount.
- Employee dashboard responses now include total paid and remaining balance for each recent expense. The dashboard displays a Partially Paid count and payment/balance values alongside the approval tracker.
- Expense detail displays payment totals and allows Finance to record additional partial payments.
- Department Manager-created expenses automatically complete the Department Manager stage at creation, with an explicit approval-history comment and audit detail. Only the Department Manager assigned to that department receives this behavior. Expenses above ETB 500,000 still require Management approval; other manager-created expenses are sent to Finance.
- Added migration `20261221150000_partial_payment_status` to add the `PARTIALLY_PAID` enum value.
- Deployment requires `npx prisma migrate deploy` followed by `npx prisma generate` in the backend folder, then restarting the backend. Full TypeScript build and database integration tests were not run in this environment.

## Summary report generation — restricted to Finance and Resource Management (December 2026)

- Report generation is a new feature, restricted by business decision to exactly two roles:
  - `FINANCE_OFFICER` can generate the **Finance Summary Report** only (expenses, budgets, payments).
  - `RESOURCE_MANAGER` can generate the **Resource Management Summary Report** only (assets, allocations, maintenance, requests).
  - Every other role (Super Admin, Management, Department Manager, Employee) has no report access at all.
- The restriction is enforced in three layers: sidebar navigation roles, the `/reports` route guard in `App.tsx`, and — decisively — the backend router (`src/routes/reports.ts`), which closes the whole feature to other roles via `requireRole("FINANCE_OFFICER", "RESOURCE_MANAGER")` and additionally rejects cross-domain access (a Finance Officer cannot call the resource endpoints and vice versa). Direct URL access returns HTTP 403 with a clear message.
- Reports are strictly **summaries**: aggregate totals, distributions and trends; no transaction line items are exposed.
- Endpoints (all `GET /api/reports/...`, cookie-authenticated):
  - `/finance-summary` (JSON preview), `/finance-summary.pdf`, `/finance-summary.xlsx`
  - `/resource-summary` (JSON preview), `/resource-summary.pdf`, `/resource-summary.xlsx`
  - Optional query: `from=YYYY-MM-DD&to=YYYY-MM-DD` (defaults to the current calendar year; validated by `src/schemas/report.ts`, max range two years, `from` must not exceed `to`).
- The PDF is a branded professional document (`src/lib/report-pdf.ts` + `src/lib/report-documents.ts`): navy cover band with report ID and classification, metadata block, executive-summary metric cards, numbered sections with styled tables, methodology notes, running footer with page numbers and a confidentiality line. The Excel export (exceljs) mirrors the same content in a formatted workbook.
- Accounting policy for "counted expenditure" matches the dashboards: statuses `MANAGER_APPROVED`, `VERIFIED`, `PARTIALLY_PAID`, `PAID` (SRS OD-03 default). Budget utilization uses each budget's own date window.
- Every generation is audit-logged (`GENERATE` / `Report`) with report type, period and format; `lib/audit.ts` now accepts a nullable entity id because reports have no database record.
- Frontend: new `src/pages/Reports.tsx` with period presets (this month, last month, last 3 months, year to date, last year, custom range), on-screen summary preview mirroring the PDF structure, and Download PDF / Download Excel buttons (`apiDownload` in `src/api/client.ts` streams the authenticated blob).
- New backend dependencies: `pdfkit` (with `@types/pdfkit`) and `exceljs` — both already listed in `backend/package.json`.
- Deployment: run `npm install` in `backend/`, then `npx prisma migrate deploy` and `npx prisma generate` (the generated client in this archive is current), then restart the backend. No database migration is required for this feature.
- Verification performed here: full backend TypeScript check (`tsc --noEmit`), full frontend production build (`tsc && vite build`), and standalone generation of both PDFs and the Excel workbook with realistic mock data (visual page-by-page inspection, correct page counts, no phantom pages). Database-backed integration tests still require a PostgreSQL instance in the target environment.

## Report export format polish + CSV export (December 2026)

Feedback applied: the PDF summary report was already production-grade, but the
spreadsheet download did not match its quality. Fixes and additions:

### Excel workbook (`src/lib/report-documents.ts`)
- Every table now spans the full sheet width: the last column of each section
  is merged across the remaining grid columns, so header bands, zebra striping
  and data rows run edge-to-edge like the PDF instead of stopping mid-page.
- Per-column alignment: text columns ("Type", "Priority mix") are left-aligned
  so they can no longer collide with the neighbouring numeric column
  (previously the "JOBS / RECORDED COST" and "Requests / Priority mix" headers
  visually ran together).
- Uniform number formats matching the PDF: money `#,##0.00` with negatives in
  red (e.g. overdrawn budget remaining), percentages `303.43% / 205% / 0%` via
  a custom `0.##"%"` format instead of raw decimals.
- Bold **TOTAL** rows (with a rule above/below) added to Expenditure by
  Category / Department / Project, exactly mirroring the PDF's total rows.
- Every section carries its explanatory intro line (previously only some did),
  intro rows are height-fitted so the wrapped italic text is not clipped, and
  methodology notes use taller wrapped rows.
- Section intros added to Monthly Trend, Payment Summary, Budget Utilization
  and all resource sections.

### CSV export (new)
- New endpoints `GET /api/reports/finance-summary.csv` and
  `GET /api/reports/resource-summary.csv` (same role restriction, same period
  validation, audit-logged with `format: "csv"`).
- New builder `src/lib/report-csv.ts` produces a professional summary CSV that
  mirrors the PDF structure 1:1: branded document header (report type, scope,
  report ID, period, generator, classification), numbered `Section N — Title`
  blocks with their own header rows, TOTAL rows, and the methodology notes.
- RFC 4180 compliant: UTF-8 BOM, CRLF line endings, quoted/escaped cells;
  money values are plain two-decimal numbers so Excel/database tools parse
  them as numbers.
- Frontend: the Reports page now offers three downloads — PDF, Excel and CSV
  — plus updated helper texts.

### Verification
- Backend `tsc --noEmit` and frontend production build (`tsc && vite build`)
  pass; both workbooks and both CSVs were generated against the seeded demo
  database and inspected page by page (full-width bands, aligned columns,
  red negatives, correct percentage formats, single-page resource workbook).
- The PDF renderer was not modified in this pass; downloaded PDFs are
  byte-identical apart from the embedded generation timestamp/report ID.
- `npm run seed` / `npm run seed:force` scripts are now declared in
  `backend/package.json` (they were previously run via tsx only).

## Audit log pagination and performance (December 2026)

The audit log page previously asked the server for up to 500 rows at once,
rendered them all in one table, and re-fetched on every keystroke — slow with
real-world log volumes. The log is append-only and grows without bound, so it
now uses server-side pagination end to end.

### Database
- `AuditLog` gained four indexes (migration `20261223090000_audit_log_indexes`):
  `createdAt DESC` for the default newest-first browse, plus
  `(entity, createdAt)`, `(action, createdAt)` and `(userId, createdAt)` so each
  filter combined with the sort key is an index scan instead of a full-table
  sort. `EXPLAIN` on the listing query now shows `Index Scan using
  "AuditLog_createdAt_idx"`.

### API (`/api/audit-logs`, still SUPER_ADMIN-only)
- `GET /api/audit-logs` returns `{ rows, meta: { page, pageSize, total,
  totalPages } }` — one page per request, `pageSize` hard-capped at 100 by
  validation (over-sized or non-positive pages get a clean 400). The page query
  and the count run in one transaction so totals always match the rows read.
- Filters: `entity`, `action`, `userId` (exact), `from`/`to` date range, and a
  case-insensitive free-text `search` across action label, entity type, record
  id (numeric) and acting user name/email.
- New `GET /api/audit-logs/facets` returns distinct entities and actions with
  counts plus activity stats (total, last 24 h, last 7 days, first entry) for
  the filter dropdowns and summary cards — grouped scans only, no row payloads.
- `GET /api/audit-logs/recent` (dashboard feed) is unchanged.

### Frontend (Audit Log page)
- New reusable `Pagination` bar (components/ui): "Showing X–Y of Z", page-size
  selector (10/25/50/100) and numbered pages with ellipsis for long ranges.
- Filter bar: debounced search (350 ms — one request after typing stops, not
  per keystroke), entity/action dropdowns fed by facets (with counts), user
  dropdown, and a from–to date range. Any filter change resets to page 1; a
  "Clear filters" action appears when filters are active.
- Summary stat cards: total entries, last 24 h, last 7 days, and matching
  entries for the current filter set. Action names render as color-coded
  badges (create/generate teal, approve/pay green, submit/update blue,
  reject/cancel red).
- Date boundaries are converted to absolute ISO instants in the browser, so
  the from/to range is timezone-correct regardless of server locale.

### Verification
- With 2,000 entries seeded (`npm run seed:audit` in the backend adds synthetic
  entries to a realistic 45-day spread), every query shape responds in 5–24 ms:
  first page, page 80, pageSize 100, each filter, combined filters, search and
  facets. Beyond-range pages return empty rows with intact meta.
- Frontend `tsc --noEmit` and `vite build` pass; the page was exercised in a
  browser against the running stack (pagination clicks, page-size switch,
  entity filter, debounced search — one network request per settled filter).
