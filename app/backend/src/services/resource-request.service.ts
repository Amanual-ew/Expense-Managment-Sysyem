import { AssetStatus, type PrismaClient } from "../../generated/prisma/client";
import { BusinessRuleError, ForbiddenError, NotFoundError } from "../core/errors";
import { audit } from "../lib/audit";
import { notify } from "../lib/notify";
import type { AuthContext } from "./types";

const INCLUDE = {
  user: { select: { name: true } },
  category: { select: { name: true } },
  allocation: { include: { asset: { select: { name: true, serialNumber: true } } } },
} as const;

export class ResourceRequestService {
  constructor(private readonly prisma: PrismaClient) {}

  async availableAssets() {
    return this.prisma.asset.findMany({
      where: { status: AssetStatus.AVAILABLE },
      select: {
        id: true,
        name: true,
        serialNumber: true,
        condition: true,
        category: { select: { id: true, name: true } },
      },
      orderBy: [{ category: { name: "asc" } }, { name: "asc" }],
      take: 300,
    });
  }

  async list(auth: AuthContext) {
    const where = auth.role === "SUPER_ADMIN" || auth.role === "RESOURCE_MANAGER" ? {} : { userId: auth.id };
    return this.prisma.resourceRequest.findMany({ where, include: INCLUDE, orderBy: { createdAt: "desc" }, take: 500 });
  }

  async getById(auth: AuthContext, id: number) {
    const request = await this.prisma.resourceRequest.findUnique({ where: { id }, include: INCLUDE });
    if (!request) throw new NotFoundError("Request");
    if (auth.role !== "SUPER_ADMIN" && auth.role !== "RESOURCE_MANAGER" && request.userId !== auth.id) {
      throw new ForbiddenError("You cannot view this request");
    }
    return request;
  }

  async create(auth: AuthContext, input: {
    categoryId: number;
    itemName: string;
    quantity: number;
    priority: "LOW" | "NORMAL" | "HIGH" | "URGENT";
    neededBy?: string | null;
    specifications?: string | null;
    reason: string;
  }) {
    const { categoryId, itemName, quantity, priority, neededBy, specifications, reason } = input;
    const category = await this.prisma.category.findFirst({ where: { id: categoryId, type: "ASSET" } });
    if (!category) throw new BusinessRuleError("Choose a valid asset category");

    const request = await this.prisma.resourceRequest.create({
      data: {
        userId: auth.id,
        categoryId,
        itemName,
        quantity,
        priority,
        neededBy: neededBy ? new Date(`${neededBy}T00:00:00.000Z`) : null,
        specifications: specifications || null,
        reason,
      },
      include: INCLUDE,
    });
    await audit(auth.id, "CREATE", "ResourceRequest", request.id, { categoryId, itemName, quantity, priority, neededBy, reason });

    const managers = await this.prisma.user.findMany({ where: { isActive: true, role: "RESOURCE_MANAGER" }, select: { id: true } });
    for (const m of managers) await notify(m.id, `New resource request from ${request.user.name}: ${quantity} × ${itemName}.`);
    return request;
  }

  async decide(auth: AuthContext, id: number, decision: "APPROVED" | "REJECTED", comment?: string) {
    const request = await this.prisma.resourceRequest.findUnique({ where: { id }, include: { user: true } });
    if (!request) throw new NotFoundError("Request");
    if (request.status !== "PENDING") throw new BusinessRuleError("Only pending requests can be decided");
    if (request.userId === auth.id && auth.role !== "SUPER_ADMIN") {
      throw new ForbiddenError("You cannot approve your own request");
    }

    const updated = await this.prisma.resourceRequest.update({
      where: { id },
      data: { status: decision, comment },
      include: INCLUDE,
    });
    await audit(auth.id, decision === "APPROVED" ? "APPROVE" : "REJECT", "ResourceRequest", id, { comment });
    await notify(request.userId, `Your resource request was ${decision.toLowerCase()}.`);
    return updated;
  }

