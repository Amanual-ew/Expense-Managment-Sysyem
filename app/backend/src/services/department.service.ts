import { type PrismaClient } from "../../generated/prisma/client";
import { ConflictError, NotFoundError, ValidationError } from "../core/errors";
import { audit } from "../lib/audit";
import type { AuthContext } from "./types";

const INCLUDE = {
  manager: { select: { name: true } },
  _count: { select: { members: true } },
} as const;

export class DepartmentService {
  constructor(private readonly prisma: PrismaClient) {}

  async list() {
    return this.prisma.department.findMany({ include: INCLUDE, orderBy: { name: "asc" } });
  }

  async create(auth: AuthContext, name: string) {
    if (await this.nameTaken(name)) throw new ConflictError("That department already exists");
    const department = await this.prisma.department.create({ data: { name }, include: INCLUDE });
    await audit(auth.id, "CREATE", "Department", department.id, { name });
    return department;
  }

  async update(auth: AuthContext, id: number, input: { name?: string; isActive?: boolean; managerId?: number | null }) {
    if (!(await this.prisma.department.findUnique({ where: { id } }))) throw new NotFoundError("Department");
    if (input.name && (await this.nameTaken(input.name, id))) throw new ConflictError("That department already exists");

    if (input.managerId) {
      const manager = await this.prisma.user.findFirst({ where: { id: input.managerId, isActive: true, role: "DEPARTMENT_MANAGER" } });
      if (!manager) throw new ValidationError("Choose an active department manager");
      // A manager belongs to, and manages, only this department.
      await this.prisma.department.updateMany({ where: { managerId: manager.id, id: { not: id } }, data: { managerId: null } });
      await this.prisma.user.update({ where: { id: manager.id }, data: { departmentId: id } });
    }

    const department = await this.prisma.department.update({ where: { id }, data: input, include: INCLUDE });
    await audit(auth.id, "UPDATE", "Department", id, input);
    return department;
  }

  private async nameTaken(value: string, exceptId?: number) {
    const found = await this.prisma.department.findFirst({
      where: { name: { equals: value, mode: "insensitive" }, NOT: { id: exceptId ?? 0 } },
    });
    return Boolean(found);
  }
}
