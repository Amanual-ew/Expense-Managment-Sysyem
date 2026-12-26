import { type PrismaClient } from "../../generated/prisma/client";
import { buildMeta } from "../core/utils/pagination";

export interface AuditListParams {
  page: number;
  pageSize: number;
  search?: string;
  entity?: string;
  action?: string;
  userId?: number;
  from?: Date;
  to?: Date;
}

export interface AuditFacets {
  entities: { value: string; count: number }[];
  actions: { value: string; count: number }[];
  stats: {
    total: number;
    today: number;
    last7Days: number;
    firstEntryAt: Date | null;
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export class AuditService {
  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Paginated, filterable listing for the audit page.
   *
   * The log grows without bound, so the API never returns more than one page
   * (`pageSize` capped at 100 by the route validation). The page query and the
   * total count run in a single transaction so `meta.total` always matches the
   * rows that were read.
   */
  async list(params: AuditListParams) {
    const { page, pageSize } = params;
    const skip = (page - 1) * pageSize;

    // Free-text search: matches the action label, entity type, record id (when
    // numeric) or the acting user. Runs case-insensitively over the filtered
    // subset — cheap for realistic log volumes and complemented by the
    // exact-match dropdowns below.
    const searchOr = params.search
      ? [
          { action: { contains: params.search, mode: "insensitive" as const } },
          { entity: { contains: params.search, mode: "insensitive" as const } },
          ...(Number.isInteger(Number(params.search))
            ? [{ entityId: Number(params.search) }]
            : []),
          {
            user: {
              is: {
                OR: [
                  { name: { contains: params.search, mode: "insensitive" as const } },
                  { email: { contains: params.search, mode: "insensitive" as const } },
                ],
              },
            },
          },
        ]
      : undefined;

    const where = {
      ...(searchOr ? { OR: searchOr } : {}),
      ...(params.entity ? { entity: params.entity } : {}),
      ...(params.action ? { action: params.action } : {}),
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.from || params.to
        ? {
            createdAt: {
              ...(params.from ? { gte: params.from } : {}),
              ...(params.to ? { lte: params.to } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { name: true, email: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return { rows, meta: buildMeta(page, pageSize, total) };
  }

  /**
   * Distinct filter values (with counts) plus activity stats for the audit
   * page. Cheap grouped scans over the indexed columns — no row payloads —
   * so the page can render proper dropdown filters and summary cards.
   */
  async facets(): Promise<AuditFacets> {
    const now = Date.now();

    const [entities, actions, total, today, last7Days, firstEntry] = await this.prisma.$transaction([
      this.prisma.auditLog.groupBy({ by: ["entity"], _count: { _all: true } }),
      this.prisma.auditLog.groupBy({ by: ["action"], _count: { _all: true } }),
      this.prisma.auditLog.count(),
      this.prisma.auditLog.count({ where: { createdAt: { gte: new Date(now - DAY_MS) } } }),
      this.prisma.auditLog.count({ where: { createdAt: { gte: new Date(now - 7 * DAY_MS) } } }),
      this.prisma.auditLog.findFirst({ orderBy: { createdAt: "asc" }, select: { createdAt: true } }),
    ]);

    return {
      entities: entities
        .map((e) => ({ value: e.entity, count: e._count._all }))
        .sort((a, b) => b.count - a.count),
      actions: actions
        .map((a) => ({ value: a.action, count: a._count._all }))
        .sort((a, b) => b.count - a.count),
      stats: { total, today, last7Days, firstEntryAt: firstEntry?.createdAt ?? null },
    };
  }

  async recent() {
    return this.prisma.auditLog.findMany({
      include: { user: { select: { name: true, email: true } } },
      orderBy: { createdAt: "desc" },
      take: 20,
    });
  }
}
