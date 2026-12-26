import { type PrismaClient } from "../../generated/prisma/client";
import { ConflictError, NotFoundError } from "../core/errors";

const INCLUDE = { _count: { select: { expenses: true, assets: true, resourceRequests: true } } } as const;

export class CategoryService {
  constructor(private readonly prisma: PrismaClient) {}

  async list(type?: "EXPENSE" | "ASSET") {
    return this.prisma.category.findMany({
      where: type ? { type } : undefined,
      include: INCLUDE,
      orderBy: [{ type: "asc" }, { name: "asc" }],
    });
  }

  async getById(id: number) {
    const category = await this.prisma.category.findUnique({ where: { id }, include: INCLUDE });
    if (!category) throw new NotFoundError("Category");
    return category;
  }

  async create(name: string, type: "EXPENSE" | "ASSET") {
    if (await this.prisma.category.findUnique({ where: { name_type: { name, type } } })) {
      throw new ConflictError("That category already exists");
    }
    return this.prisma.category.create({ data: { name, type }, include: INCLUDE });
  }

  async delete(id: number) {
    const inUse = await this.prisma.category.findUnique({
      where: { id },
      include: { _count: { select: { expenses: true, assets: true, resourceRequests: true } } },
    });
    if (!inUse) throw new NotFoundError("Category");
    if (inUse._count.expenses || inUse._count.assets || inUse._count.resourceRequests) {
      throw new ConflictError("Category is in use and cannot be deleted");
    }
    await this.prisma.category.delete({ where: { id } });
  }
}
