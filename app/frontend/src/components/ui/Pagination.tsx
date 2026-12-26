import { Select } from "./Input";

interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  /** Label for the rows being paged, e.g. "entries". */
  label?: string;
  disabled?: boolean;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50, 100];

/** Neighbor pages shown around the current page (plus first & last). */
const NEIGHBORS = 1;

/**
 * Server-side pagination bar: "Showing X–Y of Z" on the left, page-size
 * selector and page buttons on the right. Numbered buttons collapse to
 * first … neighbors … last for long ranges.
 */
export function Pagination({ page, pageSize, total, totalPages, onPageChange, onPageSizeChange, label = "entries", disabled = false }: PaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const pageNumbers = buildPageNumbers(page, totalPages);

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-100 px-1 pt-3.5">
      <p className="text-xs text-navy-500">
        Showing <span className="font-medium text-navy-700">{from}–{to}</span> of{" "}
        <span className="font-medium text-navy-700">{total.toLocaleString()}</span> {label}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="Rows per page"
          className="!w-auto !py-1.5 text-xs"
          value={String(pageSize)}
          disabled={disabled}
          onChange={(e) => onPageSizeChange(Number(e.target.value))}
        >
          {PAGE_SIZE_OPTIONS.map((size) => (
            <option key={size} value={size}>{size} / page</option>
          ))}
        </Select>

        <div className="flex items-center gap-1">
          <PageButton disabled={disabled || page <= 1} onClick={() => onPageChange(page - 1)} ariaLabel="Previous page">
            Prev
          </PageButton>

          {pageNumbers.map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1 text-xs text-navy-400">…</span>
            ) : (
              <PageButton
                key={p}
                active={p === page}
                disabled={disabled}
                onClick={() => onPageChange(p)}
                ariaLabel={`Page ${p}`}
              >
                {p}
              </PageButton>
            ),
          )}

          <PageButton disabled={disabled || page >= totalPages} onClick={() => onPageChange(page + 1)} ariaLabel="Next page">
            Next
          </PageButton>
        </div>
      </div>
    </div>
  );
}

function PageButton({ children, active = false, disabled, onClick, ariaLabel }: {
  children: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
  ariaLabel?: string;
}) {
  return (
    <button
      type="button"
      aria-label={ariaLabel}
      aria-current={active ? "page" : undefined}
      disabled={disabled}
      onClick={onClick}
      className={`min-w-8 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "bg-navy-900 text-white" : "text-navy-600 hover:bg-navy-100"
      }`}
    >
      {children}
    </button>
  );
}

/** 1 … (current-1) current (current+1) … last — with ellipses where gaps form. */
function buildPageNumbers(page: number, totalPages: number): (number | "…")[] {
  if (totalPages <= 7) return range(1, totalPages);

  const pages = new Set<number>([1, totalPages]);
  for (let p = page - NEIGHBORS; p <= page + NEIGHBORS; p++) {
    if (p >= 1 && p <= totalPages) pages.add(p);
  }

  const sorted = [...pages].sort((a, b) => a - b);
  const result: (number | "…")[] = [];
  let previous: number | null = null;

  for (const p of sorted) {
    if (previous !== null && p - previous > 1) result.push("…");
    result.push(p);
    previous = p;
  }
  return result;
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}
