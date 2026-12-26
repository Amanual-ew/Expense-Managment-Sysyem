import { AssetStatus, type PrismaClient } from "../../generated/prisma/client";
import { NotFoundError } from "../core/errors";
import { audit } from "../lib/audit";
import { notify } from "../lib/notify";
import type { AuthContext } from "./types";

const INCLUDE = { asset: { select: { name: true, serialNumber: true } } } as const;

export class MaintenanceService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(status?: string) {
    return this.prisma.maintenance.findMany({
      where: status ? { status: status as never } : undefined,
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }

  async getById(id: number) {
    const record = await this.prisma.maintenance.findUnique({ where: { id }, include: INCLUDE });
    if (!record) throw new NotFoundError("Maintenance record");
    return record;
  }

  async create(auth: AuthContext, assetId: number, description: string, scheduledDate?: string | null) {
    const asset = await this.prisma.asset.findUnique({ where: { id: assetId } });
    if (!asset) throw new NotFoundError("Asset");

    const record = await this.prisma.maintenance.create({
      data: { assetId, description, scheduledDate: scheduledDate ? new Date(scheduledDate) : null },
      include: INCLUDE,
    });
    await audit(auth.id, "CREATE", "Maintenance", record.id, { assetId });

    const managers = await this.prisma.user.findMany({ where: { isActive: true, role: "RESOURCE_MANAGER" }, select: { id: true } });
    for (const m of managers) await notify(m.id, `Maintenance requested for asset "${asset.name}".`);
    return record;
  }

  async update(auth: AuthContext, id: number, input: {
    description?: string; status?: string; scheduledDate?: string | null;
    completedDate?: string | null; cost?: number;
  }) {
    const current = await this.prisma.maintenance.findUnique({ where: { id }, include: { asset: true } });
    if (!current) throw new NotFoundError("Maintenance record");

    // Sync asset status with maintenance status transitions.
    if (input.status === "IN_PROGRESS" && current.asset.status === "AVAILABLE") {
      await this.prisma.asset.update({ where: { id: current.assetId }, data: { status: "IN_MAINTENANCE" as AssetStatus } });
    }
    if (input.status === "COMPLETED" && current.asset.status === "IN_MAINTENANCE") {
      await this.prisma.asset.update({ where: { id: current.assetId }, data: { status: "AVAILABLE" as AssetStatus } });
    }

    const { scheduledDate, completedDate, ...rest } = input;
    const data: Record<string, unknown> = { ...rest };
    if (scheduledDate) data.scheduledDate = new Date(scheduledDate);
    if (completedDate) data.completedDate = new Date(completedDate);

    const record = await this.prisma.maintenance.update({ where: { id }, data, include: INCLUDE });
    await audit(auth.id, "UPDATE", "Maintenance", id, data);
    return record;
  }

  async delete(auth: AuthContext, id: number) {
    if (!(await this.prisma.maintenance.findUnique({ where: { id } }))) throw new NotFoundError("Maintenance record");
    await this.prisma.maintenance.delete({ where: { id } });
    await audit(auth.id, "DELETE", "Maintenance", id);
  }
}