  /**
   * Allocate an asset to fulfil an approved request. The asset must be AVAILABLE.
   * Uses a transaction with a row lock to guarantee an asset is never allocated
   * twice, even under concurrent requests.
   */
  async allocate(auth: AuthContext, requestId: number, assetId: number, assignee: { userId?: number | null; departmentId?: number | null; projectId?: number | null }) {
    const request = await this.prisma.resourceRequest.findUnique({ where: { id: requestId } });
    if (!request) throw new NotFoundError("Request");
    if (request.status !== "APPROVED") throw new BusinessRuleError("Only approved requests can be allocated");

    const allocation = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number; status: string; categoryId: number }[]>`SELECT id, status, "categoryId" FROM "Asset" WHERE id = ${assetId} FOR UPDATE`;
      const asset = rows[0];
      if (!asset) throw new NotFoundError("Asset");
      if (asset.status !== "AVAILABLE") throw new BusinessRuleError("That asset is not available to allocate");
      if (asset.categoryId !== request.categoryId) throw new BusinessRuleError("Choose an available asset from the requested category");

      const created = await tx.allocation.create({
        data: {
          assetId,
          requestId,
          userId: assignee.userId ?? null,
          departmentId: assignee.departmentId ?? null,
          projectId: assignee.projectId ?? null,
        },
      });
      await tx.asset.update({ where: { id: assetId }, data: { status: "ALLOCATED" } });
      await tx.resourceRequest.update({ where: { id: requestId }, data: { status: "FULFILLED" } });
      return created;
    });

    await audit(auth.id, "ALLOCATE", "Allocation", allocation.id, { assetId, requestId });
    await notify(request.userId, `Your resource request has been fulfilled with an asset.`);
    return allocation;
  }

  /** Direct allocation of an asset (no request) to a user/department/project. */
  async directAllocate(auth: AuthContext, assetId: number, assignee: { userId?: number | null; departmentId?: number | null; projectId?: number | null }) {
    const allocation = await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ id: number; status: string; categoryId: number }[]>`SELECT id, status, "categoryId" FROM "Asset" WHERE id = ${assetId} FOR UPDATE`;
      const asset = rows[0];
      if (!asset) throw new NotFoundError("Asset");
      if (asset.status !== "AVAILABLE") throw new BusinessRuleError("That asset is not available");
      const created = await tx.allocation.create({ data: { assetId, ...assignee } });
      await tx.asset.update({ where: { id: assetId }, data: { status: "ALLOCATED" } });
      return created;
    });
    await audit(auth.id, "ALLOCATE", "Allocation", allocation.id, { assetId });
    return allocation;
  }

  /** Return an allocated asset: free the asset and stamp the allocation. */
  async returnAllocation(auth: AuthContext, allocationId: number, markDamaged: boolean) {
    const allocation = await this.prisma.allocation.findUnique({ where: { id: allocationId }, include: { asset: true } });
    if (!allocation) throw new NotFoundError("Allocation");
    if (allocation.returnedAt) throw new BusinessRuleError("This allocation is already returned");

    const newStatus: AssetStatus = markDamaged ? "DAMAGED" : "AVAILABLE";
    await this.prisma.$transaction(async (tx) => {
      await tx.allocation.update({ where: { id: allocationId }, data: { returnedAt: new Date() } });
      await tx.asset.update({ where: { id: allocation.assetId }, data: { status: newStatus } });
    });
    await audit(auth.id, "RETURN", "Allocation", allocationId, { assetId: allocation.assetId, newStatus });
    return { newStatus };
  }

  async activeAllocations() {
    return this.prisma.allocation.findMany({
      where: { returnedAt: null },
      include: {
        asset: { select: { name: true, serialNumber: true } },
        user: { select: { name: true } },
        department: { select: { name: true } },
        project: { select: { name: true } },
      },
      orderBy: { assignedAt: "desc" },
      take: 500,
    });
  }
}
