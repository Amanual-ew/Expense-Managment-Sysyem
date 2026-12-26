import { type PrismaClient } from "../../generated/prisma/client";
import { ConflictError, NotFoundError } from "../core/errors";

const INCLUDE = {
  manager: { select: { name: true } },
  _count: { select: { expenses: true, allocations: true, budgets: true } },
} as const;

export class ProjectService {
  constructor(private readonly prisma: PrismaClient) {}

  async list() {
    return this.prisma.project.findMany({ include: INCLUDE, orderBy: { createdAt: "desc" } });
  }

  async getById(id: number) {
    const project = await this.prisma.project.findUnique({ where: { id }, include: INCLUDE });
    if (!project) throw new NotFoundError("Project");
    return project;
  }

  async create(input: { name: string; managerId?: number | null; status?: string }) {
    if (await this.prisma.project.findUnique({ where: { name: input.name } })) {
      throw new ConflictError("That project already exists");
    }
    if (input.managerId) {
      const mgr = await this.prisma.user.findFirst({ where: { id: input.managerId, isActive: true } });
      if (!mgr) throw new ConflictError("Choose an active project manager");
    }
    return this.prisma.project.create({ data: { name: input.name, managerId: input.managerId ?? null, status: input.status as never }, include: INCLUDE });
  }

  async update(id: number, input: { name?: string; managerId?: number | null; status?: string }) {
    if (!(await this.prisma.project.findUnique({ where: { id } }))) throw new NotFoundError("Project");
    if (input.name && (await this.prisma.project.findUnique({ where: { name: input.name } }))) {
      throw new ConflictError("That project already exists");
    }
    if (input.managerId) {
      const mgr = await this.prisma.user.findFirst({ where: { id: input.managerId, isActive: true } });
      if (!mgr) throw new ConflictError("Choose an active project manager");
    }
    return this.prisma.project.update({ where: { id }, data: { ...input, status: input.status as never }, include: INCLUDE });
  }

  async delete(id: number) {
    const inUse = await this.prisma.project.findUnique({
      where: { id },
      include: { _count: { select: { expenses: true, allocations: true, budgets: true } } },
    });
    if (!inUse) throw new NotFoundError("Project");
    if (inUse._count.expenses || inUse._count.allocations || inUse._count.budgets) {
      throw new ConflictError("Project has linked records and cannot be deleted");
    }
    await this.prisma.project.delete({ where: { id } });
  }
}
