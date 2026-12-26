import bcrypt from "bcryptjs";
import { type PrismaClient } from "../../generated/prisma/client";
import { ConflictError, NotFoundError, ValidationError } from "../core/errors";
import { audit } from "../lib/audit";
import type { AuthContext } from "./types";

const PUBLIC_FIELDS = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  departmentId: true,
  department: { select: { name: true } },
} as const;

export class UserService {
  constructor(private readonly prisma: PrismaClient) {}

  async list() {
    return this.prisma.user.findMany({ select: PUBLIC_FIELDS, orderBy: { id: "asc" } });
  }

  async create(auth: AuthContext, input: { name: string; email: string; password: string; role: string; departmentId: number | null }) {
    if (await this.prisma.user.findUnique({ where: { email: input.email } })) {
      throw new ConflictError("Email is already registered");
    }
    if (input.departmentId && !(await this.isActiveDepartment(input.departmentId))) {
      throw new ValidationError("Department is not available");
    }
    const user = await this.prisma.user.create({
      data: { name: input.name, email: input.email, role: input.role as never, departmentId: input.departmentId, passwordHash: await bcrypt.hash(input.password, 12) },
      select: PUBLIC_FIELDS,
    });
    await audit(auth.id, "CREATE", "User", user.id, { email: user.email, role: user.role });
    return user;
  }

  async update(auth: AuthContext, id: number, input: { name?: string; role?: string; departmentId?: number | null; isActive?: boolean }) {
    const current = await this.prisma.user.findUnique({ where: { id } });
    if (!current) throw new NotFoundError("User");

    const removesAdmin = input.isActive === false || (input.role && input.role !== current.role);
    if (id === auth.id && removesAdmin) {
      throw new ValidationError("You cannot change your own role or status");
    }
    if (input.departmentId && !(await this.isActiveDepartment(input.departmentId))) {
      throw new ValidationError("Department is not available");
    }

    const user = await this.prisma.user.update({ where: { id }, data: { ...input, role: input.role as never }, select: PUBLIC_FIELDS });

    // A manager who is no longer eligible is removed from the departments they manage.
    const eligible = user.isActive && user.role === "DEPARTMENT_MANAGER";
    await this.prisma.department.updateMany({
      where: { managerId: id, ...(eligible && user.departmentId ? { id: { not: user.departmentId } } : {}) },
      data: { managerId: null },
    });

    await audit(auth.id, "UPDATE", "User", id, input);
    return user;
  }

  private async isActiveDepartment(id: number) {
    return Boolean(await this.prisma.department.findFirst({ where: { id, isActive: true } }));
  }

  static get publicFields() {
    return PUBLIC_FIELDS;
  }
}
