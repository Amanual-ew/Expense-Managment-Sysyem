import { AssetStatus, type PrismaClient } from "../../generated/prisma/client";
import { BusinessRuleError, ConflictError, NotFoundError, ValidationError } from "../core/errors";

const INCLUDE = {
  category: { select: { name: true } },
  allocations: {
    where: { returnedAt: null },
    include: {
      user: { select: { name: true } },
      department: { select: { name: true } },
      project: { select: { name: true } },
    },
    take: 1,
  },
  _count: { select: { maintenance: true } },
} as const;

export class AssetService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(filters: { status?: string; categoryId?: number; search?: string }) {
    return this.prisma.asset.findMany({
      where: {
        ...(filters.status ? { status: filters.status as AssetStatus } : {}),
        ...(filters.categoryId ? { categoryId: filters.categoryId } : {}),
        ...(filters.search ? { name: { contains: filters.search, mode: "insensitive" as const } } : {}),
      },
      include: INCLUDE,
      orderBy: { createdAt: "desc" },
      take: 500,
    });
  }

  async getById(id: number) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      include: {
        category: { select: { name: true } },
        allocations: {
          include: { user: { select: { name: true } }, department: { select: { name: true } }, project: { select: { name: true } } },
          orderBy: { assignedAt: "desc" },
        },
        maintenance: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!asset) throw new NotFoundError("Asset");
    return asset;
  }

  async create(input: {
    name: string; serialNumber?: string | null; categoryId: number;
    purchaseDate?: string | null; cost?: number; condition?: string;
  }) {
    const category = await this.prisma.category.findFirst({ where: { id: input.categoryId, type: "ASSET" } });
    if (!category) throw new ValidationError("Choose a valid asset category");

    if (input.serialNumber && (await this.prisma.asset.findUnique({ where: { serialNumber: input.serialNumber } }))) {
      throw new ConflictError("That serial number is already registered");
    }

    return this.prisma.asset.create({
      data: {
        name: input.name,
        serialNumber: input.serialNumber ?? null,
        categoryId: input.categoryId,
        purchaseDate: input.purchaseDate ? new Date(input.purchaseDate) : null,
        cost: input.cost,
        condition: input.condition as never,
      },
      include: INCLUDE,
    });
  }

  async update(id: number, input: Partial<{
    name: string; serialNumber?: string | null; categoryId: number;
    purchaseDate?: string | null; cost?: number; condition?: string; status?: string;
  }>) {
    const current = await this.prisma.asset.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("Asset");

    // Cannot free an allocated asset without returning the allocation first.
    if (input.status === "AVAILABLE" && current.status === "ALLOCATED") {
      const active = await this.prisma.allocation.findFirst({ where: { assetId: id, returnedAt: null } });
      if (active) throw new BusinessRuleError("Return the active allocation before marking this asset available");
    }

    const { purchaseDate, status, ...rest } = input;
    const data: Record<string, unknown> = { ...rest };
    if (purchaseDate) data.purchaseDate = new Date(purchaseDate);
    if (status) data.status = status as AssetStatus;

    return this.prisma.asset.update({ where: { id }, data, include: INCLUDE });
  }

  async delete(id: number) {
    const asset = await this.prisma.asset.findUnique({
      where: { id },
      include: { _count: { select: { allocations: true, maintenance: true } } },
    });
    if (!asset) throw new NotFoundError("Asset");
    if (asset._count.allocations || asset._count.maintenance) {
      throw new ConflictError("Asset has linked records; retire it instead of deleting");
    }
    await this.prisma.asset.delete({ where: { id } });
  }
}
